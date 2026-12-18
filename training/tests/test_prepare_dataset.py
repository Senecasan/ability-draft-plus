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
