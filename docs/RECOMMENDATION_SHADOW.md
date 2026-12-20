# Recommendation Shadow / Runtime Parity — Stage 3.19

## Goal

Stage 3.19 introduces a read-only adapter from the accepted live Ability Draft scan state to the schema-v2 recommendation evaluator. It records side-by-side diagnostics against the existing recommendation order without changing a score, top-tier result, overlay payload, DraftStore value, streamer payload, or user-facing control.

This is an integration and instrumentation stage, not the cut-over to the new evaluator.

## Data flow

1. `recommendation-profile-service.ts` loads the generated `resources/data/current/ability_profiles.json` and `hero_profiles.json` artifacts at startup.
2. `recommendation-profile-index.ts` parses the schema-v2 documents into immutable-by-contract lookup maps. Ability profile keys use the generated stable ability IDs. Hero profiles are indexed by both the stable profile ID and the live catalogue's internal hero name.
3. Invalid profile records are omitted and counted. Unknown functional tags are dropped and counted. Missing/invalid artifacts disable the shadow evaluator; the adapter never silently substitutes the legacy `ability_tags.json` dataset.
4. `scan-processor.ts` builds an ephemeral shadow input from the accepted, contamination-guarded selected slots, the actual remaining pool, positive model-seat attribution, global ability statistics, and empirical Windrun synergy lifts.
5. The shadow evaluator receives the same ten player seats used by the draft screen. Rows 0–4 and 5–9 form the two teams. `hero_order` is the player-seat index; a model is assigned to a player only through an explicit model assignment or the already selected local model. Unassigned pool models remain unknown.
6. The existing legacy top-tier order is compared with the shadow order. Coverage, disabled reason, disagreement, legacy rank in the shadow list, and team-need states are returned as an internal report.
7. `scan-processing-service.ts` writes a bounded local log snapshot only when the report changes. It never forwards the report to renderers or broadcast consumers.

## Inputs and evidence rules

### Candidate pool and ability statistics

The only shadow candidates are abilities present in the accepted, unpicked scan pool. Candidate statistical score uses `calculateConsolidatedScore` with the global Windrun win rate and pick position. It does not import the current live/personal/role score, so the comparison keeps independent factors separate.

An ability omitted from the observed pool cannot become a shadow pick. Missing profile rows are blocked by the recommendation evaluator and surfaced in coverage diagnostics.

### Ability and model synergies

Ability synergy uses measured `synergyIncrease` (lift over baseline), not the raw pair win rate. If multiple own-pick pair rows support a candidate, the lift is sample-weighted by `numPicks`. A missing lift is omitted rather than replaced with a positive-looking win rate.

Model synergy uses the corresponding empirical hero–ability lift and sample count for the selected/positively attributed model. The database repository exposes the lift alongside its existing display fields; this does not change legacy tooltip or top-tier logic.

### Team context

The accepted picked abilities are grouped by their `hero_order` player index and then split by side. Unknown/unreadable slots are not guessed into an ability identity. Team needs are derived only from currently active role positions. For a multi-position selection the adapter does not invent a single position; evaluator role-specific hard gates remain inactive until there is one unambiguous active role.

### Profile review and patch safety

The evaluator retains its Stage 3.16 gates:
- unknown Ability Draft availability is a warning, not a rejection;
- missing profile coverage is a blocker for that candidate;
- migrated/unreviewed semantics do not become hard constraints;
- role/model/requirement/deny constraints require explicit review for a concrete patch and at least medium confidence;
- model-inert checks additionally require a reviewed model profile;
- conditional `with` tags are resolved against the same player's picks;
- upgrade-gated tags are suppressed unless the corresponding item upgrade is positively observed.

Profile parser diagnostics are explicit. A missing file, unsupported schema version, malformed review provenance or missing local My Spot disables the shadow rather than producing a misleading comparison.

## Report contract

