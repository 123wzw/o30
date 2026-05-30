import os
import json
import sys
from pathlib import Path
from typing import Dict, Any, Optional, Callable
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


DEEPSPEED_ZERO3_CONFIG = {
    "bf16": {
        "enabled": "auto",
    },
    "fp16": {
        "enabled": "auto",
        "loss_scale": 0,
        "loss_scale_window": 1000,
        "initial_scale_power": 16,
        "hysteresis": 2,
        "min_loss_scale": 1,
    },
    "optimizer": {
        "type": "AdamW",
        "params": {
            "lr": "auto",
            "betas": "auto",
            "eps": "auto",
            "weight_decay": "auto",
        },
    },
    "scheduler": {
        "type": "WarmupLR",
        "params": {
            "warmup_min_lr": "auto",
            "warmup_max_lr": "auto",
            "warmup_num_steps": "auto",
        },
    },
    "zero_optimization": {
        "stage": 3,
        "overlap_comm": True,
        "contiguous_gradients": True,
        "sub_group_size": 1e9,
        "reduce_bucket_size": "auto",
        "stage3_prefetch_bucket_size": "auto",
        "stage3_param_persistence_threshold": "auto",
        "stage3_max_live_parameters": 1e9,
        "stage3_max_reuse_distance": 1e9,
        "stage3_gather_16bit_weights_on_model_save": True,
    },
    "gradient_accumulation_steps": "auto",
    "gradient_clipping": "auto",
    "steps_per_print": 2000,
    "train_batch_size": "auto",
    "train_micro_batch_size_per_gpu": "auto",
    "wall_clock_breakdown": False,
}


