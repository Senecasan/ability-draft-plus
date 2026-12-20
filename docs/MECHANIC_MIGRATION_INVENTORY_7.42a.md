# Mechanic migration inventory — 7.42a

**Branch baseline:** Stage 3.7, `work/stage-37-gsi-owned-upgrade-state`  
**Inventory stage:** Stage 3.10  
**Generated from:** `buildMechanicMigrationInventory()` and the current legacy registries.

This inventory reports what is encoded in the repository. It is not proof that the listed abilities, innates, plan families or gameplay mechanics have been exhaustively researched. An absent field is unknown, not evidence that an interaction does not exist.

## Executive inventory

| Registry | Current count | Interpretation |
|---|---:|---|
| Ability-to-ability interaction rules | 2 | Both are reactive damage listeners: Sticky Napalm and Liquid Frost. |
| Hero innate / Ability Draft adaptation rules | 19 | 12 model-bound innate rules, 6 ability-granted adaptations, 1 model adaptation. |
| Legacy draft-plan families | 4 | `controlledUnits`, `attackCarry`, `statusFollowup`, `statusCounter`. |
| Rule-by-rule matrix entries | 25 | Every pair rule, innate rule and draft-plan family has 10 dimension states. |
| Ability mechanic registry keys | 99 | Three keys are explicitly unavailable in Ability Draft; 96 keys map to the pool. |
| Atomic legacy ability mechanic records | 113 | These are partial facts, not 113 complete ability dossiers. |
| Hero innate catalogue | 127 | Existing coverage ledger reports 13 catalogued innate identities with registered rules and 114 without. |
| Ability tag dataset | 513 | Existing coverage ledger reports 96 abilities with partial facts (18.7%) and 417 without curated facts. |

The ability-mechanic registry's 99 keys include `morphling_morph`, `ringmaster_funhouse_mirror` and `slardar_corrosive_haze`, all explicitly marked `availableInAbilityDraft: false`. Removing those three gives 96 pool-aligned ability keys. The 96 means “has at least one partial fact,” not “fully researched.”

## 1. Ability-to-ability rules

| Rule ID | Reactive ability | Source attribution | Event mechanisms | Required target state | Additional gate |
|---|---|---|---|---|---|
| `batrider-sticky-napalm-owner-damage-events` | Sticky Napalm | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `sticky_napalm` | Excludes HP removal, no-reflection and item-source events |
| `jakiro-liquid-frost-owner-damage-events` | Macropyre / Liquid Frost | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `liquid_frost` | Same-player Liquid Fire pick; Shard condition; same event exclusions |

Both pair rules remain **partial**, not fully covered. Stage 3.8 makes their current fields and unresolved dimensions explicit in the machine-readable matrix; it does not activate canonical matching in ranking or the overlay.

## 2. Innate and Ability Draft adaptation rules

The matrix contains every current `INNATE_RULES` entry (19 total): 12 `hero_model`, 6 `ability_granted`, and 1 `hero_model_adaptation`. It retains literal selector kinds and fields, including exact ability selectors, tags, mechanic selectors, exclusions, granting abilities, patch, evidence and `interactionScope` (defaulting to `owner`). These selectors are not promoted to fully typed effects.

The current effect-category mapping remains incomplete: all 19 innate rules are partial; the audit records zero full typed effect mappings. Verified typed sub-effects remain scoped exceptions (three ability-grant sub-effects and two directional Troll Battle Stance transformations); neither is a full innate-rule mapping.

## 3. Ability mechanic fact distribution

The 113 curated facts are distributed as follows:

| Mechanic kind | Fact records |
|---|---:|
| Ability dependency | 29 |
| Illusion creation | 21 |
| Summon creation | 14 |
| Damage mechanics | 14 |
| Debuff | 17 |
| Resource interaction | 4 |
| Ability grant | 3 |
| Dispel | 3 |
| Buff | 2 |
| Transformation | 2 |
| Attack modifier | 1 |
| Channel | 1 |
| Cooldown interaction | 1 |
| Shield | 1 |

The declared mechanic vocabulary also includes `clone`, `aura`, `heal`, `reposition` and `projectile`, but no facts of those kinds exist in this registry at this baseline. This is absence in the curated data set, not evidence that these mechanics are unimportant or unsupported by Dota.

