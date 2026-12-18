"""Tests for provenance checks, manual slot mapping, and real-frame cropping."""
from __future__ import annotations

import hashlib
import io
import json
import sys
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gather_missing_data import ask_session_id

from capture_pipeline import (
    CaptureError,
    crop_png,
    load_gaps_targets,
    load_verified_targets,
    model_tile_coordinate,
    parse_hero_roster,
    read_manifest_hashes,
    slot_coordinate,
)


def make_png(
    width: int = 320,
    height: int = 240,
    color: tuple[int, int, int] = (25, 50, 75),
) -> bytes:
    image = Image.new("RGB", (width, height), color)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


class CapturePipelineTests(unittest.TestCase):
    def test_manifest_hashes_can_be_scoped_to_capture_session(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            ability_dir = root / "abilities" / "sample_ability"
            ability_dir.mkdir(parents=True)
            model_dir = root / "axe"
            model_dir.mkdir()
            image_a = make_png()
            image_b = make_png(320, 240, (75, 50, 25))
            (ability_dir / "game-a.png").write_bytes(image_a)
            (ability_dir / "game-b.png").write_bytes(image_b)
            (model_dir / "tile.png").write_bytes(image_a)
            records = [
                {
                    "mode": "ability",
                    "captureSessionId": "match-a",
                    "file": "abilities/sample_ability/game-a.png",
                    "imageSha256": hashlib.sha256(image_a).hexdigest(),
                },
                {
                    "mode": "ability",
                    "captureSessionId": "match-b",
                    "file": "abilities/sample_ability/game-b.png",
                    "imageSha256": hashlib.sha256(image_b).hexdigest(),
                },
                {
                    "mode": "model-tile",
                    "captureSessionId": "match-a",
                    "file": "axe/tile.png",
                    "imageSha256": hashlib.sha256(image_a).hexdigest(),
                },
            ]
            manifest = root / "capture_manifest.jsonl"
            manifest.write_text(
                "\n".join(json.dumps(item) for item in records) + "\n",
                encoding="utf-8",
            )

            all_hashes = read_manifest_hashes(manifest)
            match_a_hashes = read_manifest_hashes(
                manifest,
                mode="ability",
                session_id="match-a",
            )
            match_b_hashes = read_manifest_hashes(
                manifest,
                mode="ability",
                session_id="match-b",
            )

            self.assertEqual(len(all_hashes), 2)
            self.assertEqual(match_a_hashes, {hashlib.sha256(image_a).hexdigest()})
            self.assertEqual(match_b_hashes, {hashlib.sha256(image_b).hexdigest()})

    def test_session_id_is_requested_and_validated_as_a_match_identifier(self):
        self.assertEqual(ask_session_id("match-123456"), "match-123456")
        with self.assertRaisesRegex(CaptureError, "Session ID must contain"):
            ask_session_id("bad id")
        with patch("builtins.input", return_value="match-123456"):
            self.assertEqual(ask_session_id(None), "match-123456")

    def test_parse_roster_requires_exactly_twelve_unique_slots(self):
        roster = parse_hero_roster("axe,bane,centaur,doom,earthshaker,-,grimstroke,huskar,invoker,jakiro,kunkka,lich")
        self.assertEqual(len(roster), 12)
        self.assertIsNone(roster[5])
        with self.assertRaisesRegex(CaptureError, "exactly 12"):
            parse_hero_roster("axe,bane")
        with self.assertRaisesRegex(CaptureError, "Duplicate"):
            parse_hero_roster("axe,axe,centaur,doom,earthshaker,-,grimstroke,huskar,invoker,jakiro,kunkka,lich")

    def test_gaps_export_only_accepts_confirmed_ability_slot_metadata(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "model-gaps.json"
            path.write_text(
                json.dumps({
                    "generatedAt": "2026-12-18T10:00:00Z",
                    "missing": [
                        {"ability": "sample_ability", "hero": "sample_hero", "abilityOrder": 1, "isUltimate": False},
                        {"ability": "new_unknown", "hero": None, "abilityOrder": None, "isUltimate": None},
                    ],
                }),
                encoding="utf-8",
            )
            targets, skipped = load_gaps_targets(path)
            self.assertEqual([target.ability for target in targets], ["sample_ability"])
            self.assertEqual(targets[0].hero, "sample_hero")
            self.assertEqual(len(skipped), 1)

    def test_community_pending_verified_targets_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "targets.json"
            path.write_text(
                json.dumps({
                    "schemaVersion": 1,
                    "verificationStatus": "needs_retest",
                    "gamePatch": "7.42a",
                    "source": {"kind": "community_patch_report", "url": "https://example.invalid/report"},
                    "verifiedAt": "2026-12-18",
                    "targets": [
                        {"ability": "sample_ability", "hero": "sample_hero", "abilityOrder": 1, "isUltimate": False}
                    ],
                }),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(CaptureError, "not verified"):
                load_verified_targets(path)

    def test_verified_targets_reject_placeholder_source_domains(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "targets.json"
            path.write_text(
                json.dumps({
                    "schemaVersion": 1,
                    "verificationStatus": "verified",
                    "gamePatch": "7.42a",
                    "source": {"kind": "valve_patch_notes", "url": "https://example.invalid/patch"},
                    "verifiedAt": "2026-12-18T09:00:00Z",
                    "targets": [
                        {"ability": "sample_ability", "hero": "sample_hero", "abilityOrder": 1, "isUltimate": False}
                    ],
                }),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(CaptureError, "official Dota 2, Valve, or Steam domain"):
                load_verified_targets(path)

    def test_verified_targets_preserve_evidence_url_and_timestamp(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "targets.json"
            source_url = "https://www.dota2.com/data"
            path.write_text(
                json.dumps({
                    "schemaVersion": 1,
                    "verificationStatus": "verified",
                    "gamePatch": "7.42a",
                    "source": {"kind": "dota_client_data", "url": source_url},
                    "verifiedAt": "2026-12-18T09:00:00Z",
                    "targets": [
                        {"ability": "sample_ability", "hero": "sample_hero", "abilityOrder": 1, "isUltimate": False}
                    ],
                }),
                encoding="utf-8",
            )
            targets, patch = load_verified_targets(path)
            self.assertEqual(patch, "7.42a")
            self.assertEqual(targets[0].source_url, source_url)
            self.assertEqual(targets[0].verified_at, "2026-12-18T09:00:00Z")

    def test_slot_coordinate_selects_standard_and_ultimate_slots(self):
        layout = {
            "standard_slots_coords": [
                {"x": 10, "y": 20, "width": 30, "height": 40, "hero_order": 4, "ability_order": 2}
            ],
            "ultimate_slots_coords": [
                {"x": 50, "y": 60, "width": 30, "height": 40, "hero_order": 4}
            ],
            "models_coords": [
                {"x": 70, "y": 80, "width": 30, "height": 40, "hero_order": 4}
            ],
        }
        self.assertEqual(slot_coordinate(layout, 4, 2)["x"], 10)
        self.assertEqual(slot_coordinate(layout, 4, 0)["x"], 50)
        self.assertEqual(model_tile_coordinate(layout, 4)["x"], 70)
        with self.assertRaisesRegex(CaptureError, "0 coordinates"):
            slot_coordinate(layout, 3, 2)

    def test_crop_png_returns_rgb_tile_at_requested_size(self):
        cropped = crop_png(
            make_png(),
            {"x": 10, "y": 20, "width": 50, "height": 40},
            96,
            frame_width=320,
            frame_height=240,
        )
        with Image.open(io.BytesIO(cropped)) as image:
            self.assertEqual(image.mode, "RGB")
            self.assertEqual(image.size, (96, 96))

    def test_crop_rejects_coordinates_outside_real_frame(self):
        with self.assertRaisesRegex(CaptureError, "exceeds frame"):
            crop_png(
                make_png(),
                {"x": 300, "y": 20, "width": 50, "height": 40},
                96,
                frame_width=320,
                frame_height=240,
            )


if __name__ == "__main__":
    unittest.main()
