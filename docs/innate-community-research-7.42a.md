# Community research: innate interactions and Ability Draft bugs (7.42a)

> **Retired mechanic dimension:** Facets were removed from Dota 2 in patch 7.41. Facet-dependent community reports in this document are historical leads only; they are not represented in the active evidence registry, evaluator, or current rules. Do not add facet gates back into executable rules. Re-test any underlying non-facet behavior independently.

Reviewed: 2026-12-13  
Scope: Ability Draft reports and player-discovered interactions. This is an evidence ledger, not a list of guaranteed current mechanics.

## Evidence policy

- Official Valve patch notes take precedence for whether a bug was fixed.
- ValveSoftware/Dota2-Gameplay issues are player reports, not confirmation by Valve unless a maintainer/patch note confirms the fix.
- Reddit and YouTube are discovery sources. A clip or anecdote is not enough to promote a rule into the scoring engine.
- Every finding must be tagged with game mode, patch, reproducibility, and status: `reported`, `reproduced`, `fixed`, `regression`, or `unknown`.
- Never add a positive recommendation score from an exploit or an unverified bug. Keep bug knowledge separate from intended innate synergy.

## Findings

### Confirmed by official patch notes

| Hero / interaction | Finding | Current evidence status |
|---|---|---|
| Chen — Zealot / Innate | Valve's 7.42a notes explicitly say Chen's innate was fixed for units he summoned. This matches the earlier report that the passive did not affect Forge Spirits and other controlled units in Ability Draft. | `fixed-in-7.42a`; retest Ability Draft after future patches. |
| Meepo — innate | Valve's 7.42a notes explicitly say Meepo's innate not working was fixed. | `fixed-in-7.42a`; interaction details still need a separate test. |
| Chen — Zealot unit lifecycle | Valve also fixed Zealot not dying when the Zealot ability is lost through Rubick Spell Steal or Morphling Replicate. | `fixed-in-7.42a`; not a generic summon synergy. |
| Chaos Knight — Ahead, Armageddon | Valve fixed the Armageddon charge hitting while CK was disabled or hidden. | `fixed-in-7.42a`; do not treat the old behavior as intended synergy. |
| Lycan — Wolf Bite | Valve fixed Wolf Bite permanently setting target max attack range to 150. | `fixed-in-7.42a`; historical bug, not a recommendation bonus. |
| Luna — Moon Glaives | Valve fixed Moon Glaive bounces triggering Snakebite. | `fixed-in-7.42a`; an interaction between abilities, not necessarily an innate. |
| Morphling — Aghanim's Scepter | Valve fixed multiple echo/targeting interactions with drafted abilities, including vector-targeted abilities and optional unit-target abilities. | `fixed-in-7.42a`; track separately from innate effects. |

Official source: https://www.dota2.com/newsentry/689774670193362169

### Player reports needing patch-specific retest

| Hero / interaction | Player-reported behavior | Status / use |
|---|---|---|
| Pugna innate + Powershot | Powershot reportedly travels to a random location instead of the aimed point in Ability Draft. | Reddit report from 2026-10-06; `reported`, current status unknown. Do not model as synergy. |
| Winter Wyvern innate + Nothl Projection + Decay | Reddit users reported repeated Decay level increases while Nothl Projection is cast, producing extreme damage and near-zero/negative cooldown. | Reddit report from 2026-12-01; likely exploit/bug. `reported`, needs replay and patch retest. Never score as intended synergy. |
| Alchemist Unstable Concoction + Dazzle ultimate | Valve issue report describes repeated Unstable Concoction casts during Dazzle ultimate duration. | Historical player report in issue #30406 (2026-01-14); `reported`, patch status unknown. |
| Forge Spirit in Ability Draft | Issue #30406 reports unusually strong Forge Spirits after fixes; a separate 2025 report says drafted Forge Spirit could fail to spawn on Clockwerk. | Conflicting historical reports; test the current implementation rather than assume either behavior. |
| Alchemist Seed Money + Wukong's Command | Issue #30406 reports excessive gold from Wukong's Command copies. | `reported` exploit; exclude from intended synergy scoring. |
| Axe / Zeus / Treant / Lich / Crystal Maiden innates | Issue #30406 reports some innates disabled in a particular patch. | Historical, patch-specific availability report; not evidence that these innates are always disabled. |

Sources:
- https://github.com/ValveSoftware/Dota2-Gameplay/issues/30406
- https://www.reddit.com/r/DotA2/comments/1wyyv1b/ability_draft_bug_powershot_with_pugnas_innate/
- https://www.reddit.com/r/Abilitydraft/comments/1yafkul/someone_had_a_level_24_decay_with_540_damage_and/

### Community patch roundup (Reddit)

A December 10, 2026 post in r/Abilitydraft summarizes recent Ability Draft changes and lists fixes including Chen's Zealot innate, Jakiro's Liquid Fire, Luna's Moon Glaives infinite attacks with certain abilities, Visage's Silent as the Grave vision, and Largo's Encore copying an unintended Grimstroke illusion buff. Treat this as a useful discovery/indexing source; verify each item against a Valve changelog or a reproducible match before encoding it as a stable rule.

Source: https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/

### YouTube discovery sources

- Dota 2 Tips, "7.42a PATCH - NEW Dota 2 TIPS, TRICKS, SECRETS and BUGS!" (2026-12-08): https://www.youtube.com/watch?v=vR4f7B2kpw0
- Dota 2 Tips, "NEW 7.42 PATCH - Dota 2 TIPS, TRICKS and BUGS!" (2026-11-24): https://www.youtube.com/watch?v=UB9sHRWM-z0
- DiL Gaming, "7.42 NEW BROKEN PUGNA ABUSE 6 THUNDERGOD'S WRATH IN A ROW | Dota 2 Ability Draft" (2026-11-19): https://www.youtube.com/watch?v=uZBEGybXIqI