`RecommendationShadowReport` is part of `ScanProcessorOutput` only. It contains:
- evaluator state and disable reason;
- live pool and profile coverage counts;
- legacy first ability, shadow first ability, first-pick agreement and legacy rank in the shadow list;
- compact shadow top-pick IDs with rank, score-factor breakdown, profile confidence, reason keys, warnings and empirical evidence;
- a bounded list of blocked candidates and their explicit blocking reasons;
- top-8 legacy/shadow Jaccard overlap alongside first-pick agreement and legacy rank;
- team-need state and supply counts;
- missing/unreviewed profile counts for picked/pool abilities.

It is deliberately absent from `OverlayDataPayload`, IPC maps, DraftStore, Twitch/stream projections and user settings.

## Parity criteria and next stage

Stage 3.19 proves that the evaluator can consume real scan facts conservatively and exposes measurable disagreement. It does **not** declare parity or justify cut-over.

Before any UI/runtime scoring migration:
1. collect replayable draft fixtures across different draft phases, both team sides, known/unknown My Spot, missing OCR rows, model-seat ambiguity, different model picks and actual pool depletion;
2. compare candidate membership, first pick, top-k overlap, block reasons and reason provenance across those fixtures;
3. validate selected mechanical restrictions on patch-reviewed profiles and ensure unreviewed semantics stay neutral;
4. document tolerated differences and thresholds, and obtain explicit approval for a separate shadow-to-runtime promotion stage.

Until those checks pass, the legacy score and overlay remain the sole user-visible behavior.

## Stage 3.20 — Synthetic replay parity corpus

Stage 3.20 adds a deterministic contract corpus under `tests/unit/core/domain/recommendation-replay-fixtures.ts` and replays each case through the same pure `buildRecommendationShadow` boundary used by the live adapter.

The eight synthetic scenarios cover:
- Radiant opening with a known local model;
- Dire mid-draft with both teams represented, explicit model-seat assignments and an enemy deny-partner whose profile is missing;
- a late draft with a depleted one-ability pool, unreadable OCR slots and an unreviewed role restriction;
- unknown My Spot, where comparison must disable;
- conflicting claims on one model tile, where model-inert restrictions must remain inactive;
- an observed candidate with no functional profile;
- an upgrade-derived requirement without a confirmed local Shard;
- the same requirement with positively observed local Shard ownership.

The corpus pins these deterministic contract metrics: **7 ready / 1 disabled fixtures**, **4/7 first-pick agreements**, **5/7 mean top-8 Jaccard**, **13 observed candidate rows**, **12 candidates with profiles**, **11 eligible candidates**, and **2 blocked candidates**. It also checks enemy-side reason provenance, missing-profile diagnostics, profile confidence, and GSI upgrade gating.

> These fixtures are synthetic test inputs, not recorded match histories. Their agreement rate and overlap are test baselines only; they are not evidence of live recommendation quality or migration parity. A separate collection of real accepted-scan/replay traces is still required before evaluating promotion thresholds or proposing a runtime cut-over.

No production scoring, candidate ordering, profile artifact, overlay payload, IPC, DraftStore or stream projection changes in this stage.

## Stage 3.21 — Opt-in local replay capture

Stage 3.21 can write replayable inputs from accepted scans, but capture is **off by default** and only available in unpackaged development builds.

Enable it in PowerShell before starting the development app:

~~~powershell
$env:ABILITY_DRAFT_REPLAY_CAPTURE = '1'
npm run dev
~~~