### Reactive-damage source annotation

All 13 curated reactive `damage_dealt` facts explicitly declare all three required event-exclusion properties as `false`: `hp_removal`, `no_reflection` and `item_source`. Stage 3.10 adds one separate active-cast Quill Spray physical-damage fact (`trigger: cast`); it is deliberately outside this reactive event-source audit because Bristleback's passive can release reflected Quill Sprays through a different source. The legacy parity audit therefore still reports 13 fully annotated reactive records and zero incomplete records. The pair source/draft-state matrix covers 99 feasible rule/source/state cases (52 for Sticky Napalm and 47 for Liquid Frost).

This closes the event-flag gap for the **current curated damage facts only**. It does not prove that the 13 facts exhaust all Ability Draft damage sources, nor does it justify copying these flags to unreviewed sources. The wider ability registry contains 96 pool-aligned keys, many with no curated mechanic facts.

### Three registered producer/consumer selectors

`axe_berserkers_call` applies the exact `berserkers_call_taunt` debuff to enemy units. `axe_counter_helix` benefits from that exact status because taunted enemies are forced to attack the Axe holding Counter Helix.

A second cross-hero relationship is recorded: `troll_warlord_whirling_axes_melee` applies the exact `troll_warlord_whirling_axes_blind` debuff to enemies, and `axe_counter_helix` benefits from it. In patch 7.42, attacks that miss Axe because the attacker is blinded still advance Counter Helix's incoming-attack counter. This applies only when the blinded enemy actually attacks Axe; blindness is not represented as generic damage amplification.

Counter Helix's output remains pure area damage; its shared event counter requires 7/6/5/4 events by level. Aghanim's Scepter adds Axe's own landed attacks to the same counter. These are reviewed facts, not claims that the Scepter is owned or that the pair is always the best pick.

### Important field coverage

| Fact field | Records carrying the field | Assessment |
|---|---:|---|
| Trigger | 113 | Present on every atomic record |
| Damage type | 14 | Typed damage facts; includes the active Quill Spray cast |
| Damage mechanism | 14 | Typed damage facts; includes the active Quill Spray cast |
| Damage attribution | 14 | Present for the current typed damage facts |
| Damage event exclusion flags | 13 | All three flags are explicitly `false` on the 13 reactive `damage_dealt` facts |
| Status effects | 19 | Partial status coverage, expanded in Stage 3.10 |
| Dispel strength | 3 | Abaddon Aphotic Shield, Oracle Fortune's End, and Legion Commander Press the Attack specify dispel strength |
| Target-status interactions | 2 facts / 3 selectors | Counter Helix stores two exact modifier IDs; Quill Spray declares one type-level `armor_reduction` selector |
| Event-counter gates | 1 | Counter Helix keeps the shared incoming-attack counter, exact counted miss causes and Scepter-gated owner attacks |
| Required ability dependencies | 30 | Substantial but still partial |
| Upgrade gates | 12 | Some Shard/Scepter variants are represented |
| Required hero model | 7 | Model gates appear in a small set of facts |
| Shared resource identity | 7 | Limited resource-interaction coverage, including the Stone Remnant grant |
| Explicit resource operations | 5 | Rearm restores charges; Magnetize grants Stone Remnant; Boulder Smash and Geomagnetic Grip use it; Rolling Boulder consumes it |
| Cooldown reset exclusions | 1 | One explicit reset exception |

The field counts are non-exclusive: one record may contribute to several rows. Optional field absence remains unknown; do not fill it with assumed defaults. The Stage 3.8 inventory also adds `transformationId` and `transformationState` to the enumerated fact-field list so directional transformation facts are counted explicitly.


### Status producer/consumer and dispel inventory (Stage 3.10)

The central machine-readable report exposes this slice as buildMechanicMigrationInventory().statusMechanics. It is flattened per status record and retains source ability/fact indexes, status indexes, source trigger, patch/evidence, status-level and parent-mechanic target teams separately, and the original status payload (including duration, conditions and magnitude).

