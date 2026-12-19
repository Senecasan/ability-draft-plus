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
| Hero innate / Ability Draft adaptation rules | 19 | 0 | 19 | 0 |
| Draft-plan families | 4 | 0 | 3 | 1 |
| **Total audited source entries** | **25** | **0** | **24** | **1** |

The separate `INNATE_ABILITY_MECHANICS` registry contains 94 ability keys (92 available in Ability Draft) and 107 atomic facts. All 107 source records are passed through `adaptLegacyAbilityMechanics` and the resulting schema-v1 dataset validates. This proves structural adaptation, **not** behavioral parity for every possible candidate combination.

The hero innate catalogue contains 127 active profiles and one pending profile (`bex`). It is an inventory of innate names, not an interaction engine. One legacy Bex rule exists while Bex remains pending in the generated hero-model catalogue.

The machine-readable source inventory is exposed by `buildLegacyParityAudit()`. It records the distinction between pair result-contract fixture coverage and full behavioral parity, and consumes the loss-aware innate-rule bridge. Its unit test fails when a pair rule or plan family is added without an explicit disposition and asserts that every current innate rule is listed.

## Pair-level ability interaction rules

Both current entries have a canonical `event_reaction` mapping and focused normalized result-contract fixtures. Both still remain **partial** at the full interaction-behavior level.

| Legacy rule ID | Legacy reactor | Canonical mapping | Existing parity evidence | Remaining gap |
|---|---|---|---|---|
| `batrider-sticky-napalm-owner-damage-events` | `batrider_sticky_napalm` | Four listener facts, one per accepted damage mechanism | Normalized pair-result contract equals the legacy result in the targeted eligible-source fixture; missing/true exclusions are rejected in both engines; one legacy Flamebreak result aggregates direct+periodic events represented as two canonical matches; both-picked/two-tile orientation is compared | Full source-ability, damage-mechanism, actor ownership, target-side, source-exclusion and one-/two-picked matrix remains incomplete. All 13 curated damage-source records explicitly annotate all three exclusion properties as false (13/13). |
| `jakiro-liquid-frost-owner-damage-events` | `jakiro_macropyre` | Four listener facts, one per accepted damage mechanism | Normalized pair-result contract equals legacy output in the targeted eligible-source fixture, including same-player companion, Shard gate, target status, evidence, display metadata and recommendation metadata | Full source-ability, damage-mechanism, actor ownership, target-side and draft-state matrix remains incomplete. All 13 curated damage records are reviewed; newly added sources remain unknown until reviewed. |

### Pair-rule source-event and normalized-result parity

The legacy engine's `getCompatibleDamageEvents` applies the same fail-closed `excludedDamageProperties` predicate as the canonical event filter. Missing or true values for HP removal, no-reflection or item-source flags reject the source event in both engines. The 13 currently curated damage records explicitly carry all three values as false.

The source review used Liquipedia's current positive-source indexes for HP Removal and No-reflection, plus the ability-specific Batrider and Jakiro interaction pages that identify item-source exclusions. The 13 records represent named hero-ability damage events, not item damage. The reviewed index does not classify any of these 13 abilities as an HP Removal or No-reflection damage source. See `https://liquipedia.net/dota2/Damage_types`, `https://liquipedia.net/dota2/Batrider` and `https://liquipedia.net/dota2/Jakiro`.

Legacy pair results now expose the canonical `event_reaction` family, stable source/reactor orientation, typed conditions, evidence URLs, excluded-event properties and every matching source damage component. That makes aggregation explicit: Flamebreak produces one legacy pair hint with direct and periodic components, corresponding to two canonical event matches. Positive and negative fixtures compare both engines for Sticky Napalm and Liquid Frost, including the same-player Liquid Fire and Shard gates.

The shared `AbilityInteractionResultContract` normalizes the legacy pair result and projects canonical per-event matches into one pair/tile-level contract. Targeted equality fixtures now cover Sticky Napalm, Liquid Frost, Flamebreak's combined direct+periodic events, partner display metadata, and the two-tile case when both abilities are already picked. This proves scoped result-contract parity only; it does not prove exhaustive pair behavior over every source or draft context. The normalized projector is not wired into the live UI or production matcher path. Both pair rules therefore remain **partial** until the broader source/owner/draft-state matrix is covered.

## Hero-model innates and Ability Draft adaptations