These videos are leads for manual review, not proof by themselves. The searchable video descriptions do not establish which innate causes each trick, so no innate rule should be added from titles alone.

## Design implications for Ability Draft Plus

1. Separate `intendedSynergy` from `knownBug` and `patchFix`. A bug must never increase the ability score.
2. Add mode scope: `ability_draft`, `demo`, `all_modes`, or `unknown`. Demo-mode success does not prove Ability Draft works.
3. Store patch range and evidence URL on every finding. Old reports expire to `needs_retest` after a gameplay patch that touches either ability.
4. Add a confidence field: `official_patch_note`, `reproducible_match`, `multiple_player_reports`, `single_report`, `video_lead`.
5. Do not use Reddit/YouTube win or exploit clips as positive Windrun-like synergy data. They are qualitative leads only.
6. Before a rule enters `INNATE_RULES`, verify the exact drafted ability, model innate, target unit type, facet/Aghanim's dependencies, and whether the effect works in Ability Draft.
7. Keep known-bug warnings visible separately from the recommendation score; where a current bug makes a build unreliable, show a caution rather than a bonus.

## Next validation priorities

1. Recheck Chen Zealot after 7.42a in an Ability Draft lobby (official patch note says summoned units were fixed; verify controlled units and Forge Spirits individually).
2. Recheck Meepo innate in Ability Draft.
3. Reproduce or close the Pugna + Powershot report.
4. Inspect the Winter Wyvern + Nothl Projection + Decay replay/report and determine whether it is still possible.
5. Validate summon classification: Chen-controlled creeps, Lycan wolves, Enigma Eidolons, Nature's Prophet Treants, Warlock Golem, Visage Familiars, and Brewmaster spirits are not interchangeable unit classes.


## December 10, 2026 Ability Draft update (community-documented; build 7020–7022)

A December 10 r/Abilitydraft post and a separate community-compiled changelog report a substantial Ability Draft update. The detailed list is not present in Valve's December 7 public update notes, so treat these as **community/datamined findings pending direct in-game verification**, not as official patch-note confirmation.

### Draft-pool and upgrade changes reported

| Change | Reported behavior | Validation status |
|---|---|---|
| Bex & Bogg | Hero and abilities became draftable. | community-reported; verify current pool and exclusions. |
| Ogre Magi — Multicast | Multicast became draftable; reported parameters are 600 radius and 0.6s multicast delay. | community-reported; test target types and which drafted spells can trigger it. |
| Undying — Flesh Golem | Drafting Flesh Golem reportedly grants Zombie Bite with Aghanim's Shard. | community-reported; verify shard ownership/upgrade behavior. |
| Techies — Proximity Mines | Drafting Proximity Mines reportedly grants Minefield Sign with Aghanim's Scepter. | community-reported; verify. |
| Clinkz — Skeleton Walk | Drafting Skeleton Walk reportedly grants Burning Army with Aghanim's Scepter. | community-reported; verify. |
| Broodmother — webs | Web movement-speed bonus reportedly works on any web. | community-reported; determine whether this is intended and whether it depends on model/innate. |

### Bug fixes reported for Ability Draft

| Hero / interaction | Reported fix | How it affects our evidence ledger |
|---|---|---|
| Chen — Zealot innate | Innate not working fixed. | Consistent with Valve's explicit 7.42a note that Chen's innate now works on units he summoned. Do not count this as a second independent fix. |
| Jakiro — Liquid Fire | Unable to apply Liquid Fire fixed. | Mark historical report as likely fixed in this update; still needs an in-match AD retest. |
| Luna — Moon Glaives + certain abilities | Infinite attacks fixed. | Related to, but not necessarily identical to, Valve's 7.42a fix for Moon Glaive bounces triggering Snakebite. Keep both patch records distinct until the exact ability pair is identified. |
| Anti-Mage — Counterspell Shard | Shard upgrade not working fixed. | AD-specific upgrade compatibility; not an innate synergy. |
| Huskar — Nothl Projection | Unable to cast abilities during Nothl Projection fixed. | Potentially relevant to the earlier Winter Wyvern/Nothl/Decay exploit report, but does not establish that the Decay level/cooldown exploit is fixed. Retest the exact sequence independently. |
| Visage — Silent as the Grave | Incorrectly granted flying vision; fixed. | A vision/innate interaction correction; do not model the unintended vision as intended utility. |
| Largo — Encore + Grimstroke Dark Portrait | Encore copied an unintended illusion buff; fixed. | Ability-copy/illusion interaction, not a positive synergy. |
| Legion Commander — Outfight Them! | Armor bonus incorrectly failed to remain permanent; fixed. | Confirm exact AD interaction and whether the passive/bonus is available through drafting. |
| Wukong's Command + Outfight Them! | Soldiers granted extra Outfight Them! armor stacks; fixed. | Exploit/stacking bug; never award synergy points for the unintended extra stacks. |
| Techies — Reactive Tazer + Largo's Shard | Reactive Tazer disappeared from the ability bar; fixed. | UI/state bug, not a synergy. |

Sources:
- Community Ability Draft roundup (December 10): https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/
- Community-compiled December 10 update/build notes: https://www.reddit.com/r/DotA2/comments/1yhb6nt/valve_didnt_bother_giving_you_patch_notes_so_here/
- Valve's public December 7 update (does not list these Ability Draft changes): https://www.dota2.com/newsentry/689775938650507805

### Additional official Ability Draft baseline: Summer Scrub 2026

Valve's official Summer Scrub 2026 page lists multiple Ability Draft-specific fixes and draft-pool changes. Of particular relevance to the old Nothl Projection report, Valve explicitly fixed Nothl Projection allowing infinitely many Unstable Concoction throws; the concoction now ends when Nothl Projection is used. This is a separate, officially documented interaction from the December 2026 Huskar casting fix. It means the old Alchemist/Nothl exploit should not be treated as a current mechanic without fresh reproduction.

