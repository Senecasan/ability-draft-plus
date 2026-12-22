import { describe, expect, it } from 'vitest'
import {
  buildWindrunDataAuditReport,
  comparePairGroup,
  formatWindrunDataAuditMarkdown,
  summarizeAbilityStats,
} from '../../../scripts/lib/windrun-data-audit.mjs'

const abilityStats = [
  { abilityId: 11, numPicks: 1000, avgPickPosition: 2.5, wins: 600, winrate: 0.6, pickRate: 0.9 },
  { abilityId: 12, numPicks: 800, avgPickPosition: 3.5, wins: 400, winrate: 0.5, pickRate: 0.8 },
  { abilityId: 13, numPicks: 700, avgPickPosition: 4.5, wins: 280, winrate: 0.4, pickRate: 0.7 },
  { abilityId: -7, numPicks: 500, avgPickPosition: 5, wins: 275, winrate: 0.55, pickRate: 0.6 },
]

const abilityPairs = [
  { abilityIdOne: 11, abilityIdTwo: 12, numPicks: 100, wins: 70, winrate: 0.7 },
  { abilityIdOne: 12, abilityIdTwo: 13, numPicks: 50, wins: 25, winrate: 0.5 },
  { abilityIdOne: 11, abilityIdTwo: 13, numPicks: 200, wins: 104, winrate: 0.52 },
  { abilityIdOne: -7, abilityIdTwo: 12, numPicks: 100, wins: 60, winrate: 0.6 },
  { abilityIdOne: -7, abilityIdTwo: 13, numPicks: 50, wins: 24, winrate: 0.48 },
]

function response(data, durationMs = 12) {
  return { ok: true, durationMs, payload: { data } }
}

function createResponses() {
  const patchList = ['7.42a']
  return {
    status: response({ status: 'OK', secs_behind: 60 }),
    staticPatches: response(patchList),
    staticAbilities: response([
      { valveId: 11, shortName: 'antimage_blink' },
      { valveId: 12, shortName: 'axe_berserkers_call' },
      { valveId: 13, shortName: 'bane_brain_sap' },
    ]),
    staticHeroes: response({
      '7': { id: 7, shortName: 'antimage', englishName: 'Anti-Mage' },
    }),
    abilities: response({ patches: { overall: patchList }, abilityStats }),
    abilityHighSkill: response({
      patches: { overall: patchList },
      allData: { patches: { overall: patchList }, abilityStats },
      highSkillData: { patches: { overall: patchList }, abilityStats: abilityStats.slice(0, 3) },
    }),
    heroes: response({
      patches: { overall: patchList },
      heroStats: { '7': { all: { wins: 50, numPicks: 100, winrate: 0.5 } } },
    }),
    abilityPairs: response({
      patches: { overall: patchList },
      abilityPairs,
      abilityStats: [],
    }),
    abilityTriplets: response({
      patches: { overall: patchList },
      abilityTriplets: [
        { abilityIdOne: 11, abilityIdTwo: 12, abilityIdThree: 13, numPicks: 40, wins: 22, winrate: 0.55 },
      ],
    }),
    abilityShifts: response({
      patches: { overall: patchList },
      abilityShifts: [
        {
          abilityId: 11,
          killsShift: 0.1,
          deathsShift: -0.1,
          killAssistShift: 0.2,
          gpmShift: 0.3,
          xpmShift: 0.2,
          dmgShift: 0.1,
          healingShift: 0,
        },
        {
          abilityId: -7,
          killsShift: 0,
          deathsShift: 0,
          killAssistShift: 0,
          gpmShift: 0,
          xpmShift: 0,
          dmgShift: 0,
          healingShift: 0,
        },
      ],
    }),
  }
}

function createReport(overrides = {}) {
  return buildWindrunDataAuditReport({
    responses: createResponses(),
    patch: '7.42a',
    apiBase: 'https://api.windrun.io/api/v2?token=must-not-be-emitted',
    auditedAt: '2026-12-22T00:00:00.000Z',
    runtimeAbilityNames: ['bex_cosmic_horrors', 'axe_berserkers_call'],
    ...overrides,
  })
}

