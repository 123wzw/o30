from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List, Dict, Any


class ArenaBattleCreate(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=8192)
    model_a_id: int
    model_b_id: int


class ArenaBattleResponse(BaseModel):
    id: int
    prompt: str
    model_a_id: int
    model_b_id: int
    model_a_name: Optional[str] = None
    model_b_name: Optional[str] = None
    response_a: Optional[str] = None
    response_b: Optional[str] = None
    winner: Optional[str] = None
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class BattleVote(BaseModel):
    battle_id: int
    winner: str = Field(..., pattern="^(model_a|model_b|draw)$")


class EloRatingResponse(BaseModel):
    id: int
    model_version_id: int
    model_name: str
    elo_rating: float
    wins: int
    losses: int
    draws: int
    total_battles: int
    win_rate: float
    rank: int
    last_battle_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class LeaderboardResponse(BaseModel):
    rankings: List[EloRatingResponse]
    total_battles: int
    total_models: int


class HighQualitySampleResponse(BaseModel):
    id: int
    prompt: str
    best_response: str
    winner_model_id: int
    winner_model_name: Optional[str] = None
    quality_score: float
    added_to_dataset: bool
    created_at: datetime

    class Config:
        from_attributes = True


class GenerateDatasetRequest(BaseModel):
    min_quality_score: float = Field(default=0.8, ge=0.0, le=1.0)
    min_votes: int = Field(default=1, ge=1)
    output_format: str = Field(default="jsonl", pattern="^(jsonl|csv)$")


class BattleResult(BaseModel):
    battle_id: int
    model_a_id: int
    model_b_id: int
    winner: str
    elo_change_a: float
    elo_change_b: float
    new_elo_a: float
    new_elo_b: float


class BattleStats(BaseModel):
    total_battles: int
    completed_battles: int
    pending_battles: int
    total_votes: int
    model_a_wins: int
    model_b_wins: int
    draws: int
