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
