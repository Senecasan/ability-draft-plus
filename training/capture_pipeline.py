"""Shared, provenance-aware helpers for guided Dota 2 image collection.

The collector captures frames through the running Ability Draft Plus dev process.
It never controls the Dota client or labels a class without an operator-confirmed
12-hero pool order.
"""
from __future__ import annotations

import hashlib
import io
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image


IDENTIFIER_RE = re.compile(r"^[a-z0-9_]+$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
TRUSTED_SOURCE_KINDS = frozenset({"dota_client_data", "valve_patch_notes"})
TRUSTED_EVIDENCE_DOMAINS = (
    "dota2.com",
    "valvesoftware.com",
    "steampowered.com",
    "steamstatic.com",
    "steamcontent.com",
)


@dataclass(frozen=True)
class AbilityTarget:
    ability: str
    hero: str
    ability_order: int
    is_ultimate: bool
    source: str
    source_url: str | None = None
    verified_at: str | None = None


@dataclass(frozen=True)
class CapturedFrame:
    image_bytes: bytes
    width: int
    height: int
    layout: dict[str, Any]
    screenshot_sha256: str


class CaptureError(ValueError):
    """Raised when capture input or screenshot geometry cannot be trusted."""


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def read_json(path: str | Path) -> dict[str, Any]:
    source = Path(path)
    try:
        value = json.loads(source.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise CaptureError(f"Cannot read JSON file {source}: {exc}") from exc
    if not isinstance(value, dict):
        raise CaptureError(f"Expected a JSON object in {source}.")
    return value


def validate_identifier(value: object, field: str) -> str:
    if not isinstance(value, str) or not IDENTIFIER_RE.fullmatch(value):
        raise CaptureError(f"{field} must be a lowercase game identifier (a-z, 0-9, underscore).")
    return value


def _parse_ability_target(
    item: object,
    *,
    source: str,
    index: int,
    source_url: str | None = None,
    verified_at: str | None = None,
) -> AbilityTarget:
    if not isinstance(item, dict):
        raise CaptureError(f"Ability target #{index} must be an object.")
    ability = validate_identifier(item.get("ability"), f"targets[{index}].ability")
    hero = validate_identifier(item.get("hero"), f"targets[{index}].hero")
    order = item.get("abilityOrder")
    ultimate = item.get("isUltimate")
    if isinstance(order, bool) or not isinstance(order, int) or order not in (0, 1, 2, 3):
        raise CaptureError(f"Ability target '{ability}' has no verified Ability Draft slot order.")
    if not isinstance(ultimate, bool):
        raise CaptureError(f"Ability target '{ability}' must specify isUltimate as a boolean.")
    if (order == 0) != ultimate:
        raise CaptureError(
            f"Ability target '{ability}' has inconsistent abilityOrder/isUltimate values."
        )
    return AbilityTarget(ability, hero, order, ultimate, source, source_url, verified_at)


def load_gaps_targets(path: str | Path) -> tuple[list[AbilityTarget], list[str]]:
    """Read the exact model-gaps export produced by the app's ml:exportModelGaps."""
    payload = read_json(path)
    missing = payload.get("missing")
    if not isinstance(missing, list):
        raise CaptureError("model-gaps.json must contain a 'missing' array.")

    targets: list[AbilityTarget] = []
    skipped: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(missing):
        if not isinstance(item, dict):
            skipped.append(f"entry #{index}: not an object")
            continue
        ability = item.get("ability")
        if not isinstance(ability, str) or not IDENTIFIER_RE.fullmatch(ability):
            skipped.append(f"entry #{index}: invalid ability name")
            continue
        if not isinstance(item.get("hero"), str):
            skipped.append(f"{ability}: hero mapping is missing")
            continue
        order = item.get("abilityOrder")
        ultimate = item.get("isUltimate")
        if isinstance(order, bool) or not isinstance(order, int) or order not in (0, 1, 2, 3):
            skipped.append(f"{ability}: Ability Draft slot order is not verified")
            continue
        if not isinstance(ultimate, bool) or ((order == 0) != ultimate):
            skipped.append(f"{ability}: Ability Draft slot type is inconsistent")
            continue
        target = _parse_ability_target(item, source="app-model-gaps", index=index)
        if target.ability in seen:
            raise CaptureError(f"Duplicate ability target in model-gaps.json: {target.ability}")
        seen.add(target.ability)
        targets.append(target)

    if not targets:
        raise CaptureError(
            "No capture-ready abilities found. The app export must include hero, "
            "abilityOrder (0-3), and a matching isUltimate value."
        )
    return targets, skipped


def load_verified_targets(path: str | Path) -> tuple[list[AbilityTarget], str]:
    """Load operator-approved targets backed by Valve/client evidence.

    Community reports marked needs_retest are intentionally not accepted here.
    """
    payload = read_json(path)
    if payload.get("schemaVersion") != 1:
        raise CaptureError("Verified targets file must use schemaVersion 1.")
    if payload.get("verificationStatus") != "verified":
        raise CaptureError("Targets are not verified; pending/community-only records cannot be captured.")
    game_patch = payload.get("gamePatch")
    if not isinstance(game_patch, str) or not game_patch.strip():
        raise CaptureError("Verified targets file must declare gamePatch.")
    source = payload.get("source")
    if not isinstance(source, dict):
        raise CaptureError("Verified targets file must include a source object.")
    source_kind = source.get("kind")
    source_url = source.get("url")
    if source_kind not in TRUSTED_SOURCE_KINDS:
        raise CaptureError(
            "Verified targets source.kind must be dota_client_data or valve_patch_notes."
        )
    if not isinstance(source_url, str) or not source_url.startswith("https://"):
        raise CaptureError("Verified targets source.url must be an HTTPS source URL.")
    parsed_source = urllib.parse.urlparse(source_url)
    source_host = (parsed_source.hostname or "").lower()
    if (
        parsed_source.scheme != "https"
        or not source_host
        or not any(
            source_host == domain or source_host.endswith("." + domain)
            for domain in TRUSTED_EVIDENCE_DOMAINS
        )
    ):
        raise CaptureError(
            "Verified targets source.url must use an official Dota 2, Valve, or Steam domain."
        )
    verified_at = payload.get("verifiedAt")
    if not isinstance(verified_at, str) or not verified_at.strip():
        raise CaptureError("Verified targets file must include verifiedAt.")
    raw_targets = payload.get("targets")
    if not isinstance(raw_targets, list) or not raw_targets:
        raise CaptureError("Verified targets file must include a non-empty targets array.")

    targets = [
        _parse_ability_target(
            item,
            source=f"verified:{source_kind}",
            index=index,
            source_url=source_url,
            verified_at=verified_at,
        )
        for index, item in enumerate(raw_targets)
    ]
    names = [target.ability for target in targets]
    if len(names) != len(set(names)):
        raise CaptureError("Verified targets file contains duplicate ability identifiers.")
    return targets, game_patch


def parse_hero_roster(raw: str) -> list[str | None]:
    """Parse 12 hero internal names in layout hero_order 0..11.

    Empty fields, '-' and 'unknown' deliberately mean "do not label this slot".
    """
    values = [value.strip().lower() for value in raw.split(",")]
    if len(values) != 12:
        raise CaptureError(f"Expected exactly 12 comma-separated hero slots; got {len(values)}.")
    roster: list[str | None] = []
    for index, value in enumerate(values):
        if value in ("", "-", "unknown", "?"):
            roster.append(None)
            continue
        roster.append(validate_identifier(value, f"hero slot {index}"))
    names = [name for name in roster if name is not None]
    if len(names) != len(set(names)):
        raise CaptureError("Duplicate hero names in the pool mapping; verify the 12 positions.")
    return roster


def request_json(url: str, timeout: float = 15.0) -> dict[str, Any]:
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "Cache-Control": "no-cache"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            value = json.loads(response.read().decode("utf-8"))
    except (OSError, urllib.error.URLError, json.JSONDecodeError) as exc:
        raise CaptureError(f"Cannot reach the app capture service at {url}: {exc}") from exc
    if not isinstance(value, dict):
        raise CaptureError(f"Capture service returned an invalid JSON object from {url}.")
    return value


def capture_game_frame(base_url: str, timeout: float = 20.0) -> CapturedFrame:
    """Capture a game-relative frame and resolve matching app layout coordinates."""
    base = base_url.rstrip("/")
    status = request_json(f"{base}/status", timeout=timeout)
    if status.get("gameFrameCaptureAvailable") is not True:
        raise CaptureError(
            "The running dev build does not expose game-frame capture. "
            "Use the Stage 3.13 dev build and make sure Dota 2 is open."
        )
    if status.get("gameWindowAvailable") is not True:
        raise CaptureError(
            "The app cannot identify a live Dota 2 game window. "
            "Open the Dota client and bring its Ability Draft board into view."
        )
    request = urllib.request.Request(
        f"{base}/capture/game",
        headers={"Accept": "image/png", "Cache-Control": "no-cache"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            image_bytes = response.read()
            width = int(response.headers.get("X-Game-Frame-Width", "0"))
            height = int(response.headers.get("X-Game-Frame-Height", "0"))
    except (OSError, urllib.error.URLError, ValueError) as exc:
        raise CaptureError(f"Game-frame capture failed: {exc}") from exc
    if width <= 0 or height <= 0 or not image_bytes:
        raise CaptureError("Game-frame capture returned an empty or invalid frame.")

    resolution = f"{width}x{height}"
    query = urllib.parse.urlencode({"resolution": resolution})
    layout = request_json(f"{base}/layout?{query}", timeout=timeout)
    if layout.get("resolution") != resolution or not isinstance(layout.get("layout"), dict):
        raise CaptureError(f"No valid app layout was returned for {resolution}.")
    try:
        with Image.open(io.BytesIO(image_bytes)) as image:
            if image.size != (width, height):
                raise CaptureError(
                    f"Screenshot dimensions {image.size} do not match response headers "
                    f"{(width, height)}."
                )
            image.verify()
    except (OSError, ValueError) as exc:
        if isinstance(exc, CaptureError):
            raise
        raise CaptureError(f"Captured frame is not a valid PNG: {exc}") from exc

    return CapturedFrame(
        image_bytes=image_bytes,
        width=width,
        height=height,
        layout=layout["layout"],
        screenshot_sha256=hashlib.sha256(image_bytes).hexdigest(),
    )


def slot_coordinate(
    layout: dict[str, Any],
    hero_order: int,
    ability_order: int,
) -> dict[str, int]:
    if ability_order == 0:
        field = "ultimate_slots_coords"
        matches = [
            item
            for item in layout.get(field, [])
            if isinstance(item, dict) and item.get("hero_order") == hero_order
        ]
    else:
        field = "standard_slots_coords"
        matches = [
            item
            for item in layout.get(field, [])
            if isinstance(item, dict)
            and item.get("hero_order") == hero_order
            and item.get("ability_order") == ability_order
        ]
    if len(matches) != 1:
        raise CaptureError(
            f"Layout has {len(matches)} coordinates for hero_order={hero_order}, "
            f"ability_order={ability_order}."
        )
    return _validate_rect(matches[0], f"{field}[hero_order={hero_order}]")


def model_tile_coordinate(layout: dict[str, Any], hero_order: int) -> dict[str, int]:
    matches = [
        item
        for item in layout.get("models_coords", [])
        if isinstance(item, dict) and item.get("hero_order") == hero_order
    ]
    if len(matches) != 1:
        raise CaptureError(
            f"Layout has {len(matches)} model coordinates for hero_order={hero_order}."
        )
    return _validate_rect(matches[0], f"models_coords[hero_order={hero_order}]")


def _validate_rect(value: dict[str, Any], label: str) -> dict[str, int]:
    rect: dict[str, int] = {}
    for key in ("x", "y", "width", "height"):
        number = value.get(key)
        if isinstance(number, bool) or not isinstance(number, int):
            raise CaptureError(f"{label}.{key} must be an integer.")
        rect[key] = number
    if rect["x"] < 0 or rect["y"] < 0 or rect["width"] <= 0 or rect["height"] <= 0:
        raise CaptureError(f"{label} contains an invalid crop rectangle.")
    return rect


def crop_png(
    image_bytes: bytes,
    rect: dict[str, int],
    size: int,
    *,
    frame_width: int,
    frame_height: int,
) -> bytes:
    """Crop a game-client tile and resize with bilinear interpolation."""
    x = rect["x"]
    y = rect["y"]
    width = rect["width"]
    height = rect["height"]
    if x + width > frame_width or y + height > frame_height:
        raise CaptureError(
            f"Crop ({x}, {y}, {width}, {height}) exceeds frame "
            f"({frame_width}x{frame_height}); refusing to save a misaligned label."
        )
    try:
        with Image.open(io.BytesIO(image_bytes)) as source:
            image = source.convert("RGB")
            if image.size != (frame_width, frame_height):
                raise CaptureError("Frame dimensions changed before cropping.")
            tile = image.crop((x, y, x + width, y + height))
            tile = tile.resize((size, size), Image.Resampling.BILINEAR)
            output = io.BytesIO()
            tile.save(output, format="PNG", optimize=True)
            return output.getvalue()
    except OSError as exc:
        raise CaptureError(f"Cannot crop game screenshot: {exc}") from exc


def image_sha256(image_bytes: bytes) -> str:
    return hashlib.sha256(image_bytes).hexdigest()


def read_manifest_hashes(
    manifest_path: str | Path,
    *,
    mode: str | None = None,
    session_id: str | None = None,
) -> set[str]:
    """Return verified image hashes, optionally limited to a capture mode/session."""
    path = Path(manifest_path)
    if not path.exists():
        return set()
    root = path.parent.resolve()
    hashes: set[str] = set()
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise CaptureError(f"Malformed capture manifest line {line_number}: {exc}") from exc
        if not isinstance(item, dict):
            raise CaptureError(f"Capture manifest line {line_number} is not an object.")
        if mode is not None and item.get("mode") != mode:
            continue
        if session_id is not None and item.get("captureSessionId") != session_id:
            continue
        digest = item.get("imageSha256")
        relative = item.get("file")
        if not isinstance(digest, str) or not SHA256_RE.fullmatch(digest):
            continue
        if not isinstance(relative, str) or not relative:
            continue
        candidate = (root / relative).resolve()
        try:
            candidate.relative_to(root)
        except ValueError:
            raise CaptureError(f"Manifest image path escapes its output directory on line {line_number}.")
        if not candidate.is_file():
            continue
        try:
            if hashlib.sha256(candidate.read_bytes()).hexdigest() == digest:
                hashes.add(digest)
        except OSError as exc:
            raise CaptureError(f"Cannot verify manifest image {candidate}: {exc}") from exc
    return hashes


def write_png(path: str | Path, image_bytes: bytes) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    temporary.write_bytes(image_bytes)
    temporary.replace(destination)


def append_manifest(path: str | Path, item: dict[str, Any]) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("a", encoding="utf-8", newline="\n") as stream:
        stream.write(json.dumps(item, sort_keys=True, separators=(",", ":")) + "\n")
        stream.flush()


def relative_file(path: Path, root: Path) -> str:
    return path.resolve().relative_to(root.resolve()).as_posix()
