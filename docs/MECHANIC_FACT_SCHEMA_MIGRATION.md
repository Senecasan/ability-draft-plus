# Mechanic fact schema — Phase 0 migration map

**Status:** Phase 0 complete; Phase 1 contract and validator implemented  
**Target branch:** `feature/innate-hero-synergy`  
**Canonical schema:** `MECHANIC_FACT_SCHEMA_VERSION = 1`

## Purpose

This document maps the existing mechanic representations to the canonical fact contract introduced in Phase 1. It is intentionally an incremental migration plan: the current engines and datasets remain active until each responsibility has been migrated and covered by compatibility tests.

The canonical contract is implemented in:

- `src/core/domain/mechanic-fact-model.ts`
- `src/core/domain/mechanic-fact-validator.ts`
- `src/core/domain/legacy-mechanic-adapter.ts`

The adapter is a compatibility boundary. It does not replace existing runtime behavior and does not infer missing facts.

## Existing representation inventory

| Existing file/type | Existing responsibility | Canonical destination | Migration treatment |
|---|---|---|---|
| `ability-effect-model.ts` — `AbilityStatusFact` | Named status identity/type, recipient polarity, target team/scope, dispel/immunity, status resistance, stacking, duration, magnitude, conditions | `MechanicEffect.kind = status`, `MechanicEffect.status`, `MechanicEffect.target` | Reuse the status fact unchanged. Do not flatten status identity into a broad tag. |
| `ability-effect-model.ts` — `AbilityTargetStatusInteraction` | A mechanic requires or benefits from a named target status | `MechanicRelationship` (`requires` / `benefits_from`) with status condition/reference | Keep exact `statusId`; never match solely on status category. |
| `innate-ability-mechanics.ts` — `AbilityMechanicKind` | Ability behavior family | `MechanicalFact.legacyKind` plus one or more canonical effects | Preserve legacy kind for traceability while the engines migrate. |
| `innate-ability-mechanics.ts` — `AbilityMechanicTrigger` | Cast, attack, hit, death, damage, aura/channel tick, terrain crossing | `MechanicTrigger.event` | Adapter performs an explicit mapping. `aura_tick` remains an aura event, not generic area entry. |
| `innate-ability-mechanics.ts` — `unitType`, `affectedUnitTypes`, `copySource`, `strong` | Created/affected unit class and illusion copy semantics | `MechanicEffect.unitCreation`, `MechanicEffect.target` | Created unit and affected recipient are separate concepts. Explicit legacy affected-unit types are copied into target selectors; unknown ownership remains omitted. |
| `innate-ability-mechanics.ts` — `effects` | Movement/attack/crit/lifesteal/amp/survivability/cooldown outputs | `MechanicEffect.kind` | Map known values; preserve only the typed meaning that exists today. |
| `innate-ability-mechanics.ts` — `statusEffects` | One or more status facts supplied by the mechanic | One canonical `status` effect per status | Preserve each independent status and its recipient. |
| `innate-ability-mechanics.ts` — `targetStatusInteractions` | Exact status requirements/benefits | Relationship edge / status condition | Migration of the current draft-plan engine remains a later step; the schema already has a place for the edge. |
| `innate-ability-mechanics.ts` — damage fields | Damage type, delivery mechanism, event attribution, tick cadence | `MechanicTrigger.damage`, `MechanicEffect.damage`, tick metadata | Type and mechanism remain paired. Missing attribution is `unknown`, never inferred. |
| `innate-ability-mechanics.ts` — `requiredAbilities`, `requiredHeroModel`, `upgrade` | Ability/model/upgrade gates | Typed `MechanicCondition[]`; `requires` relationships for companion abilities | Keep model and item gates independent. |
| `innate-ability-mechanics.ts` — `availableInAbilityDraft` | Explicit mode exclusion/availability | `abilityDraftAvailability` | Undefined maps to `unknown`; it does not mean available. |
| `innate-ability-mechanics.ts` — `resourceName`, cooldown exclusions, granted variant | Shared resource and cooldown/ability economy | `resource_change`, `excludes_reset`, `ability_grant` | Only fields explicitly present in the legacy record are migrated. |
| `innate-ability-mechanics.ts` — `verifiedPatch`, `evidence` | Patch and source notes | `patch`, `evidence` | Legacy reviewed facts are marked verified only when both the patch and evidence text exist. Source text is retained verbatim in notes. |
| `ability-tags.ts` — `AbilityTag` and `TAG_VOCABULARY` | Broad role/search hints | Remains a separate discovery/index layer | Tags are not promoted to mechanical facts. They may help find candidates for research but cannot prove interactions. |
| `ability-tags.ts` — `AbilityDamageProfile` | Paired damage type/mechanism, optional attribution/target, source and patch | `MechanicDamageDescriptor` and evidence metadata | Preserve paired components. No cross-product inference between damage types and mechanisms. |
| `innate-rules.ts` / `innate-engine.ts` | Hero-model innate effects, AD adaptations, model/ability conditions | `source.kind = hero_innate` or `hero_model_adaptation`, plus canonical effects/conditions | `legacy-innate-rule-mechanical-fact-adapter.ts` now links selectors to existing ability facts without inventing an innate effect; `getHeroModelFacts` remains unavailable until rule-specific effect evidence is reviewed. |