class LoRATrainer:
    def __init__(
        self,
        base_model_name_or_path: str,
        output_dir: str,
        dataset_path: str,
        config: Dict[str, Any],
        log_callback: Optional[Callable[[str], None]] = None,
    ):
        self.base_model_name_or_path = base_model_name_or_path
        self.output_dir = Path(output_dir)
        self.dataset_path = dataset_path
        self.config = config
        self.log_callback = log_callback
        self.use_deepspeed = config.get("use_deepspeed", False)
        self.use_gradient_checkpointing = config.get("use_gradient_checkpointing", True)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.adapter_output_path = self.output_dir / "adapter"
        self.adapter_output_path.mkdir(parents=True, exist_ok=True)

    def _log(self, message: str):
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_msg = f"[{timestamp}] {message}"
        logger.info(log_msg)
        if self.log_callback:
            self.log_callback(log_msg + "\n")

    def _load_jsonl_dataset(self):
        from datasets import Dataset

        data = []
        with open(self.dataset_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    data.append(json.loads(line))

        dataset = Dataset.from_list(data)
        return dataset

    def _format_chat_template(self, example):
        if "messages" in example:
            messages = example["messages"]
        elif "instruction" in example:
            messages = [
                {"role": "system", "content": example.get("system", "")},
                {"role": "user", "content": example["instruction"]},
                {"role": "assistant", "content": example.get("output", example.get("response", ""))},
            ]
        else:
            raise ValueError("Dataset must contain 'messages' or 'instruction' field")

        return {"messages": messages}

    def _write_deepspeed_config(self) -> str:
        config_path = self.output_dir / "ds_config.json"
        ds_config = json.loads(json.dumps(DEEPSPEED_ZERO3_CONFIG))

        if self.use_deepspeed and self.use_gradient_checkpointing:
            ds_config["gradient_clipping"] = 1.0
            ds_config["zero_optimization"]["stage3_gather_16bit_weights_on_model_save"] = True

        with open(config_path, "w", encoding="utf-8") as f:
            json.dump(ds_config, f, indent=2)

        self._log(f"DeepSpeed ZeRO-3 config written to: {config_path}")
        return str(config_path)

    def train(self) -> str:
        self._log("Starting LoRA fine-tuning training...")
        self._log(f"Base model: {self.base_model_name_or_path}")
        self._log(f"Dataset: {self.dataset_path}")
        self._log(f"Output directory: {self.output_dir}")
        self._log(f"Gradient checkpointing: {self.use_gradient_checkpointing}")
        self._log(f"DeepSpeed ZeRO-3: {self.use_deepspeed}")
        self._log(f"Training config: {json.dumps(self.config, indent=2)}")

        try:
            import torch
            from transformers import (
                AutoModelForCausalLM,
                AutoTokenizer,
                BitsAndBytesConfig,
                TrainingArguments,
            )
            from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
            from trl import SFTTrainer
        except ImportError as e:
            self._log(f"Error: Missing required packages - {e}")
            self._log("Please install: pip install transformers peft trl bitsandbytes accelerate datasets")
            raise

        if self.use_deepspeed:
            try:
                import deepspeed
                self._log(f"DeepSpeed version: {deepspeed.__version__}")
            except ImportError:
                self._log("Warning: DeepSpeed not installed, falling back to standard training")
                self.use_deepspeed = False

        bnb_config = None
        if not self.use_deepspeed:
            bnb_config = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_use_double_quant=True,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_compute_dtype=torch.bfloat16,
            )

        self._log("Loading base model and tokenizer...")
        model_kwargs = {
            "trust_remote_code": True,
        }

        if self.use_deepspeed:
            model_kwargs["torch_dtype"] = torch.bfloat16
        else:
            model_kwargs["quantization_config"] = bnb_config
            model_kwargs["device_map"] = "auto"

        model = AutoModelForCausalLM.from_pretrained(
            self.base_model_name_or_path,
            **model_kwargs,
        )
        model.config.use_cache = False
        model.config.pretraining_tp = 1

        if not self.use_deepspeed and bnb_config is not None:
            self._log("Preparing model for k-bit training...")
            model = prepare_model_for_kbit_training(
                model,
                use_gradient_checkpointing=self.use_gradient_checkpointing,
            )

        if self.use_gradient_checkpointing:
            self._log("Enabling gradient checkpointing...")
            model.gradient_checkpointing_enable(
                gradient_checkpointing_kwargs={"use_reentrant": False}
            )

        tokenizer = AutoTokenizer.from_pretrained(
            self.base_model_name_or_path,
            trust_remote_code=True,
        )
        tokenizer.pad_token = tokenizer.eos_token
        tokenizer.padding_side = "right"

        lora_config = LoraConfig(
            r=self.config.get("lora_r", 8),
            lora_alpha=self.config.get("lora_alpha", 32),
            lora_dropout=self.config.get("lora_dropout", 0.05),
            bias="none",
            task_type="CAUSAL_LM",
            target_modules=[
                "q_proj",
                "k_proj",
                "v_proj",
                "o_proj",
                "gate_proj",
                "up_proj",
                "down_proj",
            ],
        )

        model = get_peft_model(model, lora_config)
        model.print_trainable_parameters()
        trainable_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
        all_params = sum(p.numel() for p in model.parameters())
        self._log(f"Trainable parameters: {trainable_params:,} / {all_params:,}")

        self._log("Loading and formatting dataset...")
        dataset = self._load_jsonl_dataset()
        dataset = dataset.map(self._format_chat_template)
        self._log(f"Dataset size: {len(dataset)} samples")

        gradient_accumulation_steps = self.config.get("gradient_accumulation_steps", 4)
        per_device_batch_size = self.config.get("batch_size", 4)
        effective_batch_size = per_device_batch_size * gradient_accumulation_steps
        self._log(f"Effective batch size: {effective_batch_size} (per_device={per_device_batch_size}, grad_accum={gradient_accumulation_steps})")

        training_kwargs = {
            "output_dir": str(self.output_dir / "checkpoints"),
            "per_device_train_batch_size": per_device_batch_size,
            "gradient_accumulation_steps": gradient_accumulation_steps,
            "learning_rate": self.config.get("learning_rate", 2e-4),
            "num_train_epochs": self.config.get("num_epochs", 3),
            "logging_steps": 10,
            "save_strategy": "epoch",
            "lr_scheduler_type": "cosine",
            "warmup_ratio": 0.03,
            "report_to": "none",
            "gradient_checkpointing": self.use_gradient_checkpointing,
        }

        if self.use_deepspeed:
            ds_config_path = self._write_deepspeed_config()
            training_kwargs["deepspeed"] = ds_config_path
            training_kwargs["bf16"] = True
            self._log("Using DeepSpeed ZeRO-3 for distributed memory optimization")
        else:
            training_kwargs["fp16"] = True
            training_kwargs["optim"] = "paged_adamw_8bit"

        training_args = TrainingArguments(**training_kwargs)

        trainer = SFTTrainer(
            model=model,
            train_dataset=dataset,
            peft_config=lora_config,
            dataset_text_field="text",
            max_seq_length=self.config.get("max_seq_len", 4096),
            tokenizer=tokenizer,
            args=training_args,
            formatting_func=lambda x: tokenizer.apply_chat_template(
                x["messages"], tokenize=False
            ),
        )

        self._log("Starting training...")
        trainer.train()

        self._log("Saving LoRA adapter weights...")
        if self.use_deepspeed:
            trainer.save_model(str(self.adapter_output_path))
        else:
            trainer.model.save_pretrained(str(self.adapter_output_path))
        tokenizer.save_pretrained(str(self.adapter_output_path))

        self._log(f"Training completed. Adapter saved to: {self.adapter_output_path}")
        return str(self.adapter_output_path)

    def get_training_script_content(self) -> str:
        config_json = json.dumps(self.config, indent=4)
        return f'''import sys
sys.path.insert(0, "{Path(__file__).resolve().parent.parent.parent}")

from backend.app.training.lora_trainer import LoRATrainer

def log_callback(msg):
    sys.stdout.write(msg)
    sys.stdout.flush()

trainer = LoRATrainer(
    base_model_name_or_path="{self.base_model_name_or_path}",
    output_dir="{self.output_dir}",
    dataset_path="{self.dataset_path}",
    config={config_json},
    log_callback=log_callback,
)

if __name__ == "__main__":
    try:
        adapter_path = trainer.train()
        print(f"TRAINING_COMPLETED:{adapter_path}")
        sys.exit(0)
    except Exception as e:
        print(f"TRAINING_ERROR:{{str(e)}}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
'''
