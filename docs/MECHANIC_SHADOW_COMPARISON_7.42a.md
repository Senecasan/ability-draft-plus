# Mechanic shadow comparison — 7.42a

**Status:** Stage 3.26 implementation complete; diagnostic-only; GitHub Actions quality and build jobs passed.  
**Last reviewed:** 2026-12-21  
**Current implementation:** [PR #14 — Typed Parity Contracts & Evidence Trace](https://github.com/Senecasan/ability-draft-plus/pull/14), stacked on [PR #13 — Canonical Interaction Shadow Diagnostics](https://github.com/Senecasan/ability-draft-plus/pull/13)  
**Stage 3.26 validated code commit:** `bff1fd13508fcceff3c44bb0c30aa1b2ae8b0f2f`  
**Canonical schema:** `MECHANIC_FACT_SCHEMA_VERSION = 1`  
**Shadow report schema:** `MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION = 5`

## Purpose and safety boundary

The shadow comparator runs the legacy draft-plan and pair matchers alongside the canonical mechanic-fact matcher/composer and records comparable differences plus a separate inventory of all canonical matcher families.

It does not choose a winner, rewrite a recommendation, modify score/rank/cutoffs, reorder candidates, or add mechanic data to the overlay payload.

The comparator is returned only as an internal `ScanProcessorOutput.mechanicShadowComparison`. Main writes a local `electron-log` entry when the diagnostic snapshot changes. Repeated identical snapshots are deduplicated for the lifetime of the scan-processing service. No discrepancy or matcher report is sent to the renderer, overlay, streamer, remote API, or analytics service.

## Canonical matcher inventory

The Stage 3.25 inventory remains, with Stage 3.26 now deriving the inventory's matcher support marker and legacy-comparable families from one exhaustive typed `MECHANIC_INTERACTION_PARITY_CONTRACT`. All eight `MechanicInteractionKind` values are required contract keys, including kinds with zero observed matches. Diagnostics continue to report raw unique matcher-result count, deduplicated semantic ability-edge count, direction, source/candidate owner-role combinations, confidence, parity classification, and reasons outside parity.

| Canonical matcher kind | Current legacy counterpart | Stage 3.26 contract treatment |
|---|---|---|
| `unit_recipient` | `controlledUnits` | Comparable only for direct friendly drafted source → remaining friendly pool candidate with the expected ownership |
| `status_follow_up` | `statusFollowup` | Comparable only for direct friendly drafted status source → remaining friendly pool follow-up |
| `dispel_counter` | `statusCounter` | Comparable only for enemy-drafted status source → remaining friendly pool cleanse/dispel |
| `event_reaction` | Legacy ability pair interaction | Comparable only for direct friendly drafted damage source → remaining friendly pool listener, grouped by damage mechanism |
| `resource_interaction` | None | Canonical-only when the typed relationship and same-player ownership are valid |
| `ability_grant` | None | Canonical-only when exact granted-ability identity and same-player ownership are valid |
| `cooldown_interaction` | None | Canonical-only when the exact reset relation is valid; explicit target-side exclusions veto a match |
| `ability_dependency` | None | Explanatory-only dependencies are excluded from numeric parity; any other valid actor-local result has no legacy comparator and remains canonical-only |

The contract declares exactly four families with a defensible existing legacy counterpart. The other four matcher kinds do not gain a fabricated comparator; valid actor-local cases remain canonical-only and explanatory-only dependencies remain excluded. The legacy comparison is not a complete mechanical ground truth.

## Typed parity contract

`MECHANIC_INTERACTION_PARITY_CONTRACT` is the single exhaustive matrix for all eight matcher kinds. Each row declares matcher support, legacy family or `null`, accepted direction, required source/candidate owner roles, a known-current-patch requirement, required provenance, and explanatory-only treatment.

The four legacy mappings are:

| Matcher kind | Legacy family | Accepted source → candidate |
|---|---|---|
| `unit_recipient` | `controlledUnits` | `self` → `candidate` |
| `status_follow_up` | `statusFollowup` | `self` → `candidate` |
| `dispel_counter` | `statusCounter` | `opponent` → `candidate` |
| `event_reaction` | `ability_interaction` | `self` → `candidate`, with an exact damage mechanism |

`resource_interaction`, `ability_grant`, `cooldown_interaction`, and `ability_dependency` have no legacy family. The first three are actor-local canonical-only relationships; non-explanatory dependency matches are also canonical-only, while explanatory-only dependencies are excluded. Actor-local contracts require same-drafter identity rather than merely the same team side.

The diagnostic inventory's matcher-support values and the comparator's family iteration are derived from this contract. A new `MechanicInteractionKind` therefore requires an explicit contract entry at compile time. The existing semantic edge keys and FP/FN counters remain unchanged.

## Comparable-edge evidence audit

Report schema v5 adds a separate bounded `comparableEdgeAudit` for the four supported legacy families. Each entry is `agreed`, `canonical_only`, or `legacy_only`. This is distinct from the matcher inventory classification and from the bounded discrepancy sample: in particular, agreed edges appear in the audit even though they remain absent from the discrepancy array.

The audit retains canonical matcher kinds, raw match IDs, source/candidate fact IDs and ability IDs, owner IDs/roles, deduplicated typed conditions and evidence URLs, and the weakest confidence across the fact matches that make up the semantic edge. Pair edges retain their damage mechanism as comparison detail. Multiple fact-pair matches for the same semantic edge are deduplicated and emitted in deterministic order.

The audit summary counts all comparable edges and their three states before applying the default 100-entry cap. `edgesTruncated` indicates whether entries were omitted; it does not change aggregate counts.

Legacy records do not supply canonical source/candidate fact IDs, typed conditions, evidence URLs or owner IDs. The audit explicitly marks those legacy-side fields as unavailable. Where a legacy edge exists, owner roles are labelled `membership_only` because the comparator validates membership against drafted/enemy/pool sets; the legacy output does not emit canonical owner-role metadata. These gaps are not treated as parity failures and are not filled with inferred data.

## Diagnostic classifications

Each deduplicated semantic edge is assigned one of four classifications:

- **`legacy_comparable`** — a direct one-hop relationship has a documented legacy equivalent, current patch provenance is known, and source/candidate ownership and orientation satisfy that family's comparison contract.
- **`canonical_only`** — a valid typed canonical relationship has no legacy equivalent, including valid teammate-origin relationships that the legacy system does not model.
- **`not_comparable`** — required owner or current-patch provenance is unknown, direction cannot be established, or the path is reverse/pool-to-pool and has no one-hop legacy counterpart.
- **`excluded`** — the match is explicitly explanatory-only or an owner identity/role mismatch makes the relationship ineligible.

All results outside legacy parity are grouped by reason. Canonical-only, not-comparable, and excluded results never enter the legacy false-positive/false-negative counters.

## Edge identity, deduplication and bounded output

A raw matcher result is identified by its matcher result ID. A semantic edge is deduplicated by matcher kind, source/candidate ability identity, and normalized source/candidate owner identity. Distinct fact pairs or repeated graph paths can therefore contribute fact IDs to one semantic relationship without creating multiple draft recommendations.

The composer retains all unique matcher results observed during graph traversal independently of the capped returned plan list. This prevents the default plan limit from silently reducing diagnostic inventory. The report separately indicates when the graph-search safety cap prevented further matcher calls.

Canonical-only examples are sorted deterministically and capped (default 20). Aggregate counts are computed before example truncation. Each retained example includes matcher kind, direction, ability names, fact IDs, owner identity/roles, weakest confidence, conditions, evidence URLs and a reason. The diagnostic summary distinguishes example truncation from graph-search truncation.

The legacy discrepancy array is also bounded (default 40); Main logs at most 20 discrepancy examples per changed snapshot. Aggregates are computed before truncation.

## Legacy comparison scope

The current legacy-comparable families are:

| Legacy family | Canonical edge | Comparison scope |
|---|---|---|
| `controlledUnits` | `unit_recipient` | Direct friendly drafted source to a missing friendly pool ability |
| `statusFollowup` | `status_follow_up` | Direct friendly drafted status source to a missing friendly pool follow-up |
| `statusCounter` | `dispel_counter` | Enemy-drafted status source to a missing friendly pool dispel |
| Pair interaction | `event_reaction` | Friendly drafted damage source to a missing friendly pool listener, grouped by source damage mechanism |

An edge is currently keyed by its family, source ability name and candidate ability name; pair edges additionally include the damage mechanism. Match IDs are retained for diagnosis. Multiple fact matches for the same semantic edge are aggregated rather than counted as separate draft recommendations.

### Deliberately excluded from false-positive/false-negative counts

- **`attackCarry`:** each legacy inferred hint increments `unsupportedAttackCarryMatchCount`. It is not compared as a canonical false negative. The legacy heuristic remains unchanged and canonical attack-carry matching remains unsupported.
- **Unresolved legacy display sources:** model-innate display names without one unique stable ability identity increment `unresolvedLegacySourceMatchCount`. Display prose is not translated into guessed ability names or facts.
- **Reverse canonical orientation:** `pool_to_draft` results increment `skippedCanonicalReversePlanMatchCount`; they are not counted as one-hop parity errors.
- **Pool-to-pool/multi-step edges:** intermediate graph edges without a one-hop legacy counterpart increment `skippedCanonicalMultiStepPlanMatchCount`. A separate direct draft-to-pool edge remains eligible for comparison even if it also participates in a longer composed plan.
- **Ownership mismatch:** source/candidate roles or explicit owner identities that do not satisfy the relationship contract increment `skippedCanonicalOwnershipMatchCount` when excluded.
- **Explanatory-only dependencies:** these increment `skippedCanonicalExplanatoryMatchCount` and do not enter numeric parity.
- **Reverse legacy pair orientation:** the legacy engine can suggest a pool damage source when its listener is already drafted. The canonical event comparison currently accepts drafted damage source → pool listener only. Those legacy matches increment `skippedLegacyPairOrientationMatchCount`, not false negatives.
- **Unusable legacy pair records:** records with no event descriptor are counted separately as `unresolvedLegacyPairMatchCount`.

## Confidence and coverage interpretation

Each report includes context completeness and coverage blockers. The ability fact provider still reports selective curated coverage with legacy fallback; hero-model fact coverage is incomplete; and the authoritative current patch may remain unknown when the Valve/Steam lookup is unavailable. These conditions keep reports partial or not-comparable.

The comparator uses `potentialFalsePositive*` and `potentialFalseNegative*`, not confirmed error labels. It never treats a discrepancy as a confirmed model error while the relevant context or facts are incomplete. If the drafter identity or candidate pool is unknown, the overall report is `not_comparable`; otherwise coverage blockers make it `partial`. A report is `comparable` only when the required context and coverage blockers are absent.

Unknown is not false. Missing fact coverage is not evidence that an interaction does not exist. Synthetic positive reset fixtures validate matcher logic only; they do not establish an in-game positive Rearm reset fact.

## Current limitations and validation boundary

Stage 3.26 now formalizes the existing comparator contract and exposes a bounded canonical evidence trace for comparable edges. It does not resolve the remaining source-data limitations:

- The curated fact registry is selective and can fall back to legacy adapters; missing facts remain unknown.
- The authoritative current patch may remain unavailable, which keeps affected findings not-comparable.
- The legacy output does not contain typed fact identity, conditions, evidence URLs or owner IDs. The audit marks these fields unavailable rather than comparing them as if they were emitted.
- The four legacy families remain an operational compatibility reference, not a complete mechanical ground truth.
- Synthetic fixtures validate report and comparator behavior; they do not prove gameplay facts or real-match correctness.

The added tests cover exhaustive contract keys and the four existing counterpart mappings, agreed legacy/canonical evidence, canonical-only and legacy-only audit states, provenance aggregation across multiple fact pairs, weakest confidence, missing canonical provenance, and aggregate-before-truncation behavior. Existing FP/FN fixture counts remain the compatibility baseline.

Stage 3.26 remains diagnostic-only. It does not add a legacy comparator without a real counterpart, player-facing output, score/rank changes, or runtime cut-over. PR #14 is open as Draft. GitHub Actions run [#50725016265](https://github.com/Senecasan/ability-draft-plus/actions/runs/50725016265) / run 1190 passed both quality and build jobs, including typecheck, lint, formatting, all data audits, unit tests, app build, E2E, Windows installer packaging, and artifact upload. The run uploaded `windows-installer` (artifact ID `17406647052`, 479,396,685 bytes) and `npm-security-audit`.

## Independent evaluation

This shadow report is not an independent evaluation set. A separately reviewed positive/negative fixture corpus and real local replay evidence are still required before any quality claim or promotion decision.

Stage 6 metrics in the historical plan (precision@K, false-positive rate and p50/p95 latency) should only be reported when there is a reviewed corpus and sufficient representative observations. Synthetic fixtures, shadow agreement and repeated scans from one draft session must not be presented as independent real-match evidence.
