# Ability and Innate Mechanics Research

Ability Draft companion dependencies registered as `ability_dependency` facts are rendered as soft tooltip hints. They identify a companion ability needed for an additional Ability Draft component, but they do not hard-exclude the base spell or remove it from suggestions. This is intentionally separate from the existing `requires` metadata, which represents a hard gate. A dependency hint is marked satisfied only when the companion is among the user's own drafted abilities.

## Purpose

Ability Draft Plus must reason about the mechanic an ability actually performs, not only its role label or original hero. The research layer exists to explain interactions between a selected hero model's innate, drafted abilities, Aghanim's Scepter/Shard variants, ability dependencies, and (eventually) allied/enemy hero-model pairs.

**Hero innates are always owned by and bound to their hero model.** In Ability Draft, the selected model is the gate for its innate; the innate can affect that player's drafted abilities even when those spells belong to other heroes, provided they satisfy the innate's actual trigger and mechanic. A spell's native owner is not an additional gate unless the specific mechanic explicitly says so. `ability_granted` entries describe separate Ability Draft adaptations activated by drafting a particular spell; they are not exceptions to innate ownership. `hero_model_adaptation` entries describe other model-bound AD behavior that is tracked separately from the hero's named innate.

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

Community testing and bug-report sources are indexed in [ABILITY_DRAFT_COMMUNITY_SOURCES.md](ABILITY_DRAFT_COMMUNITY_SOURCES.md). Use those reports to discover mechanics and edge cases, but keep player observations, reproducible tests, secondary stat pages, and Valve patch notes as distinct evidence classes.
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

- selected model innate -> any relevant abilities the same player may draft, including abilities native to other heroes;
- selected model innate -> abilities already drafted by that player, regardless of those abilities' original hero;
- one allied model's innate -> another ally's units/abilities, only when the innate's actual scope allows it;
- enemy model innate -> opposing drafted abilities, for counter and risk explanations;
- model-specific ability unlocks -> required hero model + Scepter/Shard + parent drafted ability;
- ability A -> ability B dependencies, including a third-ability requirement.

Skywrath Mage's Shield of the Scion now has a typed rule for verified magical damage instances against enemy heroes. The scan converts existing verified damage-profile components into `damage` mechanic facts; with the current 0 verified damage profiles, it deliberately emits no speculative matches.

The scan pipeline evaluates model-bound rules as directed source/target actor pairs. A recognized hero model is the source; the affected ability remains attributed to its positively identified player seat. The target actor may have an unknown hero model, but cross-seat evaluation requires known team sides. Each rule defaults to owner-only; `team`, `teammates`, `opponents` and `all` scopes must be explicitly declared and evidence-reviewed. The graph plumbing is implemented. The only active cross-owner rule is the narrow teammate interaction between Phantom Lancer's Illusory Armaments and Chaos Knight's Phantasm Scepter variant, which creates an illusion of each allied hero. This is not yet full gameplay model-pair coverage.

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
| Ability mechanic fact index | 78 ability entries | 80 entries map to current Ability Draft abilities; 2 normal-mode entries are explicitly excluded. |
| Ability mechanic fact coverage | 80/513 (15.6%) | These are partial, selected facts; complete ability dossiers remain at 0. |
| Innate interaction coverage | 13/127 innate identities | 13 catalogued innates have at least one rule for that exact innate; 114 remain catalogue-only. Lone Druid's two rule IDs share one innate identity. |
| Separate model-bound AD adaptations | 1 | Faceless Void's Chronosphere protection is tracked separately from the catalogued Distortion Field innate. |
| Separate Ability Draft innate grants | 2 | Bane/Nightmare and Tinker/Rearm are registered ability-granted effects, not rules for Bane's Ichor of Nyctasha or Tinker's Eureka!. |
| Generated damage profiles | 0 | The separate per-ability damage-profile generator remains empty. Four manually reviewed Zeus spell facts plus seven reviewed damage-event source abilities (Batrider Firefly/Flamebreak, Jakiro Dual Breath/Liquid Fire/Macropyre, Kunkka Torrent and Sand King Sand Storm) live in the mechanic index, not in generated profiles. |
| Full ability dossiers | 0 | A partial mechanic fact must not be called a complete ability review. |
| Cross-model team interaction graph | Directed graph foundation implemented; one reviewed teammate interaction is active (Phantom Lancer Illusory Armaments + Chaos Knight Phantasm Scepter) | Other cross-player scopes remain disabled until a specific mechanic and target relationship are evidence-reviewed. |

