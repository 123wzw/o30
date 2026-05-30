from sqlalchemy.orm import Session
from typing import List, Optional
import json
from pathlib import Path

from backend.app.models.model_version import ModelVersion
from backend.app.schemas.model_version import ModelVersionCreate
from backend.app.core.config import settings


class ModelService:
    def __init__(self, db: Session):
        self.db = db

    def create_model_version(self, model_create: ModelVersionCreate) -> ModelVersion:
        params_json = json.dumps(model_create.parameters) if model_create.parameters else None
        db_model = ModelVersion(
            name=model_create.name,
            version=model_create.version,
            description=model_create.description,
            base_model=model_create.base_model,
            model_path=model_create.model_path,
            adapter_path=model_create.adapter_path,
            training_job_id=model_create.training_job_id,
            is_base_model=model_create.is_base_model,
            parameters=params_json,
        )
        self.db.add(db_model)
        self.db.commit()
        self.db.refresh(db_model)
        return db_model

    def get_model_version(self, model_id: int) -> Optional[ModelVersion]:
        return self.db.query(ModelVersion).filter(ModelVersion.id == model_id).first()

    def get_model_by_name_version(self, name: str, version: str) -> Optional[ModelVersion]:
        return self.db.query(ModelVersion).filter(
            ModelVersion.name == name,
            ModelVersion.version == version
        ).first()

    def get_active_model(self) -> Optional[ModelVersion]:
        return self.db.query(ModelVersion).filter(ModelVersion.is_active == True).first()

    def list_model_versions(self, skip: int = 0, limit: int = 100) -> List[ModelVersion]:
        return self.db.query(ModelVersion).order_by(ModelVersion.created_at.desc()).offset(skip).limit(limit).all()

    def set_active_model(self, model_id: int) -> Optional[ModelVersion]:
        self.db.query(ModelVersion).update({ModelVersion.is_active: False})
        db_model = self.get_model_version(model_id)
        if db_model:
            db_model.is_active = True
            self.db.commit()
            self.db.refresh(db_model)
        return db_model

    def delete_model_version(self, model_id: int) -> bool:
        db_model = self.get_model_version(model_id)
        if not db_model:
            return False
        if db_model.model_path and Path(db_model.model_path).exists():
            model_dir = Path(db_model.model_path)
            if model_dir.is_dir() and settings.MODELS_DIR in model_dir.parents:
                import shutil
                shutil.rmtree(model_dir, ignore_errors=True)
        self.db.delete(db_model)
        self.db.commit()
        return True

    def register_base_model(self, model_name_or_path: str, name: Optional[str] = None) -> ModelVersion:
        existing = self.db.query(ModelVersion).filter(
            ModelVersion.base_model == model_name_or_path,
            ModelVersion.is_base_model == True
        ).first()
        if existing:
            return existing

        model_create = ModelVersionCreate(
            name=name or model_name_or_path.split("/")[-1],
            version="base",
            description=f"Base model: {model_name_or_path}",
            base_model=model_name_or_path,
            model_path=model_name_or_path,
            is_base_model=True,
            parameters={"model_type": "base"},
        )
        return self.create_model_version(model_create)
