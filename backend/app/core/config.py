from pydantic import BaseModel, Field
from typing import Optional
from pathlib import Path
import os

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent


class Settings(BaseModel):
    API_V1_PREFIX: str = "/api/v1"
    PROJECT_NAME: str = "Local LLM Service Platform"

    DATABASE_URL: str = Field(
        default=f"sqlite:///{BASE_DIR / 'data' / 'app.db'}",
        description="Database connection URL"
    )

    DATASETS_DIR: Path = BASE_DIR / "data" / "datasets"
    MODELS_DIR: Path = BASE_DIR / "data" / "models"
    ADAPTERS_DIR: Path = BASE_DIR / "data" / "adapters"

    BASE_MODEL_NAME_OR_PATH: str = Field(
        default="Qwen/Qwen1.5-7B-Chat",
        description="Base model for fine-tuning and inference"
    )

    VLLM_HOST: str = "0.0.0.0"
    VLLM_PORT: int = 8001
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000

    MAX_SEQ_LEN: int = 4096
    BATCH_SIZE: int = 4
    LORA_R: int = 8
    LORA_ALPHA: int = 32
    LORA_DROPOUT: float = 0.05
    LEARNING_RATE: float = 2e-4
    NUM_EPOCHS: int = 3

    USE_DEEPSPEED: bool = Field(
        default=False,
        description="Enable DeepSpeed ZeRO-3 for memory optimization during training"
    )
    USE_GRADIENT_CHECKPOINTING: bool = Field(
        default=True,
        description="Enable gradient checkpointing to reduce VRAM usage during training"
    )
    GRADIENT_ACCUMULATION_STEPS: int = Field(
        default=4,
        description="Number of gradient accumulation steps before weight update"
    )

    VLLM_MAX_NUM_SEQS: int = Field(
        default=256,
        description="Maximum number of sequences per iteration in vLLM. "
                    "Controls batch size for concurrent request handling. "
                    "Lower values reduce memory but limit concurrency."
    )
    VLLM_MAX_NUM_BATCHED_TOKENS: int = Field(
        default=8192,
        description="Maximum number of batched tokens per iteration in vLLM. "
                    "Directly impacts throughput vs memory tradeoff."
    )
    VLLM_GPU_MEMORY_UTILIZATION: float = Field(
        default=0.9,
        ge=0.1,
        le=0.99,
        description="Fraction of GPU memory to use for vLLM (0.1-0.99). "
                    "Lower values leave room for other processes."
    )
    VLLM_ENABLE_PREFIX_CACHING: bool = Field(
        default=True,
        description="Enable automatic prefix caching in vLLM. "
                    "Caches KV cache for shared prompt prefixes across requests."
    )
    VLLM_BLOCK_SIZE: int = Field(
        default=16,
        description="Block size for PagedAttention KV cache management. "
                    "Smaller blocks reduce waste but increase bookkeeping overhead."
    )
    VLLM_SWAP_SPACE: int = Field(
        default=4,
        description="CPU swap space size (GB) for vLLM PagedAttention. "
                    "Allows overflow KV cache pages to swap to CPU memory."
    )
    VLLM_ENFORCE_EAGER: bool = Field(
        default=False,
        description="Disable CUDA graph optimization in vLLM. "
                    "Set to True for debugging or if CUDA graph causes issues."
    )

    CORS_ORIGINS: list = ["*"]

    class Config:
        env_file = ".env"


settings = Settings()

for directory in [settings.DATASETS_DIR, settings.MODELS_DIR, settings.ADAPTERS_DIR]:
    directory.mkdir(parents=True, exist_ok=True)
