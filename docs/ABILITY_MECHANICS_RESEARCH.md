# Ability and Innate Mechanics Research

Ability Draft companion dependencies registered as `ability_dependency` facts are rendered as soft tooltip hints. They identify a companion ability needed for an additional Ability Draft component, but they do not hard-exclude the base spell or remove it from suggestions. This is intentionally separate from the existing `requires` metadata, which represents a hard gate. A dependency hint is marked satisfied only when the companion is among the user's own drafted abilities.

## Purpose

Ability Draft Plus must reason about the mechanic an ability actually performs, not only its role label or original hero. The research layer exists to explain interactions between a selected hero model's innate, drafted abilities, Aghanim's Scepter/Shard variants, ability dependencies, and (eventually) allied/enemy hero-model pairs.

This is separate from Windrun's observational win-rate data. A statistical correlation can prioritize what to investigate, but it cannot prove that a mechanic works.

## Source policy

Use sources for the kind of evidence they can actually provide:

1. **Valve data and patch notes** — canonical ability/innate names, official descriptions, upgrade text, hero releases, and whether a behavior was explicitly changed or fixed.
2. **Liquipedia Dota 2** — detailed mechanics, unit classes, ability interactions, Aghanim unlocks, Ability Draft restrictions/dependencies, and patch history. Attribute reused material; Liquipedia content is CC BY-SA 3.0.
3. **Dota 2 Wiki** — a second detailed mechanics reference, especially for exceptions and interactions. Cross-check important facts against current patch data.
4. **HowDoIPlay (Tsunami)** — hero-level strategy, practical usage, counters, and qualitative context. It is an editorial guide, not a complete or patch-authoritative database of ability mechanics. Use it to generate strategic hypotheses and contextual notes, not as the sole proof of a technical interaction.
5. **Reddit, Steam discussions, YouTube and replay reports** — discovery of bugs, edge cases, and player-observed combinations. A single post or clip is a lead. Promote it to a confirmed rule only after independent reports, reproducible Ability Draft testing, or an official fix/note supports it.
6. **Dotabuff, OpenDota, STRATZ and Windrun data** — use for pick rates, win rates, and empirical outcomes. Do not use statistical association as proof of the underlying game mechanic.

A useful community-research example is the November 30, 2026 r/DotA2 report about Luna's Moon Glaives, Faceless Void's Time Lock, and Slark's Essence Shift producing a recursive on-hit interaction. The author describes testing it in a private lobby, and the discussion includes ways to test Ability Draft combinations. This is exactly the kind of cross-ability trigger chain the research layer should capture, but it remains a community lead until the exact build, game mode, and current patch behavior are independently reproduced: https://www.reddit.com/r/DotA2/comments/1y9ka44/new_patch_part_6_glaive_create_endless_feedback/.

The direct HowDoIPlay homepage was not retrievable by the audit browser. Its indexed description and references identify it as Tsunami's collection of hero tips, counters and guides. Search results also surface legacy HowDoIPlay Warding PDFs from roughly 2014; for example, the Phantom Lancer, Terrorblade and Naga notes are historical balance commentary, not current 7.42a mechanical truth. Every HowDoIPlay item therefore needs an article date and patch check before it is reused. Individual page claims must be fetched and verified before being copied into a dossier.

## Research record contract

Each ability dossier should eventually record:

- Stable internal ability name, owning hero, display name, and patch reviewed.
- Base effect and each Scepter/Shard/talent-granted variant that is relevant in Ability Draft.
- Mechanical families: illusion/clone/summon creation, damage, attack modifier, aura, buff/debuff, heal/shield, dispel, reposition, projectile, channel, transformation, and granted abilities.
- The exact affected unit class (for example: normal illusion, strong illusion, hero clone, controlled summon, ward, projectile, or building).
- Who/what is copied or affected: caster, target, ally hero, enemy hero, allied unit, enemy unit, and whether the effect is controlled by the caster or belongs to the target.
- Trigger: cast, attack, on-hit, on-death, damage dealt/taken, aura tick, channel tick, or crossing a wall.
- Damage type and delivery mechanism as paired facts; missing values stay unknown.
- Ability dependencies, required hero model, item-upgrade requirement, target team, Ability Draft availability, and explicit exclusions.
- Exception cases, known bugs, fixed bugs, source URLs, evidence grade, and the patch range for which the fact is believed to hold.

Unknown is not false. A missing record must never be treated as proof that an ability does not interact.

## Model-pair reasoning

The eventual interaction graph must distinguish at least these contexts:

