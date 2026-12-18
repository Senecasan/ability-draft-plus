"""Tests for baseline preservation and capture-session split isolation."""
from __future__ import annotations

import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from prepare_dataset import CaptureError, assign_sessions, main, plan_captures


def make_capture_entry(
    captures_dir: Path,
    *,
    ability: str,
    session_id: str,
    image_bytes: bytes,
    screenshot_key: str,
    filename: str,
) -> dict[str, object]:
    relative = Path("abilities") / ability / filename
    path = captures_dir / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(image_bytes)
    return {
        "schemaVersion": 1,
        "mode": "ability",
        "file": relative.as_posix(),
        "ability": ability,
        "hero": "sample_hero",
        "abilityOrder": 1,
        "isUltimate": False,
        "gamePatch": "7.42a",
        "captureSessionId": session_id,
        "frameNumber": 1,
        "capturedAt": "2026-12-18T10:00:00Z",
        "source": "app-model-gaps",
        "sourceUrl": None,
        "verifiedAt": None,
        "captureMethod": "operator-confirmed-live-dota-client",
        "operatorConfirmedHeroOrder": True,
        "heroOrder": 0,
        "crop": {"x": 0, "y": 0, "width": 40, "height": 40},
        "frameWidth": 320,
        "frameHeight": 240,
        "sourceScreenshotSha256": hashlib.sha256(screenshot_key.encode()).hexdigest(),
        "imageSha256": hashlib.sha256(image_bytes).hexdigest(),
    }


def png_bytes(color: tuple[int, int, int]) -> bytes:
    image = Image.new("RGB", (96, 96), color)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