describe('Windrun aggregate data audit', () => {
  it('builds a complete patch-scoped report and checks endpoint and catalogue coverage', () => {
    const report = createReport()

    expect(report.status).toBe('complete')
    expect(report.auditMode).toBe('read_only')
    expect(report.source.requestedPatch).toBe('7.42a')
    expect(report.source.apiBase).toBe('https://api.windrun.io/api/v2')
    expect(report.patchCoverage.requestedPatchListed).toBe(true)
    expect(report.patchCoverage.inconsistentEndpointPatchSets).toBe(false)
    expect(report.patchCoverage.endpointsWithPatchMetadata).toContain('abilityHighSkill')
    expect(report.patchCoverage.highSkillAllVsSelectedPatchListsDiffer).toBe(false)
    expect(report.endpoints.abilityPairs).toMatchObject({ state: 'ok', rows: 5 })
    expect(report.freshness).toEqual({ status: 'OK', secondsBehind: 60 })
    expect(report.dataQuality.highSkillCoverage).toMatchObject({
      overallRows: 4,
      highSkillRows: 3,
      matchedIds: 3,
      coverageRate: 0.75,
    })
    expect(report.dataQuality.catalogueCoverage).toMatchObject({
      shiftRecordCount: 2,
      abilityShiftRecordCount: 1,
      heroShiftRecordCount: 1,
      abilityStatsWithShift: 1,
      heroStatsWithShift: 1,
    })
    expect(report.dataQuality.catalogueCoverage.runtimeAbilityCoverage).toEqual([
      {
        name: 'bex_cosmic_horrors',
        presentInStaticAbilityCatalogue: false,
        presentInAggregateAbilityStats: false,
        valveAbilityId: null,
      },
      {
        name: 'axe_berserkers_call',
        presentInStaticAbilityCatalogue: true,
        presentInAggregateAbilityStats: true,
        valveAbilityId: 12,
      },
    ])
    expect(JSON.stringify(report)).not.toContain('must-not-be-emitted')
  })

  it('compares arithmetic, geometric, and production Empirical-Bayes pair lifts', () => {
    const report = createReport()
    const comparison = report.dataQuality.pairs.abilityAbility.formulaComparison

    expect(comparison.comparablePairs).toBe(3)
    expect(comparison.arithmeticLift.mean).toBeCloseTo(7.3333333333, 5)
    expect(comparison.geometricLift.mean).toBeGreaterThan(comparison.arithmeticLift.mean)
    expect(comparison.productionEmpiricalBayesArithmetic.adjustedLift.mean).toBeDefined()
    expect(comparison.comparison.arithmeticVsGeometricSpearman).toBe(1)
    expect(report.formulaDefinitions.productionEmpiricalBayes).toContain('tauSquared')
  })

  it('keeps hero-model and ability-ability combinations in separate groups', () => {
    const report = createReport()

    expect(report.dataQuality.pairs.abilityAbility.rows).toBe(3)
    expect(report.dataQuality.pairs.heroAbility.rows).toBe(2)
    expect(report.dataQuality.pairs.other.rows).toBe(0)
    expect(report.dataQuality.pairs.heroAbility.formulaComparison.comparablePairs).toBe(2)
  })

  it('counts malformed and contradictory source rows without crashing', () => {
    const invalidStats = [
      { abilityId: 11, numPicks: 100, avgPickPosition: 2, wins: 120, winrate: 1.2, pickRate: 1.4 },
      { abilityId: 11, numPicks: -1, avgPickPosition: 0, wins: 1, winrate: 0.5, pickRate: 0.5 },
      null,
    ]
    const validation = summarizeAbilityStats(invalidStats)

    expect(validation.duplicateIds).toBe(1)
    expect(validation.invalidIds).toBe(1)
    expect(validation.invalidSampleSizes).toBe(2)
    expect(validation.invalidWins).toBe(3)
    expect(validation.invalidWinrates).toBe(2)
    expect(validation.invalidPickPositions).toBe(2)
    expect(validation.invalidPickRates).toBe(1)
  })

  it('marks required endpoint failures and optional endpoint failures separately', () => {
    const responses = createResponses()
    responses.abilityPairs = { ok: false, error: 'HTTP 503', durationMs: 30 }
    const failed = createReport({ responses })
    expect(failed.status).toBe('failed')
    expect(failed.endpoints.abilityPairs.state).toBe('failed')

    const optionalResponses = createResponses()
    optionalResponses.status = { ok: false, error: 'HTTP 404', durationMs: 30 }
    const partial = createReport({ responses: optionalResponses })
    expect(partial.status).toBe('partial')
    expect(partial.warnings.some((warning) => warning.code === 'status_unavailable')).toBe(true)
  })

  it('flags mismatched patch sets and stale source status', () => {
    const responses = createResponses()
    responses.abilityPairs = response({
      patches: { overall: ['7.41d'] },
      abilityPairs,
      abilityStats: [],
    })
    responses.status = response({ status: 'CRITICAL', secs_behind: 100000 })
    const report = createReport({ responses })

    expect(report.patchCoverage.inconsistentEndpointPatchSets).toBe(true)
    expect(report.warnings.map((warning) => warning.code)).toContain('patch_metadata_mismatch')
    expect(report.warnings.map((warning) => warning.code)).toContain('source_data_stale')
  })

  it('detects disagreement between the pair endpoint marginals and the overall ability snapshot', () => {
    const responses = createResponses()
    responses.abilityPairs = response({
      patches: { overall: ['7.42a'] },
      abilityPairs,
      abilityStats: [
        { abilityId: 11, numPicks: 900, avgPickPosition: 2, wins: 558, winrate: 0.62, pickRate: 0.9 },
        { abilityId: 999, numPicks: 100, avgPickPosition: 2, wins: 50, winrate: 0.5, pickRate: 0.5 },
      ],
    })
    const report = createReport({ responses })

    expect(report.dataQuality.pairMarginalStats).toMatchObject({
      source: 'ability-pairs',
      fallbackUsed: false,
      matchedIds: 1,
      pairOnlyIds: 1,
      winrateMismatchCount: 1,
    })
    expect(report.warnings.map((warning) => warning.code)).toContain('pair_marginal_stats_mismatch')
  })


  it('uses the /abilities snapshot for the direct Windrun frontend comparison', () => {
    const responses = createResponses()
    responses.abilityPairs = response({
      patches: { overall: ['7.42a'] },
      abilityPairs,
      abilityStats: [
        { abilityId: 11, numPicks: 900, avgPickPosition: 2, wins: 558, winrate: 0.62, pickRate: 0.9 },
        { abilityId: 12, numPicks: 700, avgPickPosition: 3, wins: 336, winrate: 0.48, pickRate: 0.8 },
        { abilityId: 13, numPicks: 650, avgPickPosition: 4, wins: 273, winrate: 0.42, pickRate: 0.7 },
      ],
    })
    const report = createReport({ responses })
    const comparison = report.dataQuality.pairs.abilityAbility.windrunFrontendComparison

    expect(comparison.comparablePairs).toBe(3)
    expect(comparison.missingFrontendMarginalStats).toBe(0)
    expect(comparison.windrunFrontendGeometricLift.mean).toBeCloseTo(7.8388632813, 5)
    expect(comparison.productionVsWindrunFrontend.spearman).toBeDefined()
    expect(report.dataQuality.pairMarginalStats.winrateMismatchCount).toBeGreaterThan(0)
  })


  it('checks both patch lists nested inside the high-skill endpoint', () => {
    const responses = createResponses()
    responses.abilityHighSkill = response({
      allData: { patches: { overall: ['7.41d'] }, abilityStats },
      highSkillData: { patches: { overall: ['7.42a'] }, abilityStats },
    })
    const report = createReport({ responses })

    expect(report.patchCoverage.highSkillAllVsSelectedPatchListsDiffer).toBe(true)
    expect(report.patchCoverage.inconsistentEndpointPatchSets).toBe(true)
    expect(report.warnings.map((warning) => warning.code)).toContain('patch_metadata_mismatch')
  })

  it('reports an empty high-skill slice without inventing coverage', () => {
    const responses = createResponses()
    responses.abilityHighSkill = response({
      patches: { overall: ['7.42a'] },
      allData: { patches: { overall: ['7.42a'] }, abilityStats },
      highSkillData: { patches: { overall: ['7.42a'] }, abilityStats: [] },
    })
    const report = createReport({ responses })

    expect(report.dataQuality.highSkillCoverage.coverageRate).toBe(0)
    expect(report.warnings.map((warning) => warning.code)).toContain('high_skill_data_empty')
  })

  it('renders a human-readable report and keeps its interpretation boundary explicit', () => {
    const markdown = formatWindrunDataAuditMarkdown(createReport())

    expect(markdown).toContain('# Windrun Data Quality Audit')
    expect(markdown).toContain('Production Empirical-Bayes arithmetic lift')
    expect(markdown).toContain('does not establish causal synergy')
    expect(markdown).toContain('No application database')
  })

  it('returns no formula rows when marginal statistics are missing', () => {
    const summary = comparePairGroup(
      [{ abilityIdOne: 100, abilityIdTwo: 101, numPicks: 100, winrate: 0.6 }],
      new Map(),
    )

    expect(summary.comparablePairs).toBe(0)
    expect(summary.missingMarginalStats).toBe(1)
    expect(summary.arithmeticLift.count).toBe(0)
  })
})