The first loss-aware link layer is implemented in `legacy-innate-rule-mechanical-fact-adapter.ts`. It runs the canonical selector matcher for each supplied legacy rule/candidate context and returns the actual existing `MechanicalFact` objects identified by `matchedFactIds`. Exact-name/tag matches remain candidate-only when no specific fact was selected. It never synthesizes a trigger, effect, target, or magnitude from the broad legacy display category. All 18 rules have an explicit adapter disposition; rules without current registry candidates remain unlinked. Full innate-effect mapping and runtime wiring remain open.
| `ability-interaction-rules.ts` / `ability-interaction-engine.ts` | Specific event-reactive pair rules | Trigger + effect + relationship facts | Current engine remains in place. General event matching is Phase 2, not Phase 1. |
| `draft-plan-engine.ts` | Contextual plan templates and plan match output | Graph edges and reusable plan composition | Existing four plan families remain runtime behavior until graph-composer parity exists. |
| `ability-mechanic-research.ts` | Coverage records and research-domain counts | Evidence lifecycle and per-domain coverage audit | Extend later to distinguish unreviewed, reviewed-no-fact, partial, verified, stale, and rejected. |

## Canonical contract rules

1. **Unknown is not false.** Missing properties remain absent or explicitly `unknown`.
2. **No wildcard matching from missing values.** A matcher may only relax an unknown field through an explicit, reviewed rule.
3. **Effects and recipients are separate.** A spell can create one unit class and apply an effect to a different target class.
4. **Status identity is exact.** `root`, `stun`, `sleep`, `silence`, `mute`, and `break` remain distinct.
5. **Damage fields remain paired.** Do not infer a missing damage mechanism or attribution.
6. **Ownership and team are separate.** Ally/enemy relative to an ability owner is not equivalent to caster-created/caster-controlled ownership.
7. **Mode and patch scope are mandatory context.** Normal Dota behavior cannot automatically be treated as Ability Draft behavior.
8. **Evidence is a first-class field.** Every verified fact keeps one or more traceable sources.
9. **Statistical synergy stays separate.** Windrun observations do not promote a mechanical fact to verified.
10. **Incremental compatibility is required.** The current engines are not deleted until all corresponding behavior has migrated and regression coverage passes.

## Known lossy/partial legacy mappings

The legacy schema cannot express every dimension of the canonical contract. The adapter deliberately leaves these fields unknown or records a note rather than manufacturing detail:

- complete ownership of every created unit;
- exact area radius and geometry;
- full target selector for all ability kinds;
- full event-source semantics for all legacy trigger names;
- quantitative values and operations for generic effect tags;
- explicit negative interaction facts not present in the source record;
- research source type when the legacy evidence text has no recognizable source domain.

These are Phase 4+ research/model expansion items. The Phase 1 adapter is a bridge, not a claim that existing facts are already complete.

## Phase 0 exit criteria

- [x] Inventory the existing mechanic schemas and their owning modules.
- [x] Map each legacy mechanic field to the canonical contract or document why it remains unmapped.
- [x] Keep role tags separate from verified mechanic facts.
- [x] Define explicit compatibility behavior and preserve the existing engines.
- [ ] Convert all current runtime datasets to the new contract.
- [ ] Remove parallel legacy schemas.

The final two items are deliberately not Phase 0 exit blockers: bulk migration and removal belong after the canonical model has been proven by the Phase 1 validator and Phase 2 matcher.

## Phase 1 implementation status

The canonical v1 contract is now implemented and exported from the domain barrel:

- `mechanic-fact-model.ts` defines typed sources, event families, effects, unit/ownership/target selectors, damage descriptors, magnitudes, conditions, relationships, patch scope, and evidence lifecycle.
- `mechanic-fact-validator.ts` validates schema version, IDs, event/effect/status vocabularies, source/target selectors, numeric constraints, dependencies, relationships, and evidence.
- `legacy-mechanic-adapter.ts` provides a loss-aware bridge from `INNATE_ABILITY_MECHANICS` without changing the existing scan engines. Exact status requirements/benefits become typed relationship edges, and dispel strength is a typed effect field.
- The adapter preserves unknown Ability Draft availability and source attribution. It also keeps community/statistical leads out of the verified evidence state.
- Unspecified illusion strength remains the generic `illusion` unit class; it is not silently converted to a normal illusion.

