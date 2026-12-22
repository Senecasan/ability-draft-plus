// @DEV-GUIDE: Pure, read-only quality and formula audit for Windrun API v2 snapshots.
// This module has no network, filesystem, database, Electron, or app-state side effects.

const PATCH_ENDPOINTS = [
  'abilities',
  'abilityHighSkill',
  'heroes',
  'abilityPairs',
  'abilityTriplets',
  'abilityShifts',
]

const REQUIRED_ENDPOINTS = [
  'staticAbilities',
  'staticHeroes',
  'staticPatches',
  'abilities',
  'abilityHighSkill',
  'abilityPairs',
  'abilityTriplets',
]

const SAMPLE_BINS = [
  { label: '1–49', min: 1, max: 49 },
  { label: '50–99', min: 50, max: 99 },
  { label: '100–249', min: 100, max: 249 },
  { label: '250–499', min: 250, max: 499 },
  { label: '500–999', min: 500, max: 999 },
  { label: '1,000–4,999', min: 1000, max: 4999 },
  { label: '5,000+', min: 5000, max: Infinity },
]

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function integer(value) {
  return Number.isInteger(value)
}

function quantile(sortedValues, probability) {
  if (sortedValues.length === 0) return null
  const position = (sortedValues.length - 1) * probability
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  if (lower === upper) return sortedValues[lower]
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (position - lower)
}

function sortedNumbers(values) {
  return values.filter(finiteNumber).sort((left, right) => left - right)
}

function summarizeValues(values, multiplier = 100) {
  const sorted = sortedNumbers(values)
  if (sorted.length === 0) {
    return {
      count: 0,
      min: null,
      p10: null,
      p25: null,
      median: null,
      mean: null,
      p75: null,
      p90: null,
      max: null,
      positiveCount: 0,
      negativeCount: 0,
      zeroCount: 0,
    }
  }

  const sum = sorted.reduce((total, value) => total + value, 0)
  return {
    count: sorted.length,
    min: sorted[0] * multiplier,
    p10: quantile(sorted, 0.1) * multiplier,
    p25: quantile(sorted, 0.25) * multiplier,
    median: quantile(sorted, 0.5) * multiplier,
    mean: (sum / sorted.length) * multiplier,
    p75: quantile(sorted, 0.75) * multiplier,
    p90: quantile(sorted, 0.9) * multiplier,
    max: sorted[sorted.length - 1] * multiplier,
    positiveCount: sorted.filter((value) => value > 0).length,
    negativeCount: sorted.filter((value) => value < 0).length,
    zeroCount: sorted.filter((value) => value === 0).length,
  }
}

function summarizeSampleSizes(rows) {
  const values = sortedNumbers(rows.map((row) => row?.numPicks).filter((value) => value > 0))
  return {
    rows: rows.length,
    validSampleSizes: values.length,
    missingOrInvalidSampleSizes: rows.length - values.length,
    min: values[0] ?? null,
    p05: quantile(values, 0.05),
    p10: quantile(values, 0.1),
    p25: quantile(values, 0.25),
    median: quantile(values, 0.5),
    mean: values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    p75: quantile(values, 0.75),
    p90: quantile(values, 0.9),
    p95: quantile(values, 0.95),
    p99: quantile(values, 0.99),
    max: values.at(-1) ?? null,
    bins: SAMPLE_BINS.map((bin) => ({
      range: bin.label,
      rows: values.filter((value) => value >= bin.min && value <= bin.max).length,
    })),
    rowsWithExplicitWins: rows.filter((row) => finiteNumber(row?.wins)).length,
  }
}

function endpointRowCount(key, payload) {
  const data = payload?.data
  switch (key) {
    case 'staticAbilities':
      return Array.isArray(data) ? data.length : null
    case 'staticHeroes':
      return isRecord(data) ? Object.keys(data).length : null
    case 'staticPatches':
      return Array.isArray(data) ? data.length : null
    case 'abilities':
      return Array.isArray(data?.abilityStats) ? data.abilityStats.length : null
    case 'abilityHighSkill':
      return Array.isArray(data?.highSkillData?.abilityStats)
        ? data.highSkillData.abilityStats.length
        : null
    case 'heroes':
      return isRecord(data?.heroStats) ? Object.keys(data.heroStats).length : null
    case 'abilityPairs':
      return Array.isArray(data?.abilityPairs) ? data.abilityPairs.length : null
    case 'abilityTriplets':
      return Array.isArray(data?.abilityTriplets) ? data.abilityTriplets.length : null
    case 'abilityShifts':
      return Array.isArray(data?.abilityShifts) ? data.abilityShifts.length : null
    case 'status':
      return isRecord(data) ? 1 : null
    default:
      return null
  }
}

function endpointShapeValid(key, payload) {
  if (!isRecord(payload)) return false
  const data = payload.data
  if (key === 'staticAbilities' || key === 'staticPatches') return Array.isArray(data)
  if (!isRecord(data)) return false
  switch (key) {
    case 'staticAbilities':
      return Array.isArray(data)
    case 'staticHeroes':
      return isRecord(data)
    case 'staticPatches':
      return Array.isArray(data)
    case 'abilities':
      return Array.isArray(data.abilityStats)
    case 'abilityHighSkill':
      return (
        isRecord(data.highSkillData) &&
        Array.isArray(data.highSkillData.abilityStats) &&
        isRecord(data.allData) &&
        Array.isArray(data.allData.abilityStats)
      )
    case 'heroes':
      return isRecord(data.heroStats)
    case 'abilityPairs':
      return Array.isArray(data.abilityPairs)
    case 'abilityTriplets':
      return Array.isArray(data.abilityTriplets)
    case 'abilityShifts':
      return Array.isArray(data.abilityShifts)
    case 'status':
      return isRecord(data) && (data.status === 'OK' || data.status === 'CRITICAL')
    default:
      return false
  }
}

