# Ability mechanic model: status, events and composition

## Why role tags are not enough

Role tags such as `hard_cc`, `soft_cc`, `steroid`, `summon` and `nuke` are broad discovery hints. They cannot say exactly what a spell does to a target, what can remove that effect, whether it interrupts a channel, or what another ability needs in order to react to it.

The mechanic model therefore separates four layers:

1. **Role tags** — coarse descriptions for draft needs and broad search.
2. **Atomic mechanic facts** — named effects, targets, triggers, unit classes, damage delivery, durations and prerequisites.
3. **Interaction facts** — statuses an ability requires or benefits from, resources it consumes, events it reacts to, and units it can empower.
4. **Draft context** — which abilities belong to this player, the selected hero model, enemy picks, remaining pool, upgrade availability and current patch.

A generic engine composes these facts. It must not need a manually authored record for every pair or triplet of ability names.

## Status vocabulary

A status is not just a boolean `debuff`. It has a typed effect and a beneficiary:

- **Hard control:** stun, mini-stun, sleep, hex, shackle.
- **Movement control:** root, leash, movement slow, turn-rate slow, fear, taunt, forced movement, cyclone, banish and trap.
- **Action restrictions:** silence, mute, break, disarm and blind.
- **Defensive/offensive states:** ethereal, invisibility, invulnerability, spell immunity, debuff immunity, damage amplification/reduction, healing reduction and attribute reductions.

These categories are intentionally separate. A stun prevents movement, attacks and most casts; a root primarily prevents movement; silence restricts ability use; disarm restricts attacks; mute restricts item use; break disables passive abilities. They cannot be treated as interchangeable values of `hard_cc`. See the current <https://liquipedia.net/dota2/Disable> and <https://liquipedia.net/dota2/Mechanics_List> references.

A single ability can apply multiple simultaneous statuses. Bane's Nightmare is a useful example: it applies sleep, has a forced-movement component, and gives the affected unit a brief invulnerability moment. The status model must represent all three separately, including the fact that the short invulnerability benefits the affected target even though the spell is normally used offensively.

## Status fact schema

Each status fact records:

- stable status/modifier ID and semantic status type;
- polarity from the affected unit's point of view (buff, debuff or neutral);
- dispel class: basic, strong, death-only, undispellable or unknown;
- interaction with debuff immunity;
- whether status resistance affects its duration;
- stacking behavior and duration by ability level.

Unknown values remain unknown. In particular, do not infer dispellability from a broad tag or assume that a slow, stun and forced movement share the same dispel behavior. Basic dispels remove many ordinary slows and silences but generally do not remove most hard disables; strong dispels cover a broader set. See <https://liquipedia.net/dota2/Dispel>.

## Interaction facts

A mechanic may declare target-state relationships:

- `requires`: the target must already have a particular status for an additional component to function;
- `benefits`: the ability gains additional value against a target carrying that status.

The draft engine compares these IDs with status facts supplied by the player's already-drafted abilities. For example, a future follow-up fact can require `nightmare_sleep`; it will match Nightmare, but it will not incorrectly match a generic stun merely because both are crowd control.

The same fact graph is intended to cover more than status combos:

- control/setup into a delayed area effect or channel;
- damage-over-time and repeated damage-event procs;
- debuff plus damage amplification;
- dispels that answer enemy debuffs;
- buffs applied to heroes, illusions, summons, wards or creeps;
- attack modifiers and passive procs;
- resource producers/consumers and cooldown interactions;
- displacement, grouping and area geometry;
- immunity, invulnerability, spell-block and target-type restrictions;
- anti-synergies such as competing skill-point sinks or mutually exclusive states.

## Why trigger and attribution matter

Sticky Napalm illustrates why a status name alone is insufficient. It applies turn-rate and movement slows, stacks, and reacts to eligible damage events sourced to Batrider on affected enemies. Controlled-unit damage and several explicitly excluded damage sources do not trigger the proc. A useful fact therefore needs the target status, event kind, source attribution, damage mechanism, target team and exclusions. See <https://liquipedia.net/dota2/Batrider>.

Jakiro's Liquid Frost is another distinct pattern: the target receives a movement slow and bonus-damage interaction, but the proc reacts only to eligible damage instances attributed to Jakiro. In Ability Draft, the unlock has an additional ability/upgrade dependency. See <https://liquipedia.net/dota2/Jakiro> and the project's existing Ability Draft interaction test.

## Recommendation rules

The engine should produce several different recommendation classes and explain each one:

- **Verified interaction:** explicit, patch-reviewed facts match exactly.
- **Possible lead:** a broad tag or incomplete unit/status fact suggests a direction; it must not be presented as confirmed.
- **Statistical synergy:** Windrun pair/triplet data supports the combination, with sample-size reliability accounted for separately.
- **Counter/defensive value:** a pick removes or mitigates effects held by enemies.
- **Anti-synergy warning:** two choices compete for a resource, invalidate each other or duplicate a role without enough additional value.

Do not merge these into one opaque score. Keep the reason, source abilities, status/trigger, patch and evidence visible so a player can distinguish direct mechanics from a build hypothesis.

## Research and validation pipeline

Community reports, Reddit threads, videos and replay observations are discovery leads, not verified facts. Each proposed fact should record:

- source URL and retrieval/review date;
- Dota patch and whether the observation is specifically in Ability Draft;
- source ability, trigger, source attribution, target team/type and exact status/effect;
- upgrade/model/companion-ability requirements;
- known exclusions, dispel class and immunity interaction;
- evidence grade and reviewer state.

Validation should prioritize interactions that change draft recommendations, then systematically fill the ability pool by mechanic domain. Normal Dota behavior must not be assumed to work unchanged in Ability Draft. Contradictions or untested reports remain provisional.

The initial code foundation adds typed status facts and generic status-follow-up composition. It does not claim that every ability has been researched. Coverage audits must continue to report missing facts as unknown, not as evidence that an ability has no interactions.
