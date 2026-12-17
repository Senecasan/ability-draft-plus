# Mechanic migration inventory — 7.42a

**Branch baseline:** Stage 3.7, `work/stage-37-gsi-owned-upgrade-state`  
**Inventory stage:** Stage 3.8  
**Generated from:** `buildMechanicMigrationInventory()` and the current legacy registries.

This inventory reports what is encoded in the repository. It is not proof that the listed abilities, innates, plan families or gameplay mechanics have been exhaustively researched. An absent field is unknown, not evidence that an interaction does not exist.

## Executive inventory

| Registry | Current count | Interpretation |
|---|---:|---|
| Ability-to-ability interaction rules | 2 | Both are reactive damage listeners: Sticky Napalm and Liquid Frost. |
| Hero innate / Ability Draft adaptation rules | 18 | 11 model-bound innate rules, 6 ability-granted adaptations, 1 model adaptation. |
| Legacy draft-plan families | 4 | `controlledUnits`, `attackCarry`, `statusFollowup`, `statusCounter`. |
| Rule-by-rule matrix entries | 24 | Every pair rule, innate rule and draft-plan family has 10 dimension states. |
| Ability mechanic registry keys | 94 | Two keys are explicitly unavailable in Ability Draft; 92 keys map to the pool. |
| Atomic legacy ability mechanic records | 107 | These are partial facts, not 107 complete ability dossiers. |
| Hero innate catalogue | 127 | Existing coverage ledger reports 13 catalogued innate identities with registered rules and 114 without. |
| Ability tag dataset | 513 | Existing coverage ledger reports 92 abilities with partial facts (17.9%) and 421 without curated facts. |

The ability-mechanic registry's 94 keys include `morphling_morph` and `ringmaster_funhouse_mirror`, both explicitly marked `availableInAbilityDraft: false`. Removing those two gives 92 pool-aligned ability keys. The 92 means “has at least one partial fact,” not “fully researched.”

## 1. Ability-to-ability rules

| Rule ID | Reactive ability | Source attribution | Event mechanisms | Required target state | Additional gate |
|---|---|---|---|---|---|
| `batrider-sticky-napalm-owner-damage-events` | Sticky Napalm | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `sticky_napalm` | Excludes HP removal, no-reflection and item-source events |
| `jakiro-liquid-frost-owner-damage-events` | Macropyre / Liquid Frost | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `liquid_frost` | Same-player Liquid Fire pick; Shard condition; same event exclusions |

Both pair rules remain **partial**, not fully covered. Stage 3.8 makes their current fields and unresolved dimensions explicit in the machine-readable matrix; it does not activate canonical matching in ranking or the overlay.

## 2. Innate and Ability Draft adaptation rules

The matrix contains every current `INNATE_RULES` entry (18 total): 11 `hero_model`, 6 `ability_granted`, and 1 `hero_model_adaptation`. It retains literal selector kinds and fields, including exact ability selectors, tags, mechanic selectors, exclusions, granting abilities, patch and evidence. These selectors are not promoted to fully typed effects.

The current effect-category mapping remains incomplete: all 18 innate rules are partial; the audit records zero full typed effect mappings. Verified typed sub-effects remain scoped exceptions (three ability-grant sub-effects and two directional Troll Battle Stance transformations); neither is a full innate-rule mapping.

## 3. Ability mechanic fact distribution

The 107 existing facts are distributed as follows:

| Mechanic kind | Fact records |
|---|---:|
| Ability dependency | 29 |
| Illusion creation | 21 |
| Summon creation | 14 |
| Damage event | 13 |
| Debuff | 12 |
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

All 13 currently curated damage facts explicitly declare all three required event-exclusion properties as `false`: `hp_removal`, `no_reflection` and `item_source`. The legacy parity audit reports 13 fully annotated records and zero incomplete records. The pair source/draft-state matrix covers 99 feasible rule/source/state cases (52 for Sticky Napalm and 47 for Liquid Frost).

This closes the event-flag gap for the **current curated damage facts only**. It does not prove that the 13 facts exhaust all Ability Draft damage sources, nor does it justify copying these flags to unreviewed sources. The wider ability registry contains 92 pool-aligned keys, many with no curated mechanic facts.

### Two real target-status relationships into Counter Helix