### Coverage update — December 15, 2026

The December 14 snapshot above is historical. The current branch's automated coverage test now expects **90 of 513 abilities (17.5%)** to have partial mechanic facts and 423 to remain undocumented. The curated appendix is maintained separately and should not be used as the programmatic count. The latest fact additions include Abaddon's Aphotic Shield and Oracle's Fortune's End.

## Cross-ability event interactions

The first pair-level rules are separate from hero-model innates and from win-rate pair statistics. They read explicit source-attributed damage events and provide an explanatory recommendation when one side of the interaction is already among the drafter's own picks.

- **Batrider — Sticky Napalm:** eligible direct, periodic, attack-modifier or conditional damage events credited to the ability owner can trigger its additional damage against an enemy already carrying Sticky Napalm. The rule stores the 7.42 values (6/12/18/24 bonus damage per stack, maximum 10 stacks). Damage from controlled units and special excluded event sources are not treated as equivalent to owner-sourced spell damage. References: https://liquipedia.net/dota2/Batrider and https://liquipedia.net/dota2/Damage_Instance.
- **Jakiro — Liquid Frost:** eligible damage events credited to Jakiro can trigger its bonus damage against a target already affected by Liquid Frost. In Ability Draft the interaction is bound to Macropyre, requires Liquid Fire to be drafted, and requires Aghanim's Shard; the scanner gates on the Liquid Fire pick and displays Shard as a conditional unlock. References: https://liquipedia.net/dota2/Jakiro, https://liquipedia.net/dota2/Ability_Draft, and https://dota2.fandom.com/wiki/Jakiro.

These matches do not change the underlying numerical score, but non-conditional confirmed pairs now enter the same top-tier priority-suggestion lane as positive empirical synergies. Upgrade-gated matches remain tooltip-only while the scanner cannot verify item inventory. The scan does not simulate per-tick combat logs or live damage-instance flags. Unknown attribution remains unknown; a generic "damage-over-time" label alone cannot activate a rule.

The curated index now includes illusion and target-copy variants, controlled summons and creeps, shared-resource interactions, model/ability gates, upgrade variants, Ability Draft dependencies and exceptions, status-effect facts, cooldown interactions, four direct magical damage facts for Zeus's lightning spells, and repeat-damage cadence facts for Kunkka's Torrent and Sand King's Sand Storm. The exhaustive in-pool key list and the remaining research queue are maintained in `ABILITY_MECHANIC_COVERAGE_7.42a.md`.

Ability Draft-specific examples include:

- **Bane — Nightmare:** drafting Nightmare enables the drafter and their illusions to attack Nightmared units without waking them. This is a separate ability-granted adaptation, not research coverage for Ichor of Nyctasha.
- **Tinker — Rearm:** drafting Rearm grants Keen Conveyance and, when its channel completes, replenishes one charge to charge-based abilities. References: https://liquipedia.net/dota2/Tinker and https://liquipedia.net/dota2/Ability_Draft.
- **Doom — Devour:** Rearm explicitly does not reset Devour's cooldown in Ability Draft. This is a negative interaction exception, not a positive synergy recommendation. References: https://liquipedia.net/dota2/Ability_Draft and https://liquipedia.net/dota2/Doom.
- **Bristleback — Hairball:** Hairball is a Shard-granted variant attached to Quill Spray. Ability Draft requires Quill Spray to unlock it and Viscous Nasal Goo for its Goo component; Hairball does not trigger on-cast effects. References: https://liquipedia.net/dota2/Bristleback and https://liquipedia.net/dota2/Ability_Draft.
- **Faceless Void — Chronosphere model protection:** the Faceless Void model and its illusions can move inside any Chronosphere, regardless of which team owns them. The Chronosphere haste effect remains limited to the drafting hero and their own units. This is a separate `hero_model_adaptation` rule and does not count as coverage for the catalogued Distortion Field innate. References: https://liquipedia.net/dota2/Ability_Draft and https://liquipedia.net/dota2/Faceless_Void.
- **Alchemist — Aghanim's Scepter Synth:** the Ability Draft adaptation is unlocked by drafting Greevil's Greed; the Alchemist hero page explicitly says Scepter Synth is not itself the innate ability. The current generated `ability_tags.json` has no `alchemist_greevil_greed` key, so this interaction is documented as blocked by missing generated ability data and is not represented as a live scanner rule. References: https://liquipedia.net/dota2/Alchemist and https://liquipedia.net/dota2/Ability_Draft.
- **Lone Druid — Summon Spirit Bear:** Savage Roar grants that ability to the Spirit Bear on the Lone Druid model. Spirit Link affects only the drafting hero and the Spirit Bear, not unrelated controlled units. Greater Bash is not a Lone Druid Spirit Link requirement; in Ability Draft it is a companion ability for Spirit Breaker's Charge of Darkness and Nether Strike.
- **Zeus — Static Field:** the Zeus-specific mechanics page explicitly includes Arc Lightning, Lightning Bolt, Heavenly Jump, Nimbus, and Thundergod's Wrath in Ability Draft compatibility. The generic Ability Draft overview lists a shorter set that omits Heavenly Jump; the hero-specific Zeus page also explicitly describes Static Field applying after Heavenly Jump, so the rule follows that more specific source. Nimbus is unlocked by Thundergod's Wrath with Aghanim's Scepter; Lightning Bolt must also be drafted for its corresponding Nimbus component to work. References: https://liquipedia.net/dota2/Zeus and https://liquipedia.net/dota2/Ability_Draft.
- **Skywrath Mage — Shield of the Scion:** after Mystic Flare is drafted, other drafted abilities can grant stacks when they deal magical damage to enemy heroes and trigger on-cast effects. The four manually reviewed Zeus spell facts are eligible for this explanation. References: https://liquipedia.net/dota2/Skywrath_Mage and https://liquipedia.net/dota2/Ability_Draft.

The generated damage-profile pipeline still reports 0 profiles. This is distinct from the four manually reviewed Zeus spell mechanics above; damage facts for other abilities must remain unknown until their own evidence is reviewed.