- selected model innate -> abilities the same player may draft;
- selected model innate -> abilities already drafted by that player;
- one allied model's innate -> another ally's units/abilities, only when the innate's actual scope allows it;
- enemy model innate -> opposing drafted abilities, for counter and risk explanations;
- model-specific ability unlocks -> required hero model + Scepter/Shard + parent drafted ability;
- ability A -> ability B dependencies, including a third-ability requirement.

Skywrath Mage's Shield of the Scion now has a typed rule for verified magical damage instances against enemy heroes. The scan converts existing verified damage-profile components into `damage` mechanic facts; with the current 0 verified damage profiles, it deliberately emits no speculative matches.

The scan pipeline evaluates model-bound rules against the current selected model and evaluates Ability Draft innate adaptations when their activating ability is among the user's own drafted picks. It does not yet calculate the complete cross-product of all allied/enemy models, their innates, and every other player's draft. That is a separate implementation milestone; do not describe the current behavior as full model-pair coverage.

## Example: illusion sources are not interchangeable

The current illusion fact index intentionally separates the source of the copy, the team of the target, strong-illusion status, upgrade, dependency, and model gate.

- Naga Siren's Mirror Image creates illusions of the caster. This is a different case from an ability that copies its target.
- Grimstroke's Dark Portrait is a strong illusion of an enemy hero. In Ability Draft it is unlocked by Soulbind + Grimstroke's hero model + Aghanim's Scepter. It must not be suggested as a generic Scepter effect on an arbitrary model.
- Shadow Demon's Disruption creates illusions of its banished target.
- Terrorblade's Reflection creates enemy-hero copies, while Conjure Image creates a copy of Terrorblade.
- Skywrath Mage's Shield of the Scion stacks on magical damage instances against enemy heroes; this requires verified per-ability damage metadata, not just a `nuke` tag. The current rule remains dormant until that metadata exists.
- Earth Spirit's Stone Remnant and Monkey King's Mischief have model/ability unlock rules in Ability Draft: Magnetize unlocks Stone Remnant for the Earth Spirit model; Wukong's Command unlocks Mischief for the Monkey King model, with the tree-disguise behavior restricted to Monkey King.
- Chaos Knight's Phantasm has a caster-copy base mechanic and a separate allied-hero Scepter variant; Chaos Bolt's Shard illusion additionally depends on Phantasm.
- Some normal-mode mechanics are explicitly excluded from Ability Draft instead of being silently treated as draftable.

A rule for an illusion-focused innate must specify which of these cases it accepts. Matching only the broad word "illusion" is not sufficient.

## Current branch audit snapshot

Snapshot: `feature/innate-hero-synergy`, audited against the repository's shipped data and the 7.42a mechanic notes on 2026-12-14.

| Area | Current state | What it means |
|---|---:|---|
| Hero metadata / innate name catalogue | 127 heroes | Names are inventoried; this is not a full mechanical analysis. |
| Ability tag dataset | 513 abilities | Broad tags help search/filter; they are not full mechanic dossiers. |
| Ability mechanic fact index | 38 ability entries | 36 entries are in the Ability Draft pool; 2 normal-mode entries are explicitly excluded. The index contains 16 illusion facts, 13 controlled-unit facts, 3 Stone Remnant interactions, 3 ability grants, and 1 Nightmare interaction. |
| Innate interaction rules | 8 heroes | Phantom Lancer, Terrorblade, Beastmaster, Skywrath Mage, Earth Spirit, Monkey King, Bane, and Tinker have registered rules. |
| Full ability dossiers | 0 | A partial illusion fact must not be called a complete ability review. |
| Cross-model team interaction graph | Not implemented | Current evaluation is selected-model-centric. |

The current 38-record mechanic index contains these ability keys:

- **Illusion creation/copy:** `naga_siren_mirror_image`, `chaos_knight_phantasm`, `chaos_knight_chaos_bolt`, `phantom_lancer_spirit_lance`, `phantom_lancer_doppelwalk`, `phantom_lancer_juxtapose`, `shadow_demon_disruption`, `spectre_shadow_step`, `terrorblade_conjure_image`, `terrorblade_reflection`, `dark_seer_wall_of_replica`, `grimstroke_soul_chain`, `bane_fiends_grip`, `antimage_counterspell`, `hoodwink_sharpshooter`, and `vengefulspirit_command_aura`.
- **Controlled units and creeps:** `beastmaster_summon_razorback`, `brewmaster_primal_split`, `broodmother_spawn_spiderlings`, `chen_holy_persuasion`, `enchantress_enchant`, `enigma_demonic_conversion`, `furion_force_of_nature`, `invoker_forge_spirit_ad`, `lycan_summon_wolves`, `skeleton_king_bone_guard`, `undying_tombstone`, `visage_summon_familiars`, and `warlock_rain_of_chaos` create or control units that can receive the Beastmaster aura.
- **Shared-resource interactions:** `earth_spirit_boulder_smash`, `earth_spirit_geomagnetic_grip`, and `earth_spirit_rolling_boulder` use Stone Remnants.
- **Ability-granted innate adaptations:** drafting `earth_spirit_magnetize` grants Stone Remnant; drafting `monkey_king_wukongs_command` grants Mischief; drafting `tinker_rearm` grants Keen Conveyance. These are attached to the activating Ability Draft pick rather than gated by the drafting hero model.
- **Nightmare attack exception:** drafting `bane_nightmare` enables the drafting hero and their illusions to attack Nightmared units without waking them.
- **Explicitly unavailable in Ability Draft:** `ringmaster_funhouse_mirror` and `morphling_morph`.

