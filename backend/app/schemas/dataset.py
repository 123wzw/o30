from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional


class DatasetBase(BaseModel):
    name: str = Field(..., max_length=255)
    description: Optional[str] = None


class DatasetCreate(DatasetBase):
    filename: str
    file_path: str
    sample_count: int = 0
    format: str = "jsonl"


class DatasetUpdate(DatasetBase):
    pass


class DatasetResponse(DatasetBase):
    id: int
    filename: str
    sample_count: int
    format: str
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True