All 19 current `INNATE_RULES` entries have **partial selector/result parity**, but the two execution paths now respect actor scope. The 18 owner-local rules are compared through `evaluateCanonicalInnateModifiers()` and `evaluateInnateModifiers()` using selector-derived synthetic fixtures. The Phantom Lancer teammate-only rule is deliberately withheld from single-actor matchers and is covered through the directed actor matrix with a real Chaos Knight Phantasm Scepter candidate. The synthetic fixtures prove selector equivalence, not that every underlying ability has been independently reproduced in Ability Draft. A separate real-registry adapter pass checks all 94 mechanic keys: 15 rules have at least one candidate match, one teammate-only rule is deferred as `actor_context_required`, and three rules have no registry candidate. It preserves model/ability-granted scope, grant gates, exact-name and tag selectors, exclusions, copy-source and target-team filters, trigger/damage filters, unit-type/resource selectors, per-selector explanation and conditionality, exact source trigger labels, and per-mechanic gates. These are selector/result and candidate-linkage semantics only: `canonicalSelectorMatcherReady` is true, while `canonicalMatcherReady` remains false because `InnateEffectKind` is still a legacy display category rather than a concrete typed `MechanicalFact` effect and magnitude. The matchers are not wired into production recommendations.

The selector matcher is currently a testable migration component, not a production recommendation path. The runtime model-fact path remains only an extension point: `MechanicFactsLookup.getHeroModelFacts` is optional, and `buildRuntimeMechanicDraftContext` reports `heroModelFacts: 'unavailable'` when no lookup is injected. The production composition in `src/main/index.ts` currently passes `loadAbilityTags()` to scan processing but no `MechanicFactsLookup`. Thus none of these matches are surfaced by the live runtime yet.

| Legacy rule ID | Hero / scope | Selectors or gates | Canonical disposition |
|---|---|---|---|
| `phantom-lancer-illusory-armaments-illusion-creators` | Phantom Lancer / `hero_model` | Caster copies; conditional target-copy variants | Partial — selector/result parity; typed effect and production wiring remain open |
| `phantom-lancer-illusory-armaments-allied-hero-illusions` | Phantom Lancer / `hero_model`, `teammates` | Allied-hero illusions created by a teammate's Phantasm Scepter | Partial — directed actor-scope fixture; typed effect remains open |
| `terrorblade-dark-unity-all-created-illusions` | Terrorblade / `hero_model` | Illusion creator selector | Partial — selector/result parity; typed effect and production wiring remain open |
| `skywrath-shield-of-the-scion-magical-spell-damage` | Skywrath Mage / `ability_granted` | Mystic Flare unlock; magical enemy damage; on-cast filter | Partial — selector/result parity; typed effect and production wiring remain open |
| `bex-mouth-of-madness-spell-damage-events` | Bex / `hero_model` | Direct/periodic enemy damage; per-event stack behavior remains partly unverified | Partial — selector/result parity; effect magnitude and Bex production model profile remain open |
| `bane-nightmare-attacks-on-sleeping-units` | Bane / `ability_granted` | Nightmare unlock; attack-on-sleep behavior | Partial — selector/result parity; typed effect and production wiring remain open |
| `tinker-rearm-grants-keen-conveyance` | Tinker / `ability_granted` | Rearm unlock; ability-grant effect | Partial — selector/result parity; typed effect and production wiring remain open |
| `earth-spirit-stone-remnant-magnetize-unlock` | Earth Spirit / `ability_granted` | Magnetize unlock; Stone Remnant resource identity | Partial — selector/result parity; typed effect and production wiring remain open |
| `monkey-king-mischief-wukongs-command-unlock` | Monkey King / `ability_granted` | Wukong's Command unlock; ability grant | Partial — selector/result parity; typed effect and production wiring remain open |
| `beastmaster-inner-beast-player-controlled-units` | Beastmaster / `hero_model` | Summons and illusions; player-controlled unit selector | Partial — selector/result parity; typed effect and production wiring remain open |
| `troll-warlord-battle-stance-whirling-axes` | Troll Warlord / `hero_model` | Exact melee/ranged Whirling Axes abilities; transformation | Partial — selector/result parity; typed effect and production wiring remain open |
| `visage-silent-as-the-grave-familiars` | Visage / `ability_granted` | Summon Familiars unlock; familiar-only selector | Partial — selector/result parity; typed effect and production wiring remain open |
| `sand-king-caustic-finale-burrowstrike` | Sand King / `hero_model` | Exact Burrowstrike ability; debuff selector | Partial — selector/result parity; typed effect and production wiring remain open |
| `venomancer-poison-sting-plague-ward` | Venomancer / `hero_model` | Attack-modifier selector | Partial — selector/result parity; typed effect and production wiring remain open |
| `wraith-king-vampiric-spirit-reincarnation` | Wraith King / `hero_model` | Reincarnation-gated skeleton summon | Partial — selector/result parity; typed effect and production wiring remain open |
| `zeus-static-field-ability-draft-lightning-spells` | Zeus / `hero_model` | Four exact Ability Draft lightning spells | Partial — selector/result parity; typed effect and production wiring remain open |
| `lone-druid-summon-spirit-bear-savage-roar` | Lone Druid / `hero_model` | Exact Savage Roar ability | Partial — selector/result parity; typed effect and production wiring remain open |
| `lone-druid-summon-spirit-bear-spirit-link` | Lone Druid / `hero_model` | Exact Spirit Link ability | Partial — selector/result parity; typed effect and production wiring remain open |
| `faceless-void-chronosphere-model-immunity` | Faceless Void / `hero_model_adaptation` | Exact Chronosphere model-protection adaptation | Partial — selector/result parity; typed effect and production wiring remain open |

