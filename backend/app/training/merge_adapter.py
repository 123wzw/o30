from pathlib import Path
from typing import Optional, Callable
import logging
import torch
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class AdapterMerger:
    def __init__(
        self,
        base_model_name_or_path: str,
        adapter_path: str,
        output_path: str,
        log_callback: Optional[Callable[[str], None]] = None,
    ):
        self.base_model_name_or_path = base_model_name_or_path
        self.adapter_path = Path(adapter_path)
        self.output_path = Path(output_path)
        self.log_callback = log_callback
        self.output_path.mkdir(parents=True, exist_ok=True)

    def _log(self, message: str):
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_msg = f"[{timestamp}] {message}"
        logger.info(log_msg)
        if self.log_callback:
            self.log_callback(log_msg + "\n")

    def merge_and_save(self) -> str:
        self._log("Starting adapter merge process...")
        self._log(f"Base model: {self.base_model_name_or_path}")
        self._log(f"Adapter path: {self.adapter_path}")
        self._log(f"Output path: {self.output_path}")

        try:
            from transformers import AutoModelForCausalLM, AutoTokenizer
            from peft import PeftModel
        except ImportError as e:
            self._log(f"Error: Missing required packages - {e}")
            raise

        self._log("Loading base model...")
        base_model = AutoModelForCausalLM.from_pretrained(
            self.base_model_name_or_path,
            torch_dtype=torch.float16,
            device_map="auto",
            trust_remote_code=True,
        )

        self._log("Loading tokenizer...")
        tokenizer = AutoTokenizer.from_pretrained(
            self.base_model_name_or_path,
            trust_remote_code=True,
        )
        tokenizer.pad_token = tokenizer.eos_token

        self._log("Loading LoRA adapter...")
        model = PeftModel.from_pretrained(
            base_model,
            str(self.adapter_path),
            torch_dtype=torch.float16,
        )

        self._log("Merging adapter weights into base model...")
        merged_model = model.merge_and_unload()

        self._log("Saving merged model...")
        merged_model.save_pretrained(
            str(self.output_path),
            safe_serialization=True,
            max_shard_size="5GB",
        )
        tokenizer.save_pretrained(str(self.output_path))

        self._log(f"Model merged and saved to: {self.output_path}")
        return str(self.output_path)
