# Mechanic shadow comparison — 7.42a

**Status:** Stage 3.7 shadow comparison slice implemented; output remains diagnostic-only.  
**Branch:** `work/stage-37-shadow-integration`  
**Canonical schema:** `MECHANIC_FACT_SCHEMA_VERSION = 1`

## Purpose and safety boundary

The shadow comparator runs the existing legacy draft-plan and pair matchers alongside the canonical mechanic-fact composer and records differences. It does not choose a winner, rewrite a recommendation, modify score/rank/cutoffs, or add data to the overlay payload.

The comparator is returned only as an internal `ScanProcessorOutput.mechanicShadowComparison`. The main process writes a local `electron-log` entry when the discrepancy snapshot changes. Repeated identical snapshots are deduplicated for the lifetime of the scan-processing service. No discrepancy report is sent to the renderer, overlay, streamer, remote API, or analytics service.

## Comparable families

| Legacy family | Canonical edge | Comparison scope |
|---|---|---|
| `controlledUnits` | `unit_recipient` | Direct friendly drafted source to a missing friendly pool ability |
| `statusFollowup` | `status_follow_up` | Direct friendly drafted status source to a missing friendly pool follow-up |
| `statusCounter` | `dispel_counter` | Enemy-drafted status source to a missing friendly pool dispel |
| Pair interaction | `event_reaction` | Friendly drafted damage source to a missing friendly pool listener, grouped by source damage mechanism |

An edge is identified by its family, source ability name and candidate ability name; pair edges additionally include the damage mechanism. Match IDs are retained for diagnosis. Multiple fact matches for the same edge are aggregated rather than counted as separate draft recommendations.

## Deliberately excluded from false-positive/false-negative counts

- **`attackCarry`:** each legacy inferred hint increments `unsupportedAttackCarryMatchCount`. It is not compared as a canonical false negative. The legacy heuristic remains unchanged and canonical attack-carry matching remains disabled.
- **Model innate display sources without a unique ability ID:** these increment `unresolvedLegacySourceMatchCount`. They are not translated from display prose into guessed ability names or facts.
- **Reverse and multi-step canonical plans:** canonical `pool_to_draft` plans are counted in `skippedCanonicalReversePlanMatchCount`. Only direct `draft_to_pool` edges are compared to legacy one-hop outputs.
- **Ownership-incompatible canonical edges:** edges whose owner roles do not represent the relevant self/opponent source and pool candidate are counted in `skippedCanonicalOwnershipMatchCount`.
- **Reverse legacy pair orientation:** the legacy engine can suggest a pool damage source when its listener is already drafted. The current canonical event matcher only compares a drafted damage source to a pool listener. Those legacy matches increment `skippedLegacyPairOrientationMatchCount`, not false negatives.
- **Unusable legacy pair records:** records with no event descriptor are counted separately as `unresolvedLegacyPairMatchCount`.

## Confidence and coverage interpretation

Each report includes context completeness and coverage blockers. At present, the ability fact provider reports a curated subset with legacy fallback, hero-model facts are not yet shipped, and the live patch may remain unknown when the Valve/Steam endpoint is unavailable. These conditions keep current reports **provisional**.

The comparator uses the terms `potentialFalsePositive*` and `potentialFalseNegative*`. It never labels a discrepancy as a confirmed model error while the relevant context or facts are incomplete. If the drafter identity or candidate pool is unknown, the report state is `not_comparable`; otherwise it is `partial` while coverage blockers remain.

`discrepancyCount` is the total number of edge discrepancies. The returned `discrepancies` array is capped (default 40) to bound local logs; aggregate counts are computed before truncation. The service logs at most 20 discrepancy examples per changed snapshot.

## Current limitations

This is a shadow collection mechanism, not the independent evaluation set. Its legacy side is an operational reference, not ground truth. In particular, missing ability facts, missing hero-model facts, unresolved display-name sources, unrepresented inventory/upgrade state, or an unknown patch can hide real edges or make apparently one-sided edges provisional.

Stage 6 must build a separately reviewed positive/negative fixture set from patch-pinned evidence, then calculate precision@K, false-positive rate, and p50/p95 latency. Shadow counts must not be used as a substitute for those evaluation metrics.
