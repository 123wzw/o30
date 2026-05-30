from sqlalchemy.orm import Session
from typing import List, Optional
import json
from pathlib import Path
from fastapi import UploadFile, HTTPException
import shutil
import uuid

from backend.app.models.dataset import Dataset
from backend.app.schemas.dataset import DatasetCreate, DatasetUpdate
from backend.app.core.config import settings


class DatasetService:
    def __init__(self, db: Session):
        self.db = db

    def _count_jsonl_samples(self, file_path: str) -> int:
        count = 0
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line:
                        json.loads(line)
                        count += 1
        except Exception:
            pass
        return count

    def _validate_jsonl(self, file_path: str) -> bool:
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                for line_num, line in enumerate(f, 1):
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        data = json.loads(line)
                        if not isinstance(data, dict):
                            raise HTTPException(
                                status_code=400,
                                detail=f"Line {line_num}: JSON object required"
                            )
                        if "messages" not in data and "instruction" not in data:
                            raise HTTPException(
                                status_code=400,
                                detail=f"Line {line_num}: Missing 'messages' or 'instruction' field"
                            )
                    except json.JSONDecodeError as e:
                        raise HTTPException(
                            status_code=400,
                            detail=f"Line {line_num}: Invalid JSON - {str(e)}"
                        )
            return True
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSONL file: {str(e)}")

    async def upload_dataset(
        self,
        file: UploadFile,
        name: str,
        description: Optional[str] = None,
    ) -> Dataset:
        if not file.filename or not file.filename.endswith(".jsonl"):
            raise HTTPException(
                status_code=400,
                detail="Only JSONL files are allowed"
            )

        unique_id = str(uuid.uuid4())[:8]
        safe_filename = f"{unique_id}_{file.filename}"
        file_path = settings.DATASETS_DIR / safe_filename

        try:
            with open(file_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Failed to save file: {str(e)}"
            )

        self._validate_jsonl(str(file_path))
        sample_count = self._count_jsonl_samples(str(file_path))

        dataset_create = DatasetCreate(
            name=name,
            filename=safe_filename,
            file_path=str(file_path),
            description=description,
            sample_count=sample_count,
            format="jsonl",
        )

        db_dataset = Dataset(**dataset_create.model_dump())
        self.db.add(db_dataset)
        self.db.commit()
        self.db.refresh(db_dataset)
        return db_dataset

    def get_dataset(self, dataset_id: int) -> Optional[Dataset]:
        return self.db.query(Dataset).filter(Dataset.id == dataset_id).first()

    def list_datasets(self, skip: int = 0, limit: int = 100) -> List[Dataset]:
        return self.db.query(Dataset).order_by(Dataset.created_at.desc()).offset(skip).limit(limit).all()

    def update_dataset(self, dataset_id: int, dataset_update: DatasetUpdate) -> Optional[Dataset]:
        db_dataset = self.get_dataset(dataset_id)
        if not db_dataset:
            return None
        for key, value in dataset_update.model_dump(exclude_unset=True).items():
            setattr(db_dataset, key, value)
        self.db.commit()
        self.db.refresh(db_dataset)
        return db_dataset

    def delete_dataset(self, dataset_id: int) -> bool:
        db_dataset = self.get_dataset(dataset_id)
        if not db_dataset:
            return False
        file_path = Path(db_dataset.file_path)
        if file_path.exists():
            file_path.unlink()
        self.db.delete(db_dataset)
        self.db.commit()
        return True
