from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional


class TrainingConfig(BaseModel):
    lora_r: int = Field(default=8, ge=1, le=256)
    lora_alpha: int = Field(default=32, ge=1, le=512)
    lora_dropout: float = Field(default=0.05, ge=0.0, le=0.5)
    learning_rate: float = Field(default=2e-4, ge=1e-6, le=1e-2)
    num_epochs: int = Field(default=3, ge=1, le=100)
    batch_size: int = Field(default=4, ge=1, le=128)
    max_seq_len: int = Field(default=4096, ge=128, le=32768)
    use_deepspeed: bool = Field(default=False, description="Enable DeepSpeed ZeRO-3 for memory optimization")
    use_gradient_checkpointing: bool = Field(default=True, description="Enable gradient checkpointing to reduce VRAM")
    gradient_accumulation_steps: int = Field(default=4, ge=1, le=128, description="Gradient accumulation steps before weight update")
    output_model_name: Optional[str] = None


class TrainingJobBase(BaseModel):
    name: str = Field(..., max_length=255)
    dataset_id: int
    base_model: str
    config: TrainingConfig


class TrainingJobCreate(TrainingJobBase):
    pass


class TrainingJobUpdate(BaseModel):
    status: Optional[str] = None
    logs: Optional[str] = None
    error_message: Optional[str] = None
    adapter_path: Optional[str] = None
    merged_model_path: Optional[str] = None


class TrainingJobResponse(BaseModel):
    id: int
    name: str
    dataset_id: int
    status: str
    base_model: str
    lora_r: int
    lora_alpha: int
    lora_dropout: float
    learning_rate: float
    num_epochs: int
    batch_size: int
    max_seq_len: int
    adapter_path: Optional[str]
    merged_model_path: Optional[str]
    output_model_name: Optional[str]
    logs: Optional[str]
    error_message: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True