function endpointPatchList(key, payload) {
  if (!PATCH_ENDPOINTS.includes(key)) return null
  const data = payload?.data
  const patches = key === 'abilityHighSkill'
    ? data?.highSkillData?.patches?.overall ?? data?.allData?.patches?.overall
    : data?.patches?.overall
  return Array.isArray(patches) ? patches.filter((value) => typeof value === 'string') : null
}

function summarizeAbilityStats(rows) {
  const ids = new Set()
  let duplicateIds = 0
  let invalidIds = 0
  let invalidSampleSizes = 0
  let invalidWins = 0
  let invalidWinrates = 0
  let winrateMismatches = 0
  let invalidPickPositions = 0
  let invalidPickRates = 0

  for (const row of rows) {
    if (!isRecord(row)) {
      invalidIds++
      invalidSampleSizes++
      invalidWins++
      invalidWinrates++
      invalidPickPositions++
      continue
    }
    if (!integer(row.abilityId) || row.abilityId === 0) {
      invalidIds++
    } else {
      if (ids.has(row.abilityId)) duplicateIds++
      ids.add(row.abilityId)
    }

    if (!integer(row.numPicks) || row.numPicks < 0) {
      invalidSampleSizes++
    }
    if (
      !integer(row.wins) ||
      row.wins < 0 ||
      !integer(row.numPicks) ||
      row.wins > row.numPicks
    ) {
      invalidWins++
    }
    if (!finiteNumber(row.winrate) || row.winrate < 0 || row.winrate > 1) {
      invalidWinrates++
    } else if (
      integer(row.wins) &&
      integer(row.numPicks) &&
      row.numPicks > 0 &&
      Math.abs(row.winrate - row.wins / row.numPicks) > 0.0051
    ) {
      winrateMismatches++
    }
    if (!finiteNumber(row.avgPickPosition) || row.avgPickPosition < 1 || row.avgPickPosition > 50) {
      invalidPickPositions++
    }
    if (row.pickRate !== undefined && (!finiteNumber(row.pickRate) || row.pickRate < 0 || row.pickRate > 1)) {
      invalidPickRates++
    }
  }

  return {
    rows: rows.length,
    positiveAbilityRows: rows.filter((row) => integer(row?.abilityId) && row.abilityId > 0).length,
    negativeHeroRows: rows.filter((row) => integer(row?.abilityId) && row.abilityId < 0).length,
    duplicateIds,
    invalidIds,
    invalidSampleSizes,
    invalidWins,
    invalidWinrates,
    winrateMismatches,
    invalidPickPositions,
    invalidPickRates,
    sampleSizes: summarizeSampleSizes(rows),
  }
}

function pairIdentity(row) {
  const ids = [row.abilityIdOne, row.abilityIdTwo].sort((left, right) => left - right)
  return ids[0] + ':' + ids[1]
}

function classifyPair(row) {
  if (!isRecord(row) || !integer(row.abilityIdOne) || !integer(row.abilityIdTwo)) return 'other'
  const firstIsHero = row.abilityIdOne < 0
  const secondIsHero = row.abilityIdTwo < 0
  if (firstIsHero !== secondIsHero) return 'heroAbility'
  if (!firstIsHero && !secondIsHero) return 'abilityAbility'
  return 'other'
}

function deduplicatePairs(rows) {
  const seen = new Set()
  const unique = []
  let duplicateCount = 0
  for (const row of rows) {
    if (!isRecord(row)) continue
    if (!integer(row.abilityIdOne) || !integer(row.abilityIdTwo) || row.abilityIdOne === 0 || row.abilityIdTwo === 0) {
      unique.push(row)
      continue
    }
    const key = pairIdentity(row)
    if (seen.has(key)) {
      duplicateCount++
      continue
    }
    seen.add(key)
    unique.push(row)
  }
  return { rows: unique, duplicateCount }
}

function summarizePairQuality(rows) {
  let invalidIds = 0
  let invalidWinrates = 0
  let invalidSampleSizes = 0
  let invalidWins = 0
  let winrateMismatches = 0
  let selfPairs = 0

  for (const row of rows) {
    if (
      !isRecord(row) ||
      !integer(row.abilityIdOne) ||
      !integer(row.abilityIdTwo) ||
      row.abilityIdOne === 0 ||
      row.abilityIdTwo === 0
    ) {
      invalidIds++
      continue
    }
    if (row.abilityIdOne === row.abilityIdTwo) selfPairs++
    if (!finiteNumber(row.winrate) || row.winrate < 0 || row.winrate > 1) invalidWinrates++
    if (!integer(row.numPicks) || row.numPicks <= 0) invalidSampleSizes++
    if (row.wins !== undefined) {
      if (
        !integer(row.wins) ||
        row.wins < 0 ||
        !integer(row.numPicks) ||
        row.wins > row.numPicks
      ) {
        invalidWins++
      } else if (
        row.numPicks > 0 &&
        finiteNumber(row.winrate) &&
        Math.abs(row.winrate - row.wins / row.numPicks) > 0.0051
      ) {
        winrateMismatches++
      }
    }
  }

  return {
    rows: rows.length,
    duplicatePairs: deduplicatePairs(rows).duplicateCount,
    invalidIds,
    selfPairs,
    invalidWinrates,
    invalidSampleSizes,
    invalidWins,
    winrateMismatches,
    sampleSizes: summarizeSampleSizes(rows),
  }
}

