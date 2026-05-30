from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, Dict, Any


class ModelVersionBase(BaseModel):
    name: str = Field(..., max_length=255)
    version: str = Field(..., max_length=100)
    description: Optional[str] = None
    base_model: str
    model_path: str
    adapter_path: Optional[str] = None
    is_base_model: bool = False
    parameters: Optional[Dict[str, Any]] = None


class ModelVersionCreate(ModelVersionBase):
    training_job_id: Optional[int] = None


class ModelVersionResponse(ModelVersionBase):
    id: int
    is_active: bool
    training_job_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True
