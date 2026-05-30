from typing import List, Dict, Any, Optional, AsyncIterator
import logging
from sqlalchemy.orm import Session

from backend.app.schemas.chat import (
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatCompletionChoice,
    ChatMessage,
)
from backend.app.inference.vllm_engine import vllm_engine
from backend.app.services.model_service import ModelService
from backend.app.core.config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ChatService:
    def __init__(self, db: Session):
        self.db = db
        self.model_service = ModelService(db)

    def _get_model_path(self, model_identifier: str) -> tuple[str, str]:
        if ":" in model_identifier:
            name, version = model_identifier.rsplit(":", 1)
            model_version = self.model_service.get_model_by_name_version(name, version)
        else:
            model_version = self.model_service.get_model_by_name_version(
                model_identifier, "base"
            )

        if not model_version:
            model_version = self.model_service.get_active_model()

        if not model_version:
            logger.info(f"No model found in DB, using base model: {settings.BASE_MODEL_NAME_OR_PATH}")
            self.model_service.register_base_model(settings.BASE_MODEL_NAME_OR_PATH)
            return settings.BASE_MODEL_NAME_OR_PATH, settings.BASE_MODEL_NAME_OR_PATH.split("/")[-1]

        return model_version.model_path, f"{model_version.name}:{model_version.version}"

    def _ensure_model_loaded(self, model_path: str, model_name: str) -> None:
        if not vllm_engine.is_ready or vllm_engine.current_model != model_name:
            logger.info(f"Loading model: {model_name} from {model_path}")
            vllm_engine.update_engine_config(
                max_num_seqs=settings.VLLM_MAX_NUM_SEQS,
                max_num_batched_tokens=settings.VLLM_MAX_NUM_BATCHED_TOKENS,
                gpu_memory_utilization=settings.VLLM_GPU_MEMORY_UTILIZATION,
                enable_prefix_caching=settings.VLLM_ENABLE_PREFIX_CACHING,
                block_size=settings.VLLM_BLOCK_SIZE,
                swap_space=settings.VLLM_SWAP_SPACE,
                enforce_eager=settings.VLLM_ENFORCE_EAGER,
            )
            success = vllm_engine.load_model(
                model_path=model_path,
                model_name=model_name,
                max_model_len=settings.MAX_SEQ_LEN,
                gpu_memory_utilization=settings.VLLM_GPU_MEMORY_UTILIZATION,
            )
            if not success:
                raise RuntimeError(f"Failed to load model: {model_name}")

    async def create_chat_completion(
        self, request: ChatCompletionRequest
    ) -> ChatCompletionResponse:
        model_path, model_display_name = self._get_model_path(request.model)
        self._ensure_model_loaded(model_path, model_display_name)

        messages = [{"role": m.role, "content": m.content} for m in request.messages]

        if request.stream:
            raise ValueError("Use create_chat_completion_stream for streaming responses")

        result = vllm_engine.chat_completion(
            messages=messages,
            model=model_display_name,
            temperature=request.temperature,
            top_p=request.top_p,
            max_tokens=request.max_tokens,
            stop=request.stop,
            frequency_penalty=request.frequency_penalty,
            presence_penalty=request.presence_penalty,
        )

        choices = [
            ChatCompletionChoice(
                index=choice["index"],
                message=ChatMessage(
                    role=choice["message"]["role"],
                    content=choice["message"]["content"],
                ),
                finish_reason=choice["finish_reason"],
            )
            for choice in result["choices"]
        ]

        return ChatCompletionResponse(
            id=result["id"],
            object=result["object"],
            created=result["created"],
            model=model_display_name,
            choices=choices,
            usage=result["usage"],
        )

    async def create_chat_completion_stream(
        self, request: ChatCompletionRequest
    ) -> AsyncIterator[str]:
        model_path, model_display_name = self._get_model_path(request.model)
        self._ensure_model_loaded(model_path, model_display_name)

        messages = [{"role": m.role, "content": m.content} for m in request.messages]

        async for chunk in vllm_engine.chat_completion_stream(
            messages=messages,
            model=model_display_name,
            temperature=request.temperature,
            top_p=request.top_p,
            max_tokens=request.max_tokens,
            stop=request.stop,
        ):
            yield chunk

    def get_model_info(self) -> Dict[str, Any]:
        return vllm_engine.get_engine_stats()

    def switch_model(self, model_id: int) -> Dict[str, Any]:
        model_version = self.model_service.get_model_version(model_id)
        if not model_version:
            raise ValueError(f"Model version {model_id} not found")

        vllm_engine.unload_model()

        model_display_name = f"{model_version.name}:{model_version.version}"

        vllm_engine.update_engine_config(
            max_num_seqs=settings.VLLM_MAX_NUM_SEQS,
            max_num_batched_tokens=settings.VLLM_MAX_NUM_BATCHED_TOKENS,
            gpu_memory_utilization=settings.VLLM_GPU_MEMORY_UTILIZATION,
            enable_prefix_caching=settings.VLLM_ENABLE_PREFIX_CACHING,
            block_size=settings.VLLM_BLOCK_SIZE,
            swap_space=settings.VLLM_SWAP_SPACE,
            enforce_eager=settings.VLLM_ENFORCE_EAGER,
        )
        success = vllm_engine.load_model(
            model_path=model_version.model_path,
            model_name=model_display_name,
            max_model_len=settings.MAX_SEQ_LEN,
            gpu_memory_utilization=settings.VLLM_GPU_MEMORY_UTILIZATION,
        )

        if success:
            self.model_service.set_active_model(model_id)
            return {
                "success": True,
                "model": model_display_name,
                "message": f"Successfully loaded model: {model_display_name}",
            }
        else:
            return {
                "success": False,
                "model": model_display_name,
                "message": f"Failed to load model: {model_display_name}",
            }