This index is intentionally narrow. It is not a claim that the 68 in-pool abilities have been fully documented across damage, targeting, status effects, variants, dependencies, and every interaction.

The innate catalogue also does not yet include Bex & Bogg, released by Valve on December 9, 2026. Valve's hero page identifies Mouth of Madness as the innate and lists Cosmic Horrors, Eldritch Grasp, Shriek of Shuggoth, The Howling Mass, Engorge, and the Scepter-granted Tendril from Beyond. The current generated hero metadata has no `bex` entry (127 heroes total), and the ability tag data has no Bex abilities. Generated hero metadata, ability tags, model classes, and classifier artifacts must be refreshed through their source pipelines; do not hand-edit generated files to make the hero appear present. Primary references: https://www.dota2.com/newsentry/689775938650508005 and https://www.dota2.com/bex.

The new coverage audit functions in `ability-mechanic-research.ts` report documented versus undocumented facts and registered innate rules. A hero without a registered rule is a gap to investigate, not evidence that the innate has no interactions. Current examples include Beastmaster's Inner Beast (only typed player-controlled units/creeps and illusions are matched), Skywrath Mage's Shield of the Scion (activated by Mystic Flare and limited to magical damage against enemy heroes from sources with on-cast effects), Earth Spirit's Stone Remnant (activated by Magnetize and used by three Earth Spirit spells), Monkey King's Mischief (activated by Wukong's Command), Bane's Nightmare attack exception, and Tinker's Keen Conveyance (activated by Rearm). The Skywrath rule remains dormant until verified per-ability damage profiles include target-team and on-cast metadata; the project currently has 0 verified damage profiles.

## Additional model-native interactions reviewed in 7.42a

- **Zeus — Static Field:** Ability Draft compatibility is limited to Arc Lightning, Lightning Bolt, Nimbus, and Thundergod’s Wrath. The rule maps the three draftable parent ability keys; Nimbus is treated as the Scepter-granted Lightning Bolt component, not as a separate base pool ability.
- **Lone Druid — Summon Spirit Bear:** drafting Savage Roar grants that ability to the Spirit Bear on the Lone Druid model. Spirit Link affects the drafting hero and the Spirit Bear, not unrelated controlled units. The Ability Draft page also lists Greater Bash as a required companion for the Spirit Link component, tracked separately as a soft dependency hint.

## Evidence and promotion rules

Use these evidence states when the research dataset is expanded:

- **Officially documented** — Valve patch notes or official game data establish the behavior.
- **Wiki-documented** — current Liquipedia/Dota 2 Wiki mechanics pages describe it, with patch compatibility checked.
- **Reproduced in Ability Draft** — exact model, drafted ability, upgrade, target, and patch were tested and recorded.
- **Community lead** — one or more player reports; retain as a lead until reproduced.
- **Known bug / fixed bug** — keep separate from intended synergy. Bugs must never produce a positive synergy recommendation.

Recheck a record when a patch changes either the innate, the ability, the relevant unit class, or the Aghanim upgrade. A patch number on a page is not a substitute for revalidation.

## Next implementation order

1. Complete hero roster ingestion, including Bex & Bogg, through the generated data/model pipeline.
2. Build full ability dossiers from official Valve ability/upgrade data, then enrich their mechanics from Liquipedia and Dota 2 Wiki.
3. Review all hero innates for their true trigger, target scope, unit classes, model/ability dependencies, and Ability Draft behavior.
4. Build the cross-model interaction graph for self, ally and enemy contexts.
5. Incorporate community leads with evidence grades and reproduction states.
6. Validate high-impact rules in Ability Draft and add regression tests for both matches and non-matches.
7. Only then allow a confirmed mechanical interaction to affect recommendation scoring. Until then, show explanations as mechanical evidence and keep them separate from observational synergy scores.