The existing `innate-engine.test.ts` suite protects local matching and the directed actor matrix. A separate `canonical-innate-rule-matcher.test.ts` suite compares normalized legacy and canonical selector results for all 18 owner-local rules using synthetic positive fixtures; it asserts that the teammate-only Phantom Lancer rule is deferred until actor context is supplied. The real-registry adapter comparison explicitly retains the three catalog gaps: both Lone Druid Spirit Bear ability bindings and Faceless Void Chronosphere. Additional positive/negative fixtures cover model ownership, ability-granted activation, tag conjunction/disjunction, exact-name alternatives, explicit exclusions, ward unit type, exact-trigger collisions, copy-source/target-team mismatches, legacy deduplication identity and unavailable mechanics. The bridge regression suite asserts exact preservation of every source ID and selector payload, marks all 19 selector matchers ready, and keeps full typed-effect readiness at zero.

### Normalized pair-result contract coverage

`normalizeLegacyAbilityInteractionResult()` and `projectCanonicalAbilityInteractionResults()` produce the same typed pair/tile contract for the currently audited fixtures. `MechanicFactMatch.damageEvent` retains the full source descriptor so canonical single-event matches can be losslessly aggregated for pair-level display.

Both pair rules now have cross-engine assertions for all four draft-state orientations:

| Draft state | Legacy/canonical expectation |
|---|---|
| Neither source nor listener drafted | No pair result |
| Source only drafted | Listener is recommended |
| Listener only drafted | Source is recommended |
| Both drafted | Mirrored results appear for both cards |

The original targeted fixtures provide **8 of 8 rule/state smoke cases** across the two audited pair rules. For Liquid Frost, every positive Jakiro case includes same-player `Liquid Fire`; its Shard gate remains conditional.

The added `ability-interaction-parity-matrix.test.ts` expands this from a few named examples to every currently reviewed source damage fact in the registry:

| Pair rule | Reviewed source damage facts | Feasible source/state comparisons |
|---|---:|---:|
| Batrider Sticky Napalm | 13 | 52 |
| Jakiro Liquid Frost | 12 | 47 |
| **Total** | **13 reviewed fact records** | **99** |

The Jakiro count excludes Macropyre itself as a damage source and excludes the impossible listener-only case where the source is also the required `Liquid Fire` companion. All 13 source facts are checked for each applicable rule in the neither-drafted, source-only, listener-only and both-drafted orientations. Every positive result is compared after normalization against the legacy result contract.

The matrix separately checks all four accepted source mechanisms (`direct`, `periodic`, `attack_modifier`, `conditional`) and negative cases for wrong source trigger, broad `ally_or_enemy` target scope and environment attribution. The canonical matcher now requires exact target-team membership and a `damage_dealt` source trigger; its owner-role/owner-ID guard rejects mismatched actor ownership while allowing a prospective candidate to represent the same player as a drafted source.

The machine-readable audit preserves the original `pairDraftStateCoverage` smoke metric and adds `pairSourceDraftStateCoverage`, which reports **99 feasible comparisons across 13 reviewed fact records**. This proves parity for the current curated registry and these modeled conditions; it does not make future or unreviewed source abilities trusted automatically.


### Pair upgrade inventory readiness

The pair-result contract now accepts an optional `ownedUpgrades` snapshot in both the legacy evaluator and canonical projector. Its semantics are deliberately conservative:

