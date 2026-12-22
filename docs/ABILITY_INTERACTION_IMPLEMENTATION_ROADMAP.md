# Ability Interaction System — Implementation Roadmap

**Document type:** Living implementation guide and development decision record  
**Last updated:** 2026-12-22  
**Stage 3.24 baseline:** bace757716e4241f887d768e0efd6bb7cc0938a9  
**Stage 3.25 base:** 3e4bca9018e5633e63725c9eed208ead34518637  
**Current implementation PR:** [#14 — Typed Parity Contracts & Evidence Trace](https://github.com/Senecasan/ability-draft-plus/pull/14)  
**Current roster onboarding PR:** [#15 — Bex Runtime Roster Metadata](https://github.com/Senecasan/ability-draft-plus/pull/15)  
**Bex Ability Draft database/recognition readiness:** [#16 — Bex Ability Draft DB & recognition gates](https://github.com/Senecasan/ability-draft-plus/pull/16)  
**Bex canonical mechanic fact:** [#17 — Bex Mouth of Madness fact](https://github.com/Senecasan/ability-draft-plus/pull/17)  
**Previous stage PR:** [#13 — Canonical Interaction Shadow Diagnostics](https://github.com/Senecasan/ability-draft-plus/pull/13)  
**Conceptual specification:** [ABILITY_INTERACTION_SYSTEM_DESIGN.md](ABILITY_INTERACTION_SYSTEM_DESIGN.md)

> This document records what is implemented, what is only partially covered by data, and the order in which the remaining system should be built. It supplements the conceptual design; it does not authorize runtime cut-over.

## 1. Mission and scope

Build a deterministic, evidence-backed Ability Draft mechanic graph. A graph edge must explain a real relationship between typed facts, not merely a statistical correlation, shared tag, ability-name similarity, or hand-written hero-pair association.

The system must answer:

- What does an ability, model innate, model adaptation, or granted ability actually do?
- Which event, state, resource, unit, status, target, or owner is involved?
- Which other fact can use, benefit from, counter, consume, restore, reset, grant, or invalidate it?
- Is the interaction valid for the current Dota patch and Ability Draft mode?
- What is known, conditional, unknown, stale, rejected, or explicitly incompatible?
- Which facts and evidence justify the match, and which context is still missing?

The output is a mechanical explanation and a draft-time plan hypothesis. It is not, by itself, proof that a pick is strategically strong. Empirical Windrun data, functional profiles, hero-model synergy, team needs, and mechanic facts remain separate evidence channels.

## 2. Repository and PR status

As of 2026-12-21:

| Item | Status |
|---|---|
| Latest mechanic stage | Stage 3.26 (implemented; latest documentation head also passed CI) |
| Current roster stage | Stage 3.27a — Bex runtime metadata implemented; quality and Windows build CI passed on [PR #15](https://github.com/Senecasan/ability-draft-plus/pull/15), stacked on Stage 3.26 |
| Stage 3.26 latest-head CI | Run [#50726584152](https://github.com/Senecasan/ability-draft-plus/actions/runs/50726584152) / run 1192: quality and Windows build jobs passed on the documentation-only follow-up head |
| Stage 3.27a CI | Run [#50730769324](https://github.com/Senecasan/ability-draft-plus/actions/runs/50730769324) / run 1211: both quality and build jobs passed on PR #15 head `5a7fd1f`; Windows installer artifact uploaded |
| Branch | work/stage-326-typed-parity-contracts-evidence-trace |
| Stage 3.25 base | 3e4bca9018e5633e63725c9eed208ead34518637 |
| Stage 3.26 validated code commit | bff1fd13508fcceff3c44bb0c30aa1b2ae8b0f2f |
| PR | [#14](https://github.com/Senecasan/ability-draft-plus/pull/14), open, Draft; stacked on Stage 3.25 / PR #13 |
| Stage 3.25 PR | [#13](https://github.com/Senecasan/ability-draft-plus/pull/13), open, Draft, mergeable |
| Stage 3.24 PR | [#12](https://github.com/Senecasan/ability-draft-plus/pull/12), open, Draft, mergeable |
| Stage 3.25 CI | Run [#50652910644](https://github.com/Senecasan/ability-draft-plus/actions/runs/50652910644) / run 1178: quality and build jobs passed, including typecheck, lint, format, all data audits, unit tests, app build, E2E and Windows installer packaging |
| Stage 3.26 CI | [Run #50725016265](https://github.com/Senecasan/ability-draft-plus/actions/runs/50725016265) / run 1190: both quality and build jobs passed, including typecheck, lint, Prettier, audits, unit tests, app build, E2E, Windows installer packaging and artifact upload |
| main | Unchanged; no merge or runtime promotion |

Stages 3.14–3.26 have been developed as a stacked PR sequence. The active sequence includes PRs #1–#3 and #5–#14; PR #4 is a superseded/closed Stage 3.17 attempt. These PRs have not been merged into main. Always inspect the live GitHub state before making a merge or restack decision.

Stage 3.26 remains diagnostic-only and does not authorize runtime cut-over. Stage 3.27a is a separate roster-metadata slice; it does not promote the shadow mechanic or recommendation profiles.

## 3. Current architecture — verified implementation

### 3.1 Data and evidence layer

| Component | Responsibility | Current boundary |
|---|---|---|
| mechanic-fact-model.ts | Versioned atomic facts: sources, triggers, effects, targets, ownership, conditions, relationships, patch validity, evidence | Canonical fact schema v1 |
| mechanic-fact-validator.ts | Structural, enum, relationship, patch, and evidence validation | Invalid datasets fail closed |
| ability-interaction-fact-adapter.ts | Loss-aware conversion from reviewed legacy mechanic records to canonical facts | Missing legacy fields remain missing |
| mechanic-fact-dataset-provider.ts | Validates and indexes the shipped fact dataset by ability and hero model | Provides a MechanicFactsLookup |
| mechanic-facts-service.ts | Loads dataset + manifest in Main and resolves the authoritative current patch asynchronously | Missing/invalid dataset disables this provider; patch can remain unknown |
| MECHANIC_MIGRATION_INVENTORY_7.42a.md | Machine-generated inventory of encoded rules and fact dimensions | Inventory of repository data, not exhaustive game research |

The game-data catalogue/profile work in Stages 3.14–3.15 and the canonical mechanic-fact dataset are related but distinct data products. Dotaconstants/catalogue presence does not prove Ability Draft availability or an interaction. The mechanic fact dataset remains selective; the provider's legacy fallback is not a complete dossier.

### 3.2 Accepted scan snapshot and normalized draft context

The accepted scan path now has a typed mechanic input contract:

- mechanic-snapshot-contract.ts describes patch, model identity, four ability slots, recognition provenance, and quarantine.
- mechanic-snapshot-builder.ts builds the snapshot from accepted scan state.
- mechanic-draft-context-provider.ts builds the runtime context from the scan processor's accepted picks and remaining observed pool.
- mechanic-draft-context.ts represents self, teammates, opponents, and candidate pool separately, with known/partial/unknown completeness.
- ModelAssignment is the explicit bridge from a pool model tile to a draft player seat. Model ownership is not inferred by elimination or by matching an ability's source hero.

The context provider receives MechanicFactsLookup. It uses canonical facts when available and falls back, per ability, to the loss-aware legacy adapter when no canonical facts are supplied. It records that coverage as injected_with_legacy_fallback; this must never be reported as complete coverage.

The current patch is resolved only from the authoritative Valve/Steam patch provider. Until that lookup succeeds, patch state remains unknown and confidence must be downgraded. Network refresh is not performed by the matcher during every scan.

### 3.3 Canonical matcher and graph composer

The reusable matcher lives in mechanic-fact-matcher.ts. The implemented interaction kinds are:

| Matcher kind | Required evidence / matching rule | Important fail-closed behavior |
|---|---|---|
| status_follow_up | Exact status ID, exact status type, or explicitly reviewed status family | Broad role tags are not proof; target side and status semantics matter |
| dispel_counter | Status dispel class + candidate dispel strength + target side | Unknown, death-only, undispellable, wrong-side, or insufficient-strength cases do not match |
| unit_recipient | Created unit class/ownership + explicitly compatible recipient effect | Summon, illusion, clone, and other unit classes are not interchangeable |
| event_reaction | Typed damage event + source attribution + mechanism + target/status conditions | Unknown attribution or excluded damage properties are not wildcards |
| resource_interaction | Exact resource ID + explicit provider operation + explicit consumer operation | Same team is insufficient; the same positively identified drafter is required |
| ability_grant | Exact granted ability identity | No fuzzy name match; same-player ownership is required |
| cooldown_interaction | Explicit reset relation to an exact target ability | Unknown target is not a wildcard; exact target-side excludes_reset vetoes a match |
| ability_dependency | Explicit ability dependency and same-drafter pick state | A missing fact is not treated as proof the dependency is absent |

Stage 3.24 added explicit resource operations: generates, grants, restores, shares, uses, and consumes. The reviewed data records Rearm charge restoration and the Earth Spirit Stone Remnant grant/use/consume chain. Doom Devour's exact Rearm reset exclusion remains encoded.

Important evidence limitation: the current curated registry has no positive typed Rearm resets relationship. Positive reset matching is covered by a synthetic matcher fixture only. Do not describe that fixture as a verified gameplay fact or legacy-parity result.

The bounded graph composer is mechanic-plan-composer.ts:

- supports draft_to_pool and pool_to_draft orientations;
- traverses typed matcher edges and can use distinct facts from the same ability in adjacent edges;
- prevents an ability repeating within one path;
- aggregates the weakest confidence, evidence URLs, conditions, and fact IDs;
- defaults to at most three missing abilities and fifty plans;
- has an internal explored-path safety cap and reports truncation.

This is a graph-composition foundation, not complete coverage of all design plan templates.

### 3.4 Scan-path integration and shadow boundary

The Main process loads MechanicFactsService and passes its lookup into createScanProcessingService. processScanResults builds and returns:

- mechanicSnapshot;
- mechanicDraftContext and its canonical composition;
- mechanicShadowComparison;
- recommendation-shadow and replay diagnostics where enabled.

This means the canonical mechanic lookup is already injected into the accepted scan path. It is inaccurate to say that the scan path has no mechanic-fact integration.

The integration is diagnostic-only:

- it does not change legacy scoring, candidate order, score cutoffs, or recommendation selection;
- it does not add mechanic context or discrepancy details to OverlayDataPayload;
- it does not publish mechanic data through IPC, DraftStore, stream/Twitch projections, or renderer UI;
- Main logs changed shadow-comparison diagnostics locally and deduplicates unchanged snapshots.

recommendation-shadow.ts is a separate profile/statistics-based recommendation evaluator. Do not conflate its report with the canonical mechanic graph or the legacy-vs-canonical mechanic comparator.

### 3.5 Current legacy-comparison coverage

mechanic-shadow-comparison.ts currently compares these families where the old engine has a meaningful counterpart:

| Legacy family | Canonical family | Comparable scope |
|---|---|---|
| controlledUnits | unit_recipient | Direct friendly drafted source → remaining friendly pool candidate |
| statusFollowup | status_follow_up | Direct friendly drafted status source → pool follow-up |
| statusCounter | dispel_counter | Enemy-drafted status source → friendly pool cleanse/purge |
| Legacy damage pair | event_reaction | Friendly drafted damage source → friendly pool listener, grouped by damage mechanism |

Other paths are deliberately excluded from false-positive/false-negative counts, including reverse/multi-step plans, unsupported attack-carry hints, unresolved display-name sources, and ownership-incompatible edges.

**Stage 3.25 addresses this gap:** all canonical matcher kinds are inventoried separately from the legacy comparator. Resource, ability-grant, and cooldown relationships without a legacy counterpart are classified as canonical-only; they do not enter legacy FP/FN counters. Ability dependencies marked explanatory-only remain explicitly excluded.

## 4. Development history and what it established

| Stage | Implemented capability | What it proves — and does not prove |
|---|---|---|
| 3.14–3.15 | Patch-aware game-data builder and unified ability/hero profiles | Better identity, provenance, catalogue and profile contracts; not complete mechanical research |
| 3.16–3.18 | Transparent recommendation evaluator, team strategy, upstream watch | Separate shadow recommendation signals and read-only update monitoring; not mechanic parity |
| 3.19–3.20 | Recommendation shadow integration and synthetic replay parity corpus | Contract coverage and repeatable synthetic scenarios; not real-match performance |
| 3.21 | Opt-in local replay capture | Bounded local-only normalized snapshots; no default capture or upload |
| 3.22 | Offline recommendation replay audit CLI | Deterministic replay and descriptive aggregate reports; not correctness proof |
| 3.23 | Replay schema v2 and real-match evidence metadata | Phase/side/pool/model/session context can be recorded without player identifiers; data still has to be collected locally |
| 3.24 | Resource, ability-grant, cooldown interaction matcher | Generic canonical matcher families and resource-operation annotations; not full legacy parity |
| 3.25 | Canonical interaction shadow diagnostics | Every matcher family is inventoried; raw results, semantic edges, direction, ownership, confidence and parity eligibility are reported locally; no runtime behavior change |
| 3.26 | Typed parity contracts and evidence trace | One exhaustive typed contract drives the eight matcher families and four legacy mappings; comparable edges retain bounded canonical evidence including agreements; diagnostic-only |

Stages 3.20–3.23 create an evidence pipeline, but no real-match parity claim should be made until actual local captures are collected and audited. Synthetic fixtures remain a separate test population. Repeated scans from one draft session are not independent matches.

## 5. Current gaps and explicit unknowns

1. **Matcher-to-comparator gap:** Stage 3.26 formalizes the eight matcher contracts and adds a bounded evidence audit for four existing legacy families; independent evidence coverage remains incomplete.
2. **Resource coverage:** Stage 3.24 contains a small reviewed set of resource operations. It does not cover every charge, stack, soul, mana, health, or transfer mechanic.
3. **Cooldown coverage:** the exact Doom Devour/Rearm exclusion exists; a positive Rearm reset relation is not yet a reviewed fact.
4. **Ability-grant coverage:** exact matching exists, but grant/variant coverage and legacy equivalence are limited.
5. **Fact coverage:** the curated dataset is a subset. Missing facts mean unknown, not no interaction.
6. **Patch confidence:** the patch provider may remain unknown when the authoritative source cannot be resolved. Unknown patch validity blocks a verified interpretation.
7. **Team context:** scan-derived picks/model assignments can be incomplete. Missing seats and ambiguous model attribution remain unknown/partial.
8. **Legacy parity:** the old four plan families are not a complete mechanical ground truth. They are an operational compatibility reference, not an oracle.
9. **Real-match evaluation:** replay capture and audit infrastructure exists, but actual independent real-draft observations and a reviewed evaluation set are still required.
10. **Product integration:** canonical mechanics do not yet drive live ranking or player-facing overlay explanations. That is intentional.

## 6. Stage 3.25 — Canonical Interaction Shadow Diagnostics

**Status:** implementation is complete on [PR #13](https://github.com/Senecasan/ability-draft-plus/pull/13), open as Draft and mergeable. On code commit `f7f007bb1e79328cdec9d7cadd735efa930d58ef`, CI run [#50652910644](https://github.com/Senecasan/ability-draft-plus/actions/runs/50652910644) / run 1178 passed both quality and build jobs, including typecheck, lint, format, data audits, unit tests, app build, E2E and Windows installer packaging.

### Scope implemented on the branch

1. The internal shadow report inventories all eight MechanicInteractionKind values, including zero-count kinds, and marks matcher support.
2. The composer retains unique matcher results observed during graph traversal independently of the capped plan list. Diagnostics report raw unique matcher-result counts separately from deduplicated semantic ability-edge counts. Multiple fact pairs or repeated plan paths do not inflate semantic-edge totals. The report indicates when the graph-search safety cap prevented a complete matcher inventory; plan-list truncation alone does not imply matcher-result truncation.
3. Per-kind diagnostics derive direction from typed source/candidate owner roles (including draft-to-pool, pool-to-draft, pool-to-pool and unknown), and report owner-role combinations, confidence, and classification:
   - legacy_comparable — one-hop edge with a documented legacy mapping and the expected owner/orientation contract;
   - canonical_only — valid canonical relationship without a legacy equivalent;
   - not_comparable — incomplete owner or current-patch provenance, unknown direction, reverse orientation, or pool-to-pool/multi-step legacy-incomparable path;
   - excluded — explicit explanatory-only or ownership mismatch.
4. Every result outside legacy parity is grouped by an explicit reason. Resource, ability-grant, and cooldown matches without legacy counterparts are canonical-only. Ability dependencies marked explanatory-only remain excluded.
5. The report includes bounded canonical-only examples with fact IDs, ability names, matcher kind, direction, owners, confidence, conditions and evidence URLs. Aggregate counts are computed before truncating examples.
6. Main logs the expanded report locally, including canonical-only findings even when there are no legacy discrepancies.
7. The comparator evaluates individual matcher edges by typed ownership and direction. Reverse and pool-to-pool edges remain outside one-hop legacy FP/FN; a direct draft-to-pool edge remains eligible on its own even when it also participates in a longer composed plan.

### Tests and acceptance

Deterministic tests cover the eight-kind inventory, canonical-only isolation from parity counts, raw-result and semantic-edge deduplication, complete matcher inventory when the returned plan list is capped, direction accounting, owner mismatch and unknown ownership classification, unknown-patch classification, example truncation, reverse orientation, and multi-step exclusion. The search-safety truncation flag is distinct from plan-list and example truncation.

The existing legacy comparator counters remain restricted to the four families with actual counterparts and direct one-hop paths. No gameplay facts are added or inferred. No score, candidate order, plan generation policy, overlay, IPC, DraftStore, renderer, stream/Twitch or telemetry behavior is changed.

**Promotion status:** diagnostic-only. A later stage must separately address independent reviewed and real-match evaluation before any player-facing integration.

## 7. Subsequent development sequence

Stage 3.26 formalizes the current parity boundary; later stage numbers remain subject to a separate scope decision. Keep subsequent work in reviewable stacked vertical slices.

### 7.1 Stage 3.26 — Typed Parity Contracts & Evidence Trace

**Status:** implementation is on [PR #14](https://github.com/Senecasan/ability-draft-plus/pull/14), open as Draft and stacked on Stage 3.25 / PR #13. GitHub Actions run [#50725016265](https://github.com/Senecasan/ability-draft-plus/actions/runs/50725016265) / run 1190 passed both quality and build jobs, including Windows installer packaging and artifact upload. The change remains diagnostic-only.

**Implemented contract:**

1. One exhaustive `MECHANIC_INTERACTION_PARITY_CONTRACT` row exists for every `MechanicInteractionKind`. The type requires an explicit row for a newly added matcher kind.
2. Exactly four rows declare the existing legacy counterparts: `unit_recipient` → `controlledUnits`, `status_follow_up` → `statusFollowup`, `dispel_counter` → `statusCounter`, and `event_reaction` → legacy ability-pair interaction.
3. The other four kinds (`resource_interaction`, `ability_grant`, `cooldown_interaction`, `ability_dependency`) have no legacy comparator. They remain canonical-only or explanatory-only and stay outside FP/FN counts.
4. The contract records matcher support, legacy family (or none), accepted direction, source/candidate owner-role requirements, known-patch gate, required fact/owner/damage provenance, and explanatory-only handling. Diagnostic inventory and comparable-family iteration derive from this same contract.
5. The existing semantic edge identity and legacy FP/FN counters are preserved. No new legacy matcher is introduced.

**Comparable-edge evidence audit:**

- The report schema is version 5. A separate bounded audit retains `agreed`, `canonical_only`, and `legacy_only` entries for the four existing legacy families; default maximum is 100 entries.
- Aggregate edge totals and per-state counts are calculated before truncation, with deterministic ordering and an explicit `edgesTruncated` flag.
- Canonical-side evidence retains matcher kinds, raw canonical match IDs, source/candidate fact IDs and ability IDs, owner IDs/roles, deduplicated conditions and evidence URLs, and weakest confidence.
- The legacy engine does not emit canonical fact IDs, typed conditions, evidence URLs or owner IDs. Those fields are explicitly marked unavailable; legacy owner roles are represented only by the membership validation used by the comparator. Missing legacy evidence is not a parity failure.
- Agreed edges remain in the audit even though they are intentionally absent from the discrepancy sample.

**Tests and acceptance:**

- Contract keys cover all eight matcher kinds and declare exactly the four defensible legacy counterparts.
- Tests retain agreed evidence for draft-plan and pair edges; cover legacy-only/canonical-only entries and bounded output.
- Multiple fact pairs merge deterministically into one semantic edge, deduplicate provenance and retain the weakest confidence.
- Missing required canonical fact provenance, wrong-owner, reverse/unknown direction, unknown patch and explanatory-only cases remain fail-closed or excluded as defined by the contract.
- Canonical-only resource, grant, cooldown and dependency relationships stay outside legacy FP/FN.
- Existing FP/FN fixtures preserve their prior counts.
- No gameplay facts, scoring/ranking, plan policy, overlay/UI, IPC, DraftStore, renderer, stream/Twitch, network or telemetry changes.

**Validation artifact:** run 1190 uploaded `windows-installer` (artifact ID `17406647052`, 479,396,685 bytes) and `npm-security-audit`. Both artifacts are available from the Actions run page while retained by GitHub.

**Implementation boundary:** Stage 3.26 remains a separate stacked Draft PR. Do not merge Stage 3.25 or Stage 3.26 into `main` without an explicit request.

### 7.2 Stage 3.27a — Bex runtime roster metadata

**Status:** implementation is complete on [PR #15](https://github.com/Senecasan/ability-draft-plus/pull/15), open as Draft and stacked on Stage 3.26 / PR #14. GitHub Actions [run #50730769324](https://github.com/Senecasan/ability-draft-plus/actions/runs/50730769324) / run 1211 passed both quality and build jobs on the PR head `5a7fd1f0a065f32f780b32fd8b95fb7db11181eb`.

**Implemented scope:**

1. Add `resources/data/source/hero_meta.runtime_additions.json` as a distinct runtime-only input to the ability-tag data generator. The generator validates the schema and rejects IDs already present in the migrated hero seed.
2. Keep Bex out of `hero_meta.seed.json`. The runtime output includes the Bex chassis record, while the shadow game-data builder continues to classify the Bex hero profile as `unreviewed`.
3. Generate runtime `resources/data/hero_meta.json` with 128 hero models. Bex values come from the already-pinned 7.42a catalogue; no upstream refresh or gameplay-patch lock change is made.
4. Preserve all eight Bex-owned catalogue ability profiles as `abilityDraftAvailability: unknown`, `review.status: unreviewed`, and empty functional tags.
5. Inventory Q/W/E/R, the innate, Engorge, Tendril from Beyond, and the Stop Shriek helper separately. Engorge remains an R-associated sub-ability; Stop Shriek is not a normal Q/W/E/R pick; Tendril's Scepter association does not establish Ability Draft availability.
6. Keep `resources/data/ability_tags.json` at 513 ability records and `resources/model/class_names.json` at its existing 528 classifier labels. No Bex ML recognition claim is made.

**Tests and acceptance:**

- Generator tests cover a valid runtime addition, non-mutation of the migrated seed, duplicate hero-ID rejection, and unsupported schema rejection.
- Checked-in data tests assert the runtime Bex model matches its addition manifest, shadow hero/ability profiles remain unreviewed and unknown, and Bex identifiers are absent from ability tags and the classifier class list.
- No score/rank/candidate selection, mechanic fact, overlay/UI, IPC, DraftStore, renderer, model weight, training corpus, network, or telemetry changes.
- Stage 3.27b remains separate and must independently establish Ability Draft eligibility, capture sessions, and model-recognition evidence before new ability classes are added.

### 7.3 Stage 3.27b — Bex Ability Draft DB and recognition readiness

**Status:** implementation is in progress on [PR #16](https://github.com/Senecasan/ability-draft-plus/pull/16), stacked on Stage 3.27a / PR #15. The source-controlled SQLite additions contain Bex plus the four reported Q/W/E/R abilities only. The new data remains separate from the migrated hero seed, functional-tag seed, and ML model class list.

**Implemented in this slice:**

1. Add a validated runtime DB additions manifest with explicit Valve catalogue evidence and a separately labelled `community_reported` Ability Draft source.
2. Apply Bex/QWER rows idempotently to both bundled and existing user databases. New empirical statistics remain null; real Windrun statistics are preserved on existing rows.
3. Re-apply runtime rows during Windrun scraping and include the four ability IDs in the prune keep-set so missing statistics do not remove the roster.
4. Keep ability slot metadata exact: Q/W/E = 1/2/3 and R = 0 with `isUltimate: true`. Innate, R-child, Scepter and helper entries are not inserted as normal picks.
5. Strengthen the FP16 regression gate: every class added to the model needs at least five held-out test crops and 90% per-class recall, and the top MobileNetV2 block must be fine-tuned, in addition to the existing overall and conversion gates.

**Evidence and remaining capture gates:**

- Valve's [Bex & Bogg page](https://www.dota2.com/bex) confirms the QWER identities. The [December 10 Ability Draft community report](https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/) reports that Bex & Bogg and its abilities entered Ability Draft. This is recorded as `community_reported`, not as an in-client or Valve-confirmed eligibility state.
- Run the app's normal Windrun scrape, export model gaps, and collect authentic ability crops with operator-confirmed pool order across at least three distinct games. Capture at least five unique crops per QWER target in every game session (`--samples-per-target 5`) so the held-out session split has at least five test crops per new class. Do not reuse normalized image hashes across sessions. `class_names.json` and the ONNX weights remain unchanged until real captures, dataset validation, fine-tuning and the strengthened model gate all pass.
- Collect 24 unique Bex hero-model tiles separately with models mode, filtering to `bex` and exporting into the app's existing `userData/model-tiles` directory. Bex must be among the 12 visible pool model tiles; capture across real sessions/positions. The collector writes the `bex/` directory and capture manifest directly. No synthetic tiles are permitted.

**Scope boundary:** no ability tags, innate/mechanic facts, role verdicts, scores, rank/order, candidate selection, UI/overlay, IPC or live recommendation behavior changes. Ability Draft availability remains community-reported until direct client verification. Model recognition is not claimed before the capture and training gates complete.

### 7.4 Research and fact-coverage expansion

Prioritize research using pool relevance, strategic impact, graph connectivity, missing family coverage, unresolved community leads and patch drift.

For every new fact:

1. Record the exact source ability/model/variant and fact identity.
2. Record trigger, effect, target, target team, attribution, ownership, conditions and numeric behavior where known.
3. Record Ability Draft applicability separately from ordinary Dota availability.
4. Record upgrade/talent/companion-ability dependencies explicitly.
5. Record patch bounds, evidence URLs, source type, retrieval/review date, reviewer and confidence.
6. Add a positive fixture and negative/exclusion fixtures where applicable.
7. Keep unreviewed dimensions unknown; do not copy defaults from neighboring abilities.

Keep research leads separate from the shipped runtime dataset. Community and statistics sources can prioritize investigation but cannot promote mechanics to verified automatically.

#### Stage 7.4a — Bex canonical Mouth of Madness fact

**Status:** implementation is on [PR #17](https://github.com/Senecasan/ability-draft-plus/pull/17), stacked on Stage 3.27b / PR #16 and still Draft.

**Included:**

1. Add the Bex hero-innate fact **bex:mouth-of-madness:enemy-spell-damage** to the canonical hero-model facts and generated mechanic-fact dataset.
2. Model the listener as a damage-dealt event, attributed to the ability owner, with direct/periodic enemy damage filters. Record the effect as resource change for Madness with operation generates.
3. Keep the interaction's Ability Draft availability available for the observed Bex model use, but retain evidence as needs-reproduction / medium because the user-supplied Kunkka Torrent reproduction has no retained match ID or client build.
4. Keep numeric Madness gained per event and any maximum stack count unknown. DotaFury's parameter and conflicting community reports are not normalized into a guessed magnitude.
5. Exercise the canonical matcher with generated Kunkka Torrent and Sand King Sand Storm damage facts plus a synthetic direct-damage contract fixture. Sand Storm is not promoted beyond a community reproduction lead by this test.
6. Cover negative cases (non-damage spell, friendly target, wrong source attribution and unsupported damage mechanism), hero-model lookup, evidence validation and generated manifest counts.

**Evidence boundary:** Valve's [Bex page](https://www.dota2.com/bex) establishes the innate identity; [DotaFury's Bex reference](https://dotafury.gg/en/heroes/bex-bogg) exposes an Ability Draft Madness parameter but does not settle its current numeric behavior. The canonical matcher downgrades this fact to possible; this remains diagnostic-only data, not a score, ranking, UI, overlay or legacy-engine behavior change.

**Out of scope:** ability tags, classifier data/weights, model templates, QWER database metadata, score/rank/candidate selection, player-facing presentation, legacy INNATE_RULES behavior and runtime promotion.

#### Stage 7.4b-1 — Windrun aggregate-data quality and synergy-formula audit

**Status:** implementation is on [PR #18](https://github.com/Senecasan/ability-draft-plus/pull/18), stacked on Stage 7.4a / PR #17 and intentionally Draft.

**Included:**

1. Expand the existing Windrun pair-sample audit into a standalone read-only aggregate-data audit CLI; keep \`data:synergy-sample-audit\` as a compatibility alias and add \`data:windrun-audit\`.
2. Read Windrun static ability/hero/patch catalogues, overall ability statistics, high-skill statistics, hero statistics, pairs, triplets, ability shifts and pipeline status. Do not query player profiles or match-detail endpoints.
3. Validate endpoint shape, patch-list consistency, duplicate/invalid IDs, counts, wins, win rates, average pick positions, pair/triplet sample sizes, high-skill coverage, static catalogue joins and optional shift coverage.
4. Compare Windrun frontend geometric-mean pair lift, the app's arithmetic-mean pair lift, and the production arithmetic Empirical-Bayes posterior lift using the same unique pair rows and marginal win-rate snapshot. Report Spearman rank correlation, top-decile overlap and sign disagreements.
5. Check whether source-controlled runtime-only Q/W/E/R abilities (including Bex) appear in Windrun's static catalogue and aggregate stats. Missing source coverage remains a warning/unknown, never a zero-valued stat or eligibility conclusion.
6. Generate JSON or Markdown reports from one API snapshot; report failures and partial endpoint coverage explicitly. Use bounded request timeouts and never emit the client tag.
7. Add pure unit tests with fixed source fixtures. The helper is independent of Electron, SQLite, network and filesystem side effects.

**Validation boundary:**

- The audit is read-only. It does not import raw match/player data, persist payloads, change the SQLite schema, alter scraper writes, or modify scoring, thresholds, candidate order, mechanics, replay capture, IPC, overlay or UI.
- Windrun remains the aggregate performance source; the audit does not use statistical associations as mechanical evidence.
- Individual /abilities rows expose wins and numPicks, but the current Abilities table does not persist these marginal sample counts. The audit reports them from the API; persistence/history is a later separately approved stage.
- A report with missing required endpoints or invalid source records exits non-zero. Partial optional endpoint coverage is surfaced explicitly.
- No live data is checked into the repository; the CLI fetches current source data when an operator runs it.

**Out of scope:** SQLite migrations, historical snapshot storage, Dotabuff/OpenDota ingestion, replay downloads, player identity data, recommendation recalibration, scorer/threshold changes, live UI and runtime cut-over.


#### Stage 7.4b-2 — Individual sample counts and statistical provenance

**Status:** implementation is on [PR #19](https://github.com/Senecasan/ability-draft-plus/pull/19), stacked on Stage 7.4b-1 / PR #18 and intentionally Draft.

**Included:**

1. Persist Windrun overall and high-skill `wins` and `numPicks` for individual ability rows in four nullable `Abilities` columns: `wins`, `num_picks`, `high_skill_wins`, and `high_skill_num_picks`. A missing high-skill row or missing source value remains `NULL`, never zero.
2. Carry those values through the typed API response, data transformer, scraper upsert contract and ability repository. Expose the stored counts on the internal `AbilityDetail` model without changing any renderer or recommendation consumer.
3. Add two independently updated, schema-versioned provenance records in `Metadata`: one for individual ability statistics, and one for pair/triplet statistics. Each records Windrun API v2 endpoint names, local fetch time, aggregate/patch scope, requested patch, source patch lists and raw/transformed/persisted row counts.
4. Record which marginal win-rate source the production scraper actually selected for pair/triplet calculation: `/ability-pairs.data.abilityStats` when non-empty, otherwise `/abilities`. Record the pair arithmetic-baseline Empirical-Bayes formula version separately from the three-component arithmetic triplet formula, which currently has no Empirical-Bayes shrinkage.
5. Update each provenance record only after its corresponding database phase has completed. Phase 1 provenance is persisted with the individual ability statistics; Phase 2 provenance is written only after all pair and triplet tables have been rebuilt. A Phase 2 fetch/write failure therefore does not mislabel stale combinations as part of the newer Phase 1 data.
6. Extend schema-as-code and raw SQL together; existing user databases receive nullable columns through the idempotent schema-diff migration. Existing rows migrate with unknown counts as `NULL`.
7. Add deterministic transformer, repository, migration and orchestrator tests, including the independent Phase 1/Phase 2 provenance boundary.

**Validation boundary:**

- The existing pair/triplet sample-count columns and every synergy calculation, threshold and ordering rule remain unchanged. Provenance records the existing pair arithmetic-baseline Empirical-Bayes adjustment and the separate unshrunk triplet arithmetic baseline; it does not introduce a new formula.
- Provenance is a *latest-saved phase record*, not a historical snapshot ledger. Windrun does not provide a verified atomic snapshot ID in these responses, so the record stores local fetch time and source patch metadata rather than claiming that independent endpoints formed one atomic snapshot.
- This stage stores aggregate ability counts only. It does not import raw API payloads, individual matches or player identities, and does not add a history table.
- No scorer, threshold, candidate order, mechanics, replay, IPC, overlay, UI or runtime recommendation behavior is changed.

### 7.5 Plan graph and team-context expansion

### 7.6 Independent evaluation and performance

Use three separate validation layers:

1. **Unit/contract tests:** deterministic positive, negative, conditional, stale-patch and unknown-input fixtures.
2. **Reviewed evaluation corpus:** independent, patch-pinned cases with expected facts/matches and reviewer provenance. Synthetic fixtures must be labelled synthetic.
3. **Real local replay evidence:** accepted-runtime captures grouped by random draft session. Report snapshots and distinct sessions separately; repeated scans must not inflate sample size.

Measure at minimum:

- precision at the visible candidate/plan cutoff once a visible policy exists;
- false-positive and false-negative rates by relationship family on the reviewed corpus;
- profile/fact coverage and unresolved evidence queue;
- deterministic replay rate and descriptive legacy/shadow agreement;
- p50/p95 scan-time overhead and candidate-join counts on representative ten-seat pools.

Do not declare promotion thresholds until the corpus and sample size justify them. Shadow agreement is not a correctness oracle.

### 7.7 Player-facing explanations and any runtime promotion

Only after a separate approval stage:

- design a concise plan explanation and expandable evidence/conditions detail;
- keep confidence separate from strategic value;
- keep empirical win-rate/sample-size evidence separate from mechanic proof;
- prevent duplicate paths from stacking score bonuses;
- define a visible recommendation cutoff and measure precision at that cutoff;
- add explicit patch/provenance coverage gates and a rollback path;
- preserve the legacy engine until the approved parity gates pass.

A future cut-over requires a separate proposal and explicit approval. This document does not authorize it.

## 8. Non-negotiable engineering invariants

### Evidence and semantics

- Unknown is not false. Missing data must not become an absence claim, a hard rejection, or a wildcard match.
- A catalogue row, functional tag, natural-language description or statistical correlation is not proof of an exact mechanic.
- Ability Draft applicability is independent from ordinary hero-mode behavior.
- Current-patch validity is independent from the upstream catalogue commit date.
- Every relationship must retain exact fact identity, source evidence, conditions and exclusions.
- A positive synthetic fixture tests code shape only; it does not create a gameplay fact.

### Ownership and context

- Self, teammate, opponent, candidate, caster, target and controlled-unit ownership are distinct.
- Team-side equality does not prove same-player ownership for actor-local resources or ability grants.
- Model identity comes only from positive OCR/GSI/model assignment or explicit user selection.
- An unreadable slot or ambiguous model remains unknown/partial.
- Upgrade-derived behavior requires positively observed local upgrade ownership; never infer teammate/enemy inventory.

### Runtime and product boundaries

- Core domain modules remain pure TypeScript with no Electron, filesystem, network or database imports.
- The mechanic shadow report remains local and diagnostic-only.
- No mechanic data enters overlay payloads, IPC, DraftStore, stream/Twitch projections or UI before a separately approved product stage.
- Legacy scoring and candidate order remain authoritative until independent parity/evaluation gates and explicit approval.
- Active-draft matching stays offline and deterministic; no live web research or scraping.

### Privacy and replay evidence

- Replay capture stays disabled by default and opt-in for unpackaged development only.
- Captures contain normalized draft state and seat indexes only; never screenshots, raw OCR, player names, Steam/account IDs or match IDs.
- Captures remain local, bounded, atomic, deduplicated and never uploaded.
- Synthetic fixtures and real captures remain separate populations.
- Group real traces by random local draft-session ID; do not count repeated scans as independent matches.

## 9. Development workflow and quality gates

Follow AGENTS.md for repository conventions. In particular:

1. Inspect the active branch, PR base/head, CI status, worktree-equivalent GitHub changes and latest design docs before each stage.
2. Present a concrete scope and wait for explicit approval before code changes.
3. Keep each stage on a separate stacked Draft PR; do not merge to main unless explicitly requested.
4. Never bump package.json version for a feature PR.
5. Use conventional commit messages and keep @DEV-GUIDE comments accurate.
6. Do not run heavy local builds/tests during an active stream without coordinating first.

Required checks (use repo scripts/configuration as currently defined):

- npx tsc --noEmit -p tsconfig.node.json
- npx tsc --noEmit -p tsconfig.web.json
- npm run lint
- npm run format:check
- mechanic dataset and migration inventory audits
- npm test
- npm run build
- npm run test:e2e
- Windows packaging in GitHub Actions for the PR

The root npm run typecheck is not a substitute for the two referenced TypeScript project checks while the root tsconfig has an empty files list.

## 10. Definition of done for a mechanic stage

A stage is complete only when all applicable items are satisfied:

- [ ] Scope and non-goals are recorded in the PR and this document.
- [ ] Data changes are evidence-backed and patch-bounded.
- [ ] Unknown/partial/stale cases fail closed and have tests.
- [ ] Positive and negative fixtures cover the new relationship family.
- [ ] Shadow reports distinguish raw matches, semantic edges, and comparable edges.
- [ ] No unsupported family is counted as a legacy FP/FN.
- [ ] No live score, rank, overlay, IPC or UI behavior changes unless that stage explicitly authorizes it.
- [ ] Inventory and docs match the generated data.
- [ ] Quality CI and Windows build/E2E/package gates pass.
- [ ] PR remains stacked and Draft until review/approval; main stays unchanged.

## 11. Source-of-truth map

| Need | Read first |
|---|---|
| Overall product intent and full mechanic ontology | ABILITY_INTERACTION_SYSTEM_DESIGN.md |
| Current stage status, gaps and next implementation order | This document |
| Canonical schema and compatibility migration | MECHANIC_FACT_SCHEMA_MIGRATION.md |
| Encoded legacy rule coverage and family gaps | MECHANIC_MIGRATION_INVENTORY_7.42a.md |
| Legacy/canonical comparison semantics | MECHANIC_SHADOW_COMPARISON_7.42a.md |
| Rule-by-rule migration plan | CANONICAL_MECHANICS_MIGRATION_STRATEGY_7.42a.md |
| Evidence and research status | ABILITY_MECHANIC_COVERAGE_7.42a.md, ABILITY_MECHANICS_RESEARCH.md |
| Windrun aggregate statistics and formula audit | WINDRUN_DATA_AUDIT.md, SYNERGY_SAMPLE_CALIBRATION.md |
| Replay capture/audit behavior | recommendation-replay.ts, recommendation-replay-audit.ts, and AGENTS.md |
| Engineering invariants | AGENTS.md |
