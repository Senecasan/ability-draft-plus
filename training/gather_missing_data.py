#!/usr/bin/env python
"""Guided, real-client data capture for Ability Draft Plus.

This tool does not drive the mouse or keyboard. The operator confirms the
12 heroes in draft-board order, then captures actual game frames from the
running Ability Draft Plus development build.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image

from capture_pipeline import (
    AbilityTarget,
    CaptureError,
    append_manifest,
    capture_game_frame,
    crop_png,
    image_sha256,
    load_gaps_targets,
    load_verified_targets,
    model_tile_coordinate,
    parse_hero_roster,
    read_manifest_hashes,
    relative_file,
    slot_coordinate,
    utc_now,
    write_png,
)


GAME_PATCH_RE = re.compile(r"^[0-9]+\.[0-9]+[a-z]?$")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Collect authentic Ability Draft ability icons or hero portrait tiles."
    )
    parser.add_argument("--mode", choices=("abilities", "models"), default="abilities")
    parser.add_argument("--gaps-file", type=Path, help="App-exported model-gaps.json.")
    parser.add_argument(
        "--targets-file",
        type=Path,
        help="Separate verified target manifest (Valve patch notes or client data only).",
    )
    parser.add_argument(
        "--heroes",
        help="Optional comma-separated hero identifiers to filter ability or model capture.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("training_data/ability-captures"),
        help="Raw ability capture directory (default: training_data/ability-captures).",
    )
    parser.add_argument(
        "--models-export-dir",
        type=Path,
        help="Model-tile reference directory, normally app userData/model-tiles.",
    )
    parser.add_argument(
        "--capture-url",
        default="http://127.0.0.1:58874",
        help="Loopback dev capture service URL.",
    )
    parser.add_argument("--game-patch", help="Dota patch label, for example 7.42a.")
    parser.add_argument("--session-id", help="Actual match/session ID; reuse it for all captures from the same Dota match.")
    parser.add_argument("--samples-per-target", type=int, default=1)
    parser.add_argument("--sets", type=int, default=24, help="Unique model tiles per hero.")
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def parse_heroes(value: str | None) -> set[str] | None:
    if value is None:
        return None
    heroes = {item.strip().lower() for item in value.split(",") if item.strip()}
    if not heroes:
        raise CaptureError("--heroes was supplied but no hero identifiers were found.")
    invalid = sorted(hero for hero in heroes if not re.fullmatch(r"[a-z0-9_]+", hero))
    if invalid:
        raise CaptureError(f"Invalid hero identifier(s): {', '.join(invalid)}")
    return heroes


def ask_game_patch(provided: str | None) -> str:
    value = provided.strip() if provided else ""
    if not value:
        value = input("Dota patch (for example 7.42a): ").strip()
    if not GAME_PATCH_RE.fullmatch(value):
        raise CaptureError("Game patch must look like 7.42 or 7.42a.")
    return value


def ask_session_id(provided: str | None) -> str:
    value = provided.strip() if provided else ""
    if not value:
        value = input(
            "Actual Dota match/session ID (reuse the same ID for every capture in this match): "
        ).strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", value):
        raise CaptureError(
            "Session ID must contain 8-64 letters, digits, underscores, or hyphens."
        )
    return value


def ask_roster() -> list[str | None]:
    while True:
        raw = input(
            "Enter the 12 hero internal names in displayed order 0..11, comma-separated.\n"
            "Use '-' for a slot whose hero you cannot positively identify:\n> "
        )
        try:
            roster = parse_hero_roster(raw)
        except CaptureError as exc:
            print(f"Roster not accepted: {exc}")
            continue
        print("Confirmed pool mapping:")
        for index, hero in enumerate(roster):
            print(f"  {index:02d}: {hero or '(unlabelled; will be skipped)'}")
        confirmation = input("Type CONFIRM only after checking all 12 positions: ").strip()
        if confirmation == "CONFIRM":
            return roster
        print("Mapping discarded. Please enter it again.")


def count_valid_manifest_images(
    records: list[dict[str, Any]],
    root: Path,
    *,
    mode: str,
    image_size: int,
    session_id: str | None = None,
) -> Counter[str]:
    counts: Counter[str] = Counter()
    resolved_root = root.resolve()
    for record in records:
        if record.get("mode") != mode:
            continue
        if session_id is not None and record.get("captureSessionId") != session_id:
            continue
        label_field = "ability" if mode == "ability" else "hero"
        label = record.get(label_field)
        relative = record.get("file")
        digest = record.get("imageSha256")
        if not isinstance(label, str) or not isinstance(relative, str):
            continue
        if not isinstance(digest, str):
            continue
        candidate = (resolved_root / relative).resolve()
        try:
            candidate.relative_to(resolved_root)
        except ValueError:
            raise CaptureError(f"Manifest image path escapes its output directory: {relative}")
        if not candidate.is_file() or hashlib.sha256(candidate.read_bytes()).hexdigest() != digest:
            continue
        try:
            with Image.open(candidate) as image:
                if image.mode != "RGB" or image.size != (image_size, image_size):
                    continue
                image.verify()
        except (OSError, ValueError):
            continue
        counts[label] += 1
    return counts


def load_existing_model_tiles(export_dir: Path, manifest_path: Path) -> tuple[set[str], Counter[str]]:
    seen_hashes = read_manifest_hashes(manifest_path)
    counts: Counter[str] = Counter()
    for hero_dir in export_dir.iterdir():
        if not hero_dir.is_dir() or hero_dir.name.startswith("."):
            continue
        for image_path in hero_dir.glob("*.png"):
            try:
                image_bytes = image_path.read_bytes()
                with Image.open(image_path) as image:
                    if image.mode != "RGB" or image.size != (48, 48):
                        continue
                    image.verify()
                digest = hashlib.sha256(image_bytes).hexdigest()
                seen_hashes.add(digest)
                counts[hero_dir.name] += 1
            except (OSError, ValueError) as exc:
                print(f"warning: ignoring invalid model tile {image_path}: {exc}", file=sys.stderr)
    return seen_hashes, counts


def manifest_records(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    records: list[dict[str, Any]] = []
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise CaptureError(f"Malformed manifest line {line_number}: {exc}") from exc
        if not isinstance(item, dict):
            raise CaptureError(f"Manifest line {line_number} is not an object.")
        records.append(item)
    return records


def write_ability_samples(
    *,
    targets: list[AbilityTarget],
    roster: list[str | None],
    frame: Any,
    output_dir: Path,
    manifest_path: Path,
    seen_hashes: set[str],
    session_id: str,
    frame_number: int,
    game_patch: str,
) -> int:
    saved = 0
    for target in targets:
        try:
            hero_order = roster.index(target.hero)
        except ValueError:
            continue
        rect = slot_coordinate(frame.layout, hero_order, target.ability_order)
        png = crop_png(
            frame.image_bytes,
            rect,
            96,
            frame_width=frame.width,
            frame_height=frame.height,
        )
        digest = image_sha256(png)
        if digest in seen_hashes:
            continue
        sample_path = (
            output_dir
            / "abilities"
            / target.ability
            / f"{session_id}-f{frame_number:04d}-{digest[:12]}.png"
        )
        write_png(sample_path, png)
        entry = {
            "schemaVersion": 1,
            "mode": "ability",
            "file": relative_file(sample_path, output_dir),
            "ability": target.ability,
            "hero": target.hero,
            "abilityOrder": target.ability_order,
            "isUltimate": target.is_ultimate,
            "gamePatch": game_patch,
            "captureSessionId": session_id,
            "frameNumber": frame_number,
            "capturedAt": utc_now(),
            "source": target.source,
            "sourceUrl": target.source_url,
            "verifiedAt": target.verified_at,
            "captureMethod": "operator-confirmed-live-dota-client",
            "operatorConfirmedHeroOrder": True,
            "heroOrder": hero_order,
            "crop": rect,
            "frameWidth": frame.width,
            "frameHeight": frame.height,
            "sourceScreenshotSha256": frame.screenshot_sha256,
            "imageSha256": digest,
        }
        append_manifest(manifest_path, entry)
        seen_hashes.add(digest)
        saved += 1
        print(f"  saved {target.ability} ({target.hero}, slot {target.ability_order})")
    return saved


def write_model_tiles(
    *,
    roster: list[str | None],
    selected_heroes: set[str] | None,
    frame: Any,
    export_dir: Path,
    manifest_path: Path,
    seen_hashes: set[str],
    counts: Counter[str],
    session_id: str,
    frame_number: int,
    game_patch: str,
    target_sets: int,
) -> int:
    saved = 0
    for hero_order, hero in enumerate(roster):
        if hero is None:
            continue
        if selected_heroes is not None and hero not in selected_heroes:
            continue
        if counts[hero] >= target_sets:
            continue
        rect = model_tile_coordinate(frame.layout, hero_order)
        png = crop_png(
            frame.image_bytes,
            rect,
            48,
            frame_width=frame.width,
            frame_height=frame.height,
        )
        digest = image_sha256(png)
        if digest in seen_hashes:
            continue
        sample_path = (
            export_dir
            / hero
            / f"{session_id}-f{frame_number:04d}-p{hero_order:02d}-{digest[:12]}.png"
        )
        write_png(sample_path, png)
        entry = {
            "schemaVersion": 1,
            "mode": "model-tile",
            "file": relative_file(sample_path, export_dir),
            "hero": hero,
            "heroOrder": hero_order,
            "gamePatch": game_patch,
            "captureSessionId": session_id,
            "frameNumber": frame_number,
            "capturedAt": utc_now(),
            "captureMethod": "operator-confirmed-live-dota-client",
            "operatorConfirmedHeroOrder": True,
            "crop": rect,
            "frameWidth": frame.width,
            "frameHeight": frame.height,
            "sourceScreenshotSha256": frame.screenshot_sha256,
            "imageSha256": digest,
        }
        append_manifest(manifest_path, entry)
        seen_hashes.add(digest)
        counts[hero] += 1
        saved += 1
        print(f"  saved model tile {hero} ({counts[hero]}/{target_sets})")
    return saved


def run() -> int:
    args = parse_args()
    selected_heroes = parse_heroes(args.heroes)

    if not 1 <= args.samples_per_target <= 1000:
        raise CaptureError("--samples-per-target must be between 1 and 1000.")
    if not 1 <= args.sets <= 100:
        raise CaptureError("--sets must be between 1 and 100.")

    targets: list[AbilityTarget] = []
    skipped: list[str] = []
    target_patch: str | None = None

    if args.mode == "abilities":
        if bool(args.gaps_file) == bool(args.targets_file):
            raise CaptureError("Abilities mode requires exactly one of --gaps-file or --targets-file.")
        if args.gaps_file:
            targets, skipped = load_gaps_targets(args.gaps_file)
        else:
            targets, target_patch = load_verified_targets(args.targets_file)
        if selected_heroes is not None:
            targets = [target for target in targets if target.hero in selected_heroes]
        if not targets:
            raise CaptureError("No ability targets remain after filtering by --heroes.")
    else:
        if args.models_export_dir is None:
            raise CaptureError("--mode models requires --models-export-dir.")
        if args.gaps_file or args.targets_file:
            raise CaptureError("Model-tile mode does not consume ability target manifests.")

    if args.dry_run:
        if args.mode == "abilities":
            print(f"Validated {len(targets)} ability capture target(s).")
            for target in targets:
                print(
                    f"  {target.ability}: {target.hero} "
                    f"{'ultimate' if target.is_ultimate else 'ability'} slot {target.ability_order}"
                )
            for warning in skipped:
                print(f"  skipped: {warning}")
        else:
            print(f"Model-tile capture validated; hero filter: {sorted(selected_heroes) if selected_heroes else 'all 12 confirmed slots'}.")
            print(f"Target unique tile count per hero: {args.sets}")
        print("Dry run complete; no screenshots or image files were written.")
        return 0

    game_patch = target_patch or ask_game_patch(args.game_patch)
    if args.game_patch and target_patch and args.game_patch != target_patch:
        raise CaptureError(
            f"--game-patch {args.game_patch} does not match verified target manifest patch {target_patch}."
        )

    session_id = ask_session_id(args.session_id)

    if args.mode == "abilities":
        output_dir = args.output_dir.resolve()
        output_dir.mkdir(parents=True, exist_ok=True)
        manifest_path = output_dir / "capture_manifest.jsonl"
        records = manifest_records(manifest_path)
        seen_hashes = read_manifest_hashes(
            manifest_path,
            mode="ability",
            session_id=session_id,
        )
        counts = count_valid_manifest_images(
            records,
            output_dir,
            mode="ability",
            image_size=96,
            session_id=session_id,
        )
        target_names = [target.ability for target in targets]
        print(f"Session: {session_id}")
        print(f"Patch: {game_patch}")
        print(f"Capture-ready classes: {len(target_names)}")
        print(f"Raw output: {output_dir}")
        print("Keep the Ability Draft pool visible. Do not hover over ability tiles while capturing.")
        frame_number = 0
        while any(counts[name] < args.samples_per_target for name in target_names):
            roster = ask_roster()
            frame = capture_game_frame(args.capture_url)
            frame_number += 1
            saved = write_ability_samples(
                targets=targets,
                roster=roster,
                frame=frame,
                output_dir=output_dir,
                manifest_path=manifest_path,
                seen_hashes=seen_hashes,
                session_id=session_id,
                frame_number=frame_number,
                game_patch=game_patch,
            )
            if saved == 0:
                print("No new target crops were saved. Check the roster mapping and screen state.")
            records = manifest_records(manifest_path)
            counts = count_valid_manifest_images(
                records,
                output_dir,
                mode="ability",
                image_size=96,
                session_id=session_id,
            )
            remaining = [name for name in target_names if counts[name] < args.samples_per_target]
            print(f"Remaining classes: {len(remaining)}")
            if remaining:
                command = input("Press Enter for another confirmed frame, or type q to stop: ").strip().lower()
                if command == "q":
                    break
        for target in targets:
            print(f"  {target.ability}: {counts[target.ability]} unique crop(s)")
        print(f"Capture manifest: {manifest_path}")
        print("A single run is one capture session. Repeat in another real game to diversify sessions.")
        return 0

    export_dir = args.models_export_dir.resolve()
    export_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = export_dir / ".capture-manifest.jsonl"
    seen_hashes, counts = load_existing_model_tiles(export_dir, manifest_path)
    print(f"Session: {session_id}")
    print(f"Patch: {game_patch}")
    print(f"Model tile export: {export_dir}")
    print(f"Unique tile target per hero: {args.sets}")
    frame_number = 0
    target_heroes = set(selected_heroes) if selected_heroes is not None else None
    while True:
        roster = ask_roster()
        if target_heroes is None:
            target_heroes = {hero for hero in roster if hero is not None}
        frame = capture_game_frame(args.capture_url)
        frame_number += 1
        write_model_tiles(
            roster=roster,
            selected_heroes=selected_heroes,
            frame=frame,
            export_dir=export_dir,
            manifest_path=manifest_path,
            seen_hashes=seen_hashes,
            counts=counts,
            session_id=session_id,
            frame_number=frame_number,
            game_patch=game_patch,
            target_sets=args.sets,
        )
        remaining = sorted(hero for hero in (target_heroes or set()) if counts[hero] < args.sets)
        if not remaining:
            break
        print(f"Heroes still below target: {', '.join(remaining)}")
        command = input("Press Enter to capture another frame, or type q to stop: ").strip().lower()
        if command == "q":
            break
    print(f"Model tile manifest: {manifest_path}")
    print("Tiles are stored outside the ability classifier dataset.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(run())
    except (CaptureError, OSError) as exc:
        print(f"capture failed: {exc}", file=sys.stderr)
        raise SystemExit(2)