function summarizeTripletQuality(rows) {
  let invalidIds = 0
  let invalidWinrates = 0
  let invalidSampleSizes = 0
  let invalidWins = 0
  let winrateMismatches = 0
  let duplicateTriplets = 0
  const seen = new Set()

  for (const row of rows) {
    if (
      !isRecord(row) ||
      !integer(row.abilityIdOne) ||
      !integer(row.abilityIdTwo) ||
      !integer(row.abilityIdThree) ||
      row.abilityIdOne === 0 ||
      row.abilityIdTwo === 0 ||
      row.abilityIdThree === 0
    ) {
      invalidIds++
      continue
    }
    const key = [row.abilityIdOne, row.abilityIdTwo, row.abilityIdThree]
      .sort((left, right) => left - right)
      .join(':')
    if (seen.has(key)) duplicateTriplets++
    seen.add(key)
    if (!finiteNumber(row.winrate) || row.winrate < 0 || row.winrate > 1) invalidWinrates++
    if (!integer(row.numPicks) || row.numPicks <= 0) invalidSampleSizes++
    if (row.wins !== undefined) {
      if (!integer(row.wins) || row.wins < 0 || !integer(row.numPicks) || row.wins > row.numPicks) {
        invalidWins++
      } else if (row.numPicks > 0 && finiteNumber(row.winrate) && Math.abs(row.winrate - row.wins / row.numPicks) > 0.0051) {
        winrateMismatches++
      }
    }
  }

  return {
    rows: rows.length,
    duplicateTriplets,
    invalidIds,
    invalidWinrates,
    invalidSampleSizes,
    invalidWins,
    winrateMismatches,
    sampleSizes: summarizeSampleSizes(rows),
  }
}

function summarizeShiftQuality(rows) {
  const fields = [
    'killsShift',
    'deathsShift',
    'killAssistShift',
    'gpmShift',
    'xpmShift',
    'dmgShift',
    'healingShift',
  ]
  let invalidIds = 0
  let rowsWithInvalidValues = 0
  let rowsWithAllValues = 0
  for (const row of rows) {
    if (!isRecord(row)) {
      invalidIds++
      rowsWithInvalidValues++
      continue
    }
    if (!integer(row.abilityId) || row.abilityId === 0) invalidIds++
    const invalid = fields.some((field) => !finiteNumber(row[field]))
    if (invalid) rowsWithInvalidValues++
    else rowsWithAllValues++
  }
  return {
    rows: rows.length,
    invalidIds,
    rowsWithAllValues,
    rowsWithInvalidValues,
  }
}

function averageRank(values) {
  const indexed = values.map((value, index) => ({ value, index }))
  indexed.sort((left, right) => left.value - right.value)
  const ranks = new Array(values.length)
  let index = 0
  while (index < indexed.length) {
    let end = index + 1
    while (end < indexed.length && indexed[end].value === indexed[index].value) end++
    const average = ((index + 1) + end) / 2
    for (let cursor = index; cursor < end; cursor++) {
      ranks[indexed[cursor].index] = average
    }
    index = end
  }
  return ranks
}

function pearsonCorrelation(left, right) {
  if (left.length !== right.length || left.length < 2) return null
  const meanLeft = left.reduce((sum, value) => sum + value, 0) / left.length
  const meanRight = right.reduce((sum, value) => sum + value, 0) / right.length
  let numerator = 0
  let leftVariance = 0
  let rightVariance = 0
  for (let index = 0; index < left.length; index++) {
    const deltaLeft = left[index] - meanLeft
    const deltaRight = right[index] - meanRight
    numerator += deltaLeft * deltaRight
    leftVariance += deltaLeft ** 2
    rightVariance += deltaRight ** 2
  }
  if (leftVariance === 0 || rightVariance === 0) return null
  return numerator / Math.sqrt(leftVariance * rightVariance)
}

function spearmanCorrelation(left, right) {
  if (left.length !== right.length || left.length < 2) return null
  return pearsonCorrelation(averageRank(left), averageRank(right))
}

function topDecileOverlap(left, right) {
  if (left.length !== right.length || left.length === 0) return null
  const count = Math.max(1, Math.ceil(left.length * 0.1))
  const leftTop = new Set(
    left.map((row, index) => ({ index, value: row })).sort((a, b) => b.value - a.value).slice(0, count).map((row) => row.index),
  )
  const rightTop = new Set(
    right.map((row, index) => ({ index, value: row })).sort((a, b) => b.value - a.value).slice(0, count).map((row) => row.index),
  )
  let intersection = 0
  for (const index of leftTop) if (rightTop.has(index)) intersection++
  return {
    topDecileRows: count,
    overlappingRows: intersection,
    overlapRate: intersection / count,
  }
}

function empiricalBayes(values, baselineField) {
  const valid = values.filter((row) => (
    finiteNumber(row[baselineField]) &&
    finiteNumber(row.pairWinrate) &&
    finiteNumber(row.numPicks) &&
    row.numPicks > 0
  ))
  if (valid.length < 2) {
    return {
      pairs: valid.length,
      priorVariance: null,
      priorStdDevPercentagePoints: null,
      adjustedLift: summarizeValues(valid.map((row) => row[baselineField + 'Lift'])),
      note: 'Fewer than two usable pairs; the production calibrator preserves raw lifts.',
    }
  }

  const squaredLiftMean = valid.reduce(
    (sum, row) => sum + row[baselineField + 'Lift'] ** 2,
    0,
  ) / valid.length
  const samplingVarianceMean = valid.reduce((sum, row) => {
    const baseline = row[baselineField]
    return sum + (baseline * (1 - baseline)) / row.numPicks
  }, 0) / valid.length
  const priorVariance = Math.max(0, squaredLiftMean - samplingVarianceMean)
  const adjusted = valid.map((row) => {
    const samplingVariance = (row[baselineField] * (1 - row[baselineField])) / row.numPicks
    const denominator = priorVariance + samplingVariance
    const reliability = denominator > 0 ? priorVariance / denominator : 1
    return row[baselineField + 'Lift'] * reliability
  })

  return {
    pairs: valid.length,
    priorVariance,
    priorStdDevPercentagePoints: Math.sqrt(priorVariance) * 100,
    meanSamplingVariance: samplingVarianceMean,
    adjustedLift: summarizeValues(adjusted),
    note: 'Diagnostic random-effects shrinkage using the same method-of-moments form as the production arithmetic Empirical-Bayes calibrator.',
  }
}

