# Windrun aggregate-data audit

## Purpose

The Windrun audit is a standalone, read-only diagnostic for the aggregate Ability Draft statistics already consumed by Ability Draft Plus. It validates source response coverage, patch metadata, sample counts, catalogue joins and the formula differences between Windrun's frontend display and the application's production pair calibration.

It is not a scraper replacement, recommendation engine, causal model, replay importer, or gameplay-mechanics source.

## Running the audit

Use Node.js 22 from the repository root:

\`\`\`bash
# Audit all patches returned by the source (aggregate scope).
npm run data:windrun-audit

# Restrict every patch-aware statistics endpoint to one patch.
npm run data:windrun-audit -- --patch 7.42a

# Write a JSON report to a file.
npm run data:windrun-audit -- --patch 7.42a --output reports/windrun-7.42a.json

# Write a Markdown summary instead.
npm run data:windrun-audit -- --patch 7.42a --format markdown --output reports/windrun-7.42a.md
\`\`\`

The previous \`data:synergy-sample-audit\` npm command remains as a compatibility alias to the expanded audit.

The default API base is \`https://api.windrun.io/api/v2\`. It can be overridden with \`WINDRUN_API_BASE_URL\` or \`--api-base\`. The client tag can be supplied through \`WINDRUN_CLIENT_TAG\` or \`CLIENT_TAG\`; the value is sent using Windrun's \`idf\` query parameter and is never included in the report or error text.

## Data requested

The command makes one read-only request to each endpoint:

| Endpoint | Required for a complete report | Purpose |
|---|---:|---|
| \`static/abilities\` | yes | Valve ability ID and internal short-name catalogue |
| \`static/heroes\` | yes | Hero ID and internal short-name catalogue |
| \`static/patches\` | yes | Available source patch list |
| \`abilities\` | yes | Global ability and hero-model win, sample and average-pick statistics |
| \`ability-high-skill\` | yes | All-data/high-skill slices and high-skill coverage |
| \`ability-pairs\` | yes | Ability/hero pair outcomes, sample counts and optional paired marginal stats |
| \`ability-triplets\` | yes | Three-part combination outcomes and sample counts |
| \`heroes\` | no | Additional hero-stat coverage |
| \`ability-shifts\` | no | Drafter outcome-shift coverage |
| \`status\` | no | Provider pipeline freshness |

Personal player endpoints and match-detail endpoints are deliberately not called. This stage does not retrieve player profiles, Steam identities or individual match histories.

Every request has a 30-second timeout. The command does not retry failed requests; retrying could mix different source snapshots and would hide transient coverage gaps. A required endpoint failure makes the report status \`failed\`; an optional endpoint failure makes it \`partial\`. Optional omissions are visible in the report.

When \`--patch\` is omitted, the report labels its statistical scope \`aggregate\`. A patch list is metadata, not proof that each row can be assigned to a specific patch. Use a patch-specific run when evaluating patch-level changes.

## Quality checks

The JSON report includes:

- HTTP/request state, duration and row count for each endpoint;
- patch lists returned by patch-aware endpoints and any inconsistency between them, including the nested `allData` and `highSkillData` patch lists in the high-skill response;
- source freshness from \`/status\`, when available;
- duplicate and malformed ability IDs, invalid sample sizes, win counts, win rates, average pick positions and pick-rate values;
- observed wins divided by \`numPicks\` versus the reported win rate, with tolerance for percentage rounding;
- pair/triplet duplicate identities, invalid IDs, win rates, sample counts and explicit win-count consistency;
- high-skill overlap with overall ability IDs;
- static-catalogue to aggregate-stat coverage, including IDs that cannot be joined;
- coverage of runtime-only Ability Draft ability records such as Bex's four Q/W/E/R entries;
- ability and hero-model shift coverage separately, plus missing optional endpoint information.

The audit reports missing or malformed data rather than fabricating fallback values. An absent Windrun stat for a runtime database row is a source-coverage gap, not evidence that the ability is unavailable or has a zero win rate.

The CLI exits non-zero when required endpoint data is unavailable or malformed, or when invalid record checks are found. Warnings such as aggregate patch scope or stale provider status remain visible in the report.

## Pair synergy formulas

The report separates two views. Formula sensitivity (arithmetic vs geometric baseline) compares the same unique pair rows using the same marginal snapshot chosen by the production scraper. A second, direct frontend comparison uses the `/abilities` marginal win-rate snapshot for Windrun's geometric formula and the scraper-selected marginal snapshot for production Empirical-Bayes. If the two sources differ, the report shows the discrepancy instead of silently treating them as interchangeable.

### Windrun frontend geometric baseline

Windrun's ability-pair frontend calculates:

\`\`\`
geometricBaseline = sqrt(winrateA * winrateB)
geometricLift = pairWinrate - geometricBaseline
\`\`\`

### Ability Draft Plus arithmetic baseline

The current production scraper prefers `/ability-pairs.data.abilityStats` when that array is populated; otherwise it falls back to `/abilities`. It calculates the uncalibrated lift as:

\`\`\`
arithmeticBaseline = (winrateA + winrateB) / 2
rawArithmeticLift = pairWinrate - arithmeticBaseline
\`\`\`

The arithmetic and geometric baselines are not interchangeable. The geometric mean is less than or equal to the arithmetic mean for non-negative component rates, so it can produce a larger displayed lift for the same pair.

### Production Empirical-Bayes adjustment

The production scraper then estimates a separate zero-centred random-effects prior for ability–ability and hero–ability pairs:

\`\`\`
samplingVariance = p0 * (1 - p0) / numPicks
tauSquared = max(0, mean(rawLift * rawLift) - mean(samplingVariance))
posteriorLift = rawLift * tauSquared / (tauSquared + samplingVariance)
\`\`\`

Here, \`p0\` is the arithmetic baseline. The report's \`productionEmpiricalBayesArithmetic\` calculation reproduces this production form. It also provides a geometric Empirical-Bayes reference for sensitivity analysis; that reference is diagnostic only and is not used by the app.

Comparisons include lift distributions, sign disagreements, Spearman rank correlation and top-decile overlap. They are descriptive comparisons, not evidence that either baseline estimates causal synergy. Pairs share abilities and are therefore not statistically independent; the component-rate baseline is also an approximation.

### Triplet calculation boundary

The pair Empirical-Bayes calibration above applies only to pair tables. The scraper currently calculates triplet lift separately as the triplet win rate minus the arithmetic mean of its three component win rates. Triplet lifts are not Empirical-Bayes-shrunk. The two formulas are recorded separately in the combination provenance so that the pair formula is not incorrectly attributed to triplet rows.

## Storage and provenance boundary

Stage 7.4b-2 persists the Windrun individual ability `wins` and `numPicks` values, plus the corresponding high-skill values, in nullable `Abilities` columns. Missing source rows remain `NULL`; runtime-only abilities do not receive fabricated zero counts. Existing user databases gain these nullable columns through the idempotent schema-diff migration.

The scraper stores two versioned provenance records in `Metadata`:

- `windrun_individual_stats_provenance_v1` describes `/abilities` and `/ability-high-skill`, fetch time, requested/observed patch scope, and row counts.
- `windrun_combination_stats_provenance_v1` describes `/ability-pairs` and `/ability-triplets`, their patch metadata and record counts, the marginal-statistics source actually used by the scraper, and separate production formula versions for pair Empirical-Bayes calibration and unshrunk triplet arithmetic lift.

These records are updated independently with their corresponding scrape phases. If Phase 2 fails, the latest saved Phase 1 record can advance while combination provenance continues to describe the previously saved pair/triplet data. This is intentional and prevents false provenance claims.

The records describe the latest saved data, not a historical snapshot sequence. Windrun does not provide a verified common snapshot ID for these endpoints, so the app stores local fetch time and source patch metadata and does not claim endpoint atomicity. Raw API payloads, individual match records and player identities are not stored.

The audit itself remains read-only. Its only optional file write is the report path explicitly supplied by the operator.

## Interpretation boundaries

- Windrun remains an empirical performance source; it is not a source of exact spell mechanics.
- Dotabuff/OpenDota are not silently substituted when Windrun rows are missing.
- A catalogue match does not establish Ability Draft eligibility.
- A statistical pair does not establish a mechanical interaction or explain why a build wins.
- A high win rate does not establish recommendation precision or causal value.
- Patch-specific aggregate statistics do not prove that the local app has current-patch reviewed mechanic facts.
- This stage does not change scoring, OP/Trap thresholds, candidate order, personalisation, runtime recommendation behavior, IPC, overlay, UI or replay capture.
