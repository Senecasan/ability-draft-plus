# Legacy mechanic parity audit — 7.42a

**Baseline:** `feature/innate-hero-synergy`, 2026-12-15  
**Purpose:** Record which legacy draft-plan behaviors are reproduced by canonical facts, and which remain deliberately outside the first migration slice.

This is a **partial parity gate**, not a claim that all legacy recommendation behavior has migrated. The legacy engines remain the production source of truth until every important behavior has an explicit parity result.

## Covered by executable parity fixtures

| Legacy behavior | Canonical representation | Parity state |
|---|---|---|
| Exact status follow-up (`statusFollowup`) | Status effect + typed `requires` / `benefits_from` relationship | Covered for exact status IDs |
| Enemy status counter (`statusCounter`) | Enemy-owned status fact + compatible ally cleanse/purge fact | Covered for explicit dispel class and target team |
| Controlled-unit plan (`controlledUnits`) | Created unit class + compatible recipient effect | Covered when legacy unit type explicitly establishes ownership |

The regression suite compares the actual suggested candidate ability between `discoverDraftPlanMatches` and `composeMechanicPlans`. These fixtures establish a narrow behavioral overlap; they do not prove full output equivalence or UI equivalence.

## Conservative adapter refinements in this phase

- Explicit unit classes `controlled_summon`, `controlled_creep`, `familiar`, `hero_illusion`, `strong_illusion`, and `hero_clone` now retain `caster_controlled` ownership when adapted. `neutral_creep` retains neutral ownership.
- Generic `illusion`, `other`, and ambiguous unit classes retain unknown ownership. The adapter does not infer control from a broad role tag.
- An exact status relationship already identifies its required status through `targetStatusId`; the adapter no longer duplicates that selector as an additional status condition. The matcher still requires the exact status fact, without downgrading every exact match solely because the same selector was repeated.

## Known parity gaps — do not remove the legacy engines

### Ability-to-ability event rules

`ABILITY_INTERACTION_RULES` currently expresses more than a generic damage event: it couples a named reactive ability to source attribution, damage delivery, target team, a required debuff, exclusions, companion-ability gates, upgrade gates, and in some cases numeric proc values. The canonical matcher can match typed event listeners, but the current legacy registry has no lossless adapter into that listener contract. In particular, Sticky Napalm and Liquid Frost must keep their existing tests and behavior until a dedicated rule-to-fact migration and parity corpus exists.

### Hero-model innates and Ability Draft adaptations

`INNATE_RULES` contains several selector forms: exact ability names, all/any tags, exclusions, mechanic selectors, copy sources, trigger filters, model ownership, granted-by-ability gates, and selector-specific conditional explanations. A generic fact can represent many underlying effects, but the rule-level selection semantics are not yet represented by a reviewed adapter. Do not convert a tag selector into an apparently verified mechanical fact.

### Other legacy draft-plan paths

- `attackCarry` uses role/effect heuristics that do not yet have a canonical plan family or validated utility policy.
- Tag-only summon leads are intentionally lower-confidence discovery hints. The canonical fact matcher must not convert them into verified unit-recipient evidence.
- The legacy planner suppresses upgrade-only effects when inventory is unknown. The canonical adapter retains the upgrade as a condition, so canonical output can be conditional where legacy output is absent. Treat this as a deliberate policy difference until inventory-state semantics and UI handling are agreed.
- Generic illusion records without explicit strength/ownership remain generic. Do not coerce them into hero illusions just to make a legacy model rule match.

## Exit criteria for full parity

1. A fixture for every production rule in `ABILITY_INTERACTION_RULES`, including positive and negative source-event cases.
2. A fixture for every active `INNATE_RULES` entry, preserving scope, model ownership, exact selectors, dependencies, and exclusions.
3. Parity coverage for `attackCarry`, tag-only inferred leads, and every `DraftPlanKind`.
4. An explicit decision and tests for upgrade/conditional semantics.
5. Side-by-side diff of candidate identity, conditions, confidence, explanation, and evidence; candidate equality alone is insufficient.
6. No canonical-only result is allowed to change scoring or overlay ranking until the remaining differences are reviewed.

## Test command

```bash
npm test -- tests/unit/core/domain/legacy-mechanic-parity.test.ts tests/unit/core/domain/legacy-mechanic-adapter.test.ts
```