function comparePairGroup(rows, winrateById) {
  const { rows: uniqueRows, duplicateCount } = deduplicatePairs(rows)
  const calculations = []
  let missingMarginalStats = 0
  let invalidPairRows = 0

  for (const pair of uniqueRows) {
    const first = winrateById.get(pair.abilityIdOne)
    const second = winrateById.get(pair.abilityIdTwo)
    if (
      !finiteNumber(pair.winrate) ||
      pair.winrate < 0 ||
      pair.winrate > 1 ||
      !integer(pair.numPicks) ||
      pair.numPicks <= 0
    ) {
      invalidPairRows++
      continue
    }
    if (
      !finiteNumber(first) ||
      first < 0 ||
      first > 1 ||
      !finiteNumber(second) ||
      second < 0 ||
      second > 1
    ) {
      missingMarginalStats++
      continue
    }

    const arithmeticBaseline = (first + second) / 2
    const geometricBaseline = Math.sqrt(first * second)
    calculations.push({
      key: pairIdentity(pair),
      pairWinrate: pair.winrate,
      numPicks: pair.numPicks,
      arithmetic: arithmeticBaseline,
      geometric: geometricBaseline,
      arithmeticLift: pair.winrate - arithmeticBaseline,
      geometricLift: pair.winrate - geometricBaseline,
    })
  }

  const arithmeticValues = calculations.map((row) => row.arithmeticLift)
  const geometricValues = calculations.map((row) => row.geometricLift)
  const signDisagreements = calculations.filter((row) => (
    Math.sign(row.arithmeticLift) !== Math.sign(row.geometricLift)
  )).length

  return {
    sourceRows: rows.length,
    uniqueRows: uniqueRows.length,
    duplicateRowsExcludedFromFormulaComparison: duplicateCount,
    comparablePairs: calculations.length,
    invalidPairRowsExcluded: invalidPairRows,
    missingMarginalStats: missingMarginalStats,
    arithmeticMeanBaseline: '((componentWinrateA + componentWinrateB) / 2)',
    geometricMeanBaseline: 'sqrt(componentWinrateA * componentWinrateB)',
    arithmeticLift: summarizeValues(arithmeticValues),
    geometricLift: summarizeValues(geometricValues),
    productionEmpiricalBayesArithmetic: empiricalBayes(calculations, 'arithmetic'),
    diagnosticEmpiricalBayesGeometric: empiricalBayes(calculations, 'geometric'),
    comparison: {
      arithmeticVsGeometricSpearman: spearmanCorrelation(arithmeticValues, geometricValues),
      arithmeticVsGeometricTopDecile: topDecileOverlap(arithmeticValues, geometricValues),
      signDisagreementCount: signDisagreements,
      signDisagreementRate: calculations.length > 0 ? signDisagreements / calculations.length : null,
      positiveArithmeticButNonPositiveGeometric: calculations.filter((row) => row.arithmeticLift > 0 && row.geometricLift <= 0).length,
      positiveGeometricButNonPositiveArithmetic: calculations.filter((row) => row.geometricLift > 0 && row.arithmeticLift <= 0).length,
    },
  }
}

function compareWindrunFrontend(rows, productionWinrateById, frontendWinrateById) {
  const { rows: uniqueRows } = deduplicatePairs(rows)
  const productionRows = []
  let invalidPairRows = 0
  let missingProductionMarginalStats = 0
  let missingFrontendMarginalStats = 0

  for (const pair of uniqueRows) {
    if (
      !finiteNumber(pair.winrate) ||
      pair.winrate < 0 ||
      pair.winrate > 1 ||
      !integer(pair.numPicks) ||
      pair.numPicks <= 0
    ) {
      invalidPairRows++
      continue
    }

    const productionFirst = productionWinrateById.get(pair.abilityIdOne)
    const productionSecond = productionWinrateById.get(pair.abilityIdTwo)
    if (
      !finiteNumber(productionFirst) ||
      productionFirst < 0 ||
      productionFirst > 1 ||
      !finiteNumber(productionSecond) ||
      productionSecond < 0 ||
      productionSecond > 1
    ) {
      missingProductionMarginalStats++
      continue
    }

    const frontendFirst = frontendWinrateById.get(pair.abilityIdOne)
    const frontendSecond = frontendWinrateById.get(pair.abilityIdTwo)
    const frontendValid = (
      finiteNumber(frontendFirst) &&
      frontendFirst >= 0 &&
      frontendFirst <= 1 &&
      finiteNumber(frontendSecond) &&
      frontendSecond >= 0 &&
      frontendSecond <= 1
    )
    if (!frontendValid) missingFrontendMarginalStats++

    const arithmeticBaseline = (productionFirst + productionSecond) / 2
    productionRows.push({
      rawArithmeticLift: pair.winrate - arithmeticBaseline,
      samplingVariance: (arithmeticBaseline * (1 - arithmeticBaseline)) / pair.numPicks,
      frontendGeometricLift: frontendValid
        ? pair.winrate - Math.sqrt(frontendFirst * frontendSecond)
        : null,
    })
  }

  const meanSquaredLift = productionRows.length > 0
    ? productionRows.reduce((sum, row) => sum + row.rawArithmeticLift ** 2, 0) / productionRows.length
    : null
  const meanSamplingVariance = productionRows.length > 0
    ? productionRows.reduce((sum, row) => sum + row.samplingVariance, 0) / productionRows.length
    : null
  const priorVariance = productionRows.length >= 2
    ? Math.max(0, meanSquaredLift - meanSamplingVariance)
    : null
  const posteriorRows = productionRows.map((row) => {
    if (priorVariance === null) return row.rawArithmeticLift
    const denominator = priorVariance + row.samplingVariance
    const reliability = denominator > 0 ? priorVariance / denominator : 1
    return row.rawArithmeticLift * reliability
  })
  const comparableRows = productionRows.flatMap((row, index) => (
    row.frontendGeometricLift === null
      ? []
      : [{ productionPosterior: posteriorRows[index], frontendGeometric: row.frontendGeometricLift }]
  ))
  const productionComparable = comparableRows.map((row) => row.productionPosterior)
  const frontendComparable = comparableRows.map((row) => row.frontendGeometric)
  const signDisagreementCount = productionComparable.filter((value, index) => (
    Math.sign(value) !== Math.sign(frontendComparable[index])
  )).length

  return {
    productionMarginalPairs: productionRows.length,
    comparablePairs: comparableRows.length,
    invalidPairRowsExcluded: invalidPairRows,
    missingProductionMarginalStats,
    missingFrontendMarginalStats,
    productionArithmeticEmpiricalBayesLift: summarizeValues(productionComparable),
    windrunFrontendGeometricLift: summarizeValues(frontendComparable),
    productionVsWindrunFrontend: {
      spearman: spearmanCorrelation(productionComparable, frontendComparable),
      topDecileOverlap: topDecileOverlap(productionComparable, frontendComparable),
      signDisagreementCount,
      signDisagreementRate: comparableRows.length > 0
        ? signDisagreementCount / comparableRows.length
        : null,
    },
    interpretation:
      'Production Empirical-Bayes uses the full set of valid production marginal rows selected by the scraper. Windrun frontend geometric lift uses /abilities marginal win rates. Direct ranking comparisons use only pairs present in both marginal snapshots.',
  }
}

