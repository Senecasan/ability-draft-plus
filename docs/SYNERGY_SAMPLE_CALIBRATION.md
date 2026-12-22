# Pair-synergy sample-size calibration

The scraper stores the raw Windrun pair win rate and \`numPicks\` in the pair tables. The value used for production pair ranking is the calibrated \`synergyIncrease\` column.

## Production formula

For each pair, the current scraper uses the arithmetic component-rate baseline:

\`\`\`
p0 = (componentWinrateA + componentWinrateB) / 2
d = pairWinrate - p0
v = p0 * (1 - p0) / numPicks
\`\`\`

A zero-centred Gaussian random-effects prior is used for true pair lifts, with between-pair variance tau². The production scraper estimates tau² by method of moments, separately for ability–ability and hero–ability pairs:

\`\`\`
tau² = max(0, mean(d²) - mean(v))
posteriorLift = d * tau² / (tau² + v)
\`\`\`

High-sample pairs retain more observed lift; low-sample pairs are pulled more strongly toward zero. Raw pair win rate remains available separately for display and auditing.

If fewer than two usable rows are available to estimate a group prior, raw lifts are preserved. Rows with unavailable marginal baselines or invalid sample counts also preserve their prior raw values for backwards compatibility.

This is an empirical-Bayes reliability adjustment, not a causal estimate. Pair observations are not independent because many pairs share an ability, and the component-average null baseline is an approximation. Patch-held-out validation is still required before treating calibrated lifts as predictive probabilities.

## Difference from Windrun's frontend display

The Windrun frontend's ability-pair detail page fetches individual ability win rates from `/abilities` and calculates a geometric-mean baseline:

\`\`\`
windrunGeometricLift = pairWinrate - sqrt(componentWinrateA * componentWinrateB)
\`\`\`

The application scraper uses the arithmetic baseline above, then applies the Empirical-Bayes adjustment. The two displayed lift values therefore need not agree. For non-negative component win rates, the geometric mean is less than or equal to the arithmetic mean, so geometric lift is generally greater than or equal to arithmetic lift for the same pair.

The standalone Windrun data audit compares these methods over the same unique source rows:

- raw arithmetic lift;
- raw geometric lift;
- production Empirical-Bayes arithmetic lift;
- a diagnostic Empirical-Bayes geometric reference (not used by runtime scoring);
- sign disagreements, Spearman rank correlation and top-decile overlap.

Run it with:

\`\`\`bash
npm run data:windrun-audit -- --patch 7.42a
\`\`\`

The full report includes endpoint coverage, patch-list consistency, sample-count distributions, wins/win-rate checks, high-skill overlap, catalogue joins, runtime Bex ability coverage, and optional source freshness/shift coverage. See WINDRUN_DATA_AUDIT.md for report fields and interpretation rules.

## Individual ability sample-count limitation

Windrun's individual ability-stat endpoint includes raw \`wins\` and \`numPicks\`, but the application's current Abilities table persists win rate and average pick position without those individual marginal counts. Pair/triplet sample sizes are stored separately.

The audit reads individual counts directly from Windrun and reports their distribution, but it does not change the app database or scorer. Persisting marginal counts and historical snapshots is reserved for a separately approved follow-up stage.

## Fallbacks and limitations

- Missing or invalid source fields are reported as missing/invalid; the audit does not synthesize sample counts.
- An absent runtime ability in Windrun's static/statistical feed is a source-coverage gap, not proof of zero performance or Ability Draft unavailability.
- Windrun remains an empirical performance source, not a source of exact gameplay mechanics.
- No statistical lift is promoted into a canonical mechanic fact, functional tag, or hard recommendation constraint.
