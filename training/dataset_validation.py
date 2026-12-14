"""Dependency-free preflight validation for classifier datasets."""

import json
from pathlib import Path
from typing import Any

IMAGE_SUFFIXES = frozenset({".bmp", ".gif", ".jpeg", ".jpg", ".png"})
SPLITS = ("train", "validation", "test")


def load_dataset_manifest(dataset_dir: str | Path) -> dict[str, Any]:
    """Load optional provenance metadata and reject malformed manifest files."""
    path = Path(dataset_dir) / "manifest.json"
    if not path.exists():
        return {}
    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Invalid dataset manifest at {path}: {exc}") from exc
    if not isinstance(manifest, dict):
        raise ValueError("Dataset manifest must contain a JSON object.")

    if "version" in manifest:
        value = manifest["version"]
        valid_string = isinstance(value, str) and bool(value.strip())
        valid_integer = isinstance(value, int) and not isinstance(value, bool) and value > 0
        if not (valid_string or valid_integer):
            raise ValueError("Dataset manifest field 'version' must be a non-empty string or positive integer.")

    if "createdAt" in manifest:
        value = manifest["createdAt"]
        valid_text = isinstance(value, str) and bool(value.strip())
        valid_timestamp = isinstance(value, (int, float)) and not isinstance(value, bool)
        if not (valid_text or valid_timestamp):
            raise ValueError("Dataset manifest field 'createdAt' must be a non-empty string or timestamp.")
    return manifest


def validate_dataset_layout(
    dataset_dir: str | Path,
) -> tuple[list[str], dict[str, dict[str, int]]]:
    """Require matching, non-empty class folders in train/validation/test."""
    root = Path(dataset_dir)
    if not root.is_dir():
        raise ValueError(f"Dataset directory does not exist: {root}")

    classes_by_split: dict[str, list[str]] = {}
    counts_by_split: dict[str, dict[str, int]] = {}

    for split in SPLITS:
        split_dir = root / split
        if not split_dir.is_dir():
            raise ValueError(f"Dataset split directory is missing: {split_dir}")
        class_names = sorted(item.name for item in split_dir.iterdir() if item.is_dir())
        if not class_names:
            raise ValueError(f"Dataset split '{split}' contains no class directories.")
        classes_by_split[split] = class_names
        counts_by_split[split] = {}

        for class_name in class_names:
            class_dir = split_dir / class_name
            count = sum(
                1 for item in class_dir.rglob("*")
                if item.is_file() and item.suffix.lower() in IMAGE_SUFFIXES
            )
            if count == 0:
                raise ValueError(
                    f"Dataset class '{class_name}' in split '{split}' has no supported images."
                )
            counts_by_split[split][class_name] = count

    train_classes = classes_by_split["train"]
    expected = set(train_classes)
    for split in ("validation", "test"):
        actual = set(classes_by_split[split])
        missing = sorted(expected - actual)
        unexpected = sorted(actual - expected)
        if missing or unexpected:
            details = []
            if missing:
                details.append(f"missing classes: {', '.join(missing)}")
            if unexpected:
                details.append(f"unexpected classes: {', '.join(unexpected)}")
            raise ValueError(
                f"Dataset split '{split}' does not match train ({'; '.join(details)})."
            )
    return train_classes, counts_by_split