function buildPatchCoverage(responses, requestedPatch) {
  const patchSets = {}
  for (const key of PATCH_ENDPOINTS) {
    const response = responses[key]
    const patchList = response?.ok ? endpointPatchList(key, response.payload) : null
    if (patchList !== null) patchSets[key] = [...new Set(patchList)].sort()
  }

  const setValues = Object.values(patchSets)
  const distinctSets = new Set(setValues.map((value) => JSON.stringify(value)))
  const highSkillAllPatches = responses.abilityHighSkill?.ok
    ? responses.abilityHighSkill.payload?.data?.allData?.patches?.overall
    : null
  const highSkillSelectedPatches = responses.abilityHighSkill?.ok
    ? responses.abilityHighSkill.payload?.data?.highSkillData?.patches?.overall
    : null
  const highSkillPatchListsDiffer = (
    Array.isArray(highSkillAllPatches) &&
    Array.isArray(highSkillSelectedPatches) &&
    JSON.stringify([...new Set(highSkillAllPatches)].sort()) !==
      JSON.stringify([...new Set(highSkillSelectedPatches)].sort())
  )
  const availablePatches = responses.staticPatches?.ok && Array.isArray(responses.staticPatches.payload?.data)
    ? responses.staticPatches.payload.data.filter((value) => typeof value === 'string')
    : []

  return {
    availablePatches,
    requestedPatch: requestedPatch ?? null,
    requestedPatchListed: requestedPatch === undefined ? null : availablePatches.includes(requestedPatch),
    endpointPatchLists: patchSets,
    endpointsWithPatchMetadata: Object.keys(patchSets),
    highSkillAllVsSelectedPatchListsDiffer: highSkillPatchListsDiffer,
    inconsistentEndpointPatchSets: distinctSets.size > 1 || highSkillPatchListsDiffer,
  }
}

function buildEndpointReport(responses) {
  const names = [
    'status',
    'staticPatches',
    'staticHeroes',
    'staticAbilities',
    'abilities',
    'abilityHighSkill',
    'heroes',
    'abilityPairs',
    'abilityTriplets',
    'abilityShifts',
  ]
  return Object.fromEntries(names.map((key) => {
    const response = responses[key]
    if (!response) {
      return [key, { state: 'not_requested', required: REQUIRED_ENDPOINTS.includes(key), durationMs: null, rows: null }]
    }
    if (!response.ok) {
      return [key, {
        state: 'failed',
        required: REQUIRED_ENDPOINTS.includes(key),
        durationMs: response.durationMs ?? null,
        rows: null,
        error: response.error ?? 'Request failed',
      }]
    }
    const shapeValid = endpointShapeValid(key, response.payload)
    return [key, {
      state: shapeValid ? 'ok' : 'invalid_shape',
      required: REQUIRED_ENDPOINTS.includes(key),
      durationMs: response.durationMs ?? null,
      rows: endpointRowCount(key, response.payload),
    }]
  }))
}

function buildCatalogCoverage(responses, abilityStats, shiftRows, runtimeAbilityNames) {
  const staticAbilities = responses.staticAbilities?.payload?.data
  const staticHeroes = responses.staticHeroes?.payload?.data
  const staticAbilityIds = new Set(
    Array.isArray(staticAbilities)
      ? staticAbilities.filter((row) => integer(row?.valveId)).map((row) => row.valveId)
      : [],
  )
  const staticHeroIds = new Set(
    isRecord(staticHeroes)
      ? Object.values(staticHeroes).filter((row) => integer(row?.id)).map((row) => row.id)
      : [],
  )
  const statAbilityIds = new Set(
    abilityStats.filter((row) => integer(row?.abilityId) && row.abilityId > 0).map((row) => row.abilityId),
  )
  const statHeroIds = new Set(
    abilityStats.filter((row) => integer(row?.abilityId) && row.abilityId < 0).map((row) => Math.abs(row.abilityId)),
  )
  const shiftIds = new Set(
    shiftRows.filter((row) => integer(row?.abilityId) && row.abilityId > 0).map((row) => row.abilityId),
  )
  const heroShiftIds = new Set(
    shiftRows.filter((row) => integer(row?.abilityId) && row.abilityId < 0).map((row) => Math.abs(row.abilityId)),
  )
  const abilityNameById = new Map(
    Array.isArray(staticAbilities)
      ? staticAbilities.filter((row) => integer(row?.valveId) && typeof row.shortName === 'string')
        .map((row) => [row.valveId, row.shortName])
      : [],
  )
  const staticHeroIdSet = staticHeroIds
  const runtimeAbilities = runtimeAbilityNames.map((name) => {
    const abilityId = [...abilityNameById.entries()].find(([, shortName]) => shortName === name)?.[0] ?? null
    return {
      name,
      presentInStaticAbilityCatalogue: abilityId !== null,
      presentInAggregateAbilityStats: abilityId !== null && statAbilityIds.has(abilityId),
      valveAbilityId: abilityId,
    }
  })

  return {
    staticAbilityCount: staticAbilityIds.size,
    abilityStatsCount: statAbilityIds.size,
    staticAbilitiesWithoutAggregateStats: [...staticAbilityIds].filter((id) => !statAbilityIds.has(id)).length,
    aggregateAbilityStatsWithoutStaticRecord: [...statAbilityIds].filter((id) => !staticAbilityIds.has(id)),
    staticHeroCount: staticHeroIds.size,
    heroStatsCount: statHeroIds.size,
    staticHeroesWithoutAggregateStats: [...staticHeroIdSet].filter((id) => !statHeroIds.has(id)),
    aggregateHeroStatsWithoutStaticRecord: [...statHeroIds].filter((id) => !staticHeroIdSet.has(id)),
    shiftRecordCount: shiftIds.size + heroShiftIds.size,
    abilityShiftRecordCount: shiftIds.size,
    heroShiftRecordCount: heroShiftIds.size,
    abilityStatsWithShift: [...statAbilityIds].filter((id) => shiftIds.has(id)).length,
    heroStatsWithShift: [...statHeroIds].filter((id) => heroShiftIds.has(id)).length,
    runtimeAbilityCoverage: runtimeAbilities,
  }
}