Other official AD changes include fixes for Spirit Form granting Recall, Mana Void granting Blink Fragment with Aghanim's Scepter, draft dependencies such as Plague Ward/Poison Sting and Ghostship/Admiral's Rum, attack modifiers with triggered attacks, and several shard/scepter upgrade mappings.

Official source: https://www.dota2.com/summerscrub2026

### Evidence handling after this update

- Preserve the original 7.42a confirmed fixes as their own patch entries; do not rewrite their patch attribution to December 10.
- Add December 10 items as community-reported update / needs-retest until verified in a live Ability Draft match or a Valve-authored changelog is found.
- Prioritize testing Multicast with unit-targeted drafted spells, all new Aghanim's upgrade mappings, Broodmother web movement speed, Huskar/Nothl ability casting, and the exact WW innate + Nothl Projection + Decay report.
- Keep unintended extra stacks, infinite casts, incorrect vision, and UI disappearance out of the synergy score. If still reproducible, surface them as reliability warnings only.


## Follow-up community analysis: Multicast, Chen zoo, and Nothl Projection (2026-12-13)

### Ogre Magi — Multicast in Ability Draft

The December 10 community thread contains useful early player feedback beyond the patch-change list:

- Players report Multicast appears to work with unit-targeted drafted spells; comments specifically discuss Hex, Fatal Bonds, Purification, Ink Swell, and Snapfire's Firesnap Cookie as candidates.
- The thread does **not** establish a complete targeting rule. Whether ally-targeted, enemy-targeted, point-targeted, AoE-with-unit-target, and no-target spells are eligible remains unverified.
- A player cautions that Multicast can be underwhelming without a spell that actually benefits from repeated casts. This is a draft-context observation, not a measured win-rate result.

Evidence: one community discussion, single-report / needs-retest; do not assign a generic high synergy score to Multicast. The recommendation engine should evaluate Multicast against each candidate spell's targeting mode and repeat-cast behavior, once those mechanics are verified.

Source: https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/

### Chen — Zealot and summon durability

In the same December 10 thread, a player says Chen is especially strong with low-health summons and mentions Bone Guard and Spiderlings, claiming that the combination can reach very high minimum HP with a talent. This is a useful lead for the Zealot innate's *survivability* effect, but it does not prove that every summon class is affected or that the quoted HP applies across patches/builds.

Important separation:
- Valve's 7.42a notes explicitly confirm a fix for Chen's innate not working on units he summoned.
- The community report is post-fix practical feedback, but still only a player report; it does not provide a match ID or controlled comparison.
- Do not infer that Tombstone zombies, Familiars, Eidolons, Golems, spiderlings, and converted creeps all share the same eligibility. Keep unit classes explicit in any future rule.

Source: https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability-draft-updates-in-last-patch/

### Nothl Projection — do not conflate separate bugs

There are at least two distinct reports/fixes involving Nothl Projection:

1. Summer Scrub 2026 officially fixed the Ability Draft interaction that allowed infinitely many Unstable Concoction throws; Valve states the concoction now ends when Nothl Projection is used.
2. A March 9, 2026 Ability Draft video documents a zero-second Unstable Concoction cooldown exploit involving Nothl Projection. This is historical video evidence and may refer to the same general exploit family, but it is not proof of the current status of the separate December 1, 2026 Winter Wyvern innate + Nothl Projection + Decay report.
3. The December 10 community roundup says Huskar could not cast abilities during Nothl Projection and that this was fixed. That is a separate casting restriction bug; it does not confirm the Decay level/cooldown issue was fixed.

Treat these as separate compatibility records with their own affected abilities, patch dates, and statuses. Never use any exploit behavior as a positive synergy signal.

Sources:
- https://www.dota2.com/summerscrub2026
- https://www.youtube.com/watch?v=bYIhZsTGEGM
- https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability-draft-updates-in-last-patch/

### Updated practical validation queue

1. **Multicast:** create a targeting matrix for drafted spells (unit enemy, unit ally, point, AoE with unit target, no-target, channelled, toggle). Record whether Multicast triggers, number of casts, target selection, and whether repeated casts consume extra mana/cooldown.
2. **Chen Zealot:** compare Bone Guard, Spiderlings, Forge Spirits, Holy Persuasion creeps, Lycan wolves, Enigma Eidolons, Nature's Prophet Treants, Warlock Golem, Visage Familiars, and Tombstone zombies. Record base HP and Zealot-adjusted HP separately.
3. **Winter Wyvern + Nothl + Decay:** use a fresh Ability Draft lobby and capture before/after spell level, cooldown, damage, and whether repeated Nothl casts are required. The report remains unknown until reproduced or disproved on the current build.
4. **Broodmother web movement speed:** determine whether the December 10 change applies to every source of web, and whether any hero-model innate modifies the result.
5. **New shard/scepter mappings:** verify the reported Flesh Golem/Zombie Bite, Proximity Mines/Minefield Sign, and Skeleton Walk/Burning Army grants, including ownership and timing of shard/scepter acquisition.

No scoring rules were changed from these community reports. They remain leads pending reproducible Ability Draft evidence.


## Official Valve baseline cross-check (reviewed 2026-12-13)

The official Summer Scrub 2026 page is a stronger source than the community roundup for the following Ability Draft mechanics. These entries should be treated as official patch-note facts, while still retesting current behavior after later game updates:

### Explicit draft-pool and upgrade rules

