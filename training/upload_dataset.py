#!/usr/bin/env python
"""Package and upload a validated classifier dataset to the configured S3 bucket.

Credentials are never accepted as command-line options or written to disk.
AWS CLI uses its standard environment, profile, role, or shared credential chain.
"""
from __future__ import annotations

import argparse
from collections.abc import Callable
import hashlib
import json
import os
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dataset_validation import IMAGE_SUFFIXES, SPLITS, load_dataset_manifest, validate_dataset_layout


DEFAULT_BUCKET = "tiarinhino-ad-training-datasets"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Package a prepared dataset and upload it to S3.")
    parser.add_argument("--data-dir", type=Path, default=Path("training_data/dataset"))
    parser.add_argument("--bucket", default=os.environ.get("AD_DATASET_BUCKET") or os.environ.get("DATASET_BUCKET") or DEFAULT_BUCKET)
    parser.add_argument("--version", help="Positive numeric dataset version used by train-model.yml.")
    parser.add_argument("--archive-dir", type=Path, default=Path("training_data/archives"))
    parser.add_argument("--profile", help="Optional AWS CLI profile name.")
    parser.add_argument("--allow-overwrite", action="store_true", help="Explicitly replace an existing S3 dataset version.")
    parser.add_argument(
        "--confirm-upload",
        action="store_true",
        help="Explicit acknowledgement for non-interactive S3 uploads; interactive runs still require typing UPLOAD.",
    )
    parser.add_argument("--dry-run", action="store_true", help="Build and validate the archive without contacting AWS.")
    return parser.parse_args()


def prompt_version(value: str | None) -> str:
    version = value.strip() if value else ""
    if not version:
        if not sys.stdin.isatty():
            raise ValueError("--version is required in non-interactive mode.")
        version = input("Numeric dataset version (must be new in S3): ").strip()
    if not version.isdigit() or int(version) <= 0:
        raise ValueError("Dataset version must be a positive integer.")
    return str(int(version))


