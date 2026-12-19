# Recommendation Engine — Stage 3.16

## Scope

The recommendation evaluator in `src/core/domain/recommendation-engine.ts` is a pure, deterministic, side-effect-free ranking core. It does not import Electron, read files, access SQLite, or call a network API. Stage 3.19 connects it to the accepted scan context through a separate read-only shadow adapter. That adapter compares the evaluator's order with the legacy order and logs diagnostics locally; it does not change current scan scoring, candidate ordering, overlay payloads, DraftStore, IPC, or stream projections.

## Inputs

- Ability profiles: schema-v2 functional tags, conditional tag dependencies, reviewed requirements, reviewed deny partners and patch-review provenance.
- Hero model profiles: current model attack type for compatibility checks.
- Candidate signals: normalized empirical score from the existing statistical scorer, optional empirical ability-pair/triplet synergy, and optional empirical ability×model synergy.
- Draft context: the real unpicked pool, picks by owner (to resolve conditional tags correctly), known allied/enemy models, and the active role.
- Team needs: an explicit list of weighted tag requirements. Each requirement is an AND-group; alternatives are OR-groups. A target count describes how much allied coverage is desired.

## Scoring

Default weights are explicit and sum to 1:

| Factor | Weight | Source |
|---|---:|---|
| Statistics | 0.55 | Existing empirical stat score |
| Team needs | 0.20 | Functional profile tags + allied coverage |
| Ability synergy | 0.15 | Empirical pair/triplet signal |
| Model fit | 0.07 | Empirical ability×model signal |
| Counter | 0.03 | Exact reviewed deny-partner relationships |

The empirical statistics, ability-synergy and model-synergy signals are kept separate from functional tag semantics. Profile-derived team-need and counter signals are shrunk toward neutral according to the profile's review confidence. Missing or unreviewed information is neutral; it is never interpreted as proof that an ability lacks a capability or interaction.

## Patch-safety rules

1. A candidate must be in the supplied unpicked pool. An explicitly unavailable ability is blocked. Unknown Ability Draft availability is a warning, not a false claim of eligibility; the actual pool scan is the operational evidence that it is currently pickable. An unavailable flag is also only a hard exclusion when its ability profile has medium/high-confidence patch review.
2. Migrated profiles are marked migrated_unverified; semantic signals are confidence-weighted and moved toward neutral.
3. Unreviewed profiles contribute no functional tags, and missing profiles are blocked pending a complete profile index.
4. requires, roleAvoid, attack-type inert filtering and deny-combos are hard rules only when the relevant ability profile is reviewed for a concrete patch with medium/high confidence. Attack-type inert filtering additionally requires the hero-model profile to be patch-reviewed with medium/high confidence.
5. Conditional tags from with count only when the dependency is owned by the same player. A teammate's dependency does not activate the user's conditional tag.
7. Deny-combo data is directional: the candidate's reviewed combo list is matched against enemy-held abilities/models. It is not treated as a general synergy graph.
8. No hardcoded damage, BKB, dispel or status-duration simulation is introduced.

## Output

The evaluator returns the recommended next pick, a bounded list of alternatives, the full deterministic ranking, and blocked candidates. Every ranked candidate exposes raw/effective factor scores, profile confidence, blocking conditions, warnings, reason keys and supporting ability IDs/sample counts.

Reason keys are structured domain identifiers. Localization and presentation belong to a later overlay integration step.

## Non-goals

The shadow stage does not replace the legacy scoring formula, role-scoring layer, statistical repositories, or overlay. It does not promote evaluator output to user-facing runtime recommendations, tune weights against historical match outcomes, infer mechanics from ability descriptions, or produce a full multi-turn draft plan.

## Acceptance criteria

- Pure evaluator module with no Electron or IO dependencies; IO stays in the main-process profile loader.
- Deterministic next-pick/alternative ranking.
- Explicit, testable factor weights and score decomposition.
- Reviewed-only hard constraints.
- Same-owner conditional tag semantics.
- Neutral treatment of unknown data and a real-pool membership gate.
- Unit coverage for scoring, reasons, uncertainty, constraints and edge cases.
- Shadow integration is diagnostic-only and does not change existing user-visible behavior.