| Drafted ability / rule | Valve-documented behavior | Classification |
|---|---|---|
| Oracle — False Promise | Diviner's Deck is drafted alongside False Promise and unlocked through Aghanim's Scepter. | official draft dependency |
| Wraith King — Bone Guard | Bone Guard is draftable. | official draft-pool addition |
| Night Stalker — Midnight Feast | Midnight Feast is draftable. | official draft-pool addition |
| Outworld Destroyer — Objurgation | Objurgation is draftable. | official draft-pool addition |
| Troll Warlord — Whirling Axes | Only one of the melee or ranged versions is draftable per game. | official mutual exclusion |
| Ogre Magi — Ignite | Fire Shield is granted by Aghanim's Shard when Ignite is drafted. | official shard mapping |
| Disruptor — Kinetic Field | Kinetic Fence is granted by Aghanim's Shard when Kinetic Field is drafted. | official shard mapping |
| Tusk — Tag Team | Drinking Buddies is granted by Aghanim's Shard when Tag Team is drafted. | official shard mapping |
| Muerta — Pierce the Veil | Spectral Slug is granted by Aghanim's Shard when Pierce the Veil is drafted. | official shard mapping |
| Invoker | Scepter and Shard now upgrade all possible abilities. | official upgrade behavior |

### Explicitly fixed draft side-effects / bugs

Valve's Summer Scrub notes also confirm fixes for:
- Plague Ward no longer automatically granting Poison Sting.
- Ghostship no longer automatically granting Admiral's Rum.
- Raven's Veil no longer granting Shodo Sai.
- Spirit Form no longer granting Recall.
- Mana Void no longer granting Blink Fragment with Aghanim's Scepter.
- Gravekeeper's Cloak Aghanim's Shard upgrade working correctly.
- Attack modifier abilities working with triggered attacks.
- Summon Raptors no longer disappearing permanently when toggled.
- Flak Cannon attacks no longer cleaving.
- Pierce the Veil no longer granting Muerta's attack.
- Poof no longer teleporting globally to a Meepo model on the opposing team.

These are draft compatibility / ability-grant rules, not model-innate synergies. Keep them in a separate Ability Draft compatibility registry rather than the innate rules.

Official source: https://www.dota2.com/summerscrub2026

### Patch provenance correction

The public Valve 7.42a notes (November 24, 2026) explicitly confirm Chen's summoned-unit innate fix, Meepo's innate fix, CK Armageddon, Lycan Wolf Bite, Luna Moon Glaives + Snakebite, and several Morphling Scepter echo/targeting fixes. They do **not** document the full December 10 community list (Jakiro Liquid Fire, Huskar/Nothl casting, Visage vision, Largo/Grimstroke illusion buff, Legion Commander armor stacking, etc.).

The public Valve December 7, 2026 update notes are primarily Midway of Madness, general gameplay, and miscellaneous fixes; they do not list the December 10 Ability Draft changes. SteamDB records several additional Dota client builds on December 8–10, but a build timestamp alone does not establish a particular gameplay change. Therefore:
- keep December 10 items marked community-reported / needs-retest;
- do not cite the December 7 update as confirmation of those items;
- promote an item only when a Valve-authored note, game-data diff, or reproducible current Ability Draft test supports it.

Sources:
- Valve Summer Scrub 2026: https://www.dota2.com/summerscrub2026
- Valve 7.42a: https://www.dota2.com/newsentry/689774670193362169
- Valve December 7 update: https://store.steampowered.com/news/app/570
- SteamDB build history (timestamps only; not mechanic evidence): https://steamdb.info/app/570/patchnotes/

## Architecture recommendation: keep two registries separate

Do not expand the current innate rules with general Ability Draft compatibility facts. They represent different questions:

- **Innate interaction:** Does the selected hero model's innate modify a drafted ability or the units it creates?
- **Ability Draft compatibility:** Does drafting this ability grant another ability, suppress an ability, impose a mutual exclusion, or have a mode-specific bug/fix?

A future compatibility record should minimally include:
- id, kind (draft_dependency, granted_ability, mutual_exclusion, known_bug, fixed_bug);
- sourceAbility, optional grantedAbility / excludedAbility;
- mode (normally ability_draft);
- status, confidence, introducedPatch, lastVerifiedPatch;
- sourceUrl and a concise note.

This registry should initially be informational and validation-oriented. It must not alter Windrun's statistical score until the exact mechanic is confirmed and the scoring impact is independently justified.


## Additional official baseline: 7.41d Ability Draft fixes

Valve's official update history also documents two earlier Ability Draft-specific fixes in 7.41d:
- Forge Spirit no longer starts at too high a level.
- Brewmaster's old Aghanim's Scepter version is no longer available in the Ability Draft pool.

The Summer Scrub 2026 draftable pool list also explicitly includes Troll Warlord's Berserker's Rage. This is separate from the rule that only one of Whirling Axes (Melee) or Whirling Axes (Ranged) may be drafted per game.

These facts are now represented in `src/core/domain/ability-draft-compatibility.ts` with patch provenance and an official Valve source URL. Historical fixes remain informational; they must not be interpreted as current positive synergies.

Source: https://www.dota2.com/news/updates/80190?l=english


### Verification status warning

Summer Scrub 2026 predates the 7.42 / 7.42a game updates. Its draft-pool and shard/scepter mappings are officially documented facts for that source patch, but they have **not** been independently rechecked against the current 7.42a+ build in this repository. The compatibility registry therefore labels these as `documented_rule` with `verificationStatus: needs_retest`, not as currently verified behavior. The 7.41d Forge Spirit and Brewmaster entries are historical fixes. Do not let any record influence recommendations until current-patch behavior is checked.


## New hero coverage gap: Bex & Bogg (December 9, 2026)

Valve released Bex & Bogg on December 9, 2026. The official hero page identifies **Mouth of Madness** as the innate and lists Cosmic Horrors, Eldritch Grasp, Shriek of Shuggoth, The Howling Mass, Engorge, and Tendril from Beyond.

The current fork data snapshot is older than this release:
- `resources/data/hero_meta.json` contains 127 heroes and has no `bex` entry.
- `INNATE_HERO_CATALOG` remains aligned to those 127 generated models and intentionally has no active Bex row.
- `PENDING_INNATE_HERO_PROFILES` now records Bex & Bogg / Mouth of Madness separately, and `INNATE_RULES` contains a model-bound rule for qualifying enemy spell-damage events.
- Hero-model identification still resolves a model through the owning hero of its defining ability in the ability/hero database. The pending profile and rule do not make Bex identifiable in the current shipped data.

