# Mechanic shadow comparison — 7.42a

**Status:** Stage 3.25 implementation complete; diagnostic-only.  
**Last reviewed:** 2026-12-21  
**Current implementation:** [PR #13 — Canonical Interaction Shadow Diagnostics](https://github.com/Senecasan/ability-draft-plus/pull/13)  
**Validated code commit:** `f7f007bb1e79328cdec9d7cadd735efa930d58ef`  
**Canonical schema:** `MECHANIC_FACT_SCHEMA_VERSION = 1`  
**Shadow report schema:** `MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION = 4`

## Purpose and safety boundary

The shadow comparator runs the legacy draft-plan and pair matchers alongside the canonical mechanic-fact matcher/composer and records comparable differences plus a separate inventory of all canonical matcher families.

It does not choose a winner, rewrite a recommendation, modify score/rank/cutoffs, reorder candidates, or add mechanic data to the overlay payload.

The comparator is returned only as an internal `ScanProcessorOutput.mechanicShadowComparison`. Main writes a local `electron-log` entry when the diagnostic snapshot changes. Repeated identical snapshots are deduplicated for the lifetime of the scan-processing service. No discrepancy or matcher report is sent to the renderer, overlay, streamer, remote API, or analytics service.

## Canonical matcher inventory

Stage 3.25 inventories all eight `MechanicInteractionKind` families, including kinds with zero observed matches. Each kind has a support marker and reports raw unique matcher-result count, deduplicated semantic ability-edge count, direction, source/candidate owner-role combinations, confidence, parity classification, and reasons outside parity.

| Canonical matcher kind | Current legacy counterpart | Stage 3.25 treatment |
|---|---|---|
| `unit_recipient` | `controlledUnits` | Comparable only for direct friendly drafted source → remaining friendly pool candidate with the expected ownership |
| `status_follow_up` | `statusFollowup` | Comparable only for direct friendly drafted status source → remaining friendly pool follow-up |
| `dispel_counter` | `statusCounter` | Comparable only for enemy-drafted status source → remaining friendly pool cleanse/dispel |
| `event_reaction` | Legacy ability pair interaction | Comparable only for direct friendly drafted damage source → remaining friendly pool listener, grouped by damage mechanism |
| `resource_interaction` | None | Canonical-only when the typed relationship and same-player ownership are valid |
| `ability_grant` | None | Canonical-only when exact granted-ability identity and same-player ownership are valid |
| `cooldown_interaction` | None | Canonical-only when the exact reset relation is valid; explicit target-side exclusions veto a match |
| `ability_dependency` | None | Explanatory-only dependencies are excluded from numeric parity; any other valid actor-local result has no legacy comparator and remains canonical-only |

The legacy comparison is intentionally limited to the four families with a defensible existing counterpart. It is not a complete mechanical ground truth.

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

## Current limitations and next parity increment

Stage 3.25 establishes a complete matcher-family inventory and isolates the edges that can safely be compared with the current legacy engine. The next parity increment should formalize a family-by-family contract and improve evidence traceability for comparable edges.

The current comparator's edge identity is still largely boolean: it checks whether the same family/source/candidate (and damage mechanism for event pairs) exists on both sides. `EdgeRecord` retains match IDs and a confidence value, while the returned discrepancy record does not yet expose the full canonical fact/evidence trace. In particular, agreed edges are omitted from the discrepancy array, so their conditions, source fact IDs, owner metadata and evidence URLs are not available as a parity audit record.

A follow-up stage should, without inventing legacy behavior:

1. Define one exhaustive parity contract entry for each matcher kind, including legacy counterpart (or none), accepted direction, source/candidate owner roles, required provenance and the treatment of explanatory-only results.
2. Keep the four existing legacy comparators and explicitly mark all other families canonical-only or not-comparable as appropriate.
3. Preserve canonical fact IDs, matcher kinds, owner metadata, conditions, evidence URLs and confidence on each semantic edge.
4. Emit a bounded comparable-edge audit (including agreed edges) separately from discrepancy samples.
5. Keep raw match totals, semantic-edge totals, comparable-edge totals and FP/FN totals distinct.
6. Add fixtures for each contract row, mixed fact-pair aggregation, agreed-edge evidence retention, and unsupported-family isolation.

This remains diagnostic-only. It does not authorize a new legacy comparator without a real legacy equivalent, player-facing output, score/rank changes, or runtime cut-over.

## Independent evaluation

This shadow report is not an independent evaluation set. A separately reviewed positive/negative fixture corpus and real local replay evidence are still required before any quality claim or promotion decision.

Stage 6 metrics in the historical plan (precision@K, false-positive rate and p50/p95 latency) should only be reported when there is a reviewed corpus and sufficient representative observations. Synthetic fixtures, shadow agreement and repeated scans from one draft session must not be presented as independent real-match evidence.
