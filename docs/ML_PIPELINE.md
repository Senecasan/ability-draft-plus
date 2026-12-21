# ML Pipeline — from missing ability to shipped model

This document describes the in-repository capture and dataset workflow. The
collector uses authentic images from a live Dota 2 client and the running
unpackaged Ability Draft Plus application. It does not automate the mouse or
keyboard and does not fabricate training examples.

## 1. End-to-end flow

1. Start an unpackaged development build of Ability Draft Plus and open Dota 2
   in Ability Draft. The app exposes a dev-only loopback endpoint on
   `127.0.0.1:58874`; packaged builds do not expose this endpoint.
2. In the control panel, update Windrun data and use **Export Model Gaps**.
   Save the resulting `model-gaps.json` outside the repository. Only entries
   with a known hero, a verified Ability Draft slot (`abilityOrder` 0–3), and
   consistent ultimate metadata can be captured.
3. Start the guided collector from PowerShell while the dev app is running:

   ```powershell
   & $Python .\training\gather_missing_data.py --gaps-file "D:\ADP-data\model-gaps.json" --session-id match-123456 --output-dir "D:\ADP-data\ability-captures" --capture-url http://127.0.0.1:58874
   ```

   Replace `D:\ADP-data` with a private local data directory. The collector
   prompts for the real Dota match/session ID; supply `--session-id match-123456`
   to avoid the prompt. Reuse that same ID for retries in the same match. Before
   every frame, the operator enters all 12 heroes in displayed `hero_order` 0–11
   and types `CONFIRM`. Unknown positions can be left blank with `-`; crops that
   depend on those positions are skipped.
4. Captures are saved outside the repository in:
   `app.getPath('userData')/training-data/ability-captures/`.
   Each crop is 96×96 RGB PNG and has a JSONL manifest record with the class,
   hero, ability slot, patch, game-session ID, crop rectangle, original
   screenshot SHA-256, crop SHA-256, and provenance.
5. The collector asks for the actual Dota match/session ID. Reuse the same ID
   when restarting collection during the same match; use a different ID only
   for a genuinely independent match. By default, one unique crop per target
   is collected in each run. A new class needs captures from at least three
   independent matches. Exact duplicates are skipped within a match. If the
   same normalized crop appears in different matches, dataset preparation
   stops rather than leaking identical pixels across train/validation/test.
6. Prepare the dataset from the complete existing classifier dataset:
   `training/prepare_dataset.py` preserves the old classes, adds eligible
   new classes, checks hashes and provenance, and groups each capture session
   wholly into one split.
7. Review the prepared `manifest.json`, then package and upload with
   `training/upload_dataset.py`. The archive is written to a local archives
   directory first; the uploader verifies the target S3 object's size and
   SHA-256 metadata after transfer.
8. Training remains a separate, explicit action. Do not dispatch
   `.github/workflows/train-model.yml` until the dataset archive has been
   reviewed and the workflow's PR/version behavior has been checked against
   repository release policy.

## 2. One-time local setup

Use Python 3.11. From the repository root, open PowerShell and run:

```powershell
.\training\install_capture_env.ps1
```

This creates `training/.venv-capture` and installs the capture-only dependency
from `training/requirements-capture.txt` (Pillow). No AWS keys, tokens, or
other credentials are installed by this script.

The collector and helper scripts can then be called using:

```powershell
$Python = ".\training\.venv-capture\Scripts\python.exe"
& $Python .\training\gather_missing_data.py --help
& $Python .\training\prepare_dataset.py --help
& $Python .\training\upload_dataset.py --help
```

## 3. Ability image capture

The normal in-app path writes the app's model-gap export and starts
`training/gather_missing_data.py` with these arguments:

- `--gaps-file <userData>/training-data/model-gaps.json`
- `--output-dir <userData>/training-data/ability-captures`
- `--capture-url http://127.0.0.1:58874`

The Python collector calls the app's dev-only `GET /capture/game` and
`GET /layout?resolution=WxH` endpoints. The capture endpoint requires a live
Dota 2 game window and returns a game-relative frame. Coordinates come from the
same layout resolver as the app's scan path. If the game window or a matching
layout is unavailable, the collector stops instead of cropping the desktop or
guessing coordinates.

For a separate verified target list (for example, after a future official Bex
data verification), use a JSON file with this schema:

```json
{
  "schemaVersion": 1,
  "verificationStatus": "verified",
  "gamePatch": "7.42a",
  "source": {
    "kind": "dota_client_data",
    "url": "https://example.invalid/replace-with-real-source"
  },
  "verifiedAt": "2026-12-18T10:00:00Z",
  "targets": [
    {
      "ability": "verified_ability_internal_name",
      "hero": "hero_internal_name",
      "abilityOrder": 1,
      "isUltimate": false
    }
  ]
}
```