| Status field | Records | Stored interpretation |
|---|---:|---|
| Status records | 36 | 19 status-bearing ability facts; 23 distinct status IDs |
| Polarity | 31 debuffs / 5 buffs | Affected-unit perspective |
| Status-level target team | 26 enemy / 4 ally / 6 omitted | Omitted remains distinct; parent mechanic target is stored separately |
| Dispel class | 11 strong / 6 explicit unknown / 1 death-only / 18 omitted | Unknown and omitted are not treated as dispellable |
| Debuff immunity | 15 blocked / 2 pierces / 19 omitted | No immunity behavior is inferred |
| Target scope | 23 primary target / 7 enemies in area / 1 units in path / 1 self / 4 omitted | Omitted scope stays unknown |

Stage 3.10 adds five catalogued armor-reduction status sources and one type-level consumer selector into active Bristleback Quill Spray. Four producers are eligible for Ability Draft; Slardar Corrosive Haze is retained as a catalog-only fact because it is outside the shipped pool. The two existing exact Counter Helix modifier-ID relationships remain intact. The new selector is intentionally type-level: these spells use different modifier IDs, but each applies an enemy armor-reduction debuff, and a normal Quill Spray cast deals physical spell damage to that enemy. The link applies to a later active Quill Spray cast against a target already carrying the debuff. Hairball's own sequence casts Quill Spray before applying Goo and is not represented as a self-benefiting same-event interaction.

| Producer | Status ID | Recorded base behavior |
|---|---|---|
| Bristleback — Viscous Nasal Goo | `bristleback_viscous_nasal_goo` | Enemy primary target; 5 s; additive stacks up to 6; 1/2/3/4 armor reduction per stack; blocked by debuff immunity. Dispel strength is omitted. |
| Tidehunter — Gush | `tidehunter_gush` | Enemy primary target; 4 s; 3/4/5/6 armor reduction; reapplication refreshes duration. Dispel and immunity fields are omitted. |
| Templar Assassin — Meld | `templar_assassin_meld_armor` | Enemy primary target; applied on the Meld attack; 6 s; 2/4/6/8 armor reduction; independent modifier instances. Talent bonuses are excluded from base values. |
| Slardar — Corrosive Haze | `slardar_amplify_damage` | Catalog-only (not Ability Draft eligible); enemy primary target; 18 s; 8/14/20 armor reduction; pierces debuff immunity; death-only dispel. |
| Vengeful Spirit — Wave of Terror | `vengefulspirit_wave_of_terror` | Enemy units in area; 8 s; 3/4/5/6 armor reduction; reapplication refreshes duration and reduction. |

The active Quill Spray fact is typed as direct physical damage with a cast trigger. Passive-triggered reflected Quill Sprays are deliberately outside that fact and outside the reactive-damage event audit.

The three explicit dispel ability facts remain distinct from statuses those abilities may apply: Abaddon Aphotic Shield (strong, ally), Legion Commander Press the Attack (strong, ally), and Oracle Fortune's End (basic, ally or enemy). Aphotic Shield's dispel is separate from its barrier status; Fortune's End's basic dispel is separate from its root status, whose dispel class is explicitly unknown.

Cross-engine fixtures now include real Lion Hex and Shadow Shaman Hex sources, allied strong-dispel candidates, and basic Fortune's End rejection. A synthetic matrix compares basic/strong coverage, cleanse versus purge direction, wrong recipient side, unknown/omitted/death-only/undispellable status classes, missing dispel strength, and exact/type/family follow-up selector positives and negatives. These tests do not establish complete parity.


## 4. Legacy draft-plan families

The machine-readable matrix contains a behavior contract for each plan family:

| Family | Source → candidate semantics | Confidence / fail-closed policy | Current parity |
|---|---|---|---|
| `controlledUnits` | Typed summon/illusion/clone unit class ↔ drafted buff/aura recipient class | Typed overlap is verified; tag-only summon fallback is possible | Partial |
| `attackCarry` | Hero-targeted attack effects ↔ candidate steroid tag or typed attack modifier | Every result remains inferred; spell-steroid alone is insufficient | Unsupported |
| `statusFollowup` | Drafted non-neutral status ↔ candidate exact ID/type/family status interaction | Exact/type can be verified; family is inferred; conditional source notes lower confidence | Partial |
| `statusCounter` | Enemy-held, explicitly dispellable status ↔ candidate cleanse/purge of sufficient strength | Unknown dispel strength, wrong team and insufficient strength fail closed | Partial |

