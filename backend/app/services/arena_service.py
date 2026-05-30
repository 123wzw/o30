from sqlalchemy.orm import Session
from typing import List, Optional, Tuple, Dict, Any
from datetime import datetime
import asyncio
import math
import random
import logging

from backend.app.models.arena import ArenaBattle, ModelEloRating, HighQualitySample
from backend.app.models.model_version import ModelVersion
from backend.app.schemas.arena import ArenaBattleCreate, BattleVote
from backend.app.inference.vllm_engine import vllm_engine
from backend.app.core.config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


DEFAULT_ELO = 1000.0
K_FACTOR = 32


class ArenaService:
    def __init__(self, db: Session):
        self.db = db

    def _get_or_create_elo_rating(self, model_version_id: int) -> ModelEloRating:
        rating = (
            self.db.query(ModelEloRating)
            .filter(ModelEloRating.model_version_id == model_version_id)
            .first()
        )
        if not rating:
            rating = ModelEloRating(
                model_version_id=model_version_id,
                elo_rating=DEFAULT_ELO,
                wins=0,
                losses=0,
                draws=0,
                total_battles=0,
            )
            self.db.add(rating)
            self.db.commit()
            self.db.refresh(rating)
        return rating

    def _calculate_elo_change(
        self, winner_rating: float, loser_rating: float, is_draw: bool = False
    ) -> Tuple[float, float]:
        expected_winner = 1.0 / (1.0 + math.pow(10.0, (loser_rating - winner_rating) / 400.0))
        expected_loser = 1.0 / (1.0 + math.pow(10.0, (winner_rating - loser_rating) / 400.0))

        if is_draw:
            actual_winner = 0.5
            actual_loser = 0.5
        else:
            actual_winner = 1.0
            actual_loser = 0.0

        change_winner = K_FACTOR * (actual_winner - expected_winner)
        change_loser = K_FACTOR * (actual_loser - expected_loser)

        return change_winner, change_loser

    def _update_elo_ratings(
        self, winner_id: int, loser_id: int, is_draw: bool = False
    ) -> Tuple[float, float, float, float]:
        winner_rating = self._get_or_create_elo_rating(winner_id)
        loser_rating = self._get_or_create_elo_rating(loser_id)

        if is_draw:
            change_winner, change_loser = self._calculate_elo_change(
                winner_rating.elo_rating, loser_rating.elo_rating, True
            )
            winner_rating.draws += 1
            loser_rating.draws += 1
        else:
            change_winner, change_loser = self._calculate_elo_change(
                winner_rating.elo_rating, loser_rating.elo_rating, False
            )
            winner_rating.wins += 1
            loser_rating.losses += 1

        winner_rating.elo_rating += change_winner
        loser_rating.elo_rating += change_loser
        winner_rating.total_battles += 1
        loser_rating.total_battles += 1
        winner_rating.last_battle_at = datetime.now()
        loser_rating.last_battle_at = datetime.now()

        self.db.commit()
        self.db.refresh(winner_rating)
        self.db.refresh(loser_rating)

        return (
            change_winner,
            change_loser,
            winner_rating.elo_rating,
            loser_rating.elo_rating,
        )

    def _get_model_response(self, model_path: str, model_name: str, prompt: str) -> str:
        try:
            messages = [{"role": "user", "content": prompt}]
            result = vllm_engine.chat_completion(
                messages=messages,
                model=model_name,
                temperature=0.7,
                max_tokens=2048,
            )
            return result["choices"][0]["message"]["content"]
        except Exception as e:
            logger.error(f"Error getting response from {model_name}: {e}")
            return f"Error generating response: {str(e)}"

    async def create_battle(self, battle_create: ArenaBattleCreate) -> ArenaBattle:
        model_a = (
            self.db.query(ModelVersion)
            .filter(ModelVersion.id == battle_create.model_a_id)
            .first()
        )
        model_b = (
            self.db.query(ModelVersion)
            .filter(ModelVersion.id == battle_create.model_b_id)
            .first()
        )

        if not model_a or not model_b:
            raise ValueError("One or both model versions not found")

        battle = ArenaBattle(
            prompt=battle_create.prompt,
            model_a_id=battle_create.model_a_id,
            model_b_id=battle_create.model_b_id,
            status="generating",
        )
        self.db.add(battle)
        self.db.commit()
        self.db.refresh(battle)

        def generate_responses():
            try:
                response_a = self._get_model_response(
                    model_a.model_path,
                    f"{model_a.name}:{model_a.version}",
                    battle_create.prompt,
                )
                response_b = self._get_model_response(
                    model_b.model_path,
                    f"{model_b.name}:{model_b.version}",
                    battle_create.prompt,
                )

                battle.response_a = response_a
                battle.response_b = response_b
                battle.status = "completed"
                battle.completed_at = datetime.now()
                self.db.commit()
                self.db.refresh(battle)
                logger.info(f"Battle {battle.id} responses generated successfully")
            except Exception as e:
                battle.status = "failed"
                self.db.commit()
                logger.error(f"Battle {battle.id} failed: {e}")

        import threading
        thread = threading.Thread(target=generate_responses, daemon=True)
        thread.start()

        return battle

    def get_battle(self, battle_id: int) -> Optional[ArenaBattle]:
        return self.db.query(ArenaBattle).filter(ArenaBattle.id == battle_id).first()

    def list_battles(
        self, skip: int = 0, limit: int = 100, status: Optional[str] = None
    ) -> List[ArenaBattle]:
        query = self.db.query(ArenaBattle).order_by(ArenaBattle.created_at.desc())
        if status:
            query = query.filter(ArenaBattle.status == status)
        return query.offset(skip).limit(limit).all()

    def _ensure_engine_loaded(self, model_version: ModelVersion) -> bool:
        model_display_name = f"{model_version.name}:{model_version.version}"
        if vllm_engine.current_model != model_display_name:
            from backend.app.inference.chat_service import ChatService
            chat_service = ChatService(self.db)
            try:
                chat_service._ensure_model_loaded(
                    model_version.model_path, model_display_name
                )
                return True
            except Exception as e:
                logger.error(f"Failed to load model {model_display_name}: {e}")
                return False
        return True

    def vote_battle(self, vote: BattleVote) -> Dict[str, Any]:
        battle = self.get_battle(vote.battle_id)
        if not battle:
            raise ValueError(f"Battle {vote.battle_id} not found")

        if battle.status != "completed":
            raise ValueError(f"Battle {vote.battle_id} is not completed yet")

        if battle.winner:
            raise ValueError(f"Battle {vote.battle_id} already has a winner")

        battle.winner = vote.winner
        battle.completed_at = datetime.now()

        result = {
            "battle_id": battle.id,
            "winner": vote.winner,
            "elo_change_a": 0.0,
            "elo_change_b": 0.0,
            "new_elo_a": 0.0,
            "new_elo_b": 0.0,
        }

        if vote.winner == "model_a":
            change_a, change_b, new_elo_a, new_elo_b = self._update_elo_ratings(
                battle.model_a_id, battle.model_b_id, False
            )
            result["elo_change_a"] = change_a
            result["elo_change_b"] = change_b
            result["new_elo_a"] = new_elo_a
            result["new_elo_b"] = new_elo_b
            self._create_high_quality_sample(battle, "model_a")

        elif vote.winner == "model_b":
            change_b, change_a, new_elo_b, new_elo_a = self._update_elo_ratings(
                battle.model_b_id, battle.model_a_id, False
            )
            result["elo_change_a"] = change_a
            result["elo_change_b"] = change_b
            result["new_elo_a"] = new_elo_a
            result["new_elo_b"] = new_elo_b
            self._create_high_quality_sample(battle, "model_b")

        else:
            change_a, change_b, new_elo_a, new_elo_b = self._update_elo_ratings(
                battle.model_a_id, battle.model_b_id, True
            )
            result["elo_change_a"] = change_a
            result["elo_change_b"] = change_b
            result["new_elo_a"] = new_elo_a
            result["new_elo_b"] = new_elo_b

        self.db.commit()
        self.db.refresh(battle)
        return result

    def _create_high_quality_sample(self, battle: ArenaBattle, winner: str) -> None:
        try:
            if winner == "model_a":
                best_response = battle.response_a
                winner_model_id = battle.model_a_id
            else:
                best_response = battle.response_b
                winner_model_id = battle.model_b_id

            if not best_response or "Error generating response" in best_response:
                return

            sample = HighQualitySample(
                prompt=battle.prompt,
                best_response=best_response,
                winner_model_id=winner_model_id,
                battle_id=battle.id,
                quality_score=1.0,
                added_to_dataset=False,
            )
            self.db.add(sample)
            self.db.commit()
            logger.info(f"High quality sample created for battle {battle.id}")
        except Exception as e:
            logger.error(f"Failed to create high quality sample: {e}")

    def get_leaderboard(self) -> List[Dict[str, Any]]:
        ratings = (
            self.db.query(ModelEloRating)
            .order_by(ModelEloRating.elo_rating.desc())
            .all()
        )

        leaderboard = []
        for rank, rating in enumerate(ratings, 1):
            model_version = (
                self.db.query(ModelVersion)
                .filter(ModelVersion.id == rating.model_version_id)
                .first()
            )
            if not model_version:
                continue

            win_rate = (
                rating.wins / rating.total_battles if rating.total_battles > 0 else 0.0
            )

            leaderboard.append(
                {
                    "id": rating.id,
                    "model_version_id": rating.model_version_id,
                    "model_name": f"{model_version.name}:{model_version.version}",
                    "elo_rating": round(rating.elo_rating, 2),
                    "wins": rating.wins,
                    "losses": rating.losses,
                    "draws": rating.draws,
                    "total_battles": rating.total_battles,
                    "win_rate": round(win_rate * 100, 2),
                    "rank": rank,
                    "last_battle_at": rating.last_battle_at,
                }
            )

        return leaderboard

    def get_high_quality_samples(
        self, skip: int = 0, limit: int = 100, min_quality_score: float = 0.0
    ) -> List[HighQualitySample]:
        return (
            self.db.query(HighQualitySample)
            .filter(HighQualitySample.quality_score >= min_quality_score)
            .order_by(HighQualitySample.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def export_high_quality_samples(
        self, min_quality_score: float = 0.8, format: str = "jsonl"
    ) -> str:
        samples = (
            self.db.query(HighQualitySample)
            .filter(
                HighQualitySample.quality_score >= min_quality_score,
                HighQualitySample.added_to_dataset == False,
            )
            .all()
        )

        if format == "jsonl":
            lines = []
            for sample in samples:
                messages = [
                    {"role": "user", "content": sample.prompt},
                    {"role": "assistant", "content": sample.best_response},
                ]
                lines.append({"messages": messages})

            import json
            return "\n".join(json.dumps(line) for line in lines)
        else:
            raise ValueError(f"Unsupported format: {format}")

    def mark_samples_added_to_dataset(self, sample_ids: List[int]) -> int:
        count = 0
        for sample_id in sample_ids:
            sample = (
                self.db.query(HighQualitySample)
                .filter(HighQualitySample.id == sample_id)
                .first()
            )
            if sample:
                sample.added_to_dataset = True
                count += 1
        self.db.commit()
        return count

    def get_battle_stats(self) -> Dict[str, Any]:
        total_battles = self.db.query(ArenaBattle).count()
        completed_battles = (
            self.db.query(ArenaBattle).filter(ArenaBattle.status == "completed").count()
        )
        pending_battles = (
            self.db.query(ArenaBattle).filter(ArenaBattle.status == "generating").count()
        )
        voted_battles = (
            self.db.query(ArenaBattle).filter(ArenaBattle.winner.isnot(None)).count()
        )
        model_a_wins = (
            self.db.query(ArenaBattle).filter(ArenaBattle.winner == "model_a").count()
        )
        model_b_wins = (
            self.db.query(ArenaBattle).filter(ArenaBattle.winner == "model_b").count()
        )
        draws = (
            self.db.query(ArenaBattle).filter(ArenaBattle.winner == "draw").count()
        )

        return {
            "total_battles": total_battles,
            "completed_battles": completed_battles,
            "pending_battles": pending_battles,
            "total_votes": voted_battles,
            "model_a_wins": model_a_wins,
            "model_b_wins": model_b_wins,
            "draws": draws,
        }

    def get_random_pending_battle(self) -> Optional[ArenaBattle]:
        completed_battles = (
            self.db.query(ArenaBattle)
            .filter(
                ArenaBattle.status == "completed",
                ArenaBattle.winner.is_(None),
            )
            .all()
        )

        if not completed_battles:
            return None

        return random.choice(completed_battles)