The example URL and ability are placeholders, not real game evidence. A valid
file must point to a real HTTPS Valve/client source or Valve patch note. The
collector rejects records marked `needs_retest`, `community_patch_report`,
or other community-only evidence. This prevents a Reddit report from silently
becoming a classifier class.

Run the CLI with real verified data on a single line:

```powershell
& $Python .\training\gather_missing_data.py --targets-file .\verified-targets.json --game-patch 7.42a --output-dir "D:\ADP-data\ability-captures" --capture-url http://127.0.0.1:58874
```

Only run it after replacing the target list with independently verified
identifiers and the exact installed patch.

## 4. Hero model portrait tiles

Model tiles are a separate signal from the ability classifier:

- source rectangles: `models_coords` from the current game-resolution layout;
- image format: 48×48 RGB PNG;
- destination: `app.getPath('userData')/model-tiles/<hero>/*.png`;
- purpose: template matching for identifying hero portraits on the draft board;
- never included in the ability-classifier ZIP or the 96×96 training splits.

Run `dev:runModelsGather` from the development app, or:

```powershell
& $Python .\training\gather_missing_data.py --mode models --sets 24 --models-export-dir "D:\ADP-data\model-tiles" --capture-url http://127.0.0.1:58874
```

The 12-position mapping must be confirmed for each screenshot. Files are
resumable and are not deleted by the guided collector. Existing PNGs are
included when the target count is calculated.

## 5. Prepare a complete classifier dataset

The baseline must contain every class currently shipped in
`resources/model/class_names.json`. This is a hard safety check: adding Bex
must not accidentally remove the existing classifier's other classes.

The baseline can be either:

- legacy flat class directories: `<baseline>/<ability>/*.png`; or
- a complete `train/<ability>`, `validation/<ability>`,
  `test/<ability>` tree.

Example:

```powershell
& $Python .\training\prepare_dataset.py --baseline-dir "D:\DotaTraining\tf_training_data" --captures-dir "D:\ADP-data\ability-captures" --output-dir "D:\ADP-data\dataset" --class-names .\resources\model\class_names.json --dry-run
```

Review the report. Then repeat without `--dry-run` to write the dataset.
The output directory must not already exist. Replace D:\ADP-data in these examples with a private local data folder; do not store capture data in Git. For flat legacy baselines the
script deterministically creates 80/10/10 splits after SHA-256 deduplication.
For captured samples, all images from one game session stay in one split.
A new ability class must have distinct images in each split; if icons remain
pixel-identical across captures, collect genuinely different real captures
(for example from different board positions or supported resolutions) rather
than copying duplicates into the test set.

The final directory must pass the same preflight as `training/train.py`:
`train/`, `validation/`, and `test/` must have identical non-empty class
folders. The generated manifest records the split assignment for every capture
session and image counts per class.

## 6. Package and upload

The uploader validates the dataset layout, writes
`training_data/archives/dataset-vN.zip` by default, embeds a versioned
`manifest.json`, and uses the AWS CLI credential chain. It does not accept
secret access keys as command-line options and does not write credentials.

```powershell
& $Python .\training\upload_dataset.py --data-dir "D:\ADP-data\dataset" --version 27 --dry-run
```

Inspect the archive and report, then upload by rerunning without `--dry-run`.
The interactive uploader displays the archive hash and destination and then
requires the operator to type `UPLOAD` before making any AWS request. In a
non-interactive run, the explicit `--confirm-upload` flag is required. The
default bucket is the existing training bucket used by the project; it can
be overridden through `AD_DATASET_BUCKET` or `--bucket`. AWS CLI must be
installed and authenticated on the local machine. Use a configured profile
with `--profile <name>` where appropriate.

The uploader refuses to overwrite an existing `datasets/dataset-vN.zip`
object unless `--allow-overwrite` is explicitly supplied. After upload, it
checks the remote object size and SHA-256 metadata. A successful upload is not
the same as a successful model training run.

## 7. Bex readiness gate

Bex is not yet a verified classifier class. The current compatibility catalog
contains community-reported ability names with `needs_retest` provenance; that
is not sufficient for a production class label.

Until real Valve/client evidence confirms the exact hero and draftable ability
identifiers:

- do not create a verified-target manifest for those abilities;
- do not add them to `resources/model/class_names.json`;
- do not fabricate icon crops, training samples, hero stats, or model weights;
- do not claim that a 48×48 portrait tile alone enables Bex recognition.