| Input state | `upgradeReadiness` | `draftReady` for a Shard-gated rule |
|---|---|---:|
| Argument omitted (inventory unknown) | Omitted | false |
| Complete snapshot is empty | `missing` | false |
| Scepter only | `missing` | false |
| Shard owned | `available` | true |

The property is emitted only when a rule has a required upgrade and the caller supplies an inventory snapshot. Passing an empty list means the inventory is known and contains no supported upgrade; omitting the argument means the inventory is not known. This preserves existing callers: with no inventory provider, a Shard-gated result remains not draft-ready rather than assuming ownership or absence.

`draftReady` describes draft-pick and required-upgrade readiness only. It is not a claim that the proc is currently active: `conditional` remains true while the required target debuff/status is still a combat-state condition. The matrix compares legacy and canonical normalized pair results across both rules, all four draft-state orientations and four inventory snapshots: **32 rule/state cases**. Batrider's rule is the no-upgrade control; Jakiro's rule verifies the Shard gate.

This matrix remains contract and regression coverage; Stage 3.7 adds a narrow production source for the local player's upgrade state. In playing mode, GSI's local `hero` block supplies `aghanims_shard` and `aghanims_scepter`. The runtime treats the snapshot as complete only when both values are explicit booleans; `false` is known absence, while either missing flag, a disconnected/stale feed, or spectating mode makes ownership unknown. The source is intentionally local-player-only: spectator rows are not attributed to the drafter and do not feed `ownedUpgrades`. The scan cache is recomputed when this state changes and returns to unknown when GSI disconnects.

Both pair rules remain **partial**.

Both pair rules remain **partial**, not fully covered: the normalized result projector is still test-only, newly researched sources need explicit evidence and regression fixtures, and production actor attribution, spectator-row upgrade ownership, and the broader patch/upgrade state space remain outside this matrix.

### Loss-aware innate-rule bridge

`buildLegacyInnateRuleBridge()` enumerates all 19 active `INNATE_RULES` and preserves each original `InnateRule` payload. The bridge separately records the scope (12 hero-model, 6 ability-granted, 1 hero-model adaptation), granted-by gates, ability/tag/mechanic selectors, selector-specific reason and conditionality, availability semantics, patch and source URLs. The remaining typed-effect loss is explicit on each record with its source path and impact in `losses`.

The bridge reports `canonicalSelectorMatcherReady: true` for every current rule and `canonicalMatcherReady: false` for every rule. Selector comparison is now executable, but the result still carries the legacy effect category as metadata; it is not a typed `MechanicalFact` effect. The remaining work is to define typed innate effects and magnitudes only where patch-reviewed evidence supports them, then wire hero-model fact provision in a later runtime/shadow stage.

### InnateRule → MechanicalFact adapter (first loss-aware slice)

The new `legacy-innate-rule-mechanical-fact-adapter.ts` links each legacy rule to the existing canonical facts selected by its preserved selector. It does **not** create new `MechanicalFact` records from `InnateEffectKind`, selector text, or explanatory prose.

| Adapter outcome | Meaning |
|---|---|
| `mechanical_facts_linked` | A mechanic selector selected one or more existing fact IDs. The adapter returns those exact facts and their candidate provenance. |
| `candidate_only` | An exact-name/tag selector matched an ability candidate, but did not identify a specific fact. The candidate's facts remain context only. |
| `no_candidate_match` | No current registry candidate matched the rule in the supplied context. No synthetic fact is manufactured. |
| `mixed_candidate_and_fact_links` | The rule produced both fact-specific links and candidate-only matches. |

The machine audit evaluates all **19** active rules against the current mechanics registry. **15** currently have at least one candidate match; one teammate-only rule is classified `actor_context_required` because the single-actor adapter cannot establish its target seat. Three rules have no registry candidate and remain explicitly unlinked: Faceless Void Chronosphere model immunity and both Lone Druid Spirit Bear adaptations. The audit reports candidate matches, exact linked fact IDs, candidate-only names, actor-context requirements, and no-candidate rule IDs independently.

Two real fixtures demonstrate why the distinction matters:

- **Bane — Nightmare:** the Ability Draft rule matches the drafted `bane_nightmare` candidate by exact name. The existing `nightmare_sleep` status fact is retained in `candidateFacts`, but `matchedFactIds` is empty because the selector does not select a specific fact. The separate behavior that attacks do not wake Nightmare, including its Fiend's Grip exception, is not represented by this adapter.
- **Beastmaster — Inner Beast:** the rule links only existing summon/illusion facts from 27 real Ability Draft ability candidates. Familiar, a summon with unknown unit type, and an illusion fact requiring the Grimstroke model are excluded. The candidate facts are not rewritten; the adapter preserves the matched fact IDs.