Files are written locally to **<userData>/recommendation-replays/**. The recorder only accepts a ready shadow evaluation and writes when its normalized input changes. Each snapshot stores:
- the current game patch and the referenced schema-v2 ability/hero profile rows;
- ten-seat ability ownership, the observed remaining pool, model-seat assignments and the local player's confirmed GSI upgrades;
- independent empirical candidate signals and the legacy/shadow baseline report.

It does **not** store screenshots, raw OCR text, player names, Steam/account IDs, match IDs, filesystem paths or network destinations. It does not upload data. Writes are atomic, consecutive duplicates are ignored, and retention is capped at **30 captures per app launch / 100 local files**.

The capture service is diagnostic-only. It captures a ready shadow report or the explicit `my_spot_unknown` disabled state when a profile index is available. It does not turn a disabled shadow into an evaluated ranking and does not feed snapshots back into live scoring, overlay, IPC, DraftStore or streamer projections. Captures are useful as real-match evidence only after a maintainer has inspected the files and confirmed the expected privacy/content boundary; synthetic fixtures must remain a separately labelled test corpus.

## Stage 3.22 — Offline replay audit

The offline audit re-runs accepted runtime captures through the same pure recommendation evaluator and compares the resulting report against the baseline embedded at capture time.

Run it from PowerShell after Stage 3.21 has collected local files:

~~~powershell
npm run data:recommendation-replays:audit -- --input "$env:APPDATA\ability-draft-plus\recommendation-replays" --format markdown --output .\recommendation-replay-audit.md
~~~

The input may be a capture directory or a single JSON file. The command only reads replay JSON files, does not contact the network, does not modify captures, and does not require Electron or the game to be running. It excludes files that lack the explicit accepted-runtime-scan capture marker, so synthetic fixtures are never silently counted as real matches.

The report includes exact replay reproducibility, legacy-versus-shadow first-pick agreement, mean top-8 Jaccard, candidate profile coverage, blocked-candidate rate and per-patch breakdowns. It also reports malformed, unsupported, unverified and non-reproducible captures by filename.

A zero-mismatch report proves deterministic replay only. Recommendation quality, match outcomes, data correctness and runtime promotion remain separate review questions; this audit does not apply promotion thresholds or switch live scoring.


## Stage 3.23 — Real-match evidence and capture quality

Stage 3.23 extends the local replay record to schema version 2. Schema-v1 files remain replayable by the offline audit; because they do not have a draft-session token or context metadata, they are counted as legacy unsegmented captures and are excluded from context segmentation.

Each new accepted-runtime snapshot adds only normalized context:

- **Draft phase** is derived from a connected GSI hero-selection clock and the shared serpentine turn schedule. Preview / round 1 is opening, rounds 2–3 are midgame, and rounds 4–5 are late. Outside hero selection, with a missing clock, or without a connected GSI snapshot, phase is unknown.
- **Team side** is derived from the known My Spot scan row (0–4 Radiant, 5–9 Dire). When My Spot is unknown, both side and spot state remain unknown.
- **My Spot state** is recorded as known/unknown; the capture does not infer a player's row. When My Spot is unknown but the profile index is available, Stage 3.23 records the accepted scan with the existing `my_spot_unknown` disabled report and an empty candidate list. It does not run extra synergy queries or invent a first pick; first-pick and Jaccard metrics remain n/a for that observation.
- **Pool completeness** counts accepted remaining pool slots with a recognized ability name versus anonymous/unreadable slots. A zero-slot pool is unknown; any unreadable remaining slot makes it partial. The report does not invent ability IDs for missing OCR.
- **Model attribution** counts only positively picked model tiles with an unambiguous player assignment, including an explicit local My Model selection when the selected tile is also confirmed picked. Its state is complete, partial, unknown, or not_started.
- **Game patch** remains the profile index's pinned current patch, as in schema v1.

A random UUID is generated locally when a new scan session begins and copied into that session's captures. It is an opaque *draft-session token*, not a Dota match ID, Steam/account ID, or player identifier. It is used only to group repeated snapshots from one local draft session; it is not shown as a match identity and is never uploaded.

The offline report adds segmentation by draft phase, team side, My Spot state, pool completeness, model attribution, and patch. It distinguishes raw snapshot counts from unique local draft sessions. Session-weighted rates first average observations within each draft session, then give each session one vote, so repeated rescans do not inflate the session denominator. Legacy schema-v1 captures remain visible in overall replay metrics but do not become fabricated sessions.

The Evidence Quality section counts unknown, partial, complete, and not-started states. Missing GSI, unreadable OCR, missing model attribution, or unknown metadata stay explicit. These fields are descriptive data-quality dimensions only; they are not recommendation thresholds or promotion criteria. The audit remains offline/read-only, synthetic fixtures remain excluded, and no scoring, ranking, overlay, IPC, or streamer behavior changes.
