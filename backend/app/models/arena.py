from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean, ForeignKey, Float, JSON
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class ArenaBattle(Base):
    __tablename__ = "arena_battles"

    id = Column(Integer, primary_key=True, index=True)
    prompt = Column(Text, nullable=False)
    model_a_id = Column(Integer, ForeignKey("model_versions.id"), nullable=False)
    model_b_id = Column(Integer, ForeignKey("model_versions.id"), nullable=False)
    response_a = Column(Text, nullable=True)
    response_b = Column(Text, nullable=True)
    winner = Column(String(50), nullable=True)
    status = Column(String(50), default="pending")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    model_a = relationship("ModelVersion", foreign_keys=[model_a_id])
    model_b = relationship("ModelVersion", foreign_keys=[model_b_id])


class ModelEloRating(Base):
    __tablename__ = "model_elo_ratings"

    id = Column(Integer, primary_key=True, index=True)
    model_version_id = Column(Integer, ForeignKey("model_versions.id"), nullable=False, unique=True)
    elo_rating = Column(Float, default=1000.0)
    wins = Column(Integer, default=0)
    losses = Column(Integer, default=0)
    draws = Column(Integer, default=0)
    total_battles = Column(Integer, default=0)
    last_battle_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    model_version = relationship("ModelVersion")


class HighQualitySample(Base):
    __tablename__ = "high_quality_samples"

    id = Column(Integer, primary_key=True, index=True)
    prompt = Column(Text, nullable=False)
    best_response = Column(Text, nullable=False)
    winner_model_id = Column(Integer, ForeignKey("model_versions.id"), nullable=False)
    battle_id = Column(Integer, ForeignKey("arena_battles.id"), nullable=False)
    quality_score = Column(Float, default=1.0)
    added_to_dataset = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    winner_model = relationship("ModelVersion")
    battle = relationship("ArenaBattle")