Every adaptation reports `fullEffectMappingReady: false`. It retains the legacy effect category as metadata and records three semantic/linkage losses where applicable. This is a **selector-to-fact association layer**, not typed innate-effect parity, not a runtime provider, and not a production behavior change. The 19 rules therefore remain `partial`; the count of full typed mappings remains **0**.

### Legacy innate effect-category inventory

The 19 rules currently use six broad `InnateEffectKind` labels:

| Legacy category | Rules | Possible canonical kinds to investigate |
|---|---:|---|
| `illusion_damage` | 3 | `damage` |
| `mobility` | 1 | `movement_speed`, `forced_movement`, `reposition` |
| `spell_damage` | 4 | `damage` |
| `summon_attack_speed` | 1 | `attack_speed` |
| `survivability` | 2 | `survivability`, `shield`, `armor`, `magic_resistance`, `status_resistance`, `evasion`, `damage_reduction`, `heal` |
| `utility` | 8 | `ability_grant`, `resource_change`, `cooldown_interaction`, `unit_creation`, `unit_control`, `transformation`, `other` |

These canonical kinds are **investigation hints, not mappings**. The machine audit exposes the exact rule IDs per category and the evidence still required. At present, **0 of 19 rules have a typed effect mapping**. A legacy category alone cannot establish the exact effect, target/recipient, ownership, trigger, conditions, magnitude or patch-specific values. For example, `spell_damage` is not enough to construct a damage fact without damage type, mechanism, attribution and magnitude; `utility` and `survivability` are broad categories that may represent multiple distinct effects.

Do not convert any hint into a `MechanicalFact` effect until the rule-specific recipient, event/trigger, conditions and magnitude are supported by reviewed evidence. This inventory is intentionally separate from selector/result parity and does not change recommendation behavior.

Three rules do have a **narrow, directly typed sub-effect** already represented in the ability mechanics registry. The audit derives these mappings from the existing adapted `MechanicalFact` records and asserts that each source ability, granted ability and evidence record still match:

