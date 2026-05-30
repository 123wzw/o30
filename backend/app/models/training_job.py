from sqlalchemy import Column, Integer, String, DateTime, Text, Float, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class TrainingJob(Base):
    __tablename__ = "training_jobs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    dataset_id = Column(Integer, ForeignKey("datasets.id"), nullable=False)
    status = Column(String(50), default="pending")
    base_model = Column(String(500), nullable=False)
    lora_r = Column(Integer, default=8)
    lora_alpha = Column(Integer, default=32)
    lora_dropout = Column(Float, default=0.05)
    learning_rate = Column(Float, default=2e-4)
    num_epochs = Column(Integer, default=3)
    batch_size = Column(Integer, default=4)
    max_seq_len = Column(Integer, default=4096)
    adapter_path = Column(String(1000), nullable=True)
    merged_model_path = Column(String(1000), nullable=True)
    output_model_name = Column(String(255), nullable=True)
    logs = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    dataset = relationship("Dataset")
