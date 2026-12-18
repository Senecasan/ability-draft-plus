#!/usr/bin/env python
"""Build a train/validation/test dataset from a trusted baseline and live captures.

Legacy flat class folders are supported, but newly captured images are kept
together by capture session so frames from one game cannot leak across splits.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image

from capture_pipeline import CaptureError, SHA256_RE
from dataset_validation import IMAGE_SUFFIXES, SPLITS, validate_dataset_layout


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Prepare the classifier dataset.")
    parser.add_argument("--baseline-dir", type=Path, required=True, help="Existing complete classifier data.")
    parser.add_argument(
        "--captures-dir",
        type=Path,
        default=Path("training_data/ability-captures"),
        help="Raw directory written by gather_missing_data.py.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("training_data/dataset"),
        help="Prepared dataset root consumed by training/train.py.",
    )
    parser.add_argument(
        "--class-names",
        type=Path,
        default=Path("resources/model/class_names.json"),
        help="Currently shipped class_names.json; prevents accidental class loss.",
    )
    parser.add_argument("--seed", type=int, default=742)
    parser.add_argument("--min-sessions-per-new-class", type=int, default=3)
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def image_files(directory: Path) -> list[Path]:
    return sorted(
        path
        for path in directory.rglob("*")
        if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES
    )


def load_current_classes(path: Path) -> set[str]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise CaptureError(f"Cannot load shipped class names {path}: {exc}") from exc
    if not isinstance(value, list) or not value:
        raise CaptureError("class_names.json must contain a non-empty array.")
    result: set[str] = set()
    for item in value:
        if not isinstance(item, str) or not re.fullmatch(r"[a-z0-9_]+", item):
            raise CaptureError("class_names.json contains an invalid ability identifier.")
        result.add(item)
    return result


def detect_baseline_layout(root: Path) -> str:
    if not root.is_dir():
        raise CaptureError(f"Baseline dataset directory does not exist: {root}")
    if all((root / split).is_dir() for split in SPLITS):
        validate_dataset_layout(root)
        return "split"
    class_dirs = [
        item for item in root.iterdir()
        if item.is_dir() and item.name not in {"_purged", "purged", ".git"}
    ]
    if not class_dirs:
        raise CaptureError(
            f"{root} is neither a train/validation/test dataset nor a flat class-folder dataset."
        )
    for class_dir in class_dirs:
        if not re.fullmatch(r"[a-z0-9_]+", class_dir.name):
            raise CaptureError(f"Unexpected baseline folder name: {class_dir.name}")
        if not image_files(class_dir):
            raise CaptureError(f"Baseline class '{class_dir.name}' contains no images.")
    return "flat"


def make_split_counts(image_count: int) -> tuple[int, int, int]:
    if image_count < 3:
        raise CaptureError(
            f"At least 3 distinct baseline images are needed to create train/validation/test; found {image_count}."
        )
    validation_count = max(1, round(image_count * 0.1))
    test_count = max(1, round(image_count * 0.1))
    train_count = image_count - validation_count - test_count
    if train_count < 1:
        raise CaptureError("Baseline class does not have enough images for all three splits.")
    return train_count, validation_count, test_count


def copy_baseline(source: Path, destination: Path, layout: str, seed: int) -> set[str]:
    classes: set[str] = set()
    if layout == "split":
        class_names, _ = validate_dataset_layout(source)
        for split in SPLITS:
            for class_name in class_names:
                target_dir = destination / split / class_name
                target_dir.mkdir(parents=True, exist_ok=True)
                for image_path in image_files(source / split / class_name):
                    shutil.copy2(image_path, target_dir / image_path.name)
        return set(class_names)

    for class_dir in sorted(
        item for item in source.iterdir()
        if item.is_dir() and item.name not in {"_purged", "purged", ".git"}
    ):
        class_name = class_dir.name
        files = image_files(class_dir)
        unique_by_hash: dict[str, Path] = {}
        for file in files:
            unique_by_hash.setdefault(file_sha256(file), file)
        unique_files = list(unique_by_hash.values())
        rng = random.Random(f"{seed}:{class_name}")
        rng.shuffle(unique_files)
        train_count, validation_count, _ = make_split_counts(len(unique_files))
        boundaries = {
            "train": unique_files[:train_count],
            "validation": unique_files[train_count : train_count + validation_count],
            "test": unique_files[train_count + validation_count :],
        }
        for split, split_files in boundaries.items():
            class_target = destination / split / class_name
            class_target.mkdir(parents=True, exist_ok=True)
            for index, file in enumerate(split_files):
                suffix = file.suffix.lower()
                shutil.copy2(file, class_target / f"{index:05d}{suffix}")
        classes.add(class_name)
    return classes


def load_capture_manifest(captures_dir: Path) -> list[dict[str, Any]]:
    manifest_path = captures_dir / "capture_manifest.jsonl"
    if not manifest_path.is_file():
        raise CaptureError(f"Capture manifest is missing: {manifest_path}")
    entries: list[dict[str, Any]] = []
    for line_number, line in enumerate(manifest_path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise CaptureError(f"Invalid capture manifest line {line_number}: {exc}") from exc
        if not isinstance(item, dict):
            raise CaptureError(f"Capture manifest line {line_number} is not an object.")
        if item.get("schemaVersion") != 1 or item.get("mode") != "ability":
            continue
        entries.append(item)
    if not entries:
        raise CaptureError("The capture manifest contains no ability images.")
    return entries


def validate_capture_entry(entry: dict[str, Any], captures_dir: Path) -> tuple[str, str, Path]:
    ability = entry.get("ability")
    hero = entry.get("hero")
    session_id = entry.get("captureSessionId")
    relative = entry.get("file")
    digest = entry.get("imageSha256")
    screenshot_digest = entry.get("sourceScreenshotSha256")
    source = entry.get("source")
    source_url = entry.get("sourceUrl")
    verified_at = entry.get("verifiedAt")
    patch = entry.get("gamePatch")
    order = entry.get("abilityOrder")
    ultimate = entry.get("isUltimate")

    if not isinstance(ability, str) or not re.fullmatch(r"[a-z0-9_]+", ability):
        raise CaptureError("Capture manifest has an invalid ability identifier.")
    if not isinstance(hero, str) or not re.fullmatch(r"[a-z0-9_]+", hero):
        raise CaptureError(f"Capture manifest target '{ability}' has an invalid hero.")
    if not isinstance(session_id, str) or not session_id:
        raise CaptureError(f"Capture manifest target '{ability}' has no session ID.")
    if not isinstance(relative, str) or not relative:
        raise CaptureError(f"Capture manifest target '{ability}' has no relative file path.")
    candidate = (captures_dir / relative).resolve()
    try:
        candidate.relative_to(captures_dir.resolve())
    except ValueError as exc:
        raise CaptureError(f"Capture path escapes the captures directory: {relative}") from exc
    if not candidate.is_file():
        raise CaptureError(f"Captured image is missing: {candidate}")
    if not isinstance(digest, str) or not SHA256_RE.fullmatch(digest):
        raise CaptureError(f"Capture manifest target '{ability}' has an invalid image hash.")
    if file_sha256(candidate) != digest:
        raise CaptureError(f"Image hash mismatch for capture: {relative}")
    if not isinstance(screenshot_digest, str) or not SHA256_RE.fullmatch(screenshot_digest):
        raise CaptureError(f"Capture manifest target '{ability}' has no source screenshot hash.")
    if source != "app-model-gaps" and not (
        isinstance(source, str) and source.startswith("verified:")
    ):
        raise CaptureError(f"Capture target '{ability}' has an untrusted label source: {source!r}")
    if isinstance(source, str) and source.startswith("verified:"):
        if not isinstance(source_url, str) or not source_url.startswith("https://"):
            raise CaptureError(f"Verified capture target '{ability}' has no HTTPS source URL.")
        if not isinstance(verified_at, str) or not verified_at.strip():
            raise CaptureError(f"Verified capture target '{ability}' has no verification timestamp.")
    if not isinstance(patch, str) or not patch.strip():
        raise CaptureError(f"Capture target '{ability}' has no game patch.")
    if isinstance(order, bool) or not isinstance(order, int) or order not in (0, 1, 2, 3):
        raise CaptureError(f"Capture target '{ability}' has invalid Ability Draft slot order.")
    if not isinstance(ultimate, bool) or ((order == 0) != ultimate):
        raise CaptureError(f"Capture target '{ability}' has inconsistent slot type.")
    if entry.get("operatorConfirmedHeroOrder") is not True:
        raise CaptureError(f"Capture target '{ability}' was not operator-confirmed.")
    if entry.get("captureMethod") != "operator-confirmed-live-dota-client":
        raise CaptureError(f"Capture target '{ability}' was not captured from a live Dota client.")
    try:
        with Image.open(candidate) as image:
            if image.mode != "RGB" or image.size != (96, 96):
                raise CaptureError(f"Ability capture must be 96x96 RGB: {relative}")
            image.verify()
    except OSError as exc:
        raise CaptureError(f"Invalid captured image {relative}: {exc}") from exc
    return ability, session_id, candidate


def assign_sessions(
    sessions: set[str],
    seed: int,
) -> dict[str, str]:
    if len(sessions) < 3:
        raise CaptureError(
            "New ability classes need at least 3 distinct capture sessions so train, "
            "validation, and test can be separated without mixing frames from one game."
        )
    ordered = sorted(sessions, key=lambda value: hashlib.sha256(f"{seed}:{value}".encode()).hexdigest())
    count = len(ordered)
    if count == 3:
        counts = (1, 1, 1)
    else:
        test_count = max(1, round(count * 0.1))
        validation_count = max(1, round(count * 0.1))
        train_count = count - validation_count - test_count
        while train_count < 1:
            if test_count >= validation_count and test_count > 1:
                test_count -= 1
            elif validation_count > 1:
                validation_count -= 1
            train_count = count - validation_count - test_count
        counts = (train_count, validation_count, test_count)
    train_end = counts[0]
    validation_end = train_end + counts[1]
    result: dict[str, str] = {}
    for index, session_id in enumerate(ordered):
        if index < train_end:
            result[session_id] = "train"
        elif index < validation_end:
            result[session_id] = "validation"
        else:
            result[session_id] = "test"
    return result


def plan_captures(
    entries: list[dict[str, Any]],
    captures_dir: Path,
    seed: int,
    baseline_hashes: dict[str, set[str]],
) -> tuple[dict[str, str], list[tuple[str, str, Path, str]], set[str]]:
    sessions_by_class: dict[str, set[str]] = defaultdict(set)
    validated: list[tuple[str, str, Path, str]] = []
    source_sessions: dict[str, set[str]] = defaultdict(set)
    seen_capture_hashes: dict[str, tuple[str, str]] = {}
    seen_hashes = set(baseline_hashes)
    for entry in entries:
        ability, session_id, path = validate_capture_entry(entry, captures_dir)
        digest = str(entry["imageSha256"])
        screenshot_digest = str(entry["sourceScreenshotSha256"])
        source_sessions[screenshot_digest].add(session_id)

        baseline_classes_for_hash = baseline_hashes.get(digest, set())
        if baseline_classes_for_hash:
            if ability not in baseline_classes_for_hash:
                owners = ", ".join(sorted(baseline_classes_for_hash))
                raise CaptureError(
                    f"Captured crop for '{ability}' exactly matches baseline class(es) {owners}. "
                    "Check the label or the underlying game data before training."
                )
            continue

        previous = seen_capture_hashes.get(digest)
        if previous is not None:
            previous_ability, previous_session = previous
            if previous_ability != ability:
                raise CaptureError(
                    f"Identical image pixels are labelled as both '{previous_ability}' and '{ability}'. "
                    "Resolve the class mapping before preparing the dataset."
                )
            if previous_session != session_id:
                raise CaptureError(
                    f"Ability '{ability}' has an identical normalized crop in multiple game sessions. "
                    "That would leak exact pixels across train/validation/test. Capture real variation "
                    "from a different supported game resolution or presentation before retrying."
                )
            continue

        seen_capture_hashes[digest] = (ability, session_id)
        seen_hashes.add(digest)
        sessions_by_class[ability].add(session_id)
        validated.append((ability, session_id, path, digest))

    reused_screenshots = [digest for digest, ids in source_sessions.items() if len(ids) > 1]
    if reused_screenshots:
        raise CaptureError(
            "The same source screenshot was recorded under multiple sessions. "
            "Use one captureSessionId per actual game; do not relabel old frames."
        )

    if not validated:
        raise CaptureError("No unique new ability images remain after hash validation.")

    sessions = {session for class_sessions in sessions_by_class.values() for session in class_sessions}
    session_splits = assign_sessions(sessions, seed)

    missing_by_class: dict[str, list[str]] = {}
    for ability, class_sessions in sessions_by_class.items():
        present = {session_splits[session] for session in class_sessions}
        missing = [split for split in SPLITS if split not in present]
        if missing:
            missing_by_class[ability] = missing
    if missing_by_class:
        details = "; ".join(
            f"{ability}: missing {', '.join(splits)}"
            for ability, splits in sorted(missing_by_class.items())
        )
        raise CaptureError(
            "Capture sessions do not cover every split for all new classes. "
            "Collect the target ability in more separate games. " + details
        )
    return session_splits, validated, seen_hashes


def main() -> int:
    args = parse_args()
    if args.min_sessions_per_new_class < 3:
        raise CaptureError("--min-sessions-per-new-class cannot be lower than 3.")
    baseline = args.baseline_dir.resolve()
    captures = args.captures_dir.resolve()
    output = args.output_dir.resolve()
    if output == baseline or output == captures:
        raise CaptureError("Output directory must be different from baseline and captures directories.")
    baseline_layout = detect_baseline_layout(baseline)
    current_classes = load_current_classes(args.class_names)
    capture_entries = load_capture_manifest(captures)
    baseline_classes = (
        set(validate_dataset_layout(baseline)[0])
        if baseline_layout == "split"
        else {
            item.name for item in baseline.iterdir()
            if item.is_dir() and item.name not in {"_purged", "purged", ".git"}
        }
    )
    missing_current = sorted(current_classes - baseline_classes)
    if missing_current:
        preview = ", ".join(missing_current[:20])
        raise CaptureError(
            "Baseline data is incomplete for the currently shipped classifier. "
            f"Missing {len(missing_current)} class folder(s): {preview}"
        )

    baseline_hashes: dict[str, set[str]] = defaultdict(set)
    if baseline_layout == "split":
        for split in SPLITS:
            for class_name in sorted(baseline_classes):
                for image_path in image_files(baseline / split / class_name):
                    baseline_hashes[file_sha256(image_path)].add(class_name)
    else:
        for class_name in sorted(baseline_classes):
            for image_path in image_files(baseline / class_name):
                baseline_hashes[file_sha256(image_path)].add(class_name)

    session_splits, planned, _ = plan_captures(
        capture_entries,
        captures,
        args.seed,
        baseline_hashes,
    )
    captured_classes = {ability for ability, _, _, _ in planned}
    all_classes = baseline_classes | captured_classes
    new_classes = captured_classes - baseline_classes
    session_counts: dict[str, dict[str, int]] = {
        split: Counter() for split in SPLITS
    }
    for ability, session_id, _, _ in planned:
        session_counts[session_splits[session_id]][ability] += 1

    # New classes must have enough independent game sessions. Existing classes
    # already have a complete baseline, so captures can be additional samples.
    class_sessions: dict[str, set[str]] = defaultdict(set)
    for ability, session_id, _, _ in planned:
        class_sessions[ability].add(session_id)
    too_few = {
        ability: len(class_sessions[ability])
        for ability in new_classes
        if len(class_sessions[ability]) < args.min_sessions_per_new_class
    }
    if too_few:
        raise CaptureError(
            "New classes do not have enough independent game sessions: "
            + ", ".join(f"{name}={count}" for name, count in sorted(too_few.items()))
        )

    print(f"Baseline format: {baseline_layout}")
    print(f"Baseline classes: {len(baseline_classes)}")
    print(f"Captured new classes: {len(new_classes)}")
    print(f"Prepared classes: {len(all_classes)}")
    print(f"Unique new image crops: {len(planned)}")
    print(f"Capture sessions: {len(session_splits)}")
    print(f"Capture split counts: {dict(session_counts)}")
    for ability in sorted(new_classes):
        present = {split for split in SPLITS if session_counts[split].get(ability, 0) > 0}
        if present != set(SPLITS):
            raise CaptureError(f"New class '{ability}' is missing from one or more dataset splits.")

    if args.dry_run:
        print("Dry run complete; dataset files were not written.")
        return 0

    if output.exists():
        raise CaptureError(f"Output directory already exists; choose a fresh path: {output}")
    output.mkdir(parents=True, exist_ok=False)
    try:
        copied_baseline = copy_baseline(baseline, output, baseline_layout, args.seed)
        if copied_baseline != baseline_classes:
            raise CaptureError("Baseline class list changed during dataset preparation.")

        for ability, session_id, source_path, digest in planned:
            split = session_splits[session_id]
            target_dir = output / split / ability
            target_dir.mkdir(parents=True, exist_ok=True)
            destination = target_dir / f"capture-{digest[:16]}.png"
            if destination.exists():
                raise CaptureError(f"Refusing to overwrite an existing dataset image: {destination}")
            shutil.copy2(source_path, destination)

        final_classes, counts = validate_dataset_layout(output)
        if set(final_classes) != all_classes:
            raise CaptureError("Final train/validation/test class folders do not match the capture plan.")

        patches = sorted(
            {
                str(entry.get("gamePatch"))
                for entry in capture_entries
                if isinstance(entry.get("gamePatch"), str)
            }
        )
        manifest = {
            "schemaVersion": 1,
            "createdAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "ability-draft-plus-guided-live-capture",
            "baselineFormat": baseline_layout,
            "classCount": len(final_classes),
            "classes": final_classes,
            "gamePatches": patches,
            "captureSessionCount": len(session_splits),
            "captureSessionSplits": session_splits,
            "capturedImageCount": len(planned),
            "counts": counts,
            "seed": args.seed,
            "splitPolicy": "whole capture sessions; never split frames from one game",
        }
        (output / "manifest.json").write_text(
            json.dumps(manifest, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        print(f"Prepared dataset: {output}")
        print(f"Manifest: {output / 'manifest.json'}")
        return 0
    except Exception:
        shutil.rmtree(output, ignore_errors=True)
        raise


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (CaptureError, OSError) as exc:
        print(f"dataset preparation failed: {exc}", file=sys.stderr)
        raise SystemExit(2)
