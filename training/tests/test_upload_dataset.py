"""Tests for dataset ZIP output. These tests never invoke AWS or upload data."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from upload_dataset import build_archive, require_upload_confirmation


class UploadDatasetTests(unittest.TestCase):
    def make_dataset(self, root: Path) -> None:
        for split in ("train", "validation", "test"):
            folder = root / split / "ability_a"
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{split}.png").write_bytes(b"fixture-image-data")

    def test_upload_requires_exact_typed_confirmation(self):
        require_upload_confirmation(
            False,
            is_interactive=True,
            input_fn=lambda _prompt: "UPLOAD",
        )
        with self.assertRaisesRegex(RuntimeError, "Upload cancelled"):
            require_upload_confirmation(
                False,
                is_interactive=True,
                input_fn=lambda _prompt: "upload",
            )

    def test_non_interactive_upload_requires_explicit_flag(self):
        with self.assertRaisesRegex(ValueError, "--confirm-upload"):
            require_upload_confirmation(False, is_interactive=False)
        require_upload_confirmation(True, is_interactive=False)

    def test_archive_has_train_validation_test_and_versioned_manifest(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            data_dir = root / "dataset"
            self.make_dataset(data_dir)
            (data_dir / "manifest.json").write_text(
                json.dumps({"schemaVersion": 1, "source": "unit-test"}),
                encoding="utf-8",
            )
            archive = root / "dataset-v27.zip"
            digest, size, manifest = build_archive(data_dir, archive, "27")
            self.assertEqual(len(digest), 64)
            self.assertEqual(size, archive.stat().st_size)
            self.assertEqual(manifest["version"], 27)
            self.assertEqual(manifest["classCount"], 1)
            with zipfile.ZipFile(archive) as zipped:
                names = set(zipped.namelist())
                self.assertIn("train/ability_a/train.png", names)
                self.assertIn("validation/ability_a/validation.png", names)
                self.assertIn("test/ability_a/test.png", names)
                embedded = json.loads(zipped.read("manifest.json"))
                self.assertEqual(embedded["version"], 27)
                self.assertEqual(embedded["source"], "unit-test")

    def test_existing_archive_is_never_overwritten(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            data_dir = root / "dataset"
            self.make_dataset(data_dir)
            archive = root / "dataset-v28.zip"
            archive.write_bytes(b"do not replace")
            with self.assertRaisesRegex(FileExistsError, "already exists"):
                build_archive(data_dir, archive, "28")
            self.assertEqual(archive.read_bytes(), b"do not replace")


if __name__ == "__main__":
    unittest.main()
