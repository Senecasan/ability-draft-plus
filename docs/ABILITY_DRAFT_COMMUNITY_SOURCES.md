# Ability Draft community research sources

This is a source index for discovering player-reported interactions, bugs, patch regressions, and practical draft synergies. Community posts are valuable research leads, not automatic proof of intended game behavior. Preserve the date, patch/build, author context, Match ID, and reproduction quality for every claim.

## High-value sources

### Ability Draft community

- [r/AbilityDraft](https://www.reddit.com/r/AbilityDraft/) — the most directly relevant public subreddit for Ability Draft-specific bug reports, mechanic questions, model/innate behavior, and draft combinations. Search both current and older threads; confirm that a report still applies to the current client.
- [r/AbilityDraft: Bex in Ability Draft?](https://www.reddit.com/r/Abilitydraft/comments/1yh79ni/is_bex_in_ad_someone_confirm_when_they_see_her/) — December 12, 2026 discussion reporting Madness from spell-damage ticks on the Bex model; replies mention Sandstorm. The thread contains inconsistent stack-count reports and should be treated as community evidence, not a complete mechanic spec.
- [r/AbilityDraft: 7.42 bugs or interaction changes](https://www.reddit.com/r/Abilitydraft/comments/1y0qnta/742_bugs_or_interaction_changes/) — patch-era bug and interaction collection; useful for discovering regressions and checking whether a supposedly new behavior predates the current patch.
- [r/AbilityDraft: bug thread](https://www.reddit.com/r/Abilitydraft/comments/1ktjr5v) — older collection of innate, facet, and ability-draft bugs. Historical reports must be re-tested before reuse.
- [r/DotA2](https://www.reddit.com/r/DotA2/) and [r/TrueDoTA2](https://www.reddit.com/r/TrueDoTA2/) — broader player reports, strategy explanations, and cross-ability trigger chains. The November 30, 2026 [Glaives / Time Lock / Essence Shift report](https://www.reddit.com/r/DotA2/comments/1y9ka44/new_patch_part_6_glaive_create_endless_feedback/) is an example of a detailed private-lobby reproduction.

### Valve bug and patch tracking

- [ValveSoftware/Dota2-Gameplay](https://github.com/ValveSoftware/Dota2-Gameplay) — Valve's public Dota 2 gameplay bug tracker. Search by ability internal/display name, hero model, innate, and the words Ability Draft. Treat facet terminology only as historical source material, not current game mechanics. Prefer reports containing Match IDs, timestamps, game build, exact draft, and steps to reproduce. A player-submitted issue is not itself confirmation that the behavior is a bug or that the claimed behavior is correct.
- [Issue #38087: Bex & Bogg and Zeus don't properly apply their innates to abilities in AD](https://github.com/ValveSoftware/Dota2-Gameplay/issues/38087) — opened December 10, 2026. It claims the two innates only work with corresponding native spells, but gives no Match ID or reproduction steps and has no comments. The December 14 direct test of Bex model + non-native Kunkka Torrent contradicts the Bex part of that claim. Treat #38087 as an earlier-build, stale, or unverified report unless reproduced on the current client; it does not change the general rule that an innate belongs to its hero model.
- [Issue #30406: ability draft](https://github.com/ValveSoftware/Dota2-Gameplay/issues/30406) — broad report of AD ability/innate/facet issues with example Match IDs for some interactions.
- [Issue #18851: issues with Innates and Facets in Ability Draft after 7.36](https://github.com/ValveSoftware/Dota2-Gameplay/issues/18851) and [#18366: Facet and Innate Abilities should be draftable in Ability Draft](https://github.com/ValveSoftware/Dota2-Gameplay/issues/18366) — useful historical context for model-bound innates and facets, but not proof of current 7.42a behavior.
- [Official Dota 2 updates](https://www.dota2.com/news/updates/) and [Bex & Bogg hero page](https://www.dota2.com/bex) — use for canonical hero/ability identity and official patch statements. Absence of a note does not prove that no silent change occurred.

### Other player and reference resources

- [Steam Dota 2 discussions](https://steamcommunity.com/app/570/discussions/) — another place to find crash reports, bugs, and player experiences. Search results may mix unrelated game modes; verify that the report is specifically about Ability Draft.
- [Steam Ability Draft guides](https://steamcommunity.com/sharedfiles/filedetails/?id=222350344) — useful for historical strategy concepts, but the surfaced guide is from 2013 and must not be used as current patch truth.
- [Liquipedia Ability Draft](https://liquipedia.net/dota2/Ability_Draft) and individual hero pages — useful structured secondary references for availability, upgrade gates, and detailed interactions. Check page revision/patch context and cross-check important details.
- [DotaBuff](https://www.dotabuff.com/) and [DotaFury](https://dotafury.gg/) — supplementary ability descriptions and game parameters. Treat them as secondary references; preserve the exact field and page date, and do not assume every displayed value describes the same trigger or client build.

A May 27, 2024 r/DotA2 post about Ability Draft problems after 7.36 also refers to a dedicated Ability Draft Discord server and its Bugs channel. A stable public invite was not verified during this audit, so no invite URL is recorded here. Do not invent or reuse expired Discord invites.

## Bex & Bogg: current evidence ledger

| Claim | Source / date | Evidence state | Current treatment |
|---|---|---|---|
| Bex model + Kunkka Torrent applies Madness from a non-native drafted spell | First-hand in-game test supplied by the user, December 14, 2026 | Directly observed; build and Match ID not recorded | The model-bound Mouth of Madness rule is now registered for typed direct/periodic spell-damage events; rule remains dormant until Bex model ingestion is complete |
| Bex model applies Madness from repeated spell-damage ticks; Sand Storm works | r/AbilityDraft thread, December 12, 2026 | Community-reported; several replies, mixed certainty | Keep the Bex + Sand Storm interaction as community-reported; a typed event-cadence fact is now indexed, but the innate interaction itself still needs an in-game reproduction |
| Ability Draft spell-damage Madness parameter is 3 | DotaFury Bex page, checked December 14, 2026 | Secondary parameter reference | Record as a reported value; keep separate from Reddit's 2-per-tick statement until build/event semantics are confirmed |
| Bex and Zeus innates fail on non-native drafted abilities | Valve tracker issue #38087, opened December 10, 2026 | Open player bug report; no Match ID/comments/repro steps | Contradicted for Bex + Torrent by the December 14 direct test; treat as stale/build-specific or unverified, not as the current Bex rule |

### Implementation status — model rule registered, hero intake pending

Mouth of Madness is registered in `INNATE_RULES` as a **hero-model rule** for `bex`, matching direct and periodic damage events against enemy heroes. It does not require the drafted spell to be Bex-native. The direct Bex + Torrent test supports the non-native behavior. The rule cannot activate in the current shipped app yet because Bex is missing from generated `hero_meta.json`, runtime hero/ability data, and the current classifier classes; the separate pending profile keeps the active generated catalog consistent.

The event-cadence facts now record Torrent damage every 0.2 seconds and Sand Storm damage every 0.2 seconds. Sand Storm's 7.37e duration change reduced it to 16/20/24/28 seconds, so the theoretical event counts are 80/100/120/140 by ability level. This describes the spell's damage events, not a confirmed count of Madness stacks: Sand Storm's Mouth of Madness interaction remains community-reported, and the exact stack count is unresolved (Reddit reports 2 per tick; DotaFury lists the Ability Draft parameter as 3).

### Reproduction matrix

For each test, record the exact public client build/date, game mode, Bex model, drafted spell names, ability levels, upgrade/talent state, target type, Match ID or demo-lobby setup, and observed Madness after each damage event.

1. Bex model + Kunkka's Torrent: use this already-observed non-native interaction as the baseline; measure stacks before the cast, on the initial hit, and on every later damage event.
2. Bex model + Sandstorm: repeat with a stationary enemy hero and count stacks across the full damage duration; this is the strongest community-reported DoT lead.
3. Bex model + a one-hit spell: compare the stack count against the multi-event abilities.
4. Non-Bex model + the same spells: control for the spell's native effects and verify that the extra Madness is model-bound.
5. Repeat after any silent client update; record whether the result changed rather than merging observations from different builds.

Mechanic references: [Kunkka / Torrent](https://liquipedia.net/dota2/Kunkka), [Sand King / Sand Storm](https://liquipedia.net/dota2/Sand_King), and [Sand King changelog](https://liquipedia.net/dota2/Sand_King/Changelogs). Current sources describe 0.2-second damage intervals; the Sand Storm duration/event-count calculation incorporates the 7.37e duration reduction.

Potential follow-up candidates such as Rot, Firefly, Macropyre, Pulse Nova, or other periodic-damage abilities are **test candidates only**. Do not label them confirmed without observing Madness increments from their actual damage events.

## Evidence handling rules

- Preserve the original wording, source URL, post/issue date, patch/build, and any Match ID.
- Separate official statements, player reports, direct reproduction, and secondary database fields; do not collapse them into one confidence label.
- A tracker issue with no Match ID or repro steps is a discovery lead, not a confirmed bug. An issue being open or closed does not prove the mechanic's current state.
- Prefer a direct lobby/replay reproduction over a comment saying that something works. Use a second independent report to decide what to test, not to skip testing.
- For repeat-trigger mechanics, count actual damage events and stack increments. Do not assume one ability cast equals one proc, or that every spell with a DoT tag generates the same number of events.
- Record negative tests and patch/build numbers. A fix, silent update, or changed innate can invalidate an otherwise accurate historical report.
- Do not let community-derived claims affect synergy scoring until the exact mechanic is reproduced and represented by typed source facts with regression tests.

See [ABILITY_MECHANICS_RESEARCH.md](ABILITY_MECHANICS_RESEARCH.md) for the mechanic evidence policy and current implementation coverage.