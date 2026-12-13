# Community research: innate interactions and Ability Draft bugs (7.42a)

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
