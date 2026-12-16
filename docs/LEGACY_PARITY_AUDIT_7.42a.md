# Full Legacy Parity Audit — Ability Draft 7.42a

**Branch:** `feature/innate-hero-synergy`  
**Audit inventory baseline:** `97c9a8f41004dbdd4f642f16fb3f6f8bf94614f3`  
**Latest follow-up:** source-event exclusion review and legacy matcher alignment  
**Audit date:** 2026-12-16  
**Purpose:** Exhaustively enumerate the current legacy behavior sources and give each source an explicit canonical parity disposition.

This is the execution report for roadmap stage **3.5 — Legacy parity**. "Partial" means a canonical representation and a focused cross-engine fixture exist; it does not mean full output equivalence. "Unsupported" means the legacy behavior remains active and must not be described as canonical parity. No live scoring, ranking or overlay behavior is changed by this audit.

## Executive result

| Legacy source family | Current sources | Covered | Partial | Explicitly unsupported |
|---|---:|---:|---:|---:|
| Pair-level ability interaction rules | 2 | 0 | 2 | 0 |
| Hero innate / Ability Draft adaptation rules | 18 | 0 | 0 | 18 |
| Draft-plan families | 4 | 0 | 3 | 1 |
| **Total audited source entries** | **24** | **0** | **5** | **19** |

The separate `INNATE_ABILITY_MECHANICS` registry contains 94 ability keys (92 available in Ability Draft) and 107 atomic facts. All 107 source records are passed through `adaptLegacyAbilityMechanics` and the resulting schema-v1 dataset validates. This proves structural adaptation, **not** behavioral parity for every possible candidate combination.

The hero innate catalogue contains 127 active profiles and one pending profile (`bex`). It is an inventory of innate names, not an interaction engine. One legacy Bex rule exists while Bex remains pending in the generated hero-model catalogue.

The machine-readable source inventory is exposed by `buildLegacyParityAudit()`; its unit test fails when a pair rule or plan family is added without an explicit parity disposition, and it asserts that every current innate rule is listed.

## Pair-level ability interaction rules

Both current entries have a canonical `event_reaction` mapping and focused tests, but both remain **partial**.

| Legacy rule ID | Legacy reactor | Canonical mapping | Existing parity evidence | Remaining gap |
|---|---|---|---|---|
| `batrider-sticky-napalm-owner-damage-events` | `batrider_sticky_napalm` | Four listener facts, one per accepted damage mechanism | Normalized source/reactor orientation, conditions, evidence URLs and event metadata match; unknown/true exclusions are rejected in both engines; one legacy Flamebreak result aggregates direct+periodic events represented as two canonical matches | Legacy keeps localized reason and `conditional`/`draftReady` fields rather than canonical generic reason/confidence. All 13 current curated damage-source records explicitly annotate all three exclusion properties as false (13/13 fully annotated). |
| `jakiro-liquid-frost-owner-damage-events` | `jakiro_macropyre` | Four listener facts, one per accepted damage mechanism | Same-player companion gate, Shard condition, target status, normalized source/reactor orientation, evidence URLs and event metadata match across engines | Legacy retains localized reason and `draftReady=false` in addition to the shared typed upgrade condition; canonical confidence/reason semantics remain distinct. All 13 current curated damage records are reviewed; newly added sources remain unknown until reviewed. |

### Pair-rule source-event and normalized-result parity

The legacy engine's `hasCompatibleDamageEvent` applies the same fail-closed `excludedDamageProperties` predicate as the canonical event filter. Missing or true values for HP removal, no-reflection or item-source flags reject the source event in both engines. The 13 currently curated damage records explicitly carry all three values as false.

The source review used Liquipedia's current positive-source indexes for HP Removal and No-reflection, plus the ability-specific Batrider and Jakiro interaction pages that identify item-source exclusions. The 13 records represent named hero-ability damage events, not item damage. The reviewed index does not classify any of these 13 abilities as an HP Removal or No-reflection damage source. See `https://liquipedia.net/dota2/Damage_types`, `https://liquipedia.net/dota2/Batrider` and `https://liquipedia.net/dota2/Jakiro`.

