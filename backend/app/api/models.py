from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List
from backend.app.core.database import get_db
from backend.app.services.model_service import ModelService
from backend.app.schemas.model_version import ModelVersionResponse, ModelVersionCreate

router = APIRouter(prefix="/models", tags=["models"])


@router.get("", response_model=List[ModelVersionResponse])
def list_models(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    return service.list_model_versions(skip=skip, limit=limit)


@router.get("/{model_id}", response_model=ModelVersionResponse)
def get_model(
    model_id: int,
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    model = service.get_model_version(model_id)
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    return model


@router.post("", response_model=ModelVersionResponse)
def register_model(
    model_create: ModelVersionCreate,
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    try:
        model = service.create_model_version(model_create)
        return model
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/base/register", response_model=ModelVersionResponse)
def register_base_model(
    model_name_or_path: str,
    name: str = None,
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    try:
        model = service.register_base_model(model_name_or_path, name)
        return model
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/active/current", response_model=ModelVersionResponse)
def get_active_model(
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    model = service.get_active_model()
    if not model:
        raise HTTPException(status_code=404, detail="No active model found")
    return model


@router.post("/{model_id}/activate")
def activate_model(
    model_id: int,
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    model = service.set_active_model(model_id)
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    return {"message": f"Model {model.name}:{model.version} set as active", "model": model}


@router.delete("/{model_id}")
def delete_model(
    model_id: int,
    db: Session = Depends(get_db),
):
    service = ModelService(db)
    success = service.delete_model_version(model_id)
    if not success:
        raise HTTPException(status_code=404, detail="Model not found")
    return {"message": "Model deleted successfully"}
