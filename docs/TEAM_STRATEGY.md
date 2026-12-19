# Draft Team Strategy — Stage 3.17

## Scope

\`src/core/domain/team-strategy.ts\` aggregates reviewed functional-profile evidence into a team-level draft plan. It reports what the allied draft already covers, what remains incomplete, which capabilities still have candidates in the observed unpicked pool, and which functional capabilities are present on the enemy side.

It does not infer a spell-specific counter, a BKB/dispel interaction, damage behavior or any unrecorded mechanic. Enemy capabilities are factual tag summaries, not counter verdicts.

## Inputs

- The normalized draft context: allied and enemy players, model IDs, owned ability IDs, actual observed unpicked-pool IDs and active player.
- Schema-v2 ability profiles: tags, conditional tag dependencies, availability and review provenance.
- Weighted team needs from the position/team strategy configuration. Each need is an OR of AND-tag requirements, with a target count and weight.

## Outputs

- \`teamCapabilities\`: capability counts across allied picks, including raw pick count, confidence-weighted count and exact contributing player/ability IDs.
- \`enemyCapabilities\`: the same functional capability summaries for enemy picks, kept separate from allied coverage.
- \`needs\`: for each configured need, the current raw coverage, confidence-weighted coverage, remaining amount, matching unpicked ability IDs/count, state and priority score.
- \`priorityNeeds\`: needs that are still incomplete and have at least one matching candidate in the actual pool.
- \`teamNeedsForRanking\`: weighted \`TeamNeed\` values directly consumable by \`recommendNextPick()\`.
- \`diagnostics\`: counts of missing and unreviewed own, enemy and pool profiles. Unknown data is visible instead of silently turning into missing capability evidence.

## Confidence and ownership rules

1. Unreviewed profiles contribute no functional tags.
2. Migrated profiles can contribute tags with confidence weight 0.55; reviewed confidence weights are low 0.6, medium 0.8 and high 1.0.
3. Conditional \`with\` tags are evaluated against the ability owner's own picks. Another teammate's dependency does not activate the tag.
4. Conditional tags on pool candidates are evaluated from the drafter's own picks, because those candidates would belong to the drafter.
5. The same ability is counted once per owner, and abilities already drafted are not considered remaining pool supply.
6. A stale \`unavailable\` flag is ignored unless the ability profile has medium/high-confidence review for a concrete patch. The observed current pool is still the operative source of candidates.
7. A capability need is covered only when its confidence-weighted coverage reaches the target. An incomplete need with no matching known pool candidate is labelled \`no_pool_supply\`, not silently removed.

## Priority calculation

For a need with target \(T\), confidence-weighted coverage \(C\), configured weight \(W\) and remaining matching pool choices \(P\):

\[
R = \max(0, \min(1, (T-C)/T))
\]

\[
S = \begin{cases}
0, & P=0 \\
W \cdot R \cdot (1 + 1/P), & P>0
\end{cases}
\]

The scarcity multiplier modestly raises priority when only one or two relevant candidates remain. It does not create mechanical synergy or guarantee the top pick. The evaluator still combines this signal with empirical statistics and observed synergy.

## Safety boundary

- Enemy tags are reported as capabilities, never translated into an invented counter recommendation.
- Missing tags, facts or profiles mean unknown.
- The module is pure domain code and is not wired to the live overlay in this stage.
- Runtime integration requires an explicit migration step, parity checks and localized reason presentation.

## Acceptance criteria

- Allied and enemy capability summaries remain distinct.
- Conditional tags are resolved per owner for both drafted picks and pool candidates.
- Profile confidence is exposed and used in coverage.
- Need assessments include remaining pool candidates and no-supply states.
- Priority output can be passed directly to the stage-3.16 evaluator.
- No exact mechanical counters are inferred from functional tags.
