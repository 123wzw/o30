from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List
from backend.app.core.database import get_db
from backend.app.services.training_service import TrainingService
from backend.app.schemas.training_job import (
    TrainingJobCreate,
    TrainingJobResponse,
    TrainingJobUpdate,
)

router = APIRouter(prefix="/training", tags=["training"])


@router.post("/jobs", response_model=TrainingJobResponse)
def create_training_job(
    job_create: TrainingJobCreate,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    try:
        job = service.create_training_job(job_create)
        return job
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/jobs", response_model=List[TrainingJobResponse])
def list_training_jobs(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    return service.list_training_jobs(skip=skip, limit=limit)


@router.get("/jobs/{job_id}", response_model=TrainingJobResponse)
def get_training_job(
    job_id: int,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    job = service.get_training_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Training job not found")
    return job


@router.post("/jobs/{job_id}/start", response_model=TrainingJobResponse)
def start_training_job(
    job_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    try:
        job = service.start_training(job_id)
        return job
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/jobs/{job_id}/cancel")
def cancel_training_job(
    job_id: int,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    try:
        success = service.cancel_training(job_id)
        if not success:
            raise HTTPException(status_code=404, detail="Training job not found")
        return {"message": "Training job cancelled successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/jobs/{job_id}/logs")
def get_training_logs(
    job_id: int,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    job = service.get_training_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Training job not found")
    return {"logs": job.logs or "", "status": job.status}


@router.delete("/jobs/{job_id}")
def delete_training_job(
    job_id: int,
    db: Session = Depends(get_db),
):
    service = TrainingService(db)
    success = service.delete_training_job(job_id)
    if not success:
        raise HTTPException(status_code=404, detail="Training job not found")
    return {"message": "Training job deleted successfully"}