function comparePairMarginalStats(primaryRows, pairRows) {
  if (!Array.isArray(pairRows) || pairRows.length === 0) {
    return {
      source: 'abilities',
      pairEndpointRows: 0,
      fallbackUsed: true,
      matchedIds: 0,
      pairOnlyIds: 0,
      overallOnlyIds: 0,
      winrateMismatchCount: 0,
      meanAbsoluteWinrateDifference: null,
      maxAbsoluteWinrateDifference: null,
    }
  }

  const primary = new Map(
    primaryRows
      .filter((row) => integer(row?.abilityId) && finiteNumber(row?.winrate))
      .map((row) => [row.abilityId, row.winrate]),
  )
  const pair = new Map(
    pairRows
      .filter((row) => integer(row?.abilityId) && finiteNumber(row?.winrate))
      .map((row) => [row.abilityId, row.winrate]),
  )
  const differences = []
  for (const [id, winrate] of pair) {
    const overallWinrate = primary.get(id)
    if (finiteNumber(overallWinrate)) differences.push(Math.abs(winrate - overallWinrate))
  }

  return {
    source: 'ability-pairs',
    pairEndpointRows: pairRows.length,
    fallbackUsed: false,
    matchedIds: differences.length,
    pairOnlyIds: [...pair.keys()].filter((id) => !primary.has(id)).length,
    overallOnlyIds: [...primary.keys()].filter((id) => !pair.has(id)).length,
    winrateMismatchCount: differences.filter((difference) => difference > 0.0001).length,
    meanAbsoluteWinrateDifference: differences.length > 0
      ? differences.reduce((sum, difference) => sum + difference, 0) / differences.length
      : null,
    maxAbsoluteWinrateDifference: differences.length > 0 ? Math.max(...differences) : null,
  }
}

function buildHighSkillCoverage(abilityStats, highSkillRows) {
  const overallIds = new Set(
    abilityStats.filter((row) => integer(row?.abilityId)).map((row) => row.abilityId),
  )
  const highSkillIds = new Set(
    highSkillRows.filter((row) => integer(row?.abilityId)).map((row) => row.abilityId),
  )
  const matchedIds = [...highSkillIds].filter((id) => overallIds.has(id))
  return {
    overallRows: abilityStats.length,
    highSkillRows: highSkillRows.length,
    matchedIds: matchedIds.length,
    highSkillRowsWithoutOverall: [...highSkillIds].filter((id) => !overallIds.has(id)).length,
    overallRowsWithoutHighSkill: [...overallIds].filter((id) => !highSkillIds.has(id)).length,
    coverageRate: overallIds.size > 0 ? matchedIds.length / overallIds.size : null,
  }
}

function buildPatchMetadata(response) {
  const patches = response?.payload?.data
  return Array.isArray(patches) ? patches.filter((value) => typeof value === 'string') : []
}

function sanitizeApiBase(value) {
  try {
    const url = new URL(value)
    return url.origin + url.pathname.replace(/\/$/, '')
  } catch {
    return 'invalid-api-base'
  }
}

