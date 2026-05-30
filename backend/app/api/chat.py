from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import Dict, Any
from pydantic import BaseModel, Field
from backend.app.core.database import get_db
from backend.app.inference.chat_service import ChatService
from backend.app.inference.vllm_engine import vllm_engine
from backend.app.schemas.chat import ChatCompletionRequest, ChatCompletionResponse

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("/completions", response_model=ChatCompletionResponse)
async def create_chat_completion(
    request: ChatCompletionRequest,
    db: Session = Depends(get_db),
):
    service = ChatService(db)
    try:
        if request.stream:
            return StreamingResponse(
                service.create_chat_completion_stream(request),
                media_type="text/event-stream",
            )
        return await service.create_chat_completion(request)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/completions/stream")
async def create_chat_completion_stream(
    request: ChatCompletionRequest,
    db: Session = Depends(get_db),
):
    service = ChatService(db)
    try:
        request.stream = True
        return StreamingResponse(
            service.create_chat_completion_stream(request),
            media_type="text/event-stream",
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/models/info")
def get_model_info(
    db: Session = Depends(get_db),
):
    service = ChatService(db)
    return service.get_model_info()


@router.post("/models/{model_id}/switch")
def switch_model(
    model_id: int,
    db: Session = Depends(get_db),
):
    service = ChatService(db)
    try:
        result = service.switch_model(model_id)
        if not result["success"]:
            raise HTTPException(status_code=500, detail=result["message"])
        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


class EngineConfigUpdate(BaseModel):
    max_num_seqs: int | None = Field(None, ge=1, le=1024)
    max_num_batched_tokens: int | None = Field(None, ge=256, le=65536)
    gpu_memory_utilization: float | None = Field(None, ge=0.1, le=0.99)
    enable_prefix_caching: bool | None = None
    block_size: int | None = Field(None, ge=8, le=64)
    swap_space: int | None = Field(None, ge=0, le=32)
    enforce_eager: bool | None = None


@router.get("/engine/stats")
def get_engine_stats():
    return vllm_engine.get_engine_stats()


@router.post("/engine/config")
def update_engine_config(config: EngineConfigUpdate):
    updates = {k: v for k, v in config.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No config fields provided")
    vllm_engine.update_engine_config(**updates)
    return {
        "message": "Engine config updated. Changes will take effect on next model load.",
        "updated_fields": list(updates.keys()),
        "current_config": {
            "max_num_seqs": vllm_engine.engine_config.max_num_seqs,
            "max_num_batched_tokens": vllm_engine.engine_config.max_num_batched_tokens,
            "gpu_memory_utilization": vllm_engine.engine_config.gpu_memory_utilization,
            "enable_prefix_caching": vllm_engine.engine_config.enable_prefix_caching,
            "block_size": vllm_engine.engine_config.block_size,
            "swap_space": vllm_engine.engine_config.swap_space,
            "enforce_eager": vllm_engine.engine_config.enforce_eager,
        },
    }