class PrepareDatasetTests(unittest.TestCase):
    def test_three_sessions_are_assigned_to_three_distinct_splits(self):
        result = assign_sessions({"game-a", "game-b", "game-c"}, seed=742)
        self.assertEqual(set(result.values()), {"train", "validation", "test"})

    def test_one_session_cannot_be_split_across_train_validation_and_test(self):
        with self.assertRaisesRegex(CaptureError, "at least 3 distinct capture sessions"):
            assign_sessions({"one-game", "two-games"}, seed=742)

    def test_identical_normalized_crop_across_sessions_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            captures = Path(temp_dir) / "captures"
            identical_image = png_bytes((12, 34, 56))
            entries = [
                make_capture_entry(
                    captures,
                    ability="new_ability",
                    session_id=session,
                    image_bytes=identical_image,
                    screenshot_key=f"screenshot-{session}",
                    filename=f"{session}.png",
                )
                for session in ("match-a", "match-b", "match-c")
            ]
            with self.assertRaisesRegex(CaptureError, "identical normalized crop in multiple game sessions"):
                plan_captures(entries, captures, seed=742, baseline_hashes={})

    def test_identical_crop_inside_same_session_is_deduplicated(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            captures = Path(temp_dir) / "captures"
            same_session_image = png_bytes((12, 34, 56))
            entries = [
                make_capture_entry(
                    captures,
                    ability="new_ability",
                    session_id="match-a",
                    image_bytes=same_session_image,
                    screenshot_key="frame-a1",
                    filename="match-a-1.png",
                ),
                make_capture_entry(
                    captures,
                    ability="new_ability",
                    session_id="match-a",
                    image_bytes=same_session_image,
                    screenshot_key="frame-a2",
                    filename="match-a-2.png",
                ),
                make_capture_entry(
                    captures,
                    ability="new_ability",
                    session_id="match-b",
                    image_bytes=png_bytes((13, 35, 57)),
                    screenshot_key="frame-b",
                    filename="match-b.png",
                ),
                make_capture_entry(
                    captures,
                    ability="new_ability",
                    session_id="match-c",
                    image_bytes=png_bytes((14, 36, 58)),
                    screenshot_key="frame-c",
                    filename="match-c.png",
                ),
            ]
            splits, planned, _ = plan_captures(entries, captures, seed=742, baseline_hashes={})
            self.assertEqual(len(planned), 3)
            self.assertEqual(set(splits.values()), {"train", "validation", "test"})

    def test_prepare_preserves_baseline_classes_and_groups_each_game_session(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            baseline = root / "baseline"
            baseline_class = baseline / "legacy_ability"
            baseline_class.mkdir(parents=True)
            for index, color in enumerate(((1, 2, 3), (4, 5, 6), (7, 8, 9))):
                (baseline_class / f"{index}.png").write_bytes(png_bytes(color))

            captures = root / "captures"
            ability_dir = captures / "abilities" / "new_ability"
            ability_dir.mkdir(parents=True)
            manifest_entries = []
            for index, session in enumerate(("game-a", "game-b", "game-c")):
                image = png_bytes((20 + index, 80, 120))
                relative = Path("abilities") / "new_ability" / f"{session}.png"
                path = captures / relative
                path.write_bytes(image)
                manifest_entries.append({
                    "schemaVersion": 1,
                    "mode": "ability",
                    "file": relative.as_posix(),
                    "ability": "new_ability",
                    "hero": "sample_hero",
                    "abilityOrder": 1,
                    "isUltimate": False,
                    "gamePatch": "7.42a",
                    "captureSessionId": session,
                    "frameNumber": 1,
                    "capturedAt": "2026-12-18T10:00:00Z",
                    "source": "app-model-gaps",
                    "sourceUrl": None,
                    "verifiedAt": None,
                    "captureMethod": "operator-confirmed-live-dota-client",
                    "operatorConfirmedHeroOrder": True,
                    "heroOrder": index,
                    "crop": {"x": 0, "y": 0, "width": 40, "height": 40},
                    "frameWidth": 320,
                    "frameHeight": 240,
                    "sourceScreenshotSha256": hashlib.sha256(f"screen-{session}".encode()).hexdigest(),
                    "imageSha256": hashlib.sha256(image).hexdigest(),
                })
            manifest_path = captures / "capture_manifest.jsonl"
            manifest_path.write_text(
                "\n".join(json.dumps(item) for item in manifest_entries) + "\n",
                encoding="utf-8",
            )

            class_names = root / "class_names.json"
            class_names.write_text(json.dumps(["legacy_ability"]), encoding="utf-8")
            output = root / "prepared"
            args = [
                "prepare_dataset.py",
                "--baseline-dir", str(baseline),
                "--captures-dir", str(captures),
                "--output-dir", str(output),
                "--class-names", str(class_names),
            ]
            with patch.object(sys, "argv", args):
                self.assertEqual(main(), 0)

            self.assertTrue((output / "manifest.json").is_file())
            manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(set(manifest["classes"]), {"legacy_ability", "new_ability"})
            self.assertEqual(set(manifest["captureSessionSplits"].values()), {"train", "validation", "test"})
            for split in ("train", "validation", "test"):
                self.assertEqual(len(list((output / split / "legacy_ability").glob("*.png"))), 1)
                self.assertEqual(len(list((output / split / "new_ability").glob("*.png"))), 1)

    def test_verified_capture_requires_evidence_url(self):
        # The detailed manifest validation is covered by the same code path the
        # preparation command uses. A verified label without its source URL is rejected.
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            captures = root / "captures"
            class_dir = captures / "abilities" / "new_ability"
            class_dir.mkdir(parents=True)
            image = png_bytes((8, 9, 10))
            image_path = class_dir / "sample.png"
            image_path.write_bytes(image)
            entry = {
                "schemaVersion": 1,
                "mode": "ability",
                "file": "abilities/new_ability/sample.png",
                "ability": "new_ability",
                "hero": "sample_hero",
                "captureSessionId": "game-a",
                "imageSha256": hashlib.sha256(image).hexdigest(),
                "sourceScreenshotSha256": hashlib.sha256(b"source-screen").hexdigest(),
                "source": "verified:dota_client_data",
                "gamePatch": "7.42a",
                "abilityOrder": 1,
                "isUltimate": False,
                "operatorConfirmedHeroOrder": True,
                "captureMethod": "operator-confirmed-live-dota-client",
            }
            manifest = captures / "capture_manifest.jsonl"
            manifest.write_text(json.dumps(entry) + "\n", encoding="utf-8")
            from prepare_dataset import validate_capture_entry
            with self.assertRaisesRegex(CaptureError, "no HTTPS source URL"):
                validate_capture_entry(entry, captures)


if __name__ == "__main__":
    unittest.main()
