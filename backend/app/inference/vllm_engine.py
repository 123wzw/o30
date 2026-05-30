import os
import time
import uuid
import json
from pathlib import Path
from typing import List, Dict, Any, Optional, AsyncIterator
import logging
from dataclasses import dataclass, field
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class InferenceStats:
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    generation_time: float
    tokens_per_second: float


@dataclass
class EngineConfig:
    max_model_len: int = 4096
    max_num_seqs: int = 256
    max_num_batched_tokens: int = 8192
    gpu_memory_utilization: float = 0.9
    tensor_parallel_size: int = 1
    dtype: str = "auto"
    enable_prefix_caching: bool = True
    block_size: int = 16
    swap_space: int = 4
    enforce_eager: bool = False


class VLLMEngine:
    _instance = None
    _current_model_path: Optional[str] = None
    _llm = None
    _tokenizer = None
    _model_name: str = ""
    _engine_config: EngineConfig = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        self._is_ready = False
        if self._engine_config is None:
            self._engine_config = EngineConfig()

    @property
    def is_ready(self) -> bool:
        return self._is_ready

    @property
    def current_model(self) -> str:
        return self._model_name

    @property
    def engine_config(self) -> EngineConfig:
        return self._engine_config

    def update_engine_config(self, **kwargs):
        for key, value in kwargs.items():
            if hasattr(self._engine_config, key):
                setattr(self._engine_config, key, value)
                logger.info(f"Engine config updated: {key} = {value}")

    def load_model(
        self,
        model_path: str,
        model_name: Optional[str] = None,
        max_model_len: int = 4096,
        tensor_parallel_size: int = 1,
        gpu_memory_utilization: float = 0.9,
        dtype: str = "auto",
    ) -> bool:
        self._engine_config.max_model_len = max_model_len
        self._engine_config.tensor_parallel_size = tensor_parallel_size
        self._engine_config.gpu_memory_utilization = gpu_memory_utilization
        self._engine_config.dtype = dtype

        try:
            from vllm import LLM, SamplingParams

            if self._current_model_path == model_path and self._is_ready:
                logger.info(f"Model {model_name or model_path} already loaded")
                return True

            logger.info(f"Loading model from: {model_path}")
            logger.info(f"Engine config: max_num_seqs={self._engine_config.max_num_seqs}, "
                        f"max_num_batched_tokens={self._engine_config.max_num_batched_tokens}, "
                        f"max_model_len={self._engine_config.max_model_len}, "
                        f"gpu_memory_utilization={self._engine_config.gpu_memory_utilization}, "
                        f"enable_prefix_caching={self._engine_config.enable_prefix_caching}")

            self._llm = LLM(
                model=model_path,
                max_model_len=self._engine_config.max_model_len,
                tensor_parallel_size=self._engine_config.tensor_parallel_size,
                gpu_memory_utilization=self._engine_config.gpu_memory_utilization,
                dtype=self._engine_config.dtype,
                trust_remote_code=True,
                disable_log_stats=False,
                max_num_seqs=self._engine_config.max_num_seqs,
                max_num_batched_tokens=self._engine_config.max_num_batched_tokens,
                enable_prefix_caching=self._engine_config.enable_prefix_caching,
                block_size=self._engine_config.block_size,
                swap_space=self._engine_config.swap_space,
                enforce_eager=self._engine_config.enforce_eager,
            )
            self._tokenizer = self._llm.get_tokenizer()
            self._current_model_path = model_path
            self._model_name = model_name or Path(model_path).name
            self._is_ready = True

            logger.info(f"Model loaded successfully: {self._model_name}")
            self._log_gpu_stats()
            return True

        except ImportError as e:
            logger.error(f"vLLM not installed: {e}")
            logger.info("Falling back to Transformers for inference...")
            return self._load_model_transformers(model_path, model_name)
        except Exception as e:
            logger.error(f"Failed to load model with vLLM: {e}")
            return False

    def _log_gpu_stats(self):
        try:
            import torch
            if torch.cuda.is_available():
                for i in range(torch.cuda.device_count()):
                    allocated = torch.cuda.memory_allocated(i) / 1024**3
                    reserved = torch.cuda.memory_reserved(i) / 1024**3
                    total = torch.cuda.get_device_properties(i).total_mem / 1024**3
                    logger.info(
                        f"GPU {i}: allocated={allocated:.2f}GB, "
                        f"reserved={reserved:.2f}GB, total={total:.2f}GB"
                    )
        except Exception:
            pass

    def _load_model_transformers(
        self,
        model_path: str,
        model_name: Optional[str] = None,
    ) -> bool:
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer

            logger.info(f"Loading model with Transformers: {model_path}")

            self._tokenizer = AutoTokenizer.from_pretrained(
                model_path,
                trust_remote_code=True,
            )
            self._tokenizer.pad_token = self._tokenizer.eos_token

            self._llm = AutoModelForCausalLM.from_pretrained(
                model_path,
                torch_dtype=torch.float16,
                device_map="auto",
                trust_remote_code=True,
            )

            self._current_model_path = model_path
            self._model_name = model_name or Path(model_path).name
            self._is_ready = True

            logger.info(f"Model loaded successfully with Transformers: {self._model_name}")
            return True

        except Exception as e:
            logger.error(f"Failed to load model with Transformers: {e}")
            return False

    def _format_chat_messages(self, messages: List[Dict[str, str]]) -> str:
        if self._tokenizer and hasattr(self._tokenizer, "apply_chat_template"):
            return self._tokenizer.apply_chat_template(
                messages,
                tokenize=False,
                add_generation_prompt=True,
            )
        formatted = []
        for msg in messages:
            role = msg.get("role", "user")
            content = msg.get("content", "")
            if role == "system":
                formatted.append(f"System: {content}")
            elif role == "user":
                formatted.append(f"User: {content}")
            elif role == "assistant":
                formatted.append(f"Assistant: {content}")
        formatted.append("Assistant: ")
        return "\n".join(formatted)

    def chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: str,
        temperature: float = 0.7,
        top_p: float = 1.0,
        max_tokens: int = 2048,
        stop: Optional[List[str]] = None,
        frequency_penalty: float = 0.0,
        presence_penalty: float = 0.0,
    ) -> Dict[str, Any]:
        if not self._is_ready:
            raise RuntimeError("Model not loaded. Call load_model() first.")

        prompt = self._format_chat_messages(messages)
        completion_id = f"chatcmpl-{uuid.uuid4().hex[:24]}"
        created_time = int(time.time())

        start_time = time.time()

        if hasattr(self._llm, "generate") and "vllm" in str(type(self._llm)).lower():
            from vllm import SamplingParams

            sampling_params = SamplingParams(
                temperature=temperature,
                top_p=top_p,
                max_tokens=max_tokens,
                stop=stop or [],
                frequency_penalty=frequency_penalty,
                presence_penalty=presence_penalty,
            )

            outputs = self._llm.generate(
                prompts=[prompt],
                sampling_params=sampling_params,
            )

            output = outputs[0]
            generated_text = output.outputs[0].text
            prompt_tokens = len(output.prompt_token_ids)
            completion_tokens = len(output.outputs[0].token_ids)

        else:
            import torch

            inputs = self._tokenizer(prompt, return_tensors="pt").to("cuda")
            prompt_tokens = inputs.input_ids.shape[1]

            with torch.no_grad():
                outputs = self._llm.generate(
                    **inputs,
                    max_new_tokens=max_tokens,
                    temperature=temperature,
                    top_p=top_p,
                    do_sample=temperature > 0,
                    stop_strings=stop,
                    tokenizer=self._tokenizer,
                )

            generated_ids = outputs[0][prompt_tokens:]
            generated_text = self._tokenizer.decode(generated_ids, skip_special_tokens=True)
            completion_tokens = len(generated_ids)

        end_time = time.time()
        generation_time = end_time - start_time
        total_tokens = prompt_tokens + completion_tokens
        tokens_per_second = completion_tokens / generation_time if generation_time > 0 else 0

        stats = InferenceStats(
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            generation_time=generation_time,
            tokens_per_second=tokens_per_second,
        )

        response = {
            "id": completion_id,
            "object": "chat.completion",
            "created": created_time,
            "model": model,
            "choices": [
                {
                    "index": 0,
                    "message": {
                        "role": "assistant",
                        "content": generated_text.strip(),
                    },
                    "finish_reason": "stop",
                }
            ],
            "usage": {
                "prompt_tokens": stats.prompt_tokens,
                "completion_tokens": stats.completion_tokens,
                "total_tokens": stats.total_tokens,
            },
            "stats": {
                "generation_time": round(stats.generation_time, 3),
                "tokens_per_second": round(stats.tokens_per_second, 2),
            },
        }

        return response

    async def chat_completion_stream(
        self,
        messages: List[Dict[str, str]],
        model: str,
        temperature: float = 0.7,
        top_p: float = 1.0,
        max_tokens: int = 2048,
        stop: Optional[List[str]] = None,
    ) -> AsyncIterator[str]:
        if not self._is_ready:
            raise RuntimeError("Model not loaded. Call load_model() first.")

        prompt = self._format_chat_messages(messages)
        completion_id = f"chatcmpl-{uuid.uuid4().hex[:24]}"
        created_time = int(time.time())

        if hasattr(self._llm, "generate") and "vllm" in str(type(self._llm)).lower():
            from vllm import SamplingParams
            from vllm.outputs import RequestOutput

            sampling_params = SamplingParams(
                temperature=temperature,
                top_p=top_p,
                max_tokens=max_tokens,
                stop=stop or [],
                stream=True,
            )

            results_generator = self._llm.generate(
                prompts=[prompt],
                sampling_params=sampling_params,
                streaming=True,
            )

            full_text = ""
            async for request_output in results_generator:
                if request_output.outputs:
                    new_text = request_output.outputs[0].text[len(full_text):]
                    full_text = request_output.outputs[0].text

                    chunk = {
                        "id": completion_id,
                        "object": "chat.completion.chunk",
                        "created": created_time,
                        "model": model,
                        "choices": [
                            {
                                "index": 0,
                                "delta": {"role": "assistant", "content": new_text},
                                "finish_reason": None,
                            }
                        ],
                    }
                    yield f"data: {json.dumps(chunk)}\n\n"

            final_chunk = {
                "id": completion_id,
                "object": "chat.completion.chunk",
                "created": created_time,
                "model": model,
                "choices": [
                    {
                        "index": 0,
                        "delta": {},
                        "finish_reason": "stop",
                    }
                ],
            }
            yield f"data: {json.dumps(final_chunk)}\n\n"
            yield "data: [DONE]\n\n"

        else:
            response = self.chat_completion(
                messages=messages,
                model=model,
                temperature=temperature,
                top_p=top_p,
                max_tokens=max_tokens,
                stop=stop,
            )
            content = response["choices"][0]["message"]["content"]

            for char in content:
                chunk = {
                    "id": completion_id,
                    "object": "chat.completion.chunk",
                    "created": created_time,
                    "model": model,
                    "choices": [
                        {
                            "index": 0,
                            "delta": {"role": "assistant", "content": char},
                            "finish_reason": None,
                        }
                    ],
                }
                yield f"data: {json.dumps(chunk)}\n\n"
                time.sleep(0.01)

            final_chunk = {
                "id": completion_id,
                "object": "chat.completion.chunk",
                "created": created_time,
                "model": model,
                "choices": [
                    {
                        "index": 0,
                        "delta": {},
                        "finish_reason": "stop",
                    }
                ],
            }
            yield f"data: {json.dumps(final_chunk)}\n\n"
            yield "data: [DONE]\n\n"

    def unload_model(self):
        if self._llm is not None:
            del self._llm
            self._llm = None
        if self._tokenizer is not None:
            del self._tokenizer
            self._tokenizer = None
        self._current_model_path = None
        self._model_name = ""
        self._is_ready = False

        try:
            import torch
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

        logger.info("Model unloaded and GPU cache cleared")

    def get_engine_stats(self) -> Dict[str, Any]:
        stats = {
            "is_ready": self._is_ready,
            "current_model": self._model_name,
            "current_model_path": self._current_model_path,
            "engine_config": {
                "max_num_seqs": self._engine_config.max_num_seqs,
                "max_num_batched_tokens": self._engine_config.max_num_batched_tokens,
                "max_model_len": self._engine_config.max_model_len,
                "gpu_memory_utilization": self._engine_config.gpu_memory_utilization,
                "enable_prefix_caching": self._engine_config.enable_prefix_caching,
                "block_size": self._engine_config.block_size,
                "swap_space": self._engine_config.swap_space,
            },
        }

        try:
            import torch
            if torch.cuda.is_available():
                gpu_stats = []
                for i in range(torch.cuda.device_count()):
                    gpu_stats.append({
                        "device": i,
                        "name": torch.cuda.get_device_name(i),
                        "allocated_gb": round(torch.cuda.memory_allocated(i) / 1024**3, 2),
                        "reserved_gb": round(torch.cuda.memory_reserved(i) / 1024**3, 2),
                        "total_gb": round(torch.cuda.get_device_properties(i).total_mem / 1024**3, 2),
                    })
                stats["gpu_stats"] = gpu_stats
        except Exception:
            pass

        return stats


vllm_engine = VLLMEngine()