A future verified Bex target manifest can be used with `--targets-file`.
However, a model cannot be trained from Bex examples alone: the complete
existing class baseline must be preserved, each new ability must satisfy the
session/split checks, the trainer must be fine-tuned, and the shipped FP16 ONNX
artifact must pass `training/gate.py`.

## 8. Training and release contract

See `training/train.py`, `training/gate.py`, and
`.agents/skills/ml-and-data-pipeline/SKILL.md` for the detailed trainer rules:

- input contract: raw 0–255 float32 `[N,96,96,3]`; normalization lives inside
  the exported graph;
- FP16 ONNX only; no INT8 quantization;
- always fine-tune the top MobileNetV2 block with `--fine-tune`;
- inspect per-class recall, confusions, low-confidence crops, and the actual
  converted ONNX artifact;
- the gate's default minimum aggregate test accuracy is 97%.

**Do not change `package.json` version** as part of model-data collection.
The current retraining workflow still has release/PR automation that must be
reviewed separately before dispatch. The upload script does not invoke it.

## 9. What is not restored

The previous sibling toolset also contained diagnostic draft cycling,
Tag Lab site import/export, and additional community-label curation utilities.
Those functions are not silently replaced by the guided image collector.
`dev:runDiagnosticCycle` and `dev:analyzeDiagnostics` still refer to the
optional sibling `../ad_data_gather_script` checkout. Tag Lab sync and the
automated diagnostic harness require a separate scoped implementation.

## 10. Training details (`training/train.py`)

- Deterministic: seeded TensorFlow/NumPy/Python; class order is sorted train
  subfolders and is written to `class_names.json`.
- Preflight checks that all three splits have the same classes and supported
  images in every class folder.
- Uses inverse-frequency class weights, EarlyStopping with best-weights
  restore, no horizontal flip, and optional fine-tuning of the top
  MobileNetV2 block at a low learning rate.
- Exports the shipped FP16 ONNX artifact, not INT8. The regression gate checks
  the actual converted FP16 model on the test split and compares conversion
  accuracy against the Keras result.


## Bex & Bogg — Stage 3.27b capture and recognition gate

Bex's four reported Ability Draft pool abilities are added to the runtime SQLite DB as metadata-only rows. After a successful Windrun scrape, export `model-gaps.json` from the app's ML status panel. The export should include `bex_cosmic_horrors`, `bex_eldritch_grasp`, `bex_shriek`, and `bex_howling_mass` with hero `bex` and slot orders Q=1, W=2, E=3, R=0.

Capture only from a real Ability Draft board using the guided collector in ability mode. Confirm the full 12-hero board order for every capture session and repeat in at least three distinct games. For each match, run `training/gather_missing_data.py` with `--mode abilities --gaps-file <model-gaps.json> --heroes bex --samples-per-target 5 --game-patch 7.42a --session-id <match-id>`. Reuse the same output directory for all matches, but use a different actual match/session ID for every game. This provides at least five unique Q/W/E/R crops in each session; because the dataset splitter keeps an entire match in one split, the held-out test split then has at least five examples per new class. The collector confirms all 12 pool heroes for each frame. Do not copy, relabel or reuse image crops across sessions: exact duplicate normalized crops are rejected to prevent leakage. Capture real variation from supported resolutions/presentation when identical crops recur.

Prepare the combined dataset with `training/prepare_dataset.py` using the full existing classifier baseline and the shared ability-capture directory. Confirm all four Bex classes appear in train, validation and test and that the prepared manifest assigns whole sessions to splits.

The FP16 ONNX regression gate applies to every class added relative to the shipped model: at least five held-out test crops and at least 90% per-class recall. The top MobileNetV2 block must also be fine-tuned, via the retrain workflow's `fine_tune=true` input. The existing overall accuracy and FP16 conversion-drop gates still apply. New labels are not committed to `resources/model/class_names.json` and no ONNX model is replaced until all gates pass. The current shipped model remains unchanged until then.

Bex model-portrait templates are collected separately with models mode, not added to the ability classifier dataset. Run `training/gather_missing_data.py --mode models --heroes bex --sets 24 --models-export-dir <userData>/model-tiles --game-patch 7.42a --session-id <match-id>` while Bex is actually present among the 12 model tiles in the Ability Draft pool. Confirm the 12-hero order for each frame and capture across real matches/board positions until 24 unique tiles exist. The collector writes directly to `<userData>/model-tiles/bex/` with a `.capture-manifest.jsonl`; no manual move is required. The live matcher consumes these authentic tiles from that user-data directory and compares Bex against other hero templates. Do not generate or reuse another hero's portrait crops.