`axe_berserkers_call` applies the exact `berserkers_call_taunt` debuff to enemy units. `axe_counter_helix` benefits from that exact status because taunted enemies are forced to attack the Axe holding Counter Helix.

A second cross-hero relationship is recorded: `troll_warlord_whirling_axes_melee` applies the exact `troll_warlord_whirling_axes_blind` debuff to enemies, and `axe_counter_helix` benefits from it. In patch 7.42, attacks that miss Axe because the attacker is blinded still advance Counter Helix's incoming-attack counter. This applies only when the blinded enemy actually attacks Axe; blindness is not represented as generic damage amplification.

Counter Helix's output remains pure area damage; its shared event counter requires 7/6/5/4 events by level. Aghanim's Scepter adds Axe's own landed attacks to the same counter. These are reviewed facts, not claims that the Scepter is owned or that the pair is always the best pick.

### Status producer/consumer and dispel inventory (Stage 3.9)

The machine-readable `statusMechanics` section now enumerates every status subrecord in the current curated registry, rather than counting only the parent facts. It contains **14 status-bearing facts, 31 status records and 18 distinct status IDs**.

| Status field | Curated records |
|---|---:|
| Debuff | 26 |
| Buff | 5 |
| Status-level target team omitted | 6 |
| Explicit strong dispel | 11 |
| Explicit unknown dispel class | 6 |
| Dispel field omitted | 14 |
| Debuff immunity blocked | 14 |
| Debuff immunity pierces | 1 |
| Debuff-immunity field omitted | 16 |

The per-record ledger preserves the source ability/fact/index, status ID and type, polarity, status-level target team, parent-fact target team, target scope, dispel class, debuff-immunity interaction, status-resistance flag, stacking, duration, magnitude, conditions, patch and evidence. Optional source fields use explicit `present` / `omitted` states; an explicit `dispel: 'unknown'` is therefore distinct from an absent `dispel` property. Neither state means death-only or undispellable.

The 31 records are grouped in the source registry as follows: Crystal Maiden Crystal Nova (2) and Frostbite (3); Lion Impale (1), Voodoo (5) and Mana Drain (3); Shadow Shaman Voodoo (5) and Shackles (1); Abaddon Aphotic Shield (1); Oracle Fortune's End (1); Batrider Sticky Napalm (2); Bane Nightmare (4); Troll Warlord Whirling Axes (Melee) (1); and Axe Berserker's Call (2). The five Shadow Shaman Voodoo status components include Break only under the `Hex Breaks` talent condition; Bane's forced-movement component retains its alt-cast-disabled condition.

#### Explicit status consumers

There are still exactly **two authored target-status relationships**, both consumed by `axe_counter_helix`:

| Producer | Exact status ID | Consumer | Relationship |
|---|---|---|---|
| Axe Berserker's Call | `berserkers_call_taunt` | Counter Helix | benefits |
| Troll Warlord Whirling Axes (Melee) | `troll_warlord_whirling_axes_blind` | Counter Helix | benefits |

The relationship inventory is generated only from explicit `targetStatusInteractions`. It does not infer a consumer from shared type, family, text or tags.

#### Explicit dispel sources

The registry contains three dispel facts: Abaddon Aphotic Shield (strong, ally), Legion Commander Press the Attack (strong, ally), and Oracle Fortune's End (basic, ally or enemy). These ability-level dispel facts are separate from status effects the same ability may apply. In particular, Aphotic Shield's cleanse precedes its barrier, while Fortune's End's root remains a separate status record with an explicitly unknown dispel class.

#### Stage 3.9 parity additions and remaining limits

The canonical matcher now preserves each status effect as a distinct match even when one ability reuses the same status ID for several effect types. Match identity includes the source effect index, preventing deduplication from silently retaining only the last status type. This is a match-identity correction over already curated facts; it does not infer new producer/consumer links or wire canonical matching into the live UI.

Cross-engine fixtures now compare real Lion Impale and Lion/Shadow Shaman Hex statuses against Abaddon's and Legion Commander's strong dispels, and reject Oracle's basic dispel against those strong statuses. Synthetic parity cases compare omitted, explicit unknown, death-only and undispellable statuses; cleanse versus purge direction; wrong recipient side; and status type/family, polarity and target-side selector failures. Unknown or absent status dispel metadata never becomes an automatic counter.