**Do not patch generated hero/ability data by hand.** Refresh the upstream Windrun/static-data and model-classification inputs, then move Bex from pending to the active catalog only when the generated hero roster and model identity are actually present. Until that end-to-end intake is complete, the new rule is dormant in the current fork.

Mouth of Madness is described by Valve as causing Bex & Bogg's attacks and abilities to build Madness on enemy heroes, eventually forcing them to attack allies. The user directly reproduced Madness from non-native Kunkka Torrent on the Bex model. A model-bound Ability Draft rule now matches typed direct/periodic enemy spell-damage facts; this is deliberately not tied to Bex-native ability names. Community reports mention Sand Storm, and its damage cadence is documented below, but the Madness interaction itself has not yet been reproduced by the user. Exact Madness gained per event remains unresolved (community reports 2 while a DotaFury Ability Draft parameter lists 3). The typed cadence records Torrent damage every 0.2 seconds and Sand Storm damage every 0.2 seconds. Sand Storm's 7.37e duration change reduced it to 16/20/24/28 seconds, corresponding to 80/100/120/140 potential damage events by ability level. These are counts of spell-damage events, not verified Madness-stack counts. Sources: https://liquipedia.net/dota2/Kunkka, https://liquipedia.net/dota2/Sand_King, and https://liquipedia.net/dota2/Sand_King/Changelogs.

Official sources:
- https://www.dota2.com/newsentry/689775938650508005
- https://www.dota2.com/bex?l=english


### Bex & Bogg integration dependency map (repository audit, 2026-12-13)

The missing hero is a multi-source data gap, not just a missing innate-catalog row. The current fork was checked in these files:

| Layer | Current state | Why it matters |
|---|---|---|
| `resources/data/hero_meta.json` | 127 entries; no `bex` | Model chassis and hero-model tags used by recommendation scoring are absent. This file is generated by the external `../ad_data_gather_script/build_ability_tags.py`; do not hand-edit it. |
| `INNATE_HERO_CATALOG` / `PENDING_INNATE_HERO_PROFILES` | Active catalog remains 127 entries; Bex / Mouth of Madness is held in the pending list and `INNATE_RULES` | The model-bound rule is prepared but dormant until generated hero metadata and model identification include Bex. |
| `resources/data/ability_tags.json` | no Bex ability entries | No curated mechanical/role tags exist for the new ability set. This is generated by the same external data pipeline; do not hand-edit. |
| `resources/model/class_names.json` | no Bex ability classes | The current image classifier cannot identify Bex ability icons as known classes. A data refresh alone cannot teach the classifier new icon classes; a compatible retraining/release of the ONNX model and class-name list is required. |
| `resources/dota_ad_data.db` / runtime database | bundled seed database is separate from generated JSON; runtime scraper rebuilds hero/ability rows from Windrun static data and stats | Model identification uses the hero owning the defining ability (ability order 2). Runtime Windrun data must include Bex as a hero and the defining ability with correct ownership. |
| Liquipedia enrichment | supplies `ability_order` and ultimate metadata | The Bex defining ability must be recognized as the hero's model-defining ability (order 2) or the model slot remains unidentified. |

The production scrape path was traced in `src/core/scraper/orchestrator.ts` and `data-transformer.ts`: it fetches Windrun static heroes/abilities plus hero/ability stats, upserts the returned hero and ability rows, and links abilities to heroes using ownerHeroId or a hero-name prefix fallback. `identifyHeroModels` then identifies the hero through the owner of the detected defining ability. This means an added innate profile alone cannot make Bex identifiable.

**Required end-to-end gate before claiming Bex & Bogg support:**
1. Windrun static heroes and static abilities include Bex & Bogg and its defining ability; the stats feed includes the hero and enough ability records for the app's upsert path.
2. The classifier is retrained with Bex ability icon classes and its ONNX model plus `class_names.json` are released as a matched pair.
3. The external data-generation pipeline refreshes `hero_meta.json` and `ability_tags.json`; review the generated tags and model profile.
4. Liquipedia (or another approved source) supplies correct ability order so model identification uses the proper defining ability.
5. The pending Bex profile can move into the active catalog only after generated hero metadata and model identification include the `bex` model; keep the Mouth of Madness rule model-bound and maintain its direct/periodic spell-damage selector.
6. Add fixtures covering Bex recognition, unknown/new hero behavior, and no false-positive innate matches; run unit tests, typecheck, and build before release.

The Windrun API endpoint could not be independently queried from this audit environment, and no current source feed or trained classifier artifact containing Bex was available in the repository. Therefore the current app remains **unable to identify Bex end-to-end**, even though a pending profile and model-bound mechanic rule are now prepared. No generated JSON, database, or classifier artifact was hand-edited.



## Scoring audit: damage-type demand must not use teamfight role tags (2026-12-13)

A review of `src/core/domain/scan-processor.ts` found that the Round-5 amp-demand calculation currently treats:
- `steroid` as the team's physical-damage demand;
- `nuke` **or** `teamfight_ult` as magical-damage demand;
- the same `nuke` / `teamfight_ult` union as the user's own spell-damage demand for `spell_steroid`.

This is a semantic mismatch. `teamfight_ult` describes strategic/teamfight function, not damage presence or damage type. The generated dataset includes non-damaging teamfight abilities such as Abaddon's Borrowed Time, Naga Siren's Song of the Siren, Omniknight's Guardian Angel, Undying's Tombstone, and Dark Willow's Terrorize. In particular, Terrorize is a fear/control effect; its separate level-25 talent damage does not make the base ability a magical-damage source. As a result, current amp-demand explanations and score boosts can count abilities that do not deal the relevant damage.