function buildWindrunDataAuditReport(options = {}) {
  const responses = options.responses ?? {}
  const endpoints = buildEndpointReport(responses)
  const failedRequired = Object.values(endpoints).some((endpoint) => endpoint.required && endpoint.state !== 'ok')
  const failedOptional = Object.values(endpoints).some((endpoint) => !endpoint.required && endpoint.state !== 'ok')

  const abilityPayload = responses.abilities?.payload?.data
  const abilityRows = Array.isArray(abilityPayload?.abilityStats) ? abilityPayload.abilityStats : []
  const highSkillPayload = responses.abilityHighSkill?.payload?.data
  const highSkillRows = Array.isArray(highSkillPayload?.highSkillData?.abilityStats)
    ? highSkillPayload.highSkillData.abilityStats
    : []
  const pairPayload = responses.abilityPairs?.payload?.data
  const pairRows = Array.isArray(pairPayload?.abilityPairs) ? pairPayload.abilityPairs : []
  const tripletPayload = responses.abilityTriplets?.payload?.data
  const tripletRows = Array.isArray(tripletPayload?.abilityTriplets) ? tripletPayload.abilityTriplets : []
  const shiftPayload = responses.abilityShifts?.payload?.data
  const shiftRows = Array.isArray(shiftPayload?.abilityShifts) ? shiftPayload.abilityShifts : []
  const heroPayload = responses.heroes?.payload?.data

  const pairMarginalStats = Array.isArray(pairPayload?.abilityStats) && pairPayload.abilityStats.length > 0
    ? pairPayload.abilityStats
    : abilityRows
  const winrateById = new Map(
    pairMarginalStats
      .filter((row) => integer(row?.abilityId) && finiteNumber(row?.winrate))
      .map((row) => [row.abilityId, row.winrate]),
  )
  const frontendWinrateById = new Map(
    abilityRows
      .filter((row) => integer(row?.abilityId) && finiteNumber(row?.winrate))
      .map((row) => [row.abilityId, row.winrate]),
  )
  const groups = {
    abilityAbility: pairRows.filter((row) => classifyPair(row) === 'abilityAbility'),
    heroAbility: pairRows.filter((row) => classifyPair(row) === 'heroAbility'),
    other: pairRows.filter((row) => classifyPair(row) === 'other'),
  }

  const patchCoverage = buildPatchCoverage(responses, options.patch)
  const staticPatchList = buildPatchMetadata(responses.staticPatches)
  const statusData = responses.status?.payload?.data
  const runtimeAbilityNames = Array.isArray(options.runtimeAbilityNames)
    ? options.runtimeAbilityNames.filter((name) => typeof name === 'string')
    : []

  const pairMarginalQuality = comparePairMarginalStats(
    abilityRows,
    Array.isArray(pairPayload?.abilityStats) ? pairPayload.abilityStats : [],
  )
  const otherPairValidation = summarizePairQuality(groups.other)
  const warnings = []
  if (pairMarginalQuality.winrateMismatchCount > 0) {
    warnings.push({
      code: 'pair_marginal_stats_mismatch',
      severity: 'warning',
      message: 'Marginal win rates in /ability-pairs differ from /abilities for one or more matching IDs.',
    })
  }
  if (options.patch === undefined) {
    warnings.push({
      code: 'aggregate_patch_scope',
      severity: 'info',
      message: 'No --patch was supplied; endpoint results may aggregate multiple patches.',
    })
  }
  if (patchCoverage.inconsistentEndpointPatchSets) {
    warnings.push({
      code: 'patch_metadata_mismatch',
      severity: 'warning',
      message: 'Patch lists returned by statistical endpoints are not identical.',
    })
  }
  if (options.patch !== undefined && !patchCoverage.requestedPatchListed) {
    warnings.push({
      code: 'requested_patch_not_listed',
      severity: 'warning',
      message: 'The requested patch is not present in the static patch list returned by Windrun.',
    })
  }
  if (highSkillRows.length === 0) {
    warnings.push({
      code: 'high_skill_data_empty',
      severity: 'warning',
      message: 'The high-skill endpoint returned no highSkillData ability rows.',
    })
  }
  if (!responses.status?.ok) {
    warnings.push({
      code: 'status_unavailable',
      severity: 'info',
      message: 'Windrun /status was unavailable; API data freshness could not be checked.',
    })
  } else if (finiteNumber(statusData?.secs_behind) && statusData.secs_behind > 86400) {
    warnings.push({
      code: 'source_data_stale',
      severity: 'warning',
      message: 'Windrun reports data more than 24 hours behind.',
    })
  }
  const statValidation = summarizeAbilityStats(abilityRows)
  const pairValidation = summarizePairQuality(pairRows)
  const tripletValidation = summarizeTripletQuality(tripletRows)
  const shiftValidation = summarizeShiftQuality(shiftRows)
  const highSkillValidation = summarizeAbilityStats(highSkillRows)

  const invalidRecords =
    statValidation.duplicateIds +
    pairValidation.duplicatePairs +
    tripletValidation.duplicateTriplets +
    statValidation.invalidIds +
    statValidation.invalidSampleSizes +
    statValidation.invalidWins +
    statValidation.invalidWinrates +
    statValidation.invalidPickPositions +
    statValidation.invalidPickRates +
    statValidation.winrateMismatches +
    highSkillValidation.invalidIds +
    highSkillValidation.invalidSampleSizes +
    highSkillValidation.invalidWins +
    highSkillValidation.invalidWinrates +
    highSkillValidation.invalidPickPositions +
    highSkillValidation.invalidPickRates +
    highSkillValidation.winrateMismatches +
    pairValidation.invalidIds +
    pairValidation.invalidWinrates +
    pairValidation.invalidSampleSizes +
    pairValidation.invalidWins +
    pairValidation.winrateMismatches +
    otherPairValidation.invalidIds +
    otherPairValidation.invalidWinrates +
    otherPairValidation.invalidSampleSizes +
    otherPairValidation.invalidWins +
    tripletValidation.invalidIds +
    tripletValidation.invalidWinrates +
    tripletValidation.invalidSampleSizes +
    tripletValidation.invalidWins +
    tripletValidation.winrateMismatches +
    shiftValidation.invalidIds +
    shiftValidation.rowsWithInvalidValues

  return {
    schemaVersion: 1,
    auditMode: 'read_only',
    auditedAt: options.auditedAt ?? new Date().toISOString(),
    source: {
      provider: 'Windrun',
      apiVersion: 'v2',
      apiBase: sanitizeApiBase(options.apiBase ?? 'https://api.windrun.io/api/v2'),
      clientTagConfigured: options.clientTagConfigured === true,
      requestedPatch: options.patch ?? null,
      statisticalScope: options.patch ? 'patch' : 'aggregate',
    },
    status: failedRequired ? 'failed' : failedOptional ? 'partial' : 'complete',
    endpoints,
    patchCoverage,
    freshness: {
      status: statusData?.status ?? null,
      secondsBehind: finiteNumber(statusData?.secs_behind) ? statusData.secs_behind : null,
    },
    dataQuality: {
      summary: {
        invalidRecordChecks: invalidRecords,
        warningCount: warnings.filter((item) => item.severity === 'warning').length,
        infoCount: warnings.filter((item) => item.severity === 'info').length,
      },
      abilityStats: statValidation,
      highSkillStats: highSkillValidation,
      highSkillCoverage: buildHighSkillCoverage(abilityRows, highSkillRows),
      pairMarginalStats: pairMarginalQuality,
      heroStats: {
        heroModels: isRecord(heroPayload?.heroStats) ? Object.keys(heroPayload.heroStats).length : 0,
        abilityStatHeroRows: statValidation.negativeHeroRows,
      },
      pairs: {
        abilityAbility: {
          ...summarizePairQuality(groups.abilityAbility),
          formulaComparison: comparePairGroup(groups.abilityAbility, winrateById),
          windrunFrontendComparison: compareWindrunFrontend(
            groups.abilityAbility,
            winrateById,
            frontendWinrateById,
          ),
        },
        heroAbility: {
          ...summarizePairQuality(groups.heroAbility),
          formulaComparison: comparePairGroup(groups.heroAbility, winrateById),
          windrunFrontendComparison: compareWindrunFrontend(
            groups.heroAbility,
            winrateById,
            frontendWinrateById,
          ),
        },
        other: otherPairValidation,
      },
      triplets: summarizeTripletQuality(tripletRows),
      shifts: shiftValidation,
      catalogueCoverage: buildCatalogCoverage(
        responses,
        abilityRows,
        shiftRows,
        runtimeAbilityNames,
      ),
      patchListCount: staticPatchList.length,
    },
    formulaDefinitions: {
      arithmetic: 'pairWinrate - ((componentWinrateA + componentWinrateB) / 2)',
      geometric: 'pairWinrate - sqrt(componentWinrateA * componentWinrateB)',
      productionEmpiricalBayes:
        'arithmeticLift * tauSquared / (tauSquared + p0 * (1 - p0) / numPicks), where tauSquared is estimated by max(0, mean(liftSquared) - mean(binomialSamplingVariance)) per pair group',
      note: 'Formula sensitivity comparisons use one marginal snapshot per pair group. The direct Windrun frontend comparison separately uses /abilities marginal win rates for the frontend geometric lift and the scraper-selected marginal snapshot for production arithmetic Empirical-Bayes. Lifts in summaries are percentage points. The geometric Empirical-Bayes value is diagnostic only; production currently uses arithmetic-baseline Empirical-Bayes.',
    },
    warnings,
  }
}

