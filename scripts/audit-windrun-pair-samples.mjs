#!/usr/bin/env node

const API_BASE = process.env.WINDRUN_API_BASE_URL ?? 'https://api.windrun.io/api/v2'
const CLIENT_TAG = process.env.WINDRUN_CLIENT_TAG
const REQUEST_TIMEOUT_MS = 30_000

async function fetchJson(endpoint) {
  const url = new URL(endpoint, API_BASE.endsWith('/') ? API_BASE : API_BASE + '/')
  if (CLIENT_TAG) url.searchParams.set('idf', CLIENT_TAG)

  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'ability-draft-plus-synergy-sample-audit',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`Windrun API returned ${response.status} for ${endpoint}`)
  }

  return response.json()
}

function quantile(sorted, probability) {
  if (sorted.length === 0) return null
  const position = (sorted.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

function summarizeSamples(rows) {
  const values = rows
    .map((row) => row.numPicks)
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b)

  const bins = [
    { label: '1–49', min: 1, max: 49 },
    { label: '50–99', min: 50, max: 99 },
    { label: '100–249', min: 100, max: 249 },
    { label: '250–499', min: 250, max: 499 },
    { label: '500–999', min: 500, max: 999 },
    { label: '1,000–4,999', min: 1000, max: 4999 },
    { label: '5,000+', min: 5000, max: Infinity },
  ]

  return {
    pairs: rows.length,
    validSampleSizes: values.length,
    missingOrInvalidSampleSizes: rows.length - values.length,
    min: values[0] ?? null,
    max: values.at(-1) ?? null,
    mean: values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    quantiles: {
      p05: quantile(values, 0.05),
      p10: quantile(values, 0.10),
      p25: quantile(values, 0.25),
      p50: quantile(values, 0.50),
      p75: quantile(values, 0.75),
      p90: quantile(values, 0.90),
      p95: quantile(values, 0.95),
      p99: quantile(values, 0.99),
    },
    bins: bins.map((bin) => ({
      range: bin.label,
      pairs: values.filter((value) => value >= bin.min && value <= bin.max).length,
    })),
    rowsWithExplicitWins: rows.filter((row) => Number.isFinite(row.wins)).length,
  }
}

function summarizeLift(rows, winrateById) {
  const valid = rows
    .map((row) => {
      const first = winrateById.get(row.abilityIdOne)
      const second = winrateById.get(row.abilityIdTwo)
      const sampleSize = row.numPicks
      if (
        !Number.isFinite(first) ||
        !Number.isFinite(second) ||
        !Number.isFinite(sampleSize) ||
        sampleSize <= 0 ||
        !Number.isFinite(row.winrate)
      ) {
        return null
      }

      const priorMean = (first + second) / 2
      const observedLift = row.winrate - priorMean
      return {
        priorMean,
        observedLift,
        sampleSize,
        samplingVariance: (priorMean * (1 - priorMean)) / sampleSize,
      }
    })
    .filter(Boolean)

  if (valid.length < 2) {
    return {
      pairsWithBaselineAndSampleSize: valid.length,
      note: 'Not enough rows to estimate between-pair variation.',
    }
  }

  const meanLift = valid.reduce((sum, row) => sum + row.observedLift, 0) / valid.length
  const observedVariance =
    valid.reduce((sum, row) => sum + (row.observedLift - meanLift) ** 2, 0) /
    (valid.length - 1)
  const meanSamplingVariance =
    valid.reduce((sum, row) => sum + row.samplingVariance, 0) / valid.length
  const betweenPairVariance = Math.max(0, observedVariance - meanSamplingVariance)
  const meanBinomialVariance =
    valid.reduce((sum, row) => sum + row.priorMean * (1 - row.priorMean), 0) / valid.length
  const rawConcentration = betweenPairVariance > 0
    ? meanBinomialVariance / betweenPairVariance - 1
    : null

  return {
    pairsWithBaselineAndSampleSize: valid.length,
    meanObservedLift: meanLift,
    medianObservedLift: quantile(
      valid.map((row) => row.observedLift).sort((a, b) => a - b),
      0.5,
    ),
    observedLiftStandardDeviation: Math.sqrt(observedVariance),
    meanBinomialSamplingStandardDeviation: Math.sqrt(meanSamplingVariance),
    estimatedBetweenPairStandardDeviation: Math.sqrt(betweenPairVariance),
    betaPriorConcentrationMethodOfMoments:
      rawConcentration === null ? null : Math.max(0, rawConcentration),
    interpretation:
      rawConcentration === null
        ? 'No excess between-pair variance was detected beyond approximate binomial noise; do not infer a finite prior strength from this snapshot.'
        : 'Approximate method-of-moments concentration. Treat as a calibration diagnostic, not a validated production constant.',
  }
}

function classifyPair(row) {
  const firstIsHero = row.abilityIdOne < 0
  const secondIsHero = row.abilityIdTwo < 0
  if (firstIsHero !== secondIsHero) return 'heroAbility'
  if (!firstIsHero && !secondIsHero) return 'abilityAbility'
  return 'other'
}

async function main() {
  const pairResponse = await fetchJson('ability-pairs')
  const pairs = pairResponse.data?.abilityPairs ?? []
  if (!Array.isArray(pairs) || pairs.length === 0) {
    throw new Error('Windrun returned no ability-pair records; no sample distribution can be audited.')
  }

  let abilityStats = pairResponse.data?.abilityStats ?? []
  if (abilityStats.length === 0) {
    const abilityResponse = await fetchJson('abilities')
    abilityStats = abilityResponse.data?.abilityStats ?? []
  }

  const winrateById = new Map(
    abilityStats
      .filter((stat) => Number.isFinite(stat.abilityId) && Number.isFinite(stat.winrate))
      .map((stat) => [stat.abilityId, stat.winrate]),
  )

  const groups = {
    abilityAbility: pairs.filter((row) => classifyPair(row) === 'abilityAbility'),
    heroAbility: pairs.filter((row) => classifyPair(row) === 'heroAbility'),
    other: pairs.filter((row) => classifyPair(row) === 'other'),
  }

  const report = {
    source: 'Windrun API v2 /ability-pairs',
    apiBase: API_BASE,
    patches: pairResponse.data?.patches?.overall ?? null,
    auditedAt: new Date().toISOString(),
    totalPairs: pairs.length,
    abilityStatsRows: abilityStats.length,
    pairTypes: Object.fromEntries(
      Object.entries(groups).map(([name, rows]) => [name, summarizeSamples(rows)]),
    ),
    estimatedLiftVariation: {
      abilityAbility: summarizeLift(groups.abilityAbility, winrateById),
      heroAbility: summarizeLift(groups.heroAbility, winrateById),
    },
  }

  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
}

main().catch((error) => {
  process.stderr.write(`Synergy sample audit failed: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