The current app's Windrun static-ability schema does not expose a damage-type field. Its `WindrunStaticAbility` records valve ID, names, owner hero, Shard/Scepter flags, and optional ultimate status; `AbilityDetail` likewise has no damage-type property. The runtime database therefore cannot be treated as an existing source for this information.

A promising upstream source is OpenDota's generated `build/abilities.json`, which is a structured ability dataset: https://github.com/odota/dotaconstants/blob/master/build/abilities.json . Valve's underlying game ability data uses the `AbilityUnitDamageType` key (example in the SteamTracking Dota 2 game-data mirror: https://github.com/SteamTracking/GameTracking-Dota2/blob/master/game/dota_addons/addon_template/scripts/npc/npc_abilities_custom.txt). This is a better foundation than inferring damage from role tags, but it still requires a pipeline review and validation against the current Ability Draft ability set. A single ability-level damage-type field may not fully describe mixed damage, summoned-unit attacks, attack modifiers, or damage that is conditional on another drafted ability.

**Do not implement a quick replacement of `teamfight_ult` with `nuke` alone.** That would remove false positives but also lose real damage sources that are not tagged `nuke` (for example, damage-over-time or persistent-damage ultimates). Likewise, `steroid` is a strategic buff tag, not a complete inventory of all physical damage sources. A correct fix needs explicit, independently validated damage metadata and a conservative unknown/unsupported state.

Recommended design before changing scoring:
1. Extend the *data-generation pipeline* (not the generated JSON by hand) to carry explicit damage metadata from a maintained Valve-derived source. Preserve unknown as unknown; do not infer a type from `teamfight_ult`, `steroid`, or ability names.
2. Keep strategic role tags (`teamfight_ult`, `nuke`, `steroid`) separate from damage metadata.
3. Define distinct semantics for team physical amp, team magical amp, all-damage amp, and self spell amp. Spell amp must not count pure/physical abilities unless the actual game mechanic supports them.
4. Explicitly decide how to represent summoned-unit damage, attack modifiers, mixed-type abilities, conditional damage, and dependencies on another pick. A simple `dmg_type` value alone may be insufficient for these cases.
5. Add regression tests for known non-damaging teamfight abilities, persistent damage abilities, physical and pure damage abilities, unknown metadata, and conditional/summon cases. Verify both the explanatory `ampDemand` list and the resulting score delta.

No scoring logic or generated data was changed in this audit. The data generator referenced by this app's existing comments is an external sibling checkout (`../ad_data_gather_script/build_ability_tags.py`) and is not part of this fork; its source was not available through the current repository connection. Since the app must be worked on only in this fork, the next safe code step is to add a compatible generated-data contract and tests only after the external pipeline's output contract can be confirmed. Until then, avoid claiming that amp recommendations are fully damage-type accurate.


### First implementation step: conservative damage metadata parser contract

The app now has an optional `damage` entry contract in `ability_tags.json` and a parser output map, `damageByAbility`. A profile is accepted only when:
- `verified: true` is explicitly present;
- `types` contains at least one of `physical | magical | pure`;
- `mechanisms` contains at least one of `direct | periodic | summon | attack_modifier | conditional`.

Malformed, incomplete, unverified, or absent profiles are omitted. Absence means **unknown**, not "deals no damage". The parser does not infer damage from `nuke`, `teamfight_ult`, `steroid`, or ability names. The current generated dataset has no such profiles, so this contract is preparatory only and is not connected to scoring.

Parser regression coverage includes verified magical periodic damage, mixed physical/pure damage, unverified metadata, incomplete metadata, and invalid values. The generated dataset integrity test also checks that any future entry marked verified is accepted by the parser.

This is deliberately not yet a full gameplay damage model: the generator must establish provenance and verify the semantics of each mechanism, especially summons, attack modifiers, mixed types, and conditional damage, before the scoring engine consumes it.


### Damage metadata parser hardening (follow-up)

The first parser draft placed damage parsing inside the optional `with`-field branch. This was corrected: damage metadata is now parsed independently of conditional tags, and ability records without a `tags` array can still contribute a verified damage profile. The main-process ability-tag service exposes the optional `getDamageProfile` lookup and logs how many profiles are loaded; the scoring engine does not consume it yet.

A verified profile must now also carry provenance:
- `source`: `valve_kv`, `dotaconstants`, or `manual_review`;
- `sourcePatch`: non-empty patch/version identifier;
- `evidence`: non-empty reference to the source record or review evidence.

This is structural provenance validation, not proof that the underlying classification is correct. The evidence still needs human/authoritative review. Tests cover profiles without `with`/tags, and reject missing provenance in addition to malformed, incomplete, or unverified records.


The parser is intentionally strict about mixed-validity arrays: if a declared damage type or mechanism list contains even one unknown/invalid value, the entire profile is rejected rather than silently retaining only the recognized subset. This prevents a future schema extension or typo from being mistaken for a complete classification. Regression tests cover invalid-only and partially invalid type/mechanism lists.


### OpenDota damage-type source audit (2026-12-13)

The upstream odota/dotaconstants build pipeline was inspected rather than treating dmg_type as an undocumented field. In tasks/updateconstants.ts, both item and ability records populate dmg_type directly from scripts[key].AbilityUnitDamageType, passed through formatBehavior; the same ability record also exposes separate descriptive attributes. This establishes the provenance of the field as a Valve game-KV extraction, but not that every record with a type necessarily deals damage during its base cast.

A read-only comparison of the current upstream build/abilities.json against this branch's 513 ability-tag keys found:
- 513/513 names exist in the upstream ability catalog.
- 342/513 have a non-empty dmg_type; 171/513 have no field and must remain unknown.
- Among those 342 entries: 248 Magical, 67 Physical, and 27 Pure.
- Example caution: dark_willow_terrorize carries Magical but its exported record has no damage attribute; its base effect is control. undying_tombstone carries Physical and has zombie attack-damage attributes, so the damage source is a spawned unit rather than a direct cast hit. naga_siren_song_of_the_siren and winter_wyvern_winters_curse have no dmg_type in this catalog snapshot.

Therefore dmg_type is useful as a Valve-derived type hint, not a complete damage-presence or damage-mechanism classifier. It cannot alone justify a verified AbilityDamageProfile, and it must not be blindly converted into mechanisms: ['direct']. The generator should preserve the raw type separately, then attach mechanism evidence only where the data pipeline or manual review can establish it. Missing type remains unknown. The upstream master snapshot is mutable and is not a substitute for a pinned Dota patch source; generated metadata must record the actual source revision/patch used.

The referenced generator still lives outside this repository at ../ad_data_gather_script. The original project's ML/data-pipeline skill confirms that the generator, tag_overrides.json, and hero_tag_overrides.json are sibling-repository inputs and that the generated JSON files must not be edited by hand. That sibling repository is not available among the connected repositories, so no generator changes or generated-data changes were made in this audit.


### Damage metadata generator moved into the Fork (2026-12-13)

The original community-tag generator (`../ad_data_gather_script/build_ability_tags.py`) is an external sibling-repository dependency and is not present in this Fork. The connected GitHub account cannot access a public repository with that name; the original project documentation describes it as a sibling checkout. Reconstructing the full community-tag generator without its source would risk losing its Tag Lab import/export workflow and curated overrides, so this Fork does not pretend to replace that pipeline.

To remove the generator dependency for the damage-classification work specifically, this Fork now contains `scripts/generate-ability-damage-profiles.mjs` and the durable review manifest `resources/data/ability_damage_overrides.json`. This is a separate, fork-local generation stage that enriches the existing generated ability-tag dataset; it does not hand-edit or replace the community tags.

Usage:
1. Check out a specific `odota/dotaconstants` revision locally and make its `build/abilities.json` available (default path: `../dotaconstants/build/abilities.json`).
2. Record that exact 40-character commit SHA in the manifest's `sourceRevision`. The generator verifies the local clone's actual `HEAD` against this value and refuses to run if `build/abilities.json` has uncommitted changes.
3. Add only manually reviewed entries to the manifest. Each entry must state damage types, mechanisms, verification, source, source patch, and human-readable evidence.
4. Run `npm run data:damage-profiles`; use `npm run data:damage-profiles:check` to verify that the generated output is up to date.
5. The generator's unit tests cover successful generation, pinned-revision mismatch, dirty source snapshots, invalid/unverified entries, and stale generated output (`tests/unit/scripts/generate-ability-damage-profiles.test.ts`).

The generator uses dotaconstants only to confirm that the ability name exists in the pinned source snapshot. It deliberately does not convert `dmg_type` into a damage profile and never guesses `direct`, `periodic`, `summon`, or `attack_modifier`. An empty manifest therefore produces zero verified profiles. This is safe and expected until entries are reviewed.

### Amp-demand scoring now requires verified damage profiles

The Round-5 amp-demand calculation no longer infers damage from `steroid`, `nuke`, or `teamfight_ult` tags. Physical, magical, and all-damage demand now use only the explicit verified damage profile. Self spell-amp demand is limited to confirmed magical/pure damage with direct, periodic, or conditional mechanisms; summon attacks and attack modifiers are excluded pending explicit mechanic review. Missing profiles contribute no damage demand and no amp score bonus.

Regression coverage preserves the positive paths with explicit test profiles and verifies that a teamfight-role tag without a damage profile does not create amp demand. This change is intentionally conservative: until the manifest is populated with reviewed records, amp-demand boosts will be absent rather than based on potentially false positives.

### Damage components preserve type/mechanism pairing

A review of the first profile schema found that independent `types` and `mechanisms` arrays lose the relationship between them. For a mixed ability with magical summon damage and physical direct damage, the old representation could incorrectly imply magical direct damage. That false cross-product could cause spell-amp recommendations that do not match the actual mechanic.

The schema is therefore component-based. Each profile contains explicit pairs such as `{ type: "magical", mechanism: "summon" }` and `{ type: "physical", mechanism: "direct" }`. Team amp demand matches any component with the relevant damage type. Self spell-amp demand requires one individual component to be magical/pure AND direct/periodic/conditional; it cannot combine facts from separate components. Pure conditional damage remains eligible. Summon and attack-modifier components remain excluded from self spell amp unless another qualifying component is independently present.

The parser rejects the entire profile if any component is malformed or duplicated; it does not silently salvage a partial classification. The generator applies the same strict rule before writing generated data. Regression tests cover the mixed-component false-positive case and pure conditional damage.

## December 14, 2026: mechanic-level illusion coverage

The first implementation pass replaces broad "illusion" assumptions with an explicit mechanic record per ability/upgrade in src/core/domain/innate-ability-mechanics.ts. Records distinguish:

- what is copied: the caster, a selected target, all enemy heroes, allied heroes, or enemies crossing a wall;
- the target team and creation trigger (cast, attack, hit, death, wall crossing);
- whether the result is a strong illusion;
- whether the mechanic exists only with Aghanim's Scepter/Shard;
- model and companion-ability gates for Ability Draft;
- source URL and reviewed patch.

This distinction is necessary because innate wording is not interchangeable. Terrorblade's Dark Unity affects illusions created by Terrorblade, including Reflection copies of enemies; Phantom Lancer's Illusory Armaments sets a damage floor on illusions of Azwraith. A target-copy spell such as Disruption is therefore conditional for Phantom Lancer: it matters when the copied target is Phantom Lancer, not whenever any enemy is copied.

### Registered sources

| Ability / variant | Mechanic recorded | Ability Draft condition |
|---|---|---|
| Naga Siren — Mirror Image | Copies caster | Base ability |
| Chaos Knight — Phantasm | Strong copies of caster | Base ability |
| Chaos Knight — Chaos Bolt | Phantasm-based caster copy on hit | Shard and Phantasm must also be drafted |
| Chaos Knight — Phantasm (Scepter variant) | Copies allied heroes | Scepter |
| Phantom Lancer — Spirit Lance, Doppelganger, Juxtapose | Copies caster; Juxtapose is attack-triggered | Base abilities |
| Shadow Demon — Disruption | Copies selected target | Target may be ally or enemy; PL interaction is conditional |
| Spectre — Shadow Step | Copies selected enemy hero | Base ability |
| Spectre — Shadow Step / Haunt | Shadow Step copies the selected enemy; Scepter variant Haunt copies all enemy heroes | Scepter variant unlocked from Shadow Step |
| Terrorblade — Conjure Image | Copies caster | Base ability |
| Terrorblade — Reflection | Copies enemy heroes | Base ability; Dark Unity applies |
| Dark Seer — Wall of Replica | Copies enemies crossing the wall | Base ability |
| Dark Seer — Normal Punch | Copies struck enemy | Shard variant; requires Dark Seer model and Wall of Replica |
| Grimstroke — Dark Portrait | Strong copy of selected enemy hero | Scepter + Grimstroke model + Soulbind |
| Anti-Mage — Counterspell | Creates a caster illusion when a targeted spell is reflected; Shard also unlocks Counterspell Ally | Shard |
| Bane — Fiend's Grip | Two caster illusions channel Fiend's Grip | Scepter |
| Vengeful Spirit — Vengeance Aura | Strong caster illusion on death | Scepter |
| Hoodwink — Sharpshooter / Decoy | Scepter unlocks a caster illusion that channels Sharpshooter | Scepter + Sharpshooter |
| Ringmaster — Funhouse Mirror | Innate souvenir creates a caster illusion | Not a draft-pool ability; explicitly excluded from candidate matching |
| Morphling — Morph (alt-cast) | Strong target illusion | Explicitly excluded: Wiki says Morph is unavailable in Ability Draft |

Sources for the catalog: Valve hero descriptions for [Phantom Lancer](https://www.dota2.com/hero/phantomlancer) and [Terrorblade](https://www.dota2.com/hero/terrorblade); Liquipedia's [Illusions](https://liquipedia.net/dota2/Illusions), [Anti-Mage](https://liquipedia.net/dota2/Anti-Mage), [Hoodwink](https://liquipedia.net/dota2/Hoodwink), [Grimstroke](https://liquipedia.net/dota2/Grimstroke), [Chaos Knight](https://liquipedia.net/dota2/Chaos_Knight), [Bane](https://liquipedia.net/dota2/Bane), [Vengeful Spirit](https://liquipedia.net/dota2/Vengeful_Spirit), [Dark Seer](https://liquipedia.net/dota2/Dark_Seer), and [Ringmaster](https://liquipedia.net/dota2/Ringmaster) pages; Dota 2 Wiki's Ability Draft notes for [Grimstroke](https://dota2.fandom.com/wiki/Grimstroke), [Spectre](https://dota2.fandom.com/wiki/Spectre), and [Hoodwink](https://dota2.fandom.com/wiki/Hoodwink).

### Innate rules now using this catalog

- **Phantom Lancer — Illusory Armaments:** matches abilities that create a copy of the casting hero or all allied heroes. Target-copy abilities are marked conditional; the copied target must be Phantom Lancer for the innate to be relevant. Whether the target's innate/damage-floor behavior is inherited in every Ability Draft target-copy case still needs in-game validation.
- **Terrorblade — Dark Unity:** matches any Ability Draft illusion-creating mechanic because the selected Terrorblade model is the creator. This includes target-copy effects such as Reflection, rather than only spells whose description says "illusion of self."

The engine returns every matching mechanic variant for a single drafted ability, rather than stopping at the first variant. Tooltips show the upgrade and variant name (for example Haunt, Decoy, Counterspell Ally, or Dark Portrait), plus any separate companion-ability requirement such as Phantasm for Chaos Bolt. Innate matches remain explanatory metadata and do not change the statistical score.

### Important exclusion and remaining coverage

Dark Portrait is recorded as a strong illusion variant of Soulbind, but it is not treated as a freely draftable spell. In Ability Draft it requires Grimstroke's hero model, Soulbind, and Scepter. Consequently it must not be suggested as a Phantom Lancer/Terrorblade synergy when those models cannot unlock it. The data catalog includes it so future model-specific rules can use the same mechanic. Hoodwink Decoy is similarly attached to Sharpshooter + Scepter; it is not modeled as an independently draftable ability.

This is a first category pass, not a claim that every illusion source in Dota is now represented. The shipped Ability Draft ability dataset currently has 513 ability records; some Wiki illusion sources are Aghanim-granted sub-abilities rather than normal pool entries. Anti-Mage Counterspell, Hoodwink Decoy, and Spectre Haunt are now represented as variants attached to their draftable parent ability. Ringmaster Funhouse Mirror is catalogued as a non-draftable innate souvenir and excluded from candidate matching. Other future pool updates still need a separate model/pool review. Morphling's Scepter illusion is catalogued as not available in Ability Draft and must remain excluded.

### Community feedback handling

Reddit reports are used to discover interactions, not to prove that a mechanic is intended. For example, the June 2025 community discussion about Ability Draft innates describes innates that bind to one specific spell, innates that trigger from broad classes of drafted abilities, and model-specific exceptions. The December 2026 community roundup reports an unintended Largo Encore / Grimstroke Dark Portrait illusion-buff copy that was fixed; that is a bug record, not a positive synergy. These leads stay separate from verified mechanics until tested in the current Ability Draft patch.

Discovery sources:
- https://www.reddit.com/r/Abilitydraft/comments/1lhio6i
- https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/

Retest the catalog after patches touching illusion creation, ability upgrades, draft dependencies, or innate effects. Revisit any unknown or community-only lead before promoting it into INNATE_RULES.

