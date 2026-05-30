from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    version = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    base_model = Column(String(500), nullable=False)
    model_path = Column(String(1000), nullable=False)
    adapter_path = Column(String(1000), nullable=True)
    training_job_id = Column(Integer, ForeignKey("training_jobs.id"), nullable=True)
    is_active = Column(Boolean, default=False)
    is_base_model = Column(Boolean, default=False)
    parameters = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    training_job = relationship("TrainingJob")