`statusFollowup` and `statusCounter` remain **partial**. The fixtures do not establish exhaustive coverage of every curated status, every active family selector, debuff-immunity interactions, status resistance, all duration/timing exceptions, or recipient ownership. This stage changes the inventory and parity evidence only; it does not activate canonical matching in ranking, recommendation or overlay runtime paths.

### Important field coverage

| Fact field | Records carrying the field | Assessment |
|---|---:|---|
| Trigger | 107 | Present on every atomic record |
| Damage type | 13 | Only damage records |
| Damage mechanism | 13 | Only damage records |
| Damage attribution | 13 | Present for the current damage-event slice |
| Damage event exclusion flags | 13 | All three flags are explicitly `false` on all 13 curated damage facts |
| Status effects | 14 | Partial status coverage |
| Dispel strength | 3 | Abaddon Aphotic Shield, Oracle Fortune's End, and Legion Commander Press the Attack specify dispel strength |
| Target-status interactions | 1 fact / 2 exact selectors | The Counter Helix fact stores `berserkers_call_taunt` and `troll_warlord_whirling_axes_blind` |
| Event-counter gates | 1 | Counter Helix keeps the shared incoming-attack counter, exact counted miss causes and Scepter-gated owner attacks |
| Required ability dependencies | 30 | Substantial but still partial |
| Upgrade gates | 12 | Some Shard/Scepter variants are represented |
| Required hero model | 7 | Model gates appear in a small set of facts |
| Shared resource identity | 6 | Limited resource-interaction coverage |
| Cooldown reset exclusions | 1 | One explicit reset exception |

The field counts are non-exclusive: one record may contribute to several rows. Optional field absence remains unknown; do not fill it with assumed defaults. The Stage 3.8 inventory also adds `transformationId` and `transformationState` to the enumerated fact-field list so directional transformation facts are counted explicitly.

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

`buildMechanicMigrationInventory().legacyRuleMatrix` produces 24 entries: 2 pair rules, 18 innate rules and 4 draft-plan families. Each entry has these ten dimensions:

- **Trigger:** event/trigger explicitly used by the legacy rule.
- **Effect:** typed or legacy-category effect semantics, with numerical values when present.
- **Target:** target team, status selector, recipient/unit selector or status polarity.
- **Attribution:** event-source attribution where represented.
- **Ownership:** model provenance, ability-grant ownership, team-side or unit-control details where represented.
- **Dependencies:** exact abilities, selectors and other required conditions.
- **Upgrade gate:** explicit upgrade requirement, or `unknown` when the source has none.
- **Exceptions:** enumerated excluded events, abilities and fail-closed conditions.
- **Patch/mode:** verified patch and explicit mode scope, without inventing a validity range.
- **Evidence:** evidence URLs or source/test references, with unstructured evidence marked partial.

Each dimension is one of `documented`, `partial`, `unknown` or `not_applicable`. The matrix carries legacy parity status from `buildLegacyParityAudit()`: all 2 pair rules remain partial, all 18 innate rules remain partial, three plan families remain partial and `attackCarry` remains unsupported. A candidate-name match or a selector fixture does not promote a rule to covered.

## 6. Next family recommendation

**Next candidate: status follow-up and status counter.** The current reactive-damage source slice has complete event-exclusion annotation and 99 source/draft-state parity cases. By contrast, the registry contains 14 status-bearing facts but only two exact target-status relationships, plus three explicit dispel-strength facts. The next useful inventory/research step is to expand reviewed status producer/consumer relationships, polarity, target side, dispel class, immunity/death-only exceptions and ownership without generalizing from broad status types.

This is a repository-gap recommendation, not a ranking of gameplay impact. Counts describe the current curated registry, not the full game mechanic universe.

## 7. Guardrails and definition of done

- Inventory every production legacy rule before migrating the family.
- Keep source event, effect, target, attribution, ownership, numeric behavior, gates, exceptions, patch/mode and evidence explicit where applicable.
- Add positive and negative parity fixtures, including missing/unknown input behavior.
- Compare candidate identity, conditions, confidence, explanation and evidence, not just whether a candidate appears.
- Do not convert tag-only hints into verified facts.
- Do not remove or bypass legacy behavior for a family until its parity gate passes.
- Do not enable canonical facts in ranking or overlay during inventory/shadow stages.
- Re-run the inventory regression test whenever any source registry changes; update this document deliberately when counts or gaps change.