All four families check declared Ability Draft availability, selected-model and required-ability gates where the source mechanic exposes them. The current legacy plan engine excludes upgrade-tagged mechanics because it does not consume an owned-upgrade inventory; Stage 3.7's GSI upgrade state is used by the pair-interaction path, not silently applied to draft-plan matching.

Plan families are draft-time composition heuristics, not runtime event listeners. Their evidence dimension therefore points to implementation and fixture references; the current `DraftPlanMatch` contract does not propagate structured fact evidence.

## 5. Stage 3.8 rule matrix

`buildMechanicMigrationInventory().legacyRuleMatrix` produces 25 entries: 2 pair rules, 19 innate rules and 4 draft-plan families. Each entry has these ten dimensions:

- **Trigger:** event/trigger explicitly used by the legacy rule.
- **Effect:** typed or legacy-category effect semantics, with numerical values when present.
- **Target:** target team, status selector, recipient/unit selector or status polarity.
- **Attribution:** event-source attribution where represented.
- **Ownership:** model provenance, ability-grant ownership, explicit interaction scope, team-side or unit-control details where represented.
- **Dependencies:** exact abilities, selectors and other required conditions.
- **Upgrade gate:** explicit upgrade requirement, or `unknown` when the source has none.
- **Exceptions:** enumerated excluded events, abilities and fail-closed conditions.
- **Patch/mode:** verified patch and explicit mode scope, without inventing a validity range.
- **Evidence:** evidence URLs or source/test references, with unstructured evidence marked partial.

Each dimension is one of `documented`, `partial`, `unknown` or `not_applicable`. The matrix carries legacy parity status from `buildLegacyParityAudit()`: all 2 pair rules remain partial, all 19 innate rules remain partial, three plan families remain partial and `attackCarry` remains unsupported. A candidate-name match or a selector fixture does not promote a rule to covered.

## 6. Stage 3.10 status parity remains partial

Stage 3.10 expands the loss-aware inventory to 36 status records and adds four draftable armor-reduction producers plus one catalog-only Slardar status record feeding one type-level active Quill Spray consumer selector, while retaining the two exact Counter Helix links and three explicit dispel ability facts. The statusFollowup and statusCounter parity declarations therefore remain **partial**.

Remaining gaps include the sparse producer/consumer relationship registry, status resistance, timing, recipient ownership, and coverage outside the currently curated 19 status-bearing facts. Immunity and dispel values remain omitted when not directly established for a status. Do not infer dispelability from status type or promote family-selector tests into undocumented game relationships.

This is a repository-coverage statement, not a ranking of gameplay impact. Counts describe the current curated registry, not the full game mechanic universe.

## 7. Guardrails and definition of done

- Inventory every production legacy rule before migrating the family.
- Keep source event, effect, target, attribution, ownership, numeric behavior, gates, exceptions, patch/mode and evidence explicit where applicable.
- Add positive and negative parity fixtures, including missing/unknown input behavior.
- Compare candidate identity, conditions, confidence, explanation and evidence, not just whether a candidate appears.
- Do not convert tag-only hints into verified facts.
- Do not remove or bypass legacy behavior for a family until its parity gate passes.
- Do not enable canonical facts in ranking or overlay during inventory/shadow stages.
- Re-run the inventory regression test whenever any source registry changes; update this document deliberately when counts or gaps change.


### Resource-operation coverage (Stage 3.24)

The canonical inventory now records five explicit resource actions. Resource IDs without an explicit action remain visible as incomplete facts but do not participate in producer/consumer matching. The generic matcher compares the exact resource ID, requires a producer operation (`generates`, `grants`, `restores`, `shares`) against a consumer operation (`uses`, `consumes`), and requires confirmed ownership by the same drafter.

Cooldown coverage remains deliberately asymmetric: Doom Devour's explicit Rearm reset exclusion is encoded and tested, but the current legacy registry has no positive typed reset edge. A synthetic positive fixture tests the generic reset contract without adding unresearched gameplay data.
