# ADR: Keep attackCarry legacy-only until its mechanical contract is typed

- **Date:** 2026-12-17
- **Status:** Accepted for the current migration roadmap
- **Scope:** Ability Draft plan composition; no production behavior change

## Context

The legacy `attackCarry` plan is an inferred strategy hint. It looks for a source affecting the hero with one of `critical_strike`, `attack_speed`, `attack_damage`, or `lifesteal`, then combines it with either a broad `steroid` tag or a candidate `attack_modifier` mechanic. The hint is emitted with `confidence: inferred`.

This is not equivalent to a typed mechanical relationship. In particular:

- A `steroid` tag can describe a mixed spell-and-attack steroid.
- A `spell_steroid` tag alone is deliberately insufficient.
- The legacy heuristic does not encode a reviewed event relationship, recipient/ownership contract, or the exact attack effect that makes the candidate a right-click carry.
- The current canonical mechanic matcher has no `attack_carry` interaction kind.

Promoting this heuristic to canonical output would turn a strategic suggestion into an apparently mechanical assertion.

## Decision

Preserve the current legacy `attackCarry` behavior and keep the family explicitly **legacy-only / unsupported for canonical parity**. Do not add a canonical match kind, infer a generic attack-carry fact, or change recommendation ranking/confidence in this migration slice.

The audit exposes this as `legacy_only_explicitly_unsupported`, with:

- legacy heuristic preserved;
- canonical matcher disabled for this family;
- output confidence retained as `inferred`;
- explicit criteria for reopening the decision.

This is a scoped acceptance of the current limitation, not a claim that the heuristic is mechanically complete or that it should never be migrated.

## Reopening criteria

Revisit only when all of the following are available:

1. A typed attack-modifier contract identifies the affected unit, owner, attack event and concrete effect.
2. Mixed steroid tags and spell-only steroids are distinguished by reviewed ability facts rather than broad tags alone.
3. Positive and negative cross-engine fixtures cover source effects, candidate classes, model ownership, spell-only steroids and mixed-steroid exclusions.

Until then, the canonical matcher must omit `attackCarry`; the legacy engine remains the only provider of this inferred suggestion.

## Consequences

- Stage 3.5 can record the limitation as an explicit policy decision rather than leaving an unowned unsupported item.
- No new ability mechanics or facts are added.
- The production legacy plan engine remains unchanged.
- `attackCarry` does not count as canonical parity and does not increase the number of supported canonical draft-plan families.