The reviewed innate catalogue still contains 127 hero entries and keeps Bex pending in `PENDING_INNATE_HERO_PROFILES`; this is distinct from runtime roster metadata. Stage 3.27a (PR #15) adds Bex as the 128th runtime hero chassis from source-derived metadata. Stage 3.27b (PR #16) adds the four core Q/W/E/R rows to the bundled and user-data databases: `bex_cosmic_horrors`, `bex_eldritch_grasp`, `bex_shriek` and `bex_howling_mass`. Their Ability Draft eligibility remains community-reported, not Valve- or client-verified. The innate, Engorge child ability and Scepter-only Tendril are not ordinary QWER pool rows.

This roster/database onboarding does not complete machine recognition. `ability_tags.json` remains at 513 entries, `class_names.json` remains at 528 labels, and no Bex functional tags, classifier class or hero-model templates have been fabricated. The Bex shadow hero and ability profiles remain unreviewed pending authentic captures and source-pipeline review. This distinction allows Bex to exist in the runtime roster/database without claiming full classifier or player-facing recommendation support. Primary references: https://www.dota2.com/newsentry/689775938650508005 and https://www.dota2.com/bex.

A mode-specific update was reported on December 10 by DotaNews (@newdota): all Bex abilities were said to be draftable, and it listed additional Shard/Scepter components for Undying, Techies and Clinkz. This is community reporting, not a Valve patch note; record the exact unlock conditions as provisional until reproduced in a live Ability Draft lobby. The same post's headline says Multicast is now in Ability Draft, but the current Liquipedia Ability Draft page still lists Ogre Magi's Multicast as unavailable for balance reasons. Treat that claim as conflicting/unverified and do not add `ogre_magi_multicast` to the supported pool on this evidence alone. Liquipedia's 128-hero roster report is consistent with the new runtime roster size, but does not establish that every new hero ability or upgrade is represented in the shipped classifier/database. References: https://tvgram.ru/newdota/41900, https://liquipedia.net/dota2/Ability_Draft, and https://liquipedia.net/dota2/Techies/Changelogs.

### Bex & Bogg — Mouth of Madness in Ability Draft (7.42a, provisional)

Mouth of Madness belongs to the **Bex hero model**. In Ability Draft, the selected Bex model applies Madness to qualifying spell damage from that player's drafted abilities, including spells that are not native to Bex. This is not a special ability-granted effect and does not require the drafted spell to belong to Bex. A first-hand in-game test supplied for this audit confirms that **Bex model + Kunkka's Torrent** applies Madness stacks.

A December 12, 2026 r/AbilityDraft discussion independently reports Madness from spell-damage ticks on the Bex model and specifically mentions Sandstorm as working. This makes multi-event damage spells important synergy candidates, but Sandstorm remains community-reported here until its event-by-event behavior is reproduced. The current direct test establishes Torrent as a working non-native example; it does not by itself prove that every damage-over-time, aura, channel, or spell-damage ability qualifies.

The exact Madness amount per damage event is unresolved. The Reddit thread mentions 2 stacks per tick, while the current DotaFury Bex page lists an Ability Draft parameter named `ABILITY DRAFT SPELL DAMAGE MADNESS` with value 3. Do not silently normalize these into one number: the sources may describe different client builds, event types, or an outdated observation.

Valve tracker issue [#38087](https://github.com/ValveSoftware/Dota2-Gameplay/issues/38087), opened December 10, 2026, claims Bex's and Zeus's innates do not affect non-native drafted abilities unless their corresponding native abilities are also drafted. It has no Match ID, no comments, and no reproduction details. The December 14 direct Bex + Torrent test contradicts that broad claim for Bex. Treat #38087 as an earlier-build, stale, or otherwise unverified report unless it is reproduced against the current client; it must not be used to impose a native-ability restriction on Mouth of Madness.

The working mechanic is therefore model-bound and already has one direct non-native spell example: Bex's Mouth of Madness reacts to Torrent damage. The next research question is the exact event/stack cadence and the full set of qualifying spell-damage sources, not whether the innate is tied to Bex's model.

The legacy model-bound Mouth of Madness rule remains registered in `INNATE_RULES`, and the Bex entry remains held in `PENDING_INNATE_HERO_PROFILES`. The runtime roster and database onboarding are now present through Stages 3.27a/3.27b (PRs #15/#16): Bex is the 128th runtime hero model, with the four core Q/W/E/R database rows. Ability Draft availability is still community-reported, and Bex functional tags, classifier class and hero-model templates remain pending authentic capture/review.

Stage 7.4a adds the canonical `hero_innate` fact `bex:mouth-of-madness:enemy-spell-damage` in `HERO_MODEL_MECHANIC_FACTS`. It models `damage_dealt` events attributed to the ability owner, limited to direct or periodic damage against enemies, and records the resource effect as `madness` / `generates`. Evidence stays `needs_reproduction` with medium confidence: the direct Bex + non-native Kunkka Torrent observation has no retained match ID or exact client build. The fact therefore yields only `possible` canonical matches. Sand Storm's damage cadence remains a useful periodic-source matcher fixture and a community reproduction lead, not an independently confirmed Bex/Madness interaction. No numeric Madness gain or maximum stack count is encoded. Do not claim player-facing Bex recommendation support or hand-edit the model/classifier artifacts.

The reproduction checklist and candidate test matrix are maintained in [ABILITY_DRAFT_COMMUNITY_SOURCES.md](ABILITY_DRAFT_COMMUNITY_SOURCES.md).
The directed cross-model graph foundation is now implemented for self, teammate and opponent actor contexts. Phantom Lancer's Illusory Armaments has one narrow `teammates` rule for Chaos Knight's Phantasm Scepter variant: the upgrade creates an illusion of every allied hero, so the Phantom Lancer model owner's innate can apply to the Phantom Lancer illusion even when a teammate owns Phantasm. Remaining work is evidence review and Ability Draft reproduction for every additional cross-player rule.

## Evidence and promotion rules

Use these evidence states when the research dataset is expanded:

- **Officially documented** — Valve patch notes or official game data establish the behavior.
- **Wiki-documented** — current Liquipedia/Dota 2 Wiki mechanics pages describe it, with patch compatibility checked.
- **Reproduced in Ability Draft** — exact model, drafted ability, upgrade, target, and patch were tested and recorded.
- **Community lead** — one or more player reports; retain as a lead until reproduced.
- **Known bug / fixed bug** — keep separate from intended synergy. Bugs must never produce a positive synergy recommendation.

Recheck a record when a patch changes either the innate, the ability, the relevant unit class, or the Aghanim upgrade. A patch number on a page is not a substitute for revalidation.

## Next implementation order

1. Finish Bex recognition readiness after runtime roster/database onboarding: collect authentic ability-slot crops and Bex model tiles, then review tags, classifier labels and templates through their source pipelines.
2. Build full ability dossiers from official Valve ability/upgrade data, then enrich their mechanics from Liquipedia and Dota 2 Wiki.
3. Review all hero innates for their true trigger, target scope, unit classes, model/ability dependencies, and Ability Draft behavior.
4. Expand the directed cross-model graph only with additional evidence-reviewed cross-player rule scopes.
5. Incorporate community leads with evidence grades and reproduction states.
6. Validate high-impact rules in Ability Draft and add regression tests for both matches and non-matches.
7. Only then allow a confirmed mechanical interaction to affect recommendation scoring. Until then, show explanations as mechanical evidence and keep them separate from observational synergy scores.


## Directed cross-model interaction graph

The domain layer exposes `evaluateInnateModelMatrix` as a directed model-owner -> ability-owner graph. Every positively seated actor is retained as a potential target and carries a stable seat ID, side and role (`self`, `teammate` or `opponent`). Only actors with a positively identified hero model can be sources. A target actor may have an unknown model while still owning recognized drafted abilities. Actor IDs keep duplicate hero-model choices distinct.

Each `InnateRule` can declare an `interactionScope`:
- `owner` (the default): only the player who owns the source model;
- `team`: the source actor and every other player on the same known team;
- `teammates`: other players on the same known team, excluding the source actor;
- `opponents`: players on the opposite known team;
- `all`: any actor whose team side is known.

The live scan supplies self, teammate and opponent actor targets from accepted seat assignments. The single-actor `evaluateInnateModifiers` and canonical selector matcher intentionally suppress `teammates`/`opponents`-only rules; only the directed matrix may evaluate those edges after confirming the source and target seats' relationship. The drafter's target context also includes the remaining ability pool; teammate and opponent targets include only their own positively identified picks. Rule prerequisites are evaluated from the source model owner's own drafted abilities. Cross-seat edges are rejected when either side is unknown, and a missing model on the target actor does not erase its positively identified ability ownership. The match payload retains both the model-owner context and the affected ability-owner context. The live scan regression test also verifies that a teammate-owned Chaos Knight Phantasm Scepter slot receives the Phantom Lancer explanation when the teammate's hero model is unknown, without changing its consolidated score.

All other current curated rules omit `interactionScope` and therefore remain owner-only. The Phantom Lancer teammate rule is deliberately separated from its owner-only caster-copy and conditional target-copy selectors, so unrelated teammate illusion spells do not inherit that cross-player match. This delivers the graph plumbing without manufacturing cross-player gameplay claims. Ability-granted adaptations remain separate: they are evaluated against the drafter's own picked abilities through `evaluateInnateModifiers`. All innate explanations remain outside scoring and ranking.

Facets are not a current game-mechanics dimension. Historical reports using facet terminology are retained only as `legacy_facet` references with stale status; they cannot map into active mechanic catalogs or feed recommendations.

## Player reports as a separate evidence layer

`src/core/domain/ability-draft-community-evidence.ts` stores dated Reddit discoveries with mode, confidence, status, model/hero-innate/ability references, and a reproduction task. Historical facet-era reports remain separate from current hero-model and ability mechanics. Community observations are not imported by the active rule registries and cannot affect recommendation ranking without current-patch Ability Draft evidence.

## Draft readiness versus runtime conditionality

Pair matches now separate `draftReady` (pick requirements are satisfied and no unverified Shard/Scepter gate remains) from `conditional` (the interaction still needs a combat state such as a target debuff, or a required upgrade). This keeps Sticky Napalm eligible for a draft suggestion while explaining its target-debuff condition; Liquid Frost remains gated from the priority lane until its Shard requirement is known. Neither property changes statistical score.