Legacy pair results now expose the canonical `event_reaction` family, stable source/reactor orientation, typed conditions, evidence URLs, excluded-event properties and every matching source damage component. That makes aggregation explicit: Flamebreak produces one legacy pair hint with direct and periodic components, corresponding to two canonical event matches. Positive and negative fixtures compare both engines for Sticky Napalm and Liquid Frost, including the same-player Liquid Fire and Shard gates.

Pair rules remain **partial** only for the remaining presentation/metadata semantics: legacy keeps its localized explanation key and `conditional`/`draftReady` fields, while canonical matches use generic reason text and a confidence enum. Those are not silently equated. Any new source record must keep event flags unknown until separately reviewed; no blanket defaults are applied to future damage abilities.

## Hero-model innates and Ability Draft adaptations

All 18 current `INNATE_RULES` entries are explicitly marked **unsupported for canonical parity**. The legacy rules are still evaluated by `evaluateInnateModifiers` / `evaluateInnateModelMatrix`; there is no reviewed adapter from `InnateRule` to `MechanicalFact`.

The canonical model-fact path is only an extension point: `MechanicFactsLookup.getHeroModelFacts` is optional, and `buildRuntimeMechanicDraftContext` reports `heroModelFacts: 'unavailable'` when no lookup is injected. The production composition in `src/main/index.ts` currently passes `loadAbilityTags()` to scan processing but no `MechanicFactsLookup`. Therefore the following rows have no canonical model-fact result today.

| Legacy rule ID | Hero / scope | Selectors or gates | Canonical disposition |
|---|---|---|---|
| `phantom-lancer-illusory-armaments-illusion-creators` | Phantom Lancer / `hero_model` | Caster/allied-hero copies; target-copy variants | Unsupported — no InnateRule adapter |
| `terrorblade-dark-unity-all-created-illusions` | Terrorblade / `hero_model` | Illusion creator selector | Unsupported — no InnateRule adapter |
| `skywrath-shield-of-the-scion-magical-spell-damage` | Skywrath Mage / `ability_granted` | Mystic Flare unlock; magical enemy damage; on-cast filter | Unsupported — no InnateRule adapter |
| `bex-mouth-of-madness-spell-damage-events` | Bex / `hero_model` | Direct/periodic enemy damage; per-event stack behavior remains partly unverified | Unsupported — no InnateRule adapter; Bex hero-model profile is pending |
| `bane-nightmare-attacks-on-sleeping-units` | Bane / `ability_granted` | Nightmare unlock; attack-on-sleep behavior | Unsupported — no InnateRule adapter |
| `tinker-rearm-grants-keen-conveyance` | Tinker / `ability_granted` | Rearm unlock; ability-grant effect | Unsupported — no InnateRule adapter |
| `earth-spirit-stone-remnant-magnetize-unlock` | Earth Spirit / `ability_granted` | Magnetize unlock; Stone Remnant resource identity | Unsupported — no InnateRule adapter |
| `monkey-king-mischief-wukongs-command-unlock` | Monkey King / `ability_granted` | Wukong's Command unlock; ability grant | Unsupported — no InnateRule adapter |
| `beastmaster-inner-beast-player-controlled-units` | Beastmaster / `hero_model` | Summons and illusions; player-controlled unit selector | Unsupported — no InnateRule adapter |
| `troll-warlord-battle-stance-whirling-axes` | Troll Warlord / `hero_model` | Exact melee/ranged Whirling Axes abilities; transformation | Unsupported — no InnateRule adapter |
| `visage-silent-as-the-grave-familiars` | Visage / `ability_granted` | Summon Familiars unlock; familiar-only selector | Unsupported — no InnateRule adapter |
| `sand-king-caustic-finale-burrowstrike` | Sand King / `hero_model` | Exact Burrowstrike ability; debuff selector | Unsupported — no InnateRule adapter |
| `venomancer-poison-sting-plague-ward` | Venomancer / `hero_model` | Attack-modifier selector | Unsupported — no InnateRule adapter |
| `wraith-king-vampiric-spirit-reincarnation` | Wraith King / `hero_model` | Reincarnation-gated skeleton summon | Unsupported — no InnateRule adapter |
| `zeus-static-field-ability-draft-lightning-spells` | Zeus / `hero_model` | Four exact Ability Draft lightning spells | Unsupported — no InnateRule adapter |
| `lone-druid-summon-spirit-bear-savage-roar` | Lone Druid / `hero_model` | Exact Savage Roar ability | Unsupported — no InnateRule adapter |
| `lone-druid-summon-spirit-bear-spirit-link` | Lone Druid / `hero_model` | Exact Spirit Link ability | Unsupported — no InnateRule adapter |
| `faceless-void-chronosphere-model-immunity` | Faceless Void / `hero_model_adaptation` | Exact Chronosphere model-protection adaptation | Unsupported — no InnateRule adapter |

