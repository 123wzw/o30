from sqlalchemy.orm import Session
from typing import List, Optional
import subprocess
import sys
import os
from pathlib import Path
from datetime import datetime
import threading
import uuid
import json

from backend.app.models.training_job import TrainingJob
from backend.app.schemas.training_job import TrainingJobCreate, TrainingJobUpdate
from backend.app.core.config import settings
from backend.app.training.lora_trainer import LoRATrainer
from backend.app.training.merge_adapter import AdapterMerger
from backend.app.services.model_service import ModelService
from backend.app.schemas.model_version import ModelVersionCreate


class TrainingService:
    def __init__(self, db: Session):
        self.db = db
        self._active_processes: dict[int, subprocess.Popen] = {}
        self._threads: dict[int, threading.Thread] = {}

    def _generate_version(self) -> str:
        return datetime.now().strftime("%Y%m%d_%H%M%S")

    def _update_job(self, job_id: int, **kwargs):
        job = self.db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
        if job:
            for key, value in kwargs.items():
                setattr(job, key, value)
            self.db.commit()
            self.db.refresh(job)
        return job

    def _append_log(self, job_id: int, log_line: str):
        job = self.db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
        if job:
            current_logs = job.logs or ""
            job.logs = current_logs + log_line
            self.db.commit()

    def create_training_job(self, job_create: TrainingJobCreate) -> TrainingJob:
        db_job = TrainingJob(
            name=job_create.name,
            dataset_id=job_create.dataset_id,
            base_model=job_create.base_model,
            lora_r=job_create.config.lora_r,
            lora_alpha=job_create.config.lora_alpha,
            lora_dropout=job_create.config.lora_dropout,
            learning_rate=job_create.config.learning_rate,
            num_epochs=job_create.config.num_epochs,
            batch_size=job_create.config.batch_size,
            max_seq_len=job_create.config.max_seq_len,
            output_model_name=job_create.config.output_model_name or f"{job_create.name}_{self._generate_version()}",
            status="pending",
        )
        self.db.add(db_job)
        self.db.commit()
        self.db.refresh(db_job)
        return db_job

    def get_training_job(self, job_id: int) -> Optional[TrainingJob]:
        return self.db.query(TrainingJob).filter(TrainingJob.id == job_id).first()

    def list_training_jobs(self, skip: int = 0, limit: int = 100) -> List[TrainingJob]:
        return (
            self.db.query(TrainingJob)
            .order_by(TrainingJob.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def _run_training(self, job_id: int):
        job = self.get_training_job(job_id)
        if not job:
            return

        try:
            self._update_job(job_id, status="running", started_at=datetime.now())
            self._append_log(job_id, f"Starting training job: {job.name}\n")
            self._append_log(job_id, f"Dataset ID: {job.dataset_id}\n")

            from backend.app.models.dataset import Dataset

            dataset = self.db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
            if not dataset:
                raise ValueError(f"Dataset {job.dataset_id} not found")

            dataset_path = dataset.file_path
            output_dir = settings.ADAPTERS_DIR / f"job_{job_id}"

            config = {
                "lora_r": job.lora_r,
                "lora_alpha": job.lora_alpha,
                "lora_dropout": job.lora_dropout,
                "learning_rate": job.learning_rate,
                "num_epochs": job.num_epochs,
                "batch_size": job.batch_size,
                "max_seq_len": job.max_seq_len,
                "use_deepspeed": settings.USE_DEEPSPEED,
                "use_gradient_checkpointing": settings.USE_GRADIENT_CHECKPOINTING,
                "gradient_accumulation_steps": settings.GRADIENT_ACCUMULATION_STEPS,
            }

            def log_callback(msg: str):
                self._append_log(job_id, msg)

            trainer = LoRATrainer(
                base_model_name_or_path=job.base_model,
                output_dir=str(output_dir),
                dataset_path=dataset_path,
                config=config,
                log_callback=log_callback,
            )

            adapter_path = trainer.train()
            self._update_job(job_id, adapter_path=adapter_path)
            self._append_log(job_id, f"Adapter saved to: {adapter_path}\n")

            self._append_log(job_id, "Merging adapter with base model...\n")
            model_name = job.output_model_name or f"model_{job_id}"
            merged_output_path = settings.MODELS_DIR / model_name

            merger = AdapterMerger(
                base_model_name_or_path=job.base_model,
                adapter_path=adapter_path,
                output_path=str(merged_output_path),
                log_callback=log_callback,
            )
            merged_model_path = merger.merge_and_save()
            self._update_job(job_id, merged_model_path=merged_model_path)

            model_service = ModelService(self.db)
            version = self._generate_version()
            model_version = model_service.create_model_version(
                ModelVersionCreate(
                    name=model_name,
                    version=version,
                    description=f"Fine-tuned model from training job {job_id}",
                    base_model=job.base_model,
                    model_path=merged_model_path,
                    adapter_path=adapter_path,
                    training_job_id=job_id,
                    is_base_model=False,
                    parameters=config,
                )
            )
            self._append_log(job_id, f"Model version registered: {model_name} v{version}\n")

            self._update_job(
                job_id,
                status="completed",
                completed_at=datetime.now(),
            )
            self._append_log(job_id, "Training completed successfully!\n")

        except Exception as e:
            error_msg = f"Training failed: {str(e)}"
            self._append_log(job_id, f"\nERROR: {error_msg}\n")
            import traceback
            self._append_log(job_id, traceback.format_exc())
            self._update_job(job_id, status="failed", error_message=error_msg, completed_at=datetime.now())

    def start_training(self, job_id: int) -> TrainingJob:
        job = self.get_training_job(job_id)
        if not job:
            raise ValueError(f"Training job {job_id} not found")

        if job.status in ["running", "pending"]:
            if job_id in self._active_processes and self._active_processes[job_id].poll() is None:
                raise ValueError(f"Training job {job_id} is already running")

        thread = threading.Thread(target=self._run_training, args=(job_id,), daemon=True)
        self._threads[job_id] = thread
        thread.start()

        return job

    def cancel_training(self, job_id: int) -> bool:
        if job_id in self._active_processes:
            process = self._active_processes[job_id]
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=10)
            del self._active_processes[job_id]

        if job_id in self._threads:
            del self._threads[job_id]

        self._update_job(job_id, status="cancelled", completed_at=datetime.now())
        return True

    def delete_training_job(self, job_id: int) -> bool:
        job = self.get_training_job(job_id)
        if not job:
            return False

        if job_id in self._active_processes:
            self.cancel_training(job_id)

        if job.adapter_path:
            adapter_dir = Path(job.adapter_path).parent
            if adapter_dir.exists() and settings.ADAPTERS_DIR in adapter_dir.parents:
                import shutil
                shutil.rmtree(adapter_dir, ignore_errors=True)

        self.db.delete(job)
        self.db.commit()
        return True