The tests cover canonical validation, invalid vocabularies, status duration/magnitude/conditions, effect magnitudes, required evidence, source confidence, target-unit composition, exact status identity and status relationships, typed dispel strength, upgrade/model/ability gates, and conversion of the shipped legacy mechanic registry into a valid v1 dataset.

The adapter is intentionally not wired into the live scan or used to replace the current mechanic stores yet. Phase 2 must first prove generic matching parity against the current engine tests. The canonical data format and validator are available now, while runtime migration remains incremental.

## Stage 3.6 local dataset and patch source

`local-mechanic-fact-dataset.ts` builds a schema-v1 `MechanicalFactDataset` from the curated local ability-mechanics registry, runs the canonical validator, and exposes the validated facts through `MechanicFactsLookup.getAbilityFacts`. The loader in `src/main/services/mechanic-facts-service.ts` injects this lookup into the scan processor.

The current gameplay patch is supplied from `resources/data/dota_patch.json`, a checked-in Valve-source snapshot. The application does not fetch patch data at runtime. The snapshot is valid for seven days from its `checkedAt` date; missing, invalid or expired metadata yields `getCurrentPatch() === null` while keeping the ability facts available. Unknown patch state must lower confidence rather than silently accepting an old patch.

This integration feeds only the internal `mechanicDraftContext`. The scan-processor regression test requires the serialized overlay payload to remain byte-for-byte equivalent (deep equality) with and without the injected provider. No score, ranking, overlay marker or production recommendation is switched to the canonical engine. Hero-model facts remain unavailable and must be added only through separately reviewed typed evidence.

## Phase 1 exit criteria

- [x] Define a versioned canonical mechanic fact contract.
- [x] Add explicit event, effect, target, unit ownership, condition, relationship, patch, and evidence types.
- [x] Add a strict runtime validator with path-specific diagnostics.
- [x] Preserve unknown values rather than treating missing data as false.
- [x] Add a loss-aware legacy adapter and regression tests.
- [x] Keep existing scan engines and output behavior unchanged.
- [ ] Convert all runtime mechanic datasets and switch the scan pipeline to the canonical format (after Phase 2 parity).

## Phase 2 vertical slice — generic mechanic matcher

The first matcher implementation lives in `src/core/domain/mechanic-fact-matcher.ts` and is exported through the domain barrel.

It accepts bindings with explicit owner-side context:

- `sourceFacts`: mechanics already present in the draft/context;
- `candidateFacts`: mechanics belonging to abilities being considered;
- `ownerSide`: friendly, enemy, or unknown for each fact;
- optional current patch for patch-range filtering.

The matcher emits four reusable relationship families without ability-name allowlists:

1. **Status follow-up:** exact status ID, status type, or a reviewed status family connected by `requires` / `benefits_from`.
2. **Dispel counter:** status dispel class plus dispel strength and absolute target side; basic/strong/unknown, death-only, and undispellable are not interchangeable.
3. **Unit recipient:** created unit class (or explicitly typed ownership/scope) must be accepted by the recipient selector of a beneficial effect.
4. **Event reaction:** a damage producer must have an explicit damage descriptor and attribution matching a listener for `damage_dealt`; missing attribution is not a wildcard.

Each result contains source/candidate fact IDs, evidence URLs, conditions, a deterministic reason, and a confidence grade. Unknown Ability Draft availability or non-verified evidence may still produce a `possible` lead; explicitly unavailable, stale, and rejected facts are excluded.

The matcher is a pure domain utility. It is not connected to the active scan pipeline yet. Team context must be supplied by the caller, which prevents an enemy-owned debuff targeting its enemies from being confused with a friendly ability targeting its allies.

Tests cover exact and family status matching, wrong-status rejection, strong-vs-basic dispel, cleanse/purge direction, unknown/undispellable status exclusions, exact summon recipient classes, event attribution/damage filters, availability confidence, and patch expiry.

**Not yet complete:** multi-edge plan composition, full compatibility parity with every legacy engine branch, and runtime scan integration. Those remain follow-up Phase 2/3 work.

## Phase 2 source formatting

The canonical model, validator, compatibility adapter, matcher, and domain exports were formatted using the repository-pinned Prettier version. The formatted sources are committed in `29d02227522bccefc8ccc7995a5408f924b33ac0`. The temporary formatting workflow was removed in the same commit.