def require_upload_confirmation(
    explicit_flag: bool,
    *,
    is_interactive: bool | None = None,
    input_fn: Callable[[str], str] = input,
) -> None:
    if explicit_flag:
        return
    interactive = sys.stdin.isatty() if is_interactive is None else is_interactive
    if not interactive:
        raise ValueError(
            "Non-interactive uploads require the explicit --confirm-upload flag."
        )
    confirmation = input_fn(
        "This will upload the archive to S3. Type UPLOAD to confirm: "
    ).strip()
    if confirmation != "UPLOAD":
        raise RuntimeError("Upload cancelled; the confirmation word did not match.")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build_archive(data_dir: Path, archive_path: Path, version: str) -> tuple[str, int, dict[str, Any]]:
    classes, counts = validate_dataset_layout(data_dir)
    manifest = load_dataset_manifest(data_dir)
    if manifest.get("schemaVersion") not in (None, 1):
        raise ValueError("Unsupported dataset manifest schemaVersion.")
    manifest_copy = dict(manifest)
    manifest_copy["version"] = int(version)
    manifest_copy["createdAt"] = manifest_copy.get(
        "createdAt", datetime.now(timezone.utc).isoformat(timespec="seconds")
    )
    manifest_copy["uploadedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    manifest_copy["classCount"] = len(classes)
    manifest_copy["classes"] = classes
    manifest_copy["counts"] = counts

    archive_path.parent.mkdir(parents=True, exist_ok=True)
    if archive_path.exists():
        raise FileExistsError(
            f"Archive already exists: {archive_path}. Move it or choose another archive directory."
        )
    temporary = archive_path.with_suffix(archive_path.suffix + ".tmp")
    try:
        with zipfile.ZipFile(
            temporary,
            mode="w",
            compression=zipfile.ZIP_DEFLATED,
            compresslevel=6,
        ) as archive:
            for split in SPLITS:
                for class_name in classes:
                    class_dir = data_dir / split / class_name
                    for image_path in sorted(class_dir.rglob("*")):
                        if not image_path.is_file() or image_path.suffix.lower() not in IMAGE_SUFFIXES:
                            continue
                        relative = image_path.relative_to(data_dir).as_posix()
                        archive.write(image_path, arcname=relative)
            archive.writestr(
                "manifest.json",
                json.dumps(manifest_copy, indent=2, sort_keys=True) + "\n",
            )
        temporary.replace(archive_path)
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    digest = sha256_file(archive_path)
    return digest, archive_path.stat().st_size, manifest_copy


def aws_command(profile: str | None, *args: str) -> list[str]:
    command = ["aws"]
    if profile:
        command.extend(["--profile", profile])
    command.extend(args)
    return command


def run_aws(profile: str | None, *args: str) -> subprocess.CompletedProcess[str]:
    command = aws_command(profile, *args)
    try:
        return subprocess.run(command, check=False, capture_output=True, text=True, timeout=300)
    except FileNotFoundError as exc:
        raise RuntimeError(
            "AWS CLI was not found. Install AWS CLI v2 and configure a profile or role; "
            "do not place access keys in the project."
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("AWS CLI timed out while contacting S3.") from exc


def object_exists(bucket: str, key: str, profile: str | None) -> bool:
    result = run_aws(
        profile,
        "s3api",
        "head-object",
        "--bucket",
        bucket,
        "--key",
        key,
        "--output",
        "json",
    )
    if result.returncode == 0:
        return True
    error_text = f"{result.stdout}\n{result.stderr}".lower()
    if any(token in error_text for token in ("404", "not found", "nosuchkey")):
        return False
    raise RuntimeError(
        "Cannot verify whether the S3 object exists. Check bucket access and AWS profile. "
        + result.stderr.strip()
    )


def upload_archive(
    archive_path: Path,
    bucket: str,
    version: str,
    digest: str,
    size: int,
    profile: str | None,
    allow_overwrite: bool,
) -> None:
    key = f"datasets/dataset-v{version}.zip"
    if object_exists(bucket, key, profile) and not allow_overwrite:
        raise RuntimeError(
            f"s3://{bucket}/{key} already exists. Choose a new version; "
            "use --allow-overwrite only for an intentional replacement."
        )

    result = run_aws(
        profile,
        "s3",
        "cp",
        str(archive_path),
        f"s3://{bucket}/{key}",
        "--only-show-errors",
        "--metadata",
        f"sha256={digest}",
    )
    if result.returncode != 0:
        raise RuntimeError(f"S3 upload failed: {result.stderr.strip()}")

    head = run_aws(
        profile,
        "s3api",
        "head-object",
        "--bucket",
        bucket,
        "--key",
        key,
        "--output",
        "json",
    )
    if head.returncode != 0:
        raise RuntimeError(
            "Upload command returned success, but S3 verification failed: "
            + head.stderr.strip()
        )
    try:
        details = json.loads(head.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("S3 head-object returned malformed JSON.") from exc
    remote_size = details.get("ContentLength")
    metadata = details.get("Metadata")
    remote_digest = metadata.get("sha256") if isinstance(metadata, dict) else None
    if remote_size != size or remote_digest != digest:
        raise RuntimeError(
            "S3 object verification failed: uploaded length or SHA-256 metadata does not match."
        )


def main() -> int:
    args = parse_args()
    version = prompt_version(args.version)
    bucket = args.bucket.strip()
    if not bucket or any(char.isspace() for char in bucket):
        raise ValueError("A valid S3 bucket name is required via --bucket or AD_DATASET_BUCKET.")
    data_dir = args.data_dir.resolve()
    if not data_dir.is_dir():
        raise ValueError(f"Prepared dataset directory does not exist: {data_dir}")

    archive_path = args.archive_dir.resolve() / f"dataset-v{version}.zip"
    digest, size, manifest = build_archive(data_dir, archive_path, version)
    key = f"datasets/dataset-v{version}.zip"
    print(f"Dataset version: {version}")
    print(f"Classes: {manifest['classCount']}")
    print(f"Archive: {archive_path}")
    print(f"Size: {size:,} bytes")
    print(f"SHA-256: {digest}")
    print(f"Destination: s3://{bucket}/{key}")

    if args.dry_run:
        print("Dry run: archive built; no AWS command was executed.")
        return 0

    require_upload_confirmation(args.confirm_upload)
    upload_archive(
        archive_path,
        bucket,
        version,
        digest,
        size,
        args.profile,
        args.allow_overwrite,
    )
    print("S3 upload and remote size/SHA-256 metadata verification succeeded.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, RuntimeError) as exc:
        print(f"dataset upload failed: {exc}", file=sys.stderr)
        raise SystemExit(2)
