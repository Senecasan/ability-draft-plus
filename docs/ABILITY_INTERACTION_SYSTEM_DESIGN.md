# Ability Interaction System — Development Design

**Status:** Active conceptual architecture specification  
**Scope:** Ability Draft mechanics, cross-ability composition, hero-model effects, team context, and evidence-backed recommendations  
**Last reviewed:** 2026-12-21  
**Current implementation guide:** [ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md](ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md)  
**Current mechanic code baseline:** Stage 3.26 validated code commit `bff1fd13508fcceff3c44bb0c30aa1b2ae8b0f2f` on `work/stage-326-typed-parity-contracts-evidence-trace`  
**Current roster metadata work:** [Stage 3.27a / PR #15](https://github.com/Senecasan/ability-draft-plus/pull/15), in progress; runtime metadata only

## 1. Executive summary

Ability Draft Plus should infer useful draft directions from reusable mechanical facts rather than depend on a hand-written list of ability pairs. The engine must understand not only *what* an ability does, but also:

- which event or condition activates it;
- what effect it produces;
- which unit or target receives that effect;
- who owns or controls that unit;
- which statuses, damage events, resources, or other mechanics it requires;
- what can amplify, counter, prevent, consume, or invalidate it;
- which hero model, ability, upgrade, talent, or Ability Draft-specific unlock gates it;
- whether the fact is verified for the current Dota patch and Ability Draft mode.

The resulting system should explain coherent plans such as a summon build, an attack-based carry, a control-to-follow-up setup, a damage-amplification composition, a dispel/counter package, a cooldown/resource engine, or a team-wide defensive plan. Those plans must be composed from facts in the current draft pool and draft state. They must not be stored as an ever-growing catalogue of named combinations.

This document extends the existing mechanic model and contextual-plan foundation. It is not a proposal to replace them.

## 2. Current implementation audit

The original 2026-12-15 audit has been superseded by the implementation work through Stage 3.26. The current component map is:

| Component | Implemented responsibility | Current limitation |
|---|---|---|
| `mechanic-fact-model.ts` / `mechanic-fact-validator.ts` | Canonical schema v1 for atomic facts, effects, targets, ownership, conditions, relationships, patch scope and evidence; strict validation | Typed vocabulary exists, but only a subset of mechanics is curated |
| `ability-interaction-fact-adapter.ts` | Loss-aware adapter from the legacy curated mechanic registry | Missing source fields remain unknown; adapter does not invent semantics |
| `mechanic-fact-dataset-provider.ts` / `mechanic-facts-service.ts` | Validated lookup by ability/model plus current-patch snapshot | Coverage is selective; current patch may remain unknown |
| `mechanic-fact-matcher.ts` | Status, dispel, unit-recipient, damage-event, resource, ability-grant, cooldown and dependency matching | Evidence and family coverage remain partial; positive Rearm reset fact is not curated |
| `mechanic-plan-composer.ts` | Bounded directed graph composition in both draft-to-pool and pool-to-draft orientations | Not all design templates/fact families have reviewed data or legacy parity |
| `mechanic-draft-context.ts` / `mechanic-draft-context-provider.ts` | Normalized self, teammate, opponent and observed candidate-pool context with explicit completeness | Unknown/partial seats, OCR and model attribution remain blockers |
| `mechanic-snapshot-contract.ts` / `mechanic-snapshot-builder.ts` | Typed accepted-scan snapshot, model/slot identity provenance and quarantine | Only positively identified evidence can enter a known state |
| `scan-processor.ts` / Main scan-processing service | Injects the canonical lookup into the accepted scan path and returns internal mechanic diagnostics | Canonical facts do not affect legacy score, order, overlay, IPC or UI |
| `mechanic-shadow-comparison.ts` | Compares supported legacy plan/pair families and emits a bounded comparable-edge evidence audit | Stage 3.26 formalizes all eight matcher contracts, but only four have legacy counterparts; canonical-only and explanatory-only paths remain outside legacy FP/FN parity |
| `recommendation-shadow.ts` / replay tools | Separate recommendation evaluator, opt-in capture and offline audit | Replay metrics are descriptive; real-match parity is not established by synthetic fixtures |

The game-data catalogue/profile pipeline is separate from the mechanic-fact registry. The pinned 7.42a catalogue contains Bex and eight Bex-owned ability identifiers. Stages 3.27a/3.27b add the 128th runtime hero chassis and the four reported Q/W/E/R database rows; Ability Draft eligibility remains community-reported, not Valve- or client-verified. The shadow Bex hero profile and all eight Bex ability profiles remain unreviewed, with no functional tags; classifier class and hero-model templates still require authentic captures. Stage 7.4a separately adds a canonical model-owned Mouth of Madness fact with an owner-attributed direct/periodic enemy-damage filter and a Madness resource-generation effect. Its evidence is needs-reproduction / medium because the direct Kunkka Torrent observation lacks a retained match ID/build, so matches remain possible; Sand Storm is still a community lead. This provisional fact is diagnostic-only and does not establish numeric stack behavior or player-facing Bex recommendation support. See [GAME_DATA_PIPELINE.md](GAME_DATA_PIPELINE.md) for roster provenance.

### Current limitations

1. **Fact coverage is still the dominant limitation.** The canonical schema and matcher support more concepts than the curated data currently documents. An absent fact is unknown, not a negative fact.
2. **Legacy parity covers only a subset of the canonical matcher.** Stage 3.25 added a full matcher-kind inventory, and Stage 3.26 made its eight typed contracts exhaustive while preserving exactly four legacy counterparts. Resource, grant, cooldown and dependency relationships without a legacy counterpart remain canonical-only or explanatory-only; the legacy comparator is not an oracle for those paths.
3. **The legacy system is not a complete ground truth.** Its four plan families and pair rules are an operational comparison baseline, not an oracle for every canonical relationship.
4. **Patch and context completeness are conditional.** The authoritative patch provider can remain unknown, and incomplete seats/model attribution reduce confidence or make a comparison provisional.
5. **Real replay evidence remains a separate requirement.** Synthetic tests establish contracts, not actual match quality or parity.
6. **Player-facing integration remains intentionally deferred.** The canonical mechanic graph is diagnostic-only until evidence, parity, performance and a separate promotion decision justify otherwise.

For the authoritative current status, implemented stage sequence, open gaps, Stage 3.25 proposal and quality gates, see [ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md](ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md).

## 3. Product goals and non-goals

### Goals

- Discover combinations by matching reusable facts, not by requiring a named pair rule for every combination.
- Cover the full range of relevant Dota mechanics: control, buffs, debuffs, damage, healing, protection, movement, units, resources, cooldowns, vision, area control, and counters.
- Work from the actual Ability Draft pool, current picks, selected hero model, known ally/enemy picks, and known draft-specific unlocks.
- Find both directions of a relationship: what a current pick enables in the pool, and what a pool ability adds to an existing plan.
- Build multi-step plans when several abilities contribute independent compatible effects.
- Explain the exact reason for every recommendation, including conditions, exclusions, uncertainty, and evidence.
- Keep mechanical reasoning separate from Windrun's empirical pair/triplet statistics and their sample-size calibration.
- Remain deterministic, fast, testable, and usable offline during a draft.

### Non-goals for the first release

- A full combat simulator or a prediction of exact in-game DPS for every combination.
- Claims about behavior that is not supported by current-patch evidence.
- Treating every broad role tag as a confirmed mechanical interaction.
- Automatically promoting unverified Reddit, video, or replay claims into production facts.
- Replacing the existing empirical synergy model with manually curated mechanical rules.

The system may estimate quantitative value only where the required facts are known. Where exact values, timing, event attribution, or target eligibility are unknown, it should explain the qualitative interaction without manufacturing a number.

## 4. Unified mechanical fact model

The core architectural decision is to represent abilities as collections of small, independently verifiable facts. Each fact describes one behavior. An ability can therefore have many facts, and a single fact can participate in many combinations.

### 4.1 Fact dimensions

Every mechanic fact should resolve the following dimensions. Existing fields can be reused where suitable; this is a target contract, not a requirement to rename every existing field immediately.

| Dimension | Questions it answers |
|---|---|
| Identity | Which ability, innate, variant, or granted sub-ability owns the fact? |
| Patch and mode | Which Dota patch/build and game mode does this fact apply to? Is it available in Ability Draft? |
| Trigger/event | What makes the mechanic happen: cast, attack, hit, damage, status application, channel tick, death, resource change, area entry, and so on? |
| Output | What does the mechanic produce: damage, status, heal, shield, movement, unit, resource change, cooldown change, vision, etc.? |
| Recipient/target | Which unit or target receives the effect? |
| Ownership | Is the affected unit the caster, an ally, an enemy, a caster-controlled unit, a target-owned unit, or a neutral unit? |
| Conditions | Which statuses, stacks, health thresholds, ability levels, talents, upgrades, or other facts must already be true? |
| Numeric behavior | Magnitude, unit, operation, duration, interval, stack limit, scaling, and refresh rules when verified. |
| Exceptions | What is excluded, blocked, immune, non-dispellable, incompatible, or special-cased? |
| Evidence | Source URL, source type, retrieval/review date, patch, reviewer/reproduction state, and confidence. |

Absence must continue to mean **unknown**, not false. A fact may explicitly say that a mechanic is unavailable in Ability Draft or that a tested interaction does not occur. Those are reviewed negative facts, not missing data.

### 4.2 Effect families to cover

The ontology must be broad enough to describe the following families. A single ability may belong to several families at once.

| Family | Required facts and examples |
|---|---|
| Damage and damage events | Physical, magical, pure; direct, periodic, summon, attack modifier, reflected, HP removal, owner attribution, target team/type, event cadence, and exclusions. |
| Hard and soft control | Stun, mini-stun, sleep, root, leash, hex, silence, mute, break, disarm, blind, taunt, fear, shackle, cyclone, banish, trap, forced movement, and interruption behavior. |
| Movement and positioning | Movement-speed increase/set/slow, turn rate, attack/cast range, dash, blink, pull, knockback, displacement, path/wall crossing, and area grouping. |
| Offensive buffs and debuffs | Attack speed, attack damage, critical strike, attack modifiers, armor reduction, magic-resistance reduction, damage amplification, miss chance, spell amplification, and vulnerability. |
| Defensive effects | Armor, magic resistance, damage reduction, evasion, barriers, shields, status resistance, debuff immunity, spell immunity, invulnerability, and damage redirection. |
| Healing and sustain | Instant and periodic healing, lifesteal, spell lifesteal, regeneration, overheal conversion, healing amplification/reduction, and healing prevention. |
| Unit creation and control | Controlled summons, creeps, familiars, normal/strong illusions, clones, wards, buildings, projectiles, and units copied from a caster, ally, or target. |
| Auras and shared effects | Recipient unit classes, radius, owner/team restrictions, aura tick, stacking, source priority, and whether the effect persists after the source changes state. |
| Resources and charges | Mana/health costs, resource gain/spend, charges, shared resources, souls/stacks, remnant-like resources, and resource transfers. |
| Cooldown and ability economy | Cooldown reduction/reset, charge restoration, reset exclusions, recast, refresh, channel completion, and abilities that grant or unlock other abilities. |
| Vision and information | True sight, invisibility, reveal, vision reduction, scouting units, map information, and target visibility restrictions. |
| Area and objective utility | Area denial, zoning, terrain/wall interaction, building damage, siege effects, objective control, and building-specific targeting. |
| State and transformation | Form changes, attack-type changes, ranged/melee changes, attack behavior conversion, temporary states, and alternate casts. |
| Negative interactions | Mutually exclusive states, duplicate/non-stacking effects, resource competition, incompatible attack types, overwritten statuses, and abilities that disable or invalidate another mechanic. |

Do not force all families into one flat list of tags. Keep semantic status types, event facts, unit selectors, numeric operations, and relationship kinds as distinct typed concepts.

### 4.3 Statuses are first-class facts

Preserve the current status model's important distinctions:

- status identity and semantic type;
- buff/debuff/neutral disposition from the affected unit's point of view;
- recipient team and target scope;
- magnitude, duration, stacking, and refresh behavior;
- basic/strong/death-only/undispellable/unknown dispel class;
- interaction with debuff immunity and status resistance;
- conditions and upgrade gates.

A generic `hard_cc` or `slow` tag must never substitute for a reviewed status fact. For example, a root is not a stun, a silence is not a mute, and forced movement is not the same as a movement slow. A follow-up can declare one of three selector strengths:

- **Exact modifier ID** — use when the interaction depends on a specific named modifier or application.
- **Exact status type** — use when it accepts that semantic effect wherever it comes from (for example, any verified `stun`).
- **Explicit status family** — use only when research confirms that the follow-up works against every member of a reviewed family such as `hard_disable` or `movement_control`.

The family selector is authored on the follow-up mechanic itself; it is never inferred from role tags. Family-level matches are displayed as inferred rather than verified. This is intentionally conservative: membership in `crowd_control` does not mean every control status is interchangeable, and membership in `movement_control` does not make a root equivalent to a stun. Each family map is an explicit, testable ontology decision.

Buffs and debuffs are both valid status sources. Their disposition and target side are recorded from the affected unit's point of view, so an ability can benefit from an ally's movement-speed buff as well as an enemy's movement slow — but only when the follow-up selector declares the matching polarity and target side. Unknown polarity, target, dispel class, immunity interaction, magnitude, or condition must remain unknown instead of being filled in from a broad tag.

A single ability may apply several simultaneous statuses with different recipients and dispositions. Do not assume that every effect on the primary target has the same target, duration, dispel class, immunity interaction, or beneficiary.

### 4.4 General event vocabulary

The event model should expand beyond `damage_dealt`. At minimum, evaluate these event groups:

- ability cast, alternate cast, cast start, cast completion, and interrupted cast;
- attack start, attack landed, attack modifier, critical strike, and on-hit proc;
- projectile created, launched, hit, missed, or destroyed;
- damage dealt, damage received, damage tick, damage instance, and unit death;
- status applied, refreshed, stacked, expired, or removed;
- heal applied/received, shield applied/broken, and lethal damage prevented;
- channel start, channel tick, channel completion, and channel interruption;
- unit created, controlled, transformed, or destroyed;
- resource gained, spent, transferred, or charge restored;
- cooldown started, reduced, reset, or completed;
- unit enters/leaves an area, crosses terrain, becomes visible, or is revealed.

The first implementation need not support every event. It must, however, be extensible without creating a new engine for each event family. Every event must include source attribution and target information where relevant. Unknown attribution must not be guessed.

### 4.5 Target and ownership selectors

Targeting should be normalized independently of effect type. The selector must be able to express:

- self, primary target, selected ally/enemy, allies/enemies in an area, units in a path, buildings;
- hero, illusion, strong illusion, clone, controlled summon, creep, familiar, ward, projectile, neutral, and other unit classes;
- allied/enemy team relative to the ability owner;
- owned by caster, controlled by caster, created by caster, owned by target, or owner unknown;
- hero-only and building-only restrictions.

This is essential for avoiding false matches. A bonus for caster-owned summons is not automatically a bonus for every summon, and a copied enemy hero is not equivalent to an illusion of the caster.

### 4.6 Relationships between facts

Represent relationships as typed, directed edges. The initial relationship vocabulary should include:

- `requires` — one fact requires a status, event, unit, resource, ability, model, or upgrade;
- `benefits_from` — a fact becomes more effective against a target in a known state;
- `applies_to` — an effect reaches a compatible target or unit class;
- `triggers_on` — an event activates a reactive mechanic;
- `amplifies` / `mitigates` — one effect changes the value of another;
- `counters` / `cleanses` / `purges` / `prevents` — a mechanic removes or prevents another effect;
- `creates` / `empowers` / `controls` — a unit-producing ability connects to its consumers;
- `consumes` / `restores` / `shares` — resources and charges connect;
- `resets` / `excludes_reset` — cooldown interactions and exceptions;
- `stacks_with` / `overrides` / `conflicts_with` — stacking and anti-synergy behavior;
- `enables` — one draft choice unlocks a variant or another ability.

The relationship must carry its own conditions and evidence. A link between two facts is not proof that the entire build is strong; it only explains the mechanic.

## 5. Draft context model

The matching engine must receive a normalized snapshot, not query UI state or infer ownership from ability names.

### Context inputs

1. **My draft:** abilities already drafted by the selected player.
2. **My hero model:** selected model and its innate/model adaptations.
3. **My team:** known teammate abilities and hero models.
4. **Enemy team:** known enemy abilities and hero models.
5. **Remaining pool:** candidates not yet drafted, including their Ability Draft availability.
6. **Unlock state:** known companion ability, selected model, Shard/Scepter, talent, or other gates. An unobservable item state remains unknown/conditional.
7. **Patch and game mode:** current data version, patch/build, Ability Draft mode, and any mode-specific exclusions.

The engine must preserve ownership boundaries. A teammate's pick can contribute to a team plan when the mechanic targets allies/team units, but must not be treated as one of the user's own drafted abilities. Enemy picks are sources for counter/risk analysis, not friendly enablers. Hero-model innates remain bound to their model unless a specific verified rule says otherwise.

### Context completeness

Every context field should have a known/unknown state. For example, if enemy hero models cannot be identified, do not assume they have no relevant innates. A team-wide recommendation may be marked incomplete or withheld rather than computed from invented context.

## 6. Inference and plan-composition pipeline

The runtime should operate as a deterministic, pure TypeScript domain pipeline.

### Step 1 — Build the active fact set

Collect mechanic facts for:
- own drafted abilities;
- the selected hero model and model-bound rules;
- known teammate and enemy picks/models;
- remaining pool candidates.

Resolve ability variants and dependencies. Keep base and upgrade-granted mechanics distinct. Facts with unmet hard gates are not active; facts with an unknown upgrade or inventory state remain conditional.

### Step 2 — Index facts by compatibility dimensions

Build indexes for:
- produced status IDs and status types;
- event types and source attribution;
- output effect types;
- affected/created unit classes and ownership selectors;
- damage type and delivery mechanism;
- resources and cooldown targets;
- dispel strength and immunity interactions;
- model, ability, upgrade, and Ability Draft gates.

Use indexes to generate plausible joins. Avoid comparing every fact with every other fact when a typed key can narrow the candidates.

### Step 3 — Match direct relationships

Generate directed matches such as:
- drafted status source -> pool ability requiring/benefiting from that exact status;
- drafted damage event -> pool ability listening to that exact event and attribution;
- drafted unit-creation source -> pool buff/aura compatible with the created unit;
- selected model innate -> pool ability/event/unit it actually affects;
- enemy status/effect -> friendly counter or prevention ability;
- resource producer -> resource consumer;
- ability unlock -> dependent variant;
- area-control/setup ability -> compatible follow-up, if timing and target constraints are known.

A match is emitted only when all required typed dimensions are compatible. Missing fields are not wildcards unless the rule explicitly supports an unknown/conditional result.

### Step 4 — Compose multi-step plans

Compose compatible edges into short, explainable draft plans. Initial plan templates should cover:

| Plan template | Example composition |
|---|---|
| Unit army | Create controlled units -> apply movement/attack/defensive buffs -> add attack modifiers or sustain. |
| Attack carry | Grant attack access/uptime -> attack speed/crit/attack damage -> on-hit or attack-event payoff. |
| Control and follow-up | Apply exact disable/status -> compatible damage, channel, or conditional follow-up. |
| Damage amplification | Apply vulnerability/resistance reduction -> matching damage type and target class. |
| Protection and counter | Enemy threat/status -> compatible cleanse, purge, immunity, prevention, or reposition. |
| Sustain | Healing/shield/lifesteal source -> amplification or effects that trigger on heal/low-health states. |
| Resource engine | Generate/share resources -> spend/consume/restore charges or unlock a repeatable mechanic. |
| Cooldown engine | Cooldown reset/reduction -> compatible abilities, respecting explicit exclusions. |
| Area control | Slow/root/forced movement/zone -> area or projectile follow-up that can actually connect. |
| Team utility | Ally-targeted aura/buff/protection -> matching team recipients and role gaps. |
| Counter-build | Enemy damage/control pattern -> specific defensive or disabling answer. |
| Anti-synergy | Competing resource, incompatible state, overwritten effect, or non-stacking duplicate. |

Plan templates should describe relationship patterns, not hard-code ability names. The same template must work for new abilities as soon as their facts are added.

Keep plans bounded (initially short chains of two to four abilities/fact groups), deduplicate equivalent paths, and avoid combinatorial explosion. Longer plans can be added after accuracy and performance are measured.

### Step 5 — Evaluate gates and practical conditions

For each match/plan, record:
- which picks are already owned and which are still required from the pool;
- whether the selected model is required;
- ability dependencies and Ability Draft availability;
- upgrade/talent gates;
- target type/team restrictions;
- range, radius, duration, event attribution, and timing constraints where known;
- status stacking, dispel, immunity, and resistance constraints;
- whether the relevant game-state condition can be observed by the app.

Do not mark an upgrade-dependent plan as active when inventory is not available to the scanner. Show it as conditional.

### Step 6 — Separate confidence from value

Use two independent axes:

**Evidence/confidence**
- `verified`: explicit typed facts have been reviewed for the current patch and match exactly;
- `possible`: the mechanic is supported but one relevant condition or detail is incomplete;
- `inferred`: broad tags or adjacent facts suggest a research lead only;
- `empirical`: a Windrun pair/triplet observation supports the combination, independently of mechanical proof.

**Draft value**
- strategic impact and plan completeness;
- how many missing pieces are still in the pool;
- reliability of the underlying mechanical facts;
- fit with my/team/enemy context;
- redundancy or conflict with existing picks;
- statistical outcome signal and sample-size calibration, if available.

A highly plausible build hypothesis must not receive the same label as a verified mechanical interaction. The Windrun statistical signal must not upgrade the evidence grade.

### Step 7 — Return an explanation payload

Each recommendation should explain the chain in player language:
- what the player already has;
- which pool pick completes or expands the plan;
- what the interaction does;
- which unit/status/event is shared between the facts;
- conditions and exclusions;
- evidence grade, patch, and source references.

The output should be structured data suitable for the overlay and tooltips, not a free-form paragraph generated during every scan.

## 7. Worked examples and acceptance scenarios

These are design scenarios. They should become automated tests only after each underlying mechanic has a reviewed fact record.

### 7.1 Lycan + Furion + Beastmaster: controlled-unit plan

- Existing pick: Lycan's Shapeshift.
- Pool candidate: Furion's Force of Nature, which creates controlled Treants.
- Selected model: Beastmaster, whose Inner Beast can provide attack speed to compatible controlled units.
- Expected composition: match Shapeshift's verified recipient/effect facts with Treant unit ownership/type; match Inner Beast's recipient/effect facts with the same unit class; merge both sources into one controlled-unit plan.
- Expected explanation: fast, attack-oriented controlled units, with the exact conditions for each effect shown separately.

Do not assume that every Shapeshift rider applies to summons. Only the effects whose recipient selectors explicitly include the created unit class may be composed. Aura radius, active duration, and other practical restrictions remain visible conditions.

### 7.2 Control into follow-up

- Existing pick applies an exact status such as stun, sleep, root, or leash.
- Pool candidate benefits from that exact status or has a delayed/channelled effect that can exploit it.
- Expected result: a follow-up recommendation only when target type, status ID, duration, dispel/immunity behavior, and relevant timing are compatible.

A generic `hard_cc` tag may discover candidates for research, but it cannot prove the connection.

### 7.3 Debuff plus damage amplification

- Existing pick applies a verified armor or magic-resistance reduction, or another named damage-amplifying status.
- Pool candidate supplies matching physical, magical, or pure damage against the same target class.
- Expected result: a damage-amplification plan with exact target-team and event restrictions. Do not match physical damage to magic-resistance reduction merely because both facts contain the word "amplification".

### 7.4 Enemy debuff plus counter

- Enemy pick applies a known debuff with a documented dispel class.
- Pool candidate supplies basic/strong dispel or another verified counter.
- Expected result: a defensive recommendation only if target-team and dispel-strength rules allow it. Unknown or undispellable statuses must not produce an automatic cleanse recommendation.

### 7.5 Damage-event interactions

Sticky Napalm/Liquid Frost-style mechanics demonstrate that an ability can react to damage from another ability. The match must include exact source attribution, damage mechanism, target status, exclusions, and any Ability Draft/upgrade gate. A generic "damage over time" tag is not enough.

### 7.6 Negative interactions

If two effects do not stack, overwrite each other, compete for the same resource, or invalidate a required target state, the engine should be able to warn about that conflict. A missing positive edge must not be interpreted as a negative interaction.

## 8. Research and data acquisition pipeline

The runtime engine cannot discover facts from match statistics alone. A separate research process must expand and maintain the mechanical knowledge base.

### 8.1 Source classes

Keep source types distinct:

1. Valve game data, official descriptions, and patch notes — identity, parameters, official unlocks, and explicitly documented changes.
2. Liquipedia and other maintained mechanics references — detailed mechanics, Ability Draft rules, unit behavior, and exceptions; preserve attribution and applicable license terms.
3. Reproducible private-lobby tests, match replays, and controlled experiments — direct evidence for specific builds, events, target types, and interactions.
4. Community reports (Reddit, Steam, videos, discussions) — discovery leads and edge cases, not automatic production truth.
5. Windrun/Dotabuff/OpenDota/STRATZ outcomes — empirical results and prioritization signals, not proof of a mechanic.

### 8.2 Research record lifecycle

Each fact should move through an explicit lifecycle:

1. `discovered` — candidate claim found in a source or generated by a research hypothesis.
2. `needs_reproduction` — exact patch/mode/conditions are incomplete or not independently verified.
3. `reviewed` — source and mechanic semantics were checked.
4. `verified` — evidence supports the typed fact for the stated patch/mode.
5. `stale` — a patch change may have invalidated it.
6. `rejected` — tested or sourced claim was not supported.

Keep negative test results. A failed reproduction should be tied to the exact build, draft, target, ability level, upgrade state, and observed result.

### 8.3 Assisted research, not automatic truth

A research assistant may:
- search approved sources for abilities, interactions, and patch changes;
- extract candidate events, statuses, target selectors, parameters, and dependencies;
- compare a candidate claim with existing facts and flag contradictions;
- generate a proposed fact record and a reproducibility checklist;
- prioritize abilities with high usage or high strategic impact but low mechanic coverage.

It must not publish facts directly into the shipped runtime dataset. Promotion to `verified` requires a review step and, for behavior-sensitive interactions, reproducible in-game evidence or an authoritative patch/mechanics source.

### 8.4 Coverage audit

Extend the existing research audit with:
- per-ability fact coverage by applicable domain;
- reviewed-no-fact versus undocumented;
- patch freshness and evidence age;
- source count and evidence grade;
- unresolved contradictions and reproduction queue;
- coverage of hero innates, Ability Draft adaptations, upgrades, team effects, and cross-model edges.

A complete dossier means all applicable domains were reviewed, including explicit "not applicable" or tested-negative results. It must never mean merely that an ability has one registered mechanic.

## 9. Architecture and data boundaries

### Domain layer

Keep the matching/composition engine in `src/core/domain/` as pure TypeScript with dependency injection and zero Electron imports.

Suggested responsibilities (final file names can be decided during implementation):

- canonical mechanic fact types and runtime validation;
- patch-versioned ability/model mechanic registry;
- event and status compatibility matcher;
- target/unit selector matcher;
- relationship graph builder and plan composer;
- confidence/condition evaluator;
- explanation payload builder;
- coverage and evidence audit helpers.

The existing `innate-engine`, `ability-interaction-engine`, and `draft-plan-engine` should be migrated incrementally. Avoid maintaining two competing mechanic schemas after the transition.

### Data layer

- Keep large curated mechanic data in versioned, reviewable source datasets under `resources/data` (or the existing generated-data pipeline).
- Validate datasets at load/build time; unknown future enum values should be handled safely and reported, not crash the app.
- Preserve source URLs, patch range, evidence state, and reviewed-negative facts in the data.
- Keep empirical Windrun tables separate from mechanic fact datasets.
- Add database migrations only where runtime persistence or querying genuinely requires them; do not duplicate static facts into SQL without a reason.

### Runtime layer

- Load and validate the mechanic dataset once, then build indexes for scan-time use.
- Recompute matches when the pool, own picks, selected model, or known team context changes.
- Do not perform web requests or research scraping during an active draft.
- Keep the engine deterministic and bounded; cache indexes and avoid repeated full fact scans in hover handlers.

### UI layer

The overlay should surface a small number of high-value plan suggestions. Each plan should have:
- a concise label (for example, "Controlled-unit army" or "Control into burst");
- the missing pool ability or abilities;
- the existing picks/model effect that enable it;
- one-line mechanical explanation;
- verified/conditional/inferred state;
- expandable conditions and evidence.

Do not flood the normal top-pick list with every possible graph edge. Provide a focused plan section or expandable detail, while keeping OP/Trap and empirical pair statistics clearly separated.

## 10. Phased implementation plan

### Phase 0 — Inventory and contract audit

- Map every existing mechanic field, tag, status, trigger, rule, plan kind, and dataset to the dimensions in this document.
- Identify duplicate or overlapping representations between `ability-tags.ts`, `ability-effect-model.ts`, `innate-ability-mechanics.ts`, and the interaction engines.
- Publish a migration map and explicit compatibility rules.
- Add tests proving current behavior remains unchanged during the schema transition.

**Exit criteria:** no undocumented parallel schema; a reviewed mapping from existing facts to the common contract.

### Phase 1 — Canonical fact and validation model

- Extend the existing types rather than replacing them wholesale.
- Add normalized target/ownership selectors, event facts/listeners, effect magnitude operations, conditions, and typed relationship records.
- Expand condition support for stack thresholds, health thresholds, target states, upgrade/model gates, and timing where needed.
- Version the data schema and add a validator with useful per-record diagnostics.
- Preserve unknown values as unknown; validate explicit negative facts separately.

**Exit criteria:** representative facts for damage, statuses, buffs, dispels, summons, resources, cooldowns, and ability unlocks all fit the same contract without lossy conversion.

### Phase 2 — Generic interaction matcher

- Generalize the existing damage-event matcher into typed event/relationship matching.
- Add exact status, recipient-unit, damage-type, resource, cooldown, and counter matching.
- Add source ownership and target-team checks to every relevant join.
- Keep special-case exceptions as evidence-backed facts, not hidden name checks.
- Add indexes for status IDs, event names, recipient unit classes, effects, and prerequisites.

**Exit criteria:** the same matcher handles at least one verified scenario from each implemented relationship family; no pair-specific code is required for those fixtures.

### Phase 3 — Plan graph and draft context

- Generalize `draft-plan-engine.ts` to compose graph edges with reusable plan templates.
- Support both directions: existing picks enabling a pool candidate, and a candidate enabling an existing pick.
- Merge compatible model innate + ability + unit effects into one plan.
- Add ally/enemy ownership and known model context, while preserving unknown context.
- Add counter, defensive, anti-synergy, and team utility plans alongside offensive plans.
- Bound chain length and deduplicate equivalent plans.

**Exit criteria:** the Lycan/Force of Nature/Beastmaster scenario and the status, counter, damage-amplification, resource, and cooldown fixtures are generated from facts rather than named combo records.

### Phase 4 — Research coverage expansion

Prioritize research by a combination of:
- how often an ability appears in the Ability Draft pool;
- the expected strategic impact of its mechanics;
- how many other abilities can connect to the fact;
- missing coverage in important mechanic families;
- unresolved reports or patch changes.

Research complete fact groups, not isolated labels. For example, a damage-event fact is incomplete without attribution and target information when the interaction depends on them. A status fact is incomplete for counter recommendations without dispel/immunity behavior when those properties are relevant.

**Exit criteria:** each priority ability has a domain coverage record, source trail, patch state, and reviewed unknowns. Coverage progress is measured transparently rather than inferred from the number of JSON entries.

### Phase 5 — Overlay explanations and ranking integration

- Add plan summaries and a detail view for source -> interaction -> result.
- Display conditional requirements and unverified leads separately.
- Integrate verified mechanical matches into recommendation priority only through an explicit, tested policy.
- Keep empirical winrate/sample-size confidence as a separate signal.
- Avoid inflating score from duplicate paths that describe the same underlying mechanic.

**Exit criteria:** a player can understand why the plan is recommended and what is still missing, without mistaking a hypothesis for a proven interaction.

### Phase 6 — Evaluation, performance, and maintenance

- Build a regression corpus of positive, negative, conditional, and patch-stale examples.
- Measure precision at the visible recommendation cutoff, false-positive rate, fact coverage, and time to review new patch changes.
- Benchmark graph generation at realistic pool sizes; set and enforce a scan-time budget based on measurements.
- Add a scheduled patch-drift audit and a research queue report.
- Require explicit patch updates and tests when facts or mechanics change.

**Exit criteria:** deterministic tests pass, no unsupported verified recommendations are emitted, and scan-time performance remains within the agreed measured budget.

## 11. Testing strategy

### Unit tests

- Exact status ID matching; similar but non-equivalent statuses must not match.
- Buff/debuff disposition and recipient perspective.
- Team/ownership and created-unit selector compatibility.
- Event source attribution, damage mechanism, target team, and exclusions.
- Dispel strength, debuff immunity, status resistance, stacking, and duration gates.
- Ability Draft availability, companion abilities, hero-model gates, Shard/Scepter, and talent conditions.
- Resource and cooldown dependency/exception matching.
- Conflict and non-stacking behavior.
- Unknown facts never become false facts or wildcard matches by accident.

### Integration tests

- Initial scan and rescan produce the same contextual plans for the same normalized draft state.
- Selecting a model or adding a pick recomputes relevant plans.
- A pool ability disappears from "missing pieces" once drafted.
- Enemy abilities can produce counter suggestions but cannot become friendly enablers.
- Teammate abilities contribute only when target scope allows it.
- Conditional upgrades remain conditional when inventory cannot be observed.

### Regression corpus

Every verified fact should have at least one positive fixture. Facts with important exclusions should have negative fixtures. Keep examples for:
- Lycan + controlled Treants + Beastmaster model;
- stun/sleep/root follow-up distinctions;
- debuff plus matching damage amplification;
- basic versus strong dispel;
- owner-sourced versus controlled-unit damage;
- summon versus illusion versus clone recipients;
- Ability Draft unlock and upgrade exceptions;
- resource/cooldown loops and explicit reset exclusions.

### Quality metrics

Track:
- precision of verified recommendations in the regression corpus;
- false-positive count by relationship family;
- percentage of abilities with reviewed domain coverage;
- number and age of unresolved research leads;
- stale facts after each patch;
- p50/p95 scan processing time and number of candidate graph joins.

Do not use raw count of registered tags or rules as the primary quality metric.

## 12. Design constraints and decisions

1. **Facts before combinations.** New combinations should normally emerge from reusable fact matching.
2. **Unknown is not false.** Missing research must never suppress a valid candidate or claim no interaction.
3. **Exact semantics before broad labels.** Tags find candidates; typed facts establish interactions.
4. **Ownership is explicit.** User, ally, enemy, caster-controlled unit, target-owned unit, and model ownership are different concepts.
5. **Patch and mode are mandatory context.** Normal Dota behavior cannot automatically be assumed to work in Ability Draft.
6. **Evidence is inspectable.** Every verified recommendation must be traceable to reviewed facts and sources.
7. **Confidence is not value.** A true interaction can be strategically weak; a promising plan can still be unverified.
8. **No hidden score inflation.** Mechanical, statistical, and role-fit signals remain independently explainable.
9. **Runtime is offline and deterministic.** Research happens outside the active draft; the scan consumes a validated local dataset.
10. **Incremental migration.** Existing working behavior remains covered by tests as the new graph matcher takes over responsibilities.

## 13. First implementation milestone

**Phase 0 and Phase 1 are implemented** in the branch. See [the mechanic schema migration map](MECHANIC_FACT_SCHEMA_MIGRATION.md) for the field-by-field inventory, compatibility decisions, validator coverage, and intentionally deferred runtime migration.

Phase 2 now has a pure TypeScript vertical-slice matcher in `mechanic-fact-matcher.ts`. It matches reusable relationship families from typed facts rather than pair-name rules:

1. exact status/type/reviewed-family -> status follow-up;
2. dispellable status -> side- and strength-compatible cleanse/purge;
3. created unit class -> explicitly compatible recipient effect;
4. typed damage event -> listener with matching source attribution and delivery;
5. exact shared resource identity with an explicit provider/consumer operation;
6. exact ability-grant target;
7. explicit cooldown reset target with target-side reset exclusions.

The matcher requires caller-supplied owner-side context, filters unavailable/stale/rejected facts and out-of-range patches, and returns deterministic explanations, evidence URLs, conditions, and confidence. Its tests are independent of specific hero pair names.

Phase 3 now includes a pure, bounded graph-composer vertical slice in `mechanic-plan-composer.ts`. It starts from explicit drafted facts, traverses matcher edges through friendly candidate abilities, allows distinct facts on one ability to participate in adjacent edges, prevents an ability from repeating within a path, aggregates evidence/conditions/confidence, and reports when its plan or search-safety cap is reached. Enemy-owned drafted facts can seed only typed dispel-counter edges. The normalized context and runtime integration are described in Phases 3.2–3.3 below. Legacy parity fixtures, broader relationship families, and realistic pool benchmarks remain prerequisites before mechanical plans can affect ranking or player-facing recommendations.

The intended end state is a mechanic graph that can discover new plans when either side is newly researched. Adding a newly discovered ability should mean adding its reviewed facts and tests—not writing another bespoke combination rule.

## Historical implementation status — 2026-12-15 (superseded by the implementation roadmap)

- [x] Phase 0 inventory and field-by-field migration map.
- [x] Canonical schema version 1 for events, effects, targets, unit ownership, conditions, relationships, patch scope, and evidence.
- [x] Runtime dataset validator with strict vocabulary and structural checks.
- [x] Loss-aware adapter from the current curated ability mechanic index.
- [x] Regression tests for status identity, recipient classes, typed status links, dispel strength, conditions, unknown values, and evidence handling.
- [x] Existing scan engines remain unchanged pending Phase 2 parity.
- [x] Generic relationship matcher vertical slice for status, dispel, unit recipients, damage events, explicit resource operations, ability grants, and cooldown reset/exclusion edges.
- [x] Bounded generic plan-graph composer vertical slice with multi-edge paths, cycle prevention, friendly-candidate filtering, confidence/evidence aggregation, and deterministic limits.
- [x] Normalized draft context, bidirectional composition, and an internal runtime snapshot exposed by the scan processor (Phase 3.2–3.3; no ranking/overlay effects).
- [x] Shared one-to-one model-pick attribution for playing OCR and spectate/replay GSI when a pool tile and player row are identified (Phase 3.4).
- [x] Partial legacy parity fixtures for exact status follow-up, explicit dispel counters, controlled-unit recipients, and typed Sticky Napalm / Liquid Frost damage listeners; source-flag coverage and unsupported legacy families are inventoried in `MECHANIC_LEGACY_PARITY_7.42a.md`.
- [ ] Full legacy-engine parity, authoritative current-patch/canonical fact coverage, broader relationship families, and measured runtime benchmarks.
- [ ] Bulk runtime dataset migration and legacy schema removal (after parity).

## Phase 3 graph-composer vertical slice — 2026-12-15

The new pure domain module `src/core/domain/mechanic-plan-composer.ts` composes paths from the Phase 2 matcher:

- The starting node is an explicit `draftedFacts` binding; the first edge points to a remaining friendly candidate ability.
- After selecting a candidate, every reviewed fact supplied for that ability can serve as the source for the next edge. This permits one ability's separate effects to support different outgoing interactions.
- A candidate ability is not repeated in the same path, and abilities already present in the drafted-fact set are not suggested again.
- Enemy-owned bindings are excluded from the friendly candidate pool. Enemy-owned drafted facts may seed only a typed dispel-counter edge. Unknown owner-side context is retained but downgrades the composed plan to `possible`.
- Plans retain their exact matcher edges, fact IDs, conditions, evidence URLs, and explanatory reasons. Confidence is the weakest edge confidence in the path.
- The default maximum is three missing abilities per path and fifty returned plans. Both limits are validated; the internal search is also capped and the result exposes `truncated` and `exploredPaths`.

Tests cover a three-edge status chain, depth limits, cycle prevention, already-drafted filtering, enemy candidate exclusion and enemy-counter direction, unknown-owner confidence downgrade, and invalid limits.

**Scope boundary:** the composer remains a pure domain graph layer. Phase 3.2 supplies normalized ownership and bidirectional context; Phase 3.3 supplies it from accepted scan state. It still does not cover every relationship family, and its output is not allowed to alter ranking or overlay behavior pending parity and performance validation.

## Phase 3.2 — normalized draft context and bidirectional composition

The domain layer now has a normalized Ability Draft context contract in `mechanic-draft-context.ts`:

- `self`, `teammates`, `opponents`, and `candidatePool` are represented independently. Collection state is explicit (`known`, `partial`, or `unknown`); observed entries may be retained when a collection is incomplete.
- Hero identity and hero-model identity are separate known/unknown fields. Model-bound innate/adaptation facts are included only when the actor's model is known and any explicit source hero matches it.
- Every fact binding carries team ownership plus optional actor ID and owner role (`self`, `teammate`, `opponent`, or `candidate`). Candidate facts belong to the friendly side and are attached to the self actor when that identity is known. A self-only recipient selector cannot be satisfied by a summon controlled by a different actor.
- Fact IDs, actor IDs, candidate names, and candidate fact ownership are checked at normalization time. Unknown collections are not converted into empty-and-complete collections.
- `composeMechanicPlansFromContext` uses the known patch when available and exposes context completeness with the result. If the patch is unknown, generated plans are downgraded to `possible`.

The plan composer now supports both orientations. `draft_to_pool` means an existing pick enables a missing pool ability. `pool_to_draft` means a missing pool ability supplies a mechanic required/used by an existing pick; its first step is labeled `enabler`. A reverse-seeded path can continue through the existing pick into further missing pool abilities. Enemy picks remain eligible only as sources for typed dispel counters, never as friendly offensive enablers.

Status-team selectors are compared after resolving each relative team against the owner side of the fact that declares it. This prevents an enemy-owned `enemy` target from being equated with a friendly-owned `enemy` target merely because the relative labels are the same.

This context contract is populated from the accepted draft state by the Phase 3.3 scan adapter below. It still does not infer a player's hero identity from a model tile, and it does not change overlay output.


## Phase 3.3 — runtime draft-context provider and scan integration

`mechanic-draft-context-provider.ts` now builds the normalized context from the scan processor's accepted snapshot:

- Drafted abilities are read from `selectedAbilities` after the rescan contamination guard and slot merge. Candidate abilities are read from the remaining cached standard/ultimate pool. The provider does not read raw, rejected rescan input.
- Seat ownership is derived only after `mySelectedSpotHeroOrder` is known. Rows 0–4 and 5–9 form the two sides. Known picked abilities are retained with their actor IDs and roles; unobserved, incomplete, and unreadable rows are represented through `factsState` / collection completeness rather than treated as empty.
- Pool candidates with unreadable slots produce a partial candidate collection. A null pick slot with a positive confidence or a rejected template match is treated as unresolved; a null slot with no rejection/confidence signal is treated as an observed empty pick slot.
- The model cache represents the model tiles in the draft pool. Player ownership is taken from `ModelAssignment { poolHeroOrder, playerIndex }` records in `DraftStore.modelAssignments`. Playing-mode card OCR supplies these records directly; spectate/replay GSI resolves a pool tile by exact normalized hero identity after the GSI slot has been correlated to a scan row. Both routes require unique player and pool identities. The user's explicit selected-model DB identity remains a self-side fallback and must agree with any OCR assignment. `pickedModelHeroOrders` is derived from these assignments, not treated as player attribution. Rows without a reliable assignment remain unknown.
- `MechanicFactsLookup` is an optional dependency-injection seam for canonical per-ability facts, per-model facts, and the current patch. The scan-processing service accepts this optional lookup and forwards it to the domain dependencies. When no canonical ability facts are supplied for an ability, the provider uses the loss-aware adapter over the current curated `INNATE_ABILITY_MECHANICS` subset. That subset is not a complete mechanic dataset. Hero-model facts and patch context remain unavailable/unknown unless supplied by the lookup.
- The scan processor returns `mechanicDraftContext` alongside `overlayPayload`. It is an internal domain result and is deliberately absent from the overlay payload. It does not feed legacy ranking, top-tier selection, or UI state.

Provider tests cover ownership binding, both-side split, context completeness, unreadable pool/seat slots, OCR-derived teammate model attribution, explicit self-model attribution, model-fact injection, patch uncertainty, and the legacy fallback. A scan-processor integration test verifies that the context is returned without being copied into the overlay payload.

**Historical checkpoint note:** this paragraph was accurate at the Phase 3.3 checkpoint on 2026-12-15 and is retained only to explain the original implementation sequence. Later stages connected the validated mechanic-fact dataset/service in Main and inject `MechanicFactsLookup` into the accepted scan path. The provider can still fall back per ability to the curated legacy adapter, the current patch may remain unknown when the authoritative lookup fails, and hero-model fact coverage depends on the loaded dataset. The integration remains diagnostic-only. See [ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md](ABILITY_INTERACTION_IMPLEMENTATION_ROADMAP.md) for the current state and remaining gates. Before plans influence ranking or the overlay, authoritative fact coverage, family-level parity, independent evaluation and measured p50/p95 scan-time budgets are still required.


## Phase 3.4 — unified model-pick attribution

Playing-mode card OCR and spectate/replay GSI now produce the same `ModelAssignment` contract (`poolHeroOrder`, `playerIndex`):

- `resolveGsiModelAssignments` maps GSI hero short names to the identified model pool using the same normalized name token (including existing DB/GSI aliases). It requires exactly one identified pool tile with a non-null DB identity.
- GSI player ownership is resolved only after `slotRowMappings` maps a GSI slot to the visual scan row. No turn timing, team-slot ordering, tile-state diff, or unmatched-name elimination is used for model attribution.
- Both the player row and the pool tile must be unique. Duplicate claims, duplicate pool identities, unknown model tiles, invalid indices, and off-pool names are rejected rather than guessed.
- Spectate/replay `modelSelectionMarker` events now include `poolHeroOrder` whenever the model tile is known. If the timeline marker is created before the initial model scan identifies the tile, a later GSI snapshot or scan callback enriches that marker in place once the identity becomes available.
- `DraftStore.modelAssignments` and `pickedModelHeroOrders` are synchronized from the current GSI model observations in spectate/replay. Replay rewinds clear current assignments when GSI reports a player without a model; the timeline remains a history of emitted model-pick markers.
- New-match and session-reset paths clear model assignments alongside slot mappings. Playing-mode OCR remains the only writer during playing sessions; the GSI path runs only when spectator player snapshots are present.

Tests cover exact name matching, GSI/DB aliases, unidentified pool tiles, duplicate pool identities, duplicate player/pool claims, and invalid seat/tile indices. Runtime plans still remain isolated from score/ranking/overlay output.


## Implemented vertical slice A — reactive damage-event rules and legacy parity

The complete source-by-source parity disposition is maintained in [Full Legacy Parity Audit](LEGACY_PARITY_AUDIT_7.42a.md). The current audit classifies both pair rules as partial, all 18 `INNATE_RULES` as unsupported pending a model-fact adapter, three draft-plan families as partial, and `attackCarry` as unsupported. These implementation slices are not roadmap stages 3.5–3.7.

The new `ability-interaction-fact-adapter.ts` converts each legacy `AbilityInteractionRule` into canonical event-listener facts, one for each accepted source damage mechanism. The current vertical slice covers Sticky Napalm and Liquid Frost:

- The listener filter checks source attribution, damage mechanism, target team, exact target status, and any declared source-name exclusions.
- `requiredAbilities` is checked against the same player's drafted picks; a teammate's pick cannot satisfy a personal Ability Draft dependency. A required upgrade such as Aghanim's Shard is retained as a conditional fact rather than assumed owned.
- Numeric proc values are stored as untyped damage magnitudes because the legacy rules do not specify a damage type. No physical/magical/pure type is inferred.
- The legacy prose exclusions for HP removal, no-reflection events, and item sources are now explicit event properties. The matcher requires each excluded property to be explicitly false. Missing data remains unknown and prevents a canonical match; controlled-unit damage is separately excluded by the required `ability_owner` attribution.
- Ordinary damage-source facts are not also interpreted as event listeners merely because they carry a `damage_dealt` trigger.

Tests compare the legacy and canonical candidate for eligible Sticky Napalm and Liquid Frost scenarios, preserve the target status and Shard requirements, reject missing companion picks and teammate-owned companion picks, and reject unknown or excluded source-event properties.

The runtime draft context now carries positively identified `pickedAbilityNames` separately from mechanic facts. Required companion picks are evaluated from the self actor's known pick list, not inferred from whether a fact dossier exists. This prevents a false negative when a player has drafted the required ability but its mechanic record is still undocumented; teammate-owned picks remain excluded. Unreadable/unknown picks are not inferred.

**Scope boundary:** this adapter does not replace the legacy interaction engine and does not change score, ranking, or overlay output. Most existing source ability facts still lack reviewed values for all three event flags. Those abilities will intentionally produce no canonical match until the flags are added from evidence. The production scan path also still needs a validated canonical fact dataset and current-patch provider before the new matcher can be used as a live recommendation source.


## Migration scope and inventory

The migration scope is all gameplay-relevant mechanic families and all existing legacy rule families, not only Sticky Napalm and Liquid Frost. The current source-backed baseline and rule-by-rule registry inventory are maintained in:

- [Canonical mechanics migration strategy](CANONICAL_MECHANICS_MIGRATION_STRATEGY_7.42a.md)
- [Mechanic migration inventory](MECHANIC_MIGRATION_INVENTORY_7.42a.md)

The inventory is generated from the current source registries by `buildMechanicMigrationInventory()`. Its output describes encoded data, not exhaustive game research. Keep these states distinct: a schema kind exists, a curated fact exists, and a behavior is verified for the current patch and Ability Draft mode.


## Implemented vertical slice B — status-driven relationships and event counters

The curated ability facts now include two real status producer/consumer relationships into Axe's `Counter Helix`: `Berserker's Call` applies the exact `berserkers_call_taunt` status, while Troll Warlord's `Whirling Axes (Melee)` applies `troll_warlord_whirling_axes_blind`. The second link is supported by 7.42's explicit rule that blinded attacks missing Axe still count toward Counter Helix. Both relations use exact status IDs, enemy target team and debuff disposition; neither is inferred from a broad `taunt`, `blind`, or `hard_cc` tag.

The legacy ability mechanic model and canonical trigger contract now support a shared `eventCounters` collection. Each counter can specify multiple event sources, level thresholds, reset behavior, missed-event handling and upgrade-gated extra sources. This keeps the actual output event (`damage_dealt`) separate from the event that advances a proc counter (`incoming_attack_counted`). Counter Helix's 7.42 missed-attack behavior and Scepter's added owner attack source are retained explicitly.

Parity fixtures compare legacy and canonical candidate identity for both the Axe taunt pair and the cross-hero Troll blind pair, and reject wrong status IDs. A further parity fixture maps the real enemy Lion Impale stun to an allied Abaddon Aphotic Shield strong-dispel counter, while rejecting a basic dispel and an incorrect recipient team. The adapter fixture validates the event-counter representation. These facts remain part of the curated fallback only; ranking, scores and overlay output are unchanged.

## Implemented vertical slice C — strong-dispel counter parity

The existing status-counter family now has a source-backed example rather than only synthetic fixtures: enemy `lion_impale` applies a stun that requires a strong dispel; friendly `abaddon_aphotic_shield` and `legion_commander_press_the_attack` each apply a strong dispel to an ally. The legacy `statusCounter` path and canonical `dispel_counter` matcher must identify both abilities as compatible answers.

The fixture uses the real registry facts and proves two fail-closed cases: Oracle Fortune's End has only a basic dispel and must not be suggested for this stun, while an Aphotic Shield dispel incorrectly marked as targeting enemies must not cleanse an ally. This extends parity coverage without broadening matching to untyped hard-disable tags.


## Phase 2 vertical slice D — resource, grant, and cooldown relationships

Stage 3.24 adds three reusable matcher families without connecting them to live scoring or overlay output:

- **Shared resources:** an exact resource ID is matched only when one fact explicitly generates, grants, restores, or shares it and the other explicitly uses or consumes it. Matching is actor-local; matching team sides alone is insufficient. Facts without an operation remain unknown and do not create an edge.
- **Ability grants:** a grant effect links only to a candidate whose ability name exactly equals the declared granted ability. The link is restricted to the same identified drafter.
- **Cooldown resets:** a positive edge requires an explicit `resets` relationship from a typed cooldown-interaction fact to the exact target ability. An exact target-side `excludes_reset` relationship vetoes that edge. Unknown targets are not wildcarded.

The curated resource actions now distinguish Rearm restoring charges, Magnetize granting Stone Remnant, Boulder Smash and Geomagnetic Grip using Stone Remnant, and Rolling Boulder consuming it. The adapter does not infer a resource operation for older records that only name a resource.

The existing Doom Devour fact keeps its explicit exclusion against Rearm. The current legacy registry does not yet contain a positive typed `resets` edge for Rearm, so the positive cooldown matcher contract is covered with an isolated synthetic fact fixture; this is not presented as a completed legacy cooldown-parity result. Existing legacy engines remain the live source of truth, and the canonical graph remains shadow-only.
