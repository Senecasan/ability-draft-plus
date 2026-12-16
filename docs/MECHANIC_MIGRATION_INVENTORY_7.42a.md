# Mechanic migration inventory — 7.42a

**Branch:** feature/innate-hero-synergy  
**Baseline:** 2026-12-15  
**Generated from:** `buildMechanicMigrationInventory()` and the current legacy registries.

This is an inventory of what is encoded in the repository at this baseline. It is not proof that the listed abilities, innates, or game mechanics have been exhaustively researched. An absent fact is a research gap, not evidence that an interaction does not exist.

## Executive inventory

| Registry | Current count | Interpretation |
|---|---:|---|
| Ability-to-ability interaction rules | 2 | Both are reactive damage listeners: Sticky Napalm and Liquid Frost. |
| Hero innate / Ability Draft adaptation rules | 18 | 11 model-bound innate rules, 6 ability-granted adaptations, 1 model adaptation. |
| Ability mechanic registry keys | 94 | Two keys are explicitly unavailable in Ability Draft; 92 keys map to the pool. |
| Atomic legacy ability mechanic records | 107 | These are partial facts, not 107 complete ability dossiers. |
| Hero innate catalogue | 127 | Existing coverage ledger reports 13 catalogued innate identities with registered rules and 114 without. |
| Ability tag dataset | 513 | Existing coverage ledger reports 92 abilities with partial facts (17.9%) and 421 without curated facts. |

The ability-mechanic registry's 94 keys include `morphling_morph` and `ringmaster_funhouse_mirror`, both explicitly marked `availableInAbilityDraft: false`. Removing those two gives 92 pool-aligned ability keys. This agrees with the current 92/513 partial-coverage figure; the 92 means “has at least one partial fact,” not “fully researched.”

## 1. Ability-to-ability rules

| Rule ID | Reactive ability | Source attribution | Event mechanisms | Required target state | Additional gate |
|---|---|---|---|---|---|
| `batrider-sticky-napalm-owner-damage-events` | Sticky Napalm | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `sticky_napalm` | Excludes HP removal, no-reflection and item-source events |
| `jakiro-liquid-frost-owner-damage-events` | Macropyre / Liquid Frost | `ability_owner` | direct, periodic, attack modifier, conditional | Enemy with `liquid_frost` | Same-player Liquid Fire pick; Shard condition; same event exclusions |

**Finding:** the rule engine currently has only two pair rules, both in the damage-event family. This is a genuine narrowness in the legacy interaction registry, not a reason to hard-code only these two into the new system. The next rules should be discovered from the full ability/mechanic research inventory and grouped by reusable event/effect family.

## 2. Innate and Ability Draft adaptation rules

The table below lists every current `INNATE_RULES` entry. “Selectors” are literal selector types in the legacy rule, not claims that the canonical model already represents their semantics.

| Rule ID | Model / provenance | Scope | Selector families |
|---|---|---|---|
| `phantom-lancer-illusory-armaments-illusion-creators` | Phantom Lancer | hero model | illusion copy source |
| `terrorblade-dark-unity-all-created-illusions` | Terrorblade | hero model | illusion |
| `skywrath-shield-of-the-scion-magical-spell-damage` | Skywrath Mage | ability granted | damage, magical, enemy team, on-cast filter |
| `bex-mouth-of-madness-spell-damage-events` | Bex & Bogg | hero model | damage, direct/periodic, enemy team |
| `bane-nightmare-attacks-on-sleeping-units` | Bane | ability granted | exact ability name |
| `tinker-rearm-grants-keen-conveyance` | Tinker | ability granted | ability grant |
| `earth-spirit-stone-remnant-magnetize-unlock` | Earth Spirit | ability granted | ability grant, shared resource |
| `monkey-king-mischief-wukongs-command-unlock` | Monkey King | ability granted | ability grant |
| `beastmaster-inner-beast-player-controlled-units` | Beastmaster | hero model | controlled summon/creep, illusion |
| `troll-warlord-battle-stance-whirling-axes` | Troll Warlord | hero model | transformation |
| `visage-silent-as-the-grave-familiars` | Visage | ability granted | familiar summon |
| `sand-king-caustic-finale-burrowstrike` | Sand King | hero model | debuff on cast |
| `venomancer-poison-sting-plague-ward` | Venomancer | hero model | ward attack modifier |
| `wraith-king-vampiric-spirit-reincarnation` | Wraith King | hero model | summon on death |
| `zeus-static-field-ability-draft-lightning-spells` | Zeus | hero model | exact ability names |
| `lone-druid-summon-spirit-bear-savage-roar` | Lone Druid | hero model | exact ability name |
| `lone-druid-summon-spirit-bear-spirit-link` | Lone Druid | hero model | exact ability name |
| `faceless-void-chronosphere-model-immunity` | Faceless Void | hero model adaptation | exact ability name |

The current rule scope breakdown is 11 `hero_model`, 6 `ability_granted`, and 1 `hero_model_adaptation`. Bex is pending in the generated hero/model pipeline. The separate Faceless Void adaptation is not the catalogue's Distortion Field innate. The existing coverage ledger therefore remains the source for catalogue-aligned 13/127 coverage; raw rule count must not be used as its numerator.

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
| Buff | 2 |
| Dispel | 3 |
| Transformation | 2 |
| Attack modifier | 1 |
| Channel | 1 |
| Cooldown interaction | 1 |
| Shield | 1 |

The declared mechanic vocabulary also includes `clone`, `aura`, `heal`, `reposition`, and `projectile`, but no facts of those kinds exist in this registry at the baseline. This is absence in the curated data set, not evidence that these mechanics are unimportant or unsupported by Dota.

### Two real target-status relationships into Counter Helix

`axe_berserkers_call` applies the exact `berserkers_call_taunt` debuff to enemy units. `axe_counter_helix` benefits from that exact status because taunted enemies are forced to attack the Axe holding Counter Helix.

A second, cross-hero relationship is recorded: `troll_warlord_whirling_axes_melee` applies the exact `troll_warlord_whirling_axes_blind` debuff to enemies, and `axe_counter_helix` benefits from it. In patch 7.42, attacks that miss Axe because the attacker is blinded still advance Counter Helix's incoming-attack counter. This applies only when the blinded enemy actually attacks Axe; blindness is not represented as a generic damage amplification.

Counter Helix's output remains pure area damage; its shared event counter requires 7/6/5/4 events by level. Aghanim's Scepter adds Axe's own landed attacks to the same counter.