function formatWindrunDataAuditMarkdown(report) {
  const lines = [
    '# Windrun Data Quality Audit',
    '',
    '- Status: ' + report.status,
    '- Audited at: ' + report.auditedAt,
    '- Scope: ' + report.source.statisticalScope + (report.source.requestedPatch ? ' (' + report.source.requestedPatch + ')' : ''),
    '- API: ' + report.source.apiBase,
    '- Read-only: yes',
    '',
    '## Endpoints',
    '',
    '| Endpoint | State | Rows | Duration (ms) |',
    '|---|---:|---:|---:|',
  ]
  for (const [name, endpoint] of Object.entries(report.endpoints)) {
    lines.push('| ' + name + ' | ' + endpoint.state + ' | ' + (endpoint.rows ?? '—') + ' | ' + (endpoint.durationMs ?? '—') + ' |')
  }
  lines.push(
    '',
    '## Quality summary',
    '',
    '- Invalid record checks: ' + report.dataQuality.summary.invalidRecordChecks,
    '- Warnings: ' + report.dataQuality.summary.warningCount,
    '- Informational notes: ' + report.dataQuality.summary.infoCount,
    '- Windrun data freshness: ' + (report.freshness.secondsBehind === null ? 'unknown' : report.freshness.secondsBehind + ' seconds behind'),
    '',
    '## Patch coverage',
    '',
    '- Available patches: ' + report.patchCoverage.availablePatches.join(', '),
    '- Endpoint patch lists consistent: ' + String(!report.patchCoverage.inconsistentEndpointPatchSets),
    '',
    '## Synergy formula comparison',
    '',
    'Lifts below are measured in percentage points and compare the same unique pair rows.',
    '',
  )
  for (const [name, value] of Object.entries(report.dataQuality.pairs)) {
    if (name === 'other') continue
    const comparison = value.formulaComparison
    lines.push(
      '### ' + name,
      '',
      '- Comparable pairs: ' + comparison.comparablePairs,
      '- Missing marginal statistics: ' + comparison.missingMarginalStats,
      '- Arithmetic mean lift: ' + (comparison.arithmeticLift.mean ?? 'n/a') + ' pp',
      '- Geometric mean lift: ' + (comparison.geometricLift.mean ?? 'n/a') + ' pp',
      '- Production Empirical-Bayes arithmetic lift: ' + (comparison.productionEmpiricalBayesArithmetic.adjustedLift.mean ?? 'n/a') + ' pp',
      '- Arithmetic/geometric Spearman on production marginal snapshot: ' + (comparison.comparison.arithmeticVsGeometricSpearman ?? 'n/a'),
      '- Direct Windrun frontend comparison pairs: ' + value.windrunFrontendComparison.comparablePairs,
      '- Windrun frontend geometric lift: ' + (value.windrunFrontendComparison.windrunFrontendGeometricLift.mean ?? 'n/a') + ' pp',
      '- Production vs frontend Spearman: ' + (value.windrunFrontendComparison.productionVsWindrunFrontend.spearman ?? 'n/a'),
      '- Sign disagreements: ' + comparison.comparison.signDisagreementCount,
      '',
    )
  }
  lines.push('## Warnings', '')
  if (report.warnings.length === 0) lines.push('- None')
  for (const warning of report.warnings) {
    lines.push('- [' + warning.severity + '] ' + warning.code + ': ' + warning.message)
  }
  lines.push(
    '',
    '## Interpretation boundary',
    '',
    'This report describes aggregate source data and formula differences. It does not establish causal synergy, patch-wide gameplay truth, individual player outcomes, or live recommendation quality. No application database, scoring, candidate order, or overlay state is changed.',
    '',
  )
  return lines.join('\n')
}

export {
  buildWindrunDataAuditReport,
  formatWindrunDataAuditMarkdown,
  summarizeAbilityStats,
  summarizePairQuality,
  summarizeTripletQuality,
  comparePairGroup,
  empiricalBayes,
}
