from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Optional
import json

from backend.app.core.database import get_db
from backend.app.services.arena_service import ArenaService
from backend.app.schemas.arena import (
    ArenaBattleCreate,
    ArenaBattleResponse,
    BattleVote,
    LeaderboardResponse,
    EloRatingResponse,
    HighQualitySampleResponse,
    BattleResult,
    BattleStats,
)

router = APIRouter(prefix="/arena", tags=["arena"])


def _enrich_battle_response(battle, db) -> dict:
    from backend.app.models.model_version import ModelVersion

    model_a = db.query(ModelVersion).filter(ModelVersion.id == battle.model_a_id).first()
    model_b = db.query(ModelVersion).filter(ModelVersion.id == battle.model_b_id).first()

    return {
        "id": battle.id,
        "prompt": battle.prompt,
        "model_a_id": battle.model_a_id,
        "model_b_id": battle.model_b_id,
        "model_a_name": f"{model_a.name}:{model_a.version}" if model_a else None,
        "model_b_name": f"{model_b.name}:{model_b.version}" if model_b else None,
        "response_a": battle.response_a,
        "response_b": battle.response_b,
        "winner": battle.winner,
        "status": battle.status,
        "created_at": battle.created_at,
        "completed_at": battle.completed_at,
    }


@router.post("/battles", response_model=ArenaBattleResponse)
def create_battle(
    battle_create: ArenaBattleCreate,
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    try:
        battle = service.create_battle(battle_create)
        return _enrich_battle_response(battle, db)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/battles", response_model=List[ArenaBattleResponse])
def list_battles(
    skip: int = 0,
    limit: int = 100,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    battles = service.list_battles(skip, limit, status)
    return [_enrich_battle_response(b, db) for b in battles]


@router.get("/battles/{battle_id}", response_model=ArenaBattleResponse)
def get_battle(
    battle_id: int,
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    battle = service.get_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="Battle not found")
    return _enrich_battle_response(battle, db)


@router.get("/battles/pending/random", response_model=Optional[ArenaBattleResponse])
def get_random_pending_battle(
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    battle = service.get_random_pending_battle()
    if not battle:
        return None
    return _enrich_battle_response(battle, db)


@router.post("/battles/vote", response_model=BattleResult)
def vote_battle(
    vote: BattleVote,
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    try:
        result = service.vote_battle(vote)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/leaderboard", response_model=LeaderboardResponse)
def get_leaderboard(
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    rankings = service.get_leaderboard()
    total_battles = service.get_battle_stats()["total_battles"]
    return {
        "rankings": rankings,
        "total_battles": total_battles,
        "total_models": len(rankings),
    }


@router.get("/samples/high-quality", response_model=List[HighQualitySampleResponse])
def get_high_quality_samples(
    skip: int = 0,
    limit: int = 100,
    min_quality_score: float = Query(0.0, ge=0.0, le=1.0),
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    samples = service.get_high_quality_samples(skip, limit, min_quality_score)

    from backend.app.models.model_version import ModelVersion

    result = []
    for sample in samples:
        model = (
            db.query(ModelVersion)
            .filter(ModelVersion.id == sample.winner_model_id)
            .first()
        )
        result.append(
            {
                "id": sample.id,
                "prompt": sample.prompt,
                "best_response": sample.best_response,
                "winner_model_id": sample.winner_model_id,
                "winner_model_name": f"{model.name}:{model.version}" if model else None,
                "quality_score": sample.quality_score,
                "added_to_dataset": sample.added_to_dataset,
                "created_at": sample.created_at,
            }
        )
    return result


@router.get("/samples/export")
def export_high_quality_samples(
    min_quality_score: float = Query(0.8, ge=0.0, le=1.0),
    format: str = Query("jsonl", pattern="^(jsonl)$"),
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    try:
        content = service.export_high_quality_samples(min_quality_score, format)
        return StreamingResponse(
            iter([content]),
            media_type="application/jsonl",
            headers={
                "Content-Disposition": f"attachment; filename=high_quality_samples.{format}"
            },
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/samples/mark-added")
def mark_samples_added(
    sample_ids: List[int],
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    count = service.mark_samples_added_to_dataset(sample_ids)
    return {"marked_count": count, "sample_ids": sample_ids}


@router.get("/stats", response_model=BattleStats)
def get_battle_stats(
    db: Session = Depends(get_db),
):
    service = ArenaService(db)
    return service.get_battle_stats()