The data stores the counter separately from the damage event: `damage_dealt` is the output event, while `eventCounters` retains the incoming-attack counter, threshold, exact counted miss causes (evasion, blind and uphill disadvantage), event-source attribution (`target` vs `ability_owner`) and Scepter-gated extra event source. Evidence: [Axe changelog](https://liquipedia.net/dota2/Axe/Changelogs), [Axe mechanics](https://liquipedia.net/dota2/Axe), [Taunt mechanics](https://liquipedia.net/dota2/Taunt), and [Counter Helix snapshot](https://dotapractice.com/abilities/axe-counter-helix).

This is a demonstrated mechanic link, not a claim that the pair is always the best pick or that the Scepter is owned. The legacy and canonical engines are compared on both exact status IDs, and negative fixtures reject mismatched IDs.

### Important field coverage gaps

| Fact field | Records carrying the field | Assessment |
|---|---:|---|
| Trigger | 107 | Present on every atomic record |
| Damage type | 13 | Only damage records |
| Damage mechanism | 13 | Only damage records |
| Damage attribution | 13 | Present for the current damage-event slice |
| Damage event exclusion flags | 0 | No source facts currently declare the full exclusion properties needed by the two reactive listeners |
| Status effects | 14 | Partial status coverage |
| Dispel strength | 3 | Abaddon Aphotic Shield, Oracle Fortune's End, and Legion Commander Press the Attack specify dispel strength |
| Target-status interactions | 1 | The Counter Helix fact holds two exact selectors: `berserkers_call_taunt` and `troll_warlord_whirling_axes_blind` |
| Event-counter gates | 1 | Counter Helix keeps the shared incoming-attack counter, exact counted miss causes and Scepter-gated owner attacks |
| Required ability dependencies | 30 | Substantial but still partial |
| Upgrade gates | 12 | Some Shard/Scepter variants are represented |
| Required hero model | 7 | Model gates appear in a small set of facts |
| Shared resource identity | 6 | Limited resource-interaction coverage |
| Cooldown reset exclusions | 1 | One explicit reset exception |

The field counts are non-exclusive: one record may contribute to several rows. Optional field absence remains unknown; do not fill it with assumed defaults.

## 4. Existing plan families

The legacy plan engine exposes four plan families:

- `controlledUnits` — unit creation matched to effects/auras for eligible recipient classes.
- `attackCarry` — inferred right-click/attack-modifier synergy.
- `statusFollowup` — drafted status source matched to a candidate's target-status interaction.
- `statusCounter` — enemy status matched to an eligible cleanse/purge.

This inventory does not include every newer graph-composition relationship already implemented in the canonical composer. Legacy parity therefore needs to compare the full behavior and explanation, not simply compare these four labels.

## 5. Migration coverage matrix

| Family | Present in legacy registry | Canonical vocabulary / primitives | Current migration state | Next requirement |
|---|---|---|---|---|
| Reactive damage listeners | 2 rules | typed damage event, attribution, status target, conditions, exclusions | Partial adapter and focused parity fixtures | Add source facts for all eligible damage sources and exclusion evidence; inventory other reactive listeners |
| Status application and follow-up | 14 status-bearing ability facts; 2 exact target-status interactions | status facts, target selectors, relationships | Two Counter Helix links (Axe taunt and Troll blind) now have legacy/canonical parity fixtures | Add more curated relationships, exact IDs, polarity, target side and ownership tests |
| Dispel / cleanse / purge | 3 dispel ability facts; Lion Impale provides a strong-dispellable stun source | status/dispel classes and counter relationships | Real enemy Lion Impale → allied Abaddon Aphotic Shield and Legion Commander Press the Attack strong-dispel counters now have legacy/canonical parity; basic Fortune's End and a wrong-team recipient are rejected | Expand reviewed status dispel classes, immunity interactions, death-only and undispellable cases |
| Unit creation / control | 35 illusion/summon facts, plus unit selectors in innate rules | unit classes, owner/control selectors, creates/controls relationships | Partial | Distinguish clones, normal/strong illusions, familiars, wards, controlled/neutral units |
| Attack modifiers and carry | 1 attack-modifier fact; legacy tag/heuristic path | attack event, modifier, attack stats | Mostly legacy heuristic | Formalize event source, delivery, target class and quantitative effect; retain inferred confidence otherwise |
| Innate model effects | 11 hero-model rules plus separate adaptation | model gates, effects, unit selectors | Partial, narrow set | Preserve selector semantics and per-model ownership; audit every catalogue innate |
| Ability-granted adaptations | 6 rules | ability grant/dependency, model/upgrade/recipient gates | Partial | Distinguish granted ability, behavior unlocked, and model-only restriction |
| Resources and cooldowns | 4 resource + 1 cooldown fact | resource/cooldown relationships | Sparse | Cover consume/gain/share/reset/exclusion and unknown resource state |
| Heal / shield / protection | 1 shield fact; no heal fact | heal, shield, immunity, barrier, mitigation | Sparse | Expand typed effects and distinguish recipient, type, duration and prevention |
| Movement / reposition / area / vision | selector-level references only | reposition, displacement, area, vision primitives | Not represented as ability fact families | Add only after inventory identifies concrete Ability Draft interactions |
| Channel / projectile | 1 channel fact; no projectile fact | channel and projectile event vocabulary | Sparse | Add lifecycle events, interruption and hit/miss behavior |

The “35 illusion/summon facts” cell is the sum of 21 illusion and 14 summon fact records; it does not count all unit-creation subtypes or establish full control semantics.

## 6. Priority order

1. **Reactive damage family completion:** preserve Sticky Napalm and Liquid Frost, then enumerate every source damage record that can be proven to meet attribution, event exclusions, target and mode requirements. Do not copy their allow-list onto unrelated listeners.
2. **Status producer/consumer family:** curate real Ability Draft status facts and explicit consumer relationships; this fills the largest gap between the current status model and current fact data.
3. **Unit creation/control family:** audit summon, illusion, clone, familiar, ward, controlled-creep and aura-receiver behavior with owner and copy-source distinctions.
4. **Ability-granted and hero-model adaptations:** translate each selector form without promoting broad tags into verified mechanics.
5. **Combat and utility effects:** attack modifiers, healing, shields, mitigation, movement, channels, projectiles, vision, resources and cooldown behavior.
6. **Patch/mode/evidence validation:** every family needs positive, negative, unknown-state, ownership and upgrade fixtures before shadow comparison.

## 7. Guardrails and definition of done

- Inventory every production legacy rule before migrating the family.
- Keep source event, effect, target, attribution, ownership, numeric behavior, gates, exceptions, patch/mode and evidence explicit where applicable.
- Add positive and negative parity fixtures, including missing/unknown input behavior.
- Compare candidate identity, conditions, confidence, explanation and evidence, not just whether a candidate appears.
- Do not convert tag-only hints into verified facts.
- Do not remove or bypass legacy behavior for a family until its parity gate passes.
- Do not enable canonical facts in ranking or overlay during the inventory/shadow stages.
- Re-run the inventory regression test whenever any source registry changes; update this document deliberately when counts or gaps change.
