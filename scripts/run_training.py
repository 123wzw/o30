#!/usr/bin/env python3
"""
独立训练脚本：用于直接从命令行运行LoRA微调训练
用法: python scripts/run_training.py --dataset_path <path> --base_model <model_name> --output_dir <output>
"""
import argparse
import sys
import os
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.app.training.lora_trainer import LoRATrainer
from backend.app.training.merge_adapter import AdapterMerger
from backend.app.core.config import settings


def main():
    parser = argparse.ArgumentParser(description="Run LoRA fine-tuning training")
    parser.add_argument("--dataset_path", required=True, help="Path to JSONL dataset")
    parser.add_argument("--base_model", default=settings.BASE_MODEL_NAME_OR_PATH, help="Base model name or path")
    parser.add_argument("--output_dir", default="./output", help="Output directory")
    parser.add_argument("--lora_r", type=int, default=settings.LORA_R, help="LoRA rank")
    parser.add_argument("--lora_alpha", type=int, default=settings.LORA_ALPHA, help="LoRA alpha")
    parser.add_argument("--lora_dropout", type=float, default=settings.LORA_DROPOUT, help="LoRA dropout")
    parser.add_argument("--learning_rate", type=float, default=settings.LEARNING_RATE, help="Learning rate")
    parser.add_argument("--num_epochs", type=int, default=settings.NUM_EPOCHS, help="Number of epochs")
    parser.add_argument("--batch_size", type=int, default=settings.BATCH_SIZE, help="Batch size")
    parser.add_argument("--max_seq_len", type=int, default=settings.MAX_SEQ_LEN, help="Max sequence length")
    parser.add_argument("--merge", action="store_true", help="Merge adapter after training")
    args = parser.parse_args()

    config = {
        "lora_r": args.lora_r,
        "lora_alpha": args.lora_alpha,
        "lora_dropout": args.lora_dropout,
        "learning_rate": args.learning_rate,
        "num_epochs": args.num_epochs,
        "batch_size": args.batch_size,
        "max_seq_len": args.max_seq_len,
    }

    def log_callback(msg):
        sys.stdout.write(msg)
        sys.stdout.flush()

    print("=" * 60)
    print("Starting LoRA Fine-tuning Training")
    print("=" * 60)
    print(f"Dataset: {args.dataset_path}")
    print(f"Base Model: {args.base_model}")
    print(f"Output Directory: {args.output_dir}")
    print(f"Training Config: {config}")
    print("=" * 60)

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    trainer = LoRATrainer(
        base_model_name_or_path=args.base_model,
        output_dir=str(output_dir),
        dataset_path=args.dataset_path,
        config=config,
        log_callback=log_callback,
    )

    try:
        adapter_path = trainer.train()
        print(f"\n✅ Training completed successfully!")
        print(f"Adapter saved to: {adapter_path}")

        if args.merge:
            print("\n" + "=" * 60)
            print("Merging adapter weights...")
            print("=" * 60)

            merged_output_path = output_dir / "merged_model"
            merger = AdapterMerger(
                base_model_name_or_path=args.base_model,
                adapter_path=adapter_path,
                output_path=str(merged_output_path),
                log_callback=log_callback,
            )
            merged_path = merger.merge_and_save()
            print(f"\n✅ Model merged and saved to: {merged_path}")

    except Exception as e:
        print(f"\n❌ Training failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