The existing `innate-engine.test.ts` suite is extensive for the **legacy** matcher, but those tests do not imply canonical parity. No `INNATE_RULES` row has a canonical cross-engine fixture yet.

## Legacy draft-plan families

| Legacy family | Canonical mapping | Parity state | What is actually proven | Still missing |
|---|---|---|---|---|
| `controlledUnits` | `unit_recipient` | Partial | One explicit `controlled_summon` recipient case with ownership is compared in both engines | Other unit classes, caster/self ownership, model-innate recipient sources, generic/unknown ownership and tag-only possible leads |
| `attackCarry` | None | **Unsupported** | Legacy tests cover the heuristic based on attack effects plus steroid/attack-modifier hints | No canonical match kind or policy for attack-carry recommendations |
| `statusFollowup` | `status_follow_up` | Partial | Exact status follow-up, two real Counter Helix links and wrong-status negatives; canonical matcher separately covers type/family selectors | Full cross-engine matrix for exact/type/family matching, polarity, target side, overlapping families and conditional statuses |
| `statusCounter` | `dispel_counter` | Partial | Enemy Lion Impale stun to two allied strong dispels; Fortune's End basic-dispel rejection and wrong-team target rejection | Exhaustive purge direction, basic-only/strong-only status classes, immunity, status resistance, death-only, undispellable and timing exceptions |

The canonical composer is not a one-to-one translation of legacy plan labels. It builds generic plans from typed interactions; the mappings above describe the current closest canonical match family, not a promise of identical ranking, order, confidence or explanation.

## Explicit non-goals during this audit

- Do not replace `evaluateAbilityInteractions`, `evaluateInnateModifiers`, or `discoverDraftPlanMatches`.
- Do not change score, ranking, overlay display or recommendation cutoff.
- Do not infer missing owner-side, damage-event-property, status-dispel, upgrade or patch data.
- Do not count schema-valid adapted facts as behavioral parity.
- Do not treat the pending Bex model catalogue record as a verified model-selection path.

## Stage 3.5 exit decision

**Stage 3.5 is not complete.** The audit now gives every current source entry a disposition, but 18 innate rules and the attack-carry plan family remain explicitly unsupported; other families have only partial vertical-slice parity. This is the intended output of a full audit: known unsupported behavior is visible rather than silently treated as migrated.

The next work should follow the original roadmap:

1. Build a loss-aware adapter for `INNATE_RULES`, or explicitly decide which rule selectors remain legacy-only.
2. Add canonical attack-carry policy or keep that family explicitly unsupported with a documented product decision.
3. Keep the 13 reviewed source records under regression coverage, require event-flag evidence for every newly added damage source, and close the remaining legacy/canonical explanation-shape differences.
4. Expand cross-engine plan parity for each unit class and status selector.
5. Only after these gates, move to **3.6 Dataset and patch wiring** and then **3.7 Shadow mode**.

## Regression command

```bash
npm test -- tests/unit/core/domain/legacy-mechanic-parity-audit.test.ts tests/unit/core/domain/legacy-mechanic-parity.test.ts tests/unit/core/domain/ability-interaction-fact-adapter.test.ts
```
