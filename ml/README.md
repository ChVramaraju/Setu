# Setu Machine Learning

This directory contains model evaluation, training and inference assets that are genuinely needed by Setu.

## Structure direction
- `models/`: model metadata and approved local assets (not large untracked binaries).
- `datasets/`: documented, licensed and privacy-safe datasets.
- `training/`: reproducible training/fine-tuning scripts.
- `evaluation/`: metrics, test sets and evaluation reports.
- `inference/`: reusable inference adapters.
- `embeddings/`: embedding configuration and evaluation.
- `safety/`: safety evaluation and calibration.

## Dataset rules
Use public/licensed or synthetic data unless explicit consent and a documented lawful basis permit otherwise. Never commit family recordings, documents, credentials or personal data.

## Model acceptance
Document model purpose, source, licence, version, hardware/runtime requirements, evaluation data, metrics, limitations and rollback plan before production use. Do not fine-tune merely to increase model count.