| Innate rule | Drafted source ability | Typed sub-effect | Remaining gap |
|---|---|---|---|
| `tinker-rearm-grants-keen-conveyance` | `tinker_rearm` | `ability_grant` → `tinker_keen_conveyance` | Keen Conveyance's targeting, channel and conditional fountain-conveyance behavior are not mapped by this grant fact. [Evidence](https://liquipedia.net/dota2/Tinker) |
| `earth-spirit-stone-remnant-magnetize-unlock` | `earth_spirit_magnetize` | `ability_grant` → `earth_spirit_stone_caller` | The complete shared-resource lifecycle, charge behavior, recipients and all remnant-consuming ability interactions remain separate facts. [Evidence](https://liquipedia.net/dota2/Ability_Draft) |
| `monkey-king-mischief-wukongs-command-unlock` | `monkey_king_wukongs_command` | `ability_grant` → `monkey_king_mischief`, conditioned on model `monkey_king` | The disguise behavior and model-specific tree restriction are still explanatory metadata, not a complete typed transformation contract. [Evidence](https://liquipedia.net/dota2/Monkey_King); [Valve's Ability Draft note](https://store.steampowered.com/news/posts/?appids=570&enddate=1639532671) |

This yields **3 rules with verified typed sub-effects, 0 fully mapped innate rules**. The new `innateTypedSubeffectCoverage` field reports the exact fact IDs, evidence URLs and residual gaps. It deliberately does not raise `canonicalMatcherReady` or change the 19-rule `partial` disposition. The remaining five utility rules and all other legacy effect categories still require rule-specific effect evidence.

A fourth rule now has a pair of **directional transformation sub-effects**:

| Innate rule | Drafted source ability | Typed transition | Condition |
|---|---|---|---|
| `troll-warlord-battle-stance-whirling-axes` | `troll_warlord_whirling_axes_melee` | `battle_stance: enabled` | Hero model `trollwarlord` |
| `troll-warlord-battle-stance-whirling-axes` | `troll_warlord_whirling_axes_ranged` | `battle_stance: disabled` | Hero model `trollwarlord` |

Both Whirling Axes abilities are independently draftable. The canonical transformation payload records only the direction of the toggle; it does not yet model Battle Stance's melee attack-time/range changes, armor scaling, attack-form side effects or persistence. A transformation without an explicit target ID and state remains untyped. The adapter does not infer a direction from `kind: transformation` alone. [Liquipedia](https://liquipedia.net/dota2/Troll_Warlord) · [official Troll Warlord page](https://www.dota2.com/hero/trollwarlord)

The separate `innateTypedTransformationCoverage` audit field asserts both fact IDs, the on/off state, the Troll model condition, Ability Draft availability and verified evidence URL. In total, **4 of 19 rules have at least one typed sub-effect (5 facts across the ability-grant and transformation mappings), while 0 of 19 rules are fully mapped**. All 19 remain `partial`; this does not change `canonicalMatcherReady`, nor does it wire the matcher into production.

## Legacy draft-plan families

| Legacy family | Canonical mapping | Parity state | What is actually proven | Still missing |
|---|---|---|---|---|
| `controlledUnits` | `unit_recipient` | Partial | One explicit `controlled_summon` recipient case with ownership is compared in both engines | Other unit classes, caster/self ownership, model-innate recipient sources, generic/unknown ownership and tag-only possible leads |
| `attackCarry` | None | **Legacy-only / unsupported for canonical parity** | The legacy heuristic is preserved with `inferred` confidence; the explicit decision is recorded in [ADR: attackCarry legacy-only](decisions/ADR-2026-12-17-attack-carry-legacy-only.md) | No canonical attack-carry kind; reopen only after a typed attack-modifier contract and positive/negative cross-engine fixtures exist |
| `statusFollowup` | `status_follow_up` | Partial | Exact status follow-up, two real Counter Helix links and wrong-status negatives; canonical matcher separately covers type/family selectors | Full cross-engine matrix for exact/type/family matching, polarity, target side, overlapping families and conditional statuses |
| `statusCounter` | `dispel_counter` | Partial | Enemy Lion Impale stun to two allied strong dispels; Fortune's End basic-dispel rejection and wrong-team target rejection | Exhaustive purge direction, basic-only/strong-only status classes, immunity, status resistance, death-only, undispellable and timing exceptions |

The canonical composer is not a one-to-one translation of legacy plan labels. It builds generic plans from typed interactions; the mappings above describe the current closest canonical match family, not a promise of identical ranking, order, confidence or explanation.

The `attackCarry` limitation is an explicit scoped policy decision, not an accidental gap: legacy inferred hints remain available and unchanged, while canonical parity is deliberately unsupported until a typed attack-modifier contract and its negative exception matrix are evidenced.

## Explicit non-goals during this audit

- Do not replace `evaluateAbilityInteractions`, `evaluateInnateModifiers`, or `discoverDraftPlanMatches`.
- Do not change score, ranking, overlay display or recommendation cutoff.
- Do not infer missing owner-side, damage-event-property, status-dispel, upgrade or patch data.
- Do not count schema-valid adapted facts as behavioral parity.
- Do not treat the pending Bex model catalogue record as a verified model-selection path.

## Stage 3.5 exit decision

**Stage 3.5 is not complete.** The audit now gives every current source entry a disposition. Both pair rules and all 19 innate rules have focused selector/result fixtures, but full pair behavior remains partial, typed innate effects and production provider wiring remain open, and the attack-carry plan family remains unsupported.

The next work should follow the original roadmap:

1. Define typed innate effects and magnitudes only where patch-reviewed evidence supports them; preserve the current legacy display category until each effect is proven.
2. Add canonical attack-carry policy or keep that family explicitly unsupported with a documented product decision.
3. Continue expanding pair-rule cross-engine coverage to the complete source-ability, damage-mechanism, ownership, target-side, exception and patch matrix. The upgrade-readiness slice covers 32 cross-engine rule/draft/inventory cases and now consumes local playing-mode GSI flags; spectator-row ownership and new source-ability evidence remain open. Keep the 13 reviewed source records under regression coverage and require event-flag evidence for every newly added damage source.
4. Expand cross-engine plan parity for each unit class and status selector.
5. Only after these gates, wire the canonical model-fact provider, then move to **3.6 Dataset and patch wiring** and **3.7 Shadow mode**.

## Regression command

```bash
npm test -- tests/unit/core/domain/legacy-mechanic-parity-audit.test.ts tests/unit/core/domain/legacy-mechanic-parity.test.ts tests/unit/core/domain/ability-interaction-fact-adapter.test.ts
```
