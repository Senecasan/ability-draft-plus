"""Unit tests for the dependency-free dataset validation helpers."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dataset_validation import (
    evaluate_new_class_test_metrics,
    load_dataset_manifest,
    validate_dataset_layout,
)


class DatasetValidationTests(unittest.TestCase):
    def make_dataset(self, root: Path, classes=("ability_a", "ability_b")) -> None:
        for split in ("train", "validation", "test"):
            for name in classes:
                folder = root / split / name
                folder.mkdir(parents=True, exist_ok=True)
                (folder / "sample.png").write_bytes(b"fixture")

    def test_valid_dataset_returns_sorted_classes_and_counts(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            self.make_dataset(root, classes=("ability_b", "ability_a"))
            names, counts = validate_dataset_layout(root)
            self.assertEqual(names, ["ability_a", "ability_b"])
            self.assertEqual(counts["train"], {"ability_a": 1, "ability_b": 1})
            self.assertEqual(counts["validation"], {"ability_a": 1, "ability_b": 1})
            self.assertEqual(counts["test"], {"ability_a": 1, "ability_b": 1})

    def test_missing_split_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            self.make_dataset(root)
            (root / "test").rename(root / "test-backup")
            with self.assertRaisesRegex(ValueError, "split directory is missing"):
                validate_dataset_layout(root)

    def test_missing_or_unexpected_class_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            self.make_dataset(root)
            (root / "validation" / "ability_b").rename(root / "validation" / "unexpected")
            with self.assertRaisesRegex(ValueError, "does not match train"):
                validate_dataset_layout(root)

    def test_empty_class_directory_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            self.make_dataset(root)
            (root / "test" / "ability_b" / "sample.png").unlink()
            with self.assertRaisesRegex(ValueError, "has no supported images"):
                validate_dataset_layout(root)

    def test_missing_manifest_is_allowed_for_legacy_datasets(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            self.assertEqual(load_dataset_manifest(temp_dir), {})

    def test_manifest_metadata_is_loaded(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            expected = {"version": 4, "createdAt": "2026-12-14T12:00:00Z"}
            (Path(temp_dir) / "manifest.json").write_text(json.dumps(expected), encoding="utf-8")
            self.assertEqual(load_dataset_manifest(temp_dir), expected)

    def test_non_object_manifest_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            (Path(temp_dir) / "manifest.json").write_text("[]", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "JSON object"):
                load_dataset_manifest(temp_dir)

    def test_new_class_gate_requires_held_out_sample_count_and_recall(self):
        result = evaluate_new_class_test_metrics(
            ["legacy", "bex_cosmic_horrors"],
            [0, 1, 1, 1, 0],
            [0, 1, 0, 1, 0],
            ["bex_cosmic_horrors"],
            min_test_images=3,
            min_recall=0.9,
        )
        self.assertFalse(result["passed"])
        self.assertEqual(result["classes"][0]["testImages"], 3)
        self.assertAlmostEqual(result["classes"][0]["recall"], 2 / 3, places=5)

    def test_new_class_gate_passes_with_enough_correct_test_images(self):
        result = evaluate_new_class_test_metrics(
            ["legacy", "bex_cosmic_horrors"],
            [0, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1],
            ["bex_cosmic_horrors"],
            min_test_images=5,
            min_recall=0.9,
        )
        self.assertTrue(result["passed"])
        self.assertEqual(result["classes"][0]["testImages"], 5)
        self.assertEqual(result["classes"][0]["recall"], 1.0)

    def test_new_class_gate_rejects_unknown_classes_and_mismatched_predictions(self):
        with self.assertRaisesRegex(ValueError, "missing from class_names"):
            evaluate_new_class_test_metrics(["legacy"], [0], [0], ["missing"])
        with self.assertRaisesRegex(ValueError, "equal lengths"):
            evaluate_new_class_test_metrics(["legacy"], [0], [], [])

    def test_invalid_manifest_version_is_rejected(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            (Path(temp_dir) / "manifest.json").write_text(
                json.dumps({"version": True}), encoding="utf-8"
            )
            with self.assertRaisesRegex(ValueError, "field 'version'"):
                load_dataset_manifest(temp_dir)


if __name__ == "__main__":
    unittest.main()
