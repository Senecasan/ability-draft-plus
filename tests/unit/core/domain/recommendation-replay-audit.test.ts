import { describe, expect, it } from 'vitest'
import {
  auditRecommendationReplayFiles,
  formatRecommendationReplayAuditMarkdown,
} from '@core/domain/recommendation-replay-audit'
import {
  buildRecommendationShadow,
  type RecommendationShadowInput,
} from '@core/domain/recommendation-shadow'
import { createRecommendationReplaySnapshotDraft } from '@core/domain/recommendation-replay'
import type { RecommendationProfileIndex } from '@core/domain/recommendation-profile-index'
import { RECOMMENDATION_REPLAY_FIXTURES } from './recommendation-replay-fixtures'

function makeSnapshot(
  fixtureId = 'radiant-opening-known-model',
  draftSessionId = '11111111-1111-4111-8111-111111111111',
) {
  const fixture = RECOMMENDATION_REPLAY_FIXTURES.find((item) => item.id === fixtureId)
  if (fixture === undefined) throw new Error('Missing replay fixture: ' + fixtureId)

  const abilityProfiles = new Map(
    fixture.abilityProfiles.map((profile) => [profile.abilityId, profile]),
  )
  const heroProfiles = new Map(
    fixture.heroProfiles.map((profile) => [profile.heroId, profile]),
  )
  const profileIndex: RecommendationProfileIndex = {
    abilityProfiles,
    heroProfiles,
    currentPatch: '7.42a',
    diagnostics: {
      abilityProfileCount: abilityProfiles.size,
      heroProfileCount: heroProfiles.size,
      invalidAbilityProfileCount: 0,
      invalidHeroProfileCount: 0,
      staleAbilityProfileCount: 0,
      staleHeroProfileCount: 0,
      unknownTagCount: 0,
    },
  }
  const input: RecommendationShadowInput = {
    profileIndex,
    myPlayerIndex: fixture.myPlayerIndex,
    myHeroModelId: fixture.myHeroModelId,
    pickedAbilities: fixture.pickedAbilities,
    poolAbilityIds: fixture.poolAbilityIds,
    identifiedHeroModels: fixture.identifiedHeroModels,
    modelAssignments: fixture.modelAssignments,
    candidates: fixture.myPlayerIndex === null ? [] : fixture.candidates,
    rolePositions: fixture.rolePositions,
    legacyTopPickIds: fixture.legacyTopPickIds,
  }
  const baseline = buildRecommendationShadow(input)
  const observedPoolSlotCount = fixture.poolAbilityIds.length
  const unknownPoolSlotCount = fixture.unreadableOcrSlotCount
  const totalPoolSlotCount = observedPoolSlotCount + unknownPoolSlotCount
  const pickedModelCount = fixture.modelAssignments.length
  const draft = createRecommendationReplaySnapshotDraft(input, baseline, {
    draftPhase: 'unknown',
    phaseSource: 'unknown',
    teamSide:
      fixture.myPlayerIndex === null
        ? 'unknown'
        : fixture.myPlayerIndex < 5
          ? 'radiant'
          : 'dire',
    mySpotState: fixture.myPlayerIndex === null ? 'unknown' : 'known',
    pool: {
      completeness:
        totalPoolSlotCount === 0
          ? 'unknown'
          : unknownPoolSlotCount === 0
            ? 'complete'
            : 'partial',
      totalSlotCount: totalPoolSlotCount,
      observedSlotCount: observedPoolSlotCount,
      unknownSlotCount: unknownPoolSlotCount,
      uniqueAbilityCount: fixture.poolAbilityIds.length,
    },
    modelAttribution: {
      status: pickedModelCount === 0 ? 'not_started' : 'complete',
      pickedModelCount,
      attributedModelCount: pickedModelCount,
    },
  })
  if (draft === null) throw new Error('Test fixture should produce a replay snapshot')

  return {
    ...draft,
    capturedAt: '2026-12-20T05:30:00.000Z',
    captureSource: 'accepted-runtime-scan' as const,
    draftSessionId,
  }
}
describe('recommendation replay offline audit', () => {
  it('replays a recorder-marked runtime snapshot and reports deterministic metrics', () => {
    const snapshot = makeSnapshot()
    const report = auditRecommendationReplayFiles([
      { fileName: 'replay-opening.json', value: snapshot },
      { fileName: 'replay-opening-copy.json', value: snapshot },
    ])

    expect(report.status).toBe('replayable')
    expect(report.summary).toMatchObject({
      inputFileCount: 2,
      acceptedCaptureCount: 2,
      invalidFileCount: 0,
      exactReplayCount: 2,
      replayMismatchCount: 0,
      deterministicReplayRate: 1,
      firstPickAgreementCount: 2,
      firstPickEvaluatedCount: 2,
      profileCoverageRate: 1,
    })
    expect(report.patches).toEqual([
      {
        patch: '7.42a',
        snapshotCount: 2,
        draftSessionCount: 1,
        firstPickAgreementCount: 2,
        firstPickEvaluatedCount: 2,
        meanTopKJaccard: 1,
        profileCoverageRate: 1,
        blockedCandidateRate: 0,
        sessionFirstPickAgreementRate: 1,
        sessionMeanTopKJaccard: 1,
        sessionProfileCoverageRate: 1,
        sessionBlockedCandidateRate: 0,
      },
    ])
    expect(report.summary.draftSessionCount).toBe(1)
    expect(report.summary.sessionFirstPickAgreementRate).toBe(1)
    expect(report.segmentations.draftPhase).toEqual([
      expect.objectContaining({
        value: 'unknown',
        snapshotCount: 2,
        draftSessionCount: 1,
        firstPickAgreementRate: 1,
      }),
    ])
  })

  it('captures and audits accepted scans with unknown My Spot without inventing a ranking', () => {
    const snapshot = makeSnapshot(
      'unknown-my-spot-with-missing-ocr',
      '33333333-3333-4333-8333-333333333333',
    )
    expect(snapshot.baselineReport).toMatchObject({
      status: 'disabled',
      disabledReason: 'my_spot_unknown',
      legacyTopPickId: null,
      shadowTopPickId: null,
      topPickAgreement: null,
    })

    const report = auditRecommendationReplayFiles([
      { fileName: 'unknown-my-spot.json', value: snapshot },
    ])

    expect(report.status).toBe('replayable')
    expect(report.summary).toMatchObject({
      acceptedCaptureCount: 1,
      exactReplayCount: 1,
      firstPickEvaluatedCount: 0,
      firstPickAgreementRate: null,
      meanTopKJaccard: null,
      draftSessionCount: 1,
    })
    expect(report.evidenceQuality.unknownMySpotCaptureCount).toBe(1)
    expect(report.segmentations.mySpotState).toEqual([
      expect.objectContaining({
        value: 'unknown',
        snapshotCount: 1,
        draftSessionCount: 1,
        firstPickAgreementRate: null,
        meanTopKJaccard: null,
      }),
    ])
  })

  it('keeps repeated captures within one draft session from increasing the session count', () => {
    const first = makeSnapshot()
    const anotherCaptureSameSession = {
      ...first,
      capturedAt: '2026-12-20T05:31:00.000Z',
      context: {
        ...first.context,
        draftPhase: 'midgame' as const,
        phaseSource: 'gsi_clock' as const,
      },
    }
    const direCapture = makeSnapshot(
      'dire-midgame-enemy-combo',
      '22222222-2222-4222-8222-222222222222',
    )
    const secondSession = {
      ...direCapture,
      context: {
        ...direCapture.context,
        draftPhase: 'late' as const,
        phaseSource: 'gsi_clock' as const,
        modelAttribution: {
          status: 'partial' as const,
          pickedModelCount: 3,
          attributedModelCount: 2,
        },
      },
    }
    const report = auditRecommendationReplayFiles([
      { fileName: 'opening.json', value: first },
      { fileName: 'midgame.json', value: anotherCaptureSameSession },
      { fileName: 'late.json', value: secondSession },
    ])

    expect(report.summary.acceptedCaptureCount).toBe(3)
    expect(report.summary.draftSessionCount).toBe(2)
    expect(report.evidenceQuality.contextCaptureCount).toBe(3)
    expect(report.evidenceQuality.partialPoolCaptureCount).toBe(1)
    expect(report.evidenceQuality.partialModelAttributionCaptureCount).toBe(1)
    expect(report.segmentations.draftPhase).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 'unknown', snapshotCount: 1, draftSessionCount: 1 }),
        expect.objectContaining({ value: 'midgame', snapshotCount: 1, draftSessionCount: 1 }),
        expect.objectContaining({ value: 'late', snapshotCount: 1, draftSessionCount: 1 }),
      ]),
    )
    expect(report.segmentations.teamSide).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 'radiant', draftSessionCount: 1 }),
        expect.objectContaining({ value: 'dire', draftSessionCount: 1 }),
      ]),
    )
    expect(report.segmentations.poolCompleteness).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 'complete', draftSessionCount: 1 }),
        expect.objectContaining({ value: 'partial', draftSessionCount: 1 }),
      ]),
    )
    expect(report.interpretation.join(' ')).toContain(
      'Capture counts are observations, not independent matches',
    )
  })

  it('continues to replay schema-v1 captures without treating them as segmented match evidence', () => {
    const current = makeSnapshot()
    const legacy = {
      schemaVersion: 1 as const,
      capturedAt: current.capturedAt,
      captureSource: current.captureSource,
      profileIndex: current.profileIndex,
      input: current.input,
      baselineReport: current.baselineReport,
    }
    const report = auditRecommendationReplayFiles([
      { fileName: 'legacy-v1.json', value: legacy },
    ])

    expect(report.status).toBe('replayable')
    expect(report.summary.acceptedCaptureCount).toBe(1)
    expect(report.summary.draftSessionCount).toBe(0)
    expect(report.summary.unsegmentedLegacyCaptureCount).toBe(1)
    expect(report.segmentations.draftPhase).toEqual([])
  })

  it('excludes synthetic and unmarked files instead of counting them as match evidence', () => {
    const snapshot = makeSnapshot()
    const synthetic = {
      ...snapshot,
      captureSource: 'synthetic-fixture',
    }
    const report = auditRecommendationReplayFiles([
      { fileName: 'real.json', value: snapshot },
      { fileName: 'synthetic.json', value: synthetic },
      { fileName: 'legacy-unmarked.json', value: { ...snapshot, captureSource: undefined } },
    ])

    expect(report.status).toBe('issues')
    expect(report.summary.acceptedCaptureCount).toBe(1)
    expect(report.summary.invalidFileCount).toBe(2)
    expect(report.issues).toEqual([
      { fileName: 'synthetic.json', code: 'capture_source_unverified' },
      { fileName: 'legacy-unmarked.json', code: 'capture_source_unverified' },
    ])
  })

  it('rejects snapshots with unexpected fields that could carry identifying data', () => {
    const snapshot = makeSnapshot()
    const unsafe = {
      ...snapshot,
      input: {
        ...snapshot.input,
        playerName: 'must-not-be-persisted',
      },
    }
    const report = auditRecommendationReplayFiles([
      { fileName: 'unsafe.json', value: unsafe },
    ])

    expect(report.status).toBe('empty')
    expect(report.summary.acceptedCaptureCount).toBe(0)
    expect(report.issues).toEqual([
      { fileName: 'unsafe.json', code: 'invalid_snapshot_shape' },
    ])
  })

  it('reports baseline divergence by category without changing the saved input', () => {
    const snapshot = makeSnapshot()
    const tampered = {
      ...snapshot,
      baselineReport: {
        ...snapshot.baselineReport,
        shadowTopPickId: 'different_candidate',
      },
    }
    const report = auditRecommendationReplayFiles([
      { fileName: 'diverged.json', value: tampered },
    ])

    expect(report.status).toBe('issues')
    expect(report.summary.replayMismatchCount).toBe(1)
    expect(report.mismatches[0]?.fields).toContain('first_pick')
    expect(report.mismatches[0]?.baselineShadowTopPickId).toBe('different_candidate')
    expect(report.mismatches[0]?.replayShadowTopPickId).toBe('spell_a')
    expect(snapshot.baselineReport.shadowTopPickId).toBe('spell_a')
  })

  it('surfaces unreadable, malformed and unsupported schema files separately', () => {
    const report = auditRecommendationReplayFiles([
      { fileName: 'bad-json.json', readError: 'invalid_json' },
      { fileName: 'read-error.json', readError: 'read_error' },
      { fileName: 'v3.json', value: { schemaVersion: 3 } },
      { fileName: 'bad-shape.json', value: { schemaVersion: 1, captureSource: 'accepted-runtime-scan' } },
    ])

    expect(report.status).toBe('empty')
    expect(report.summary.invalidFileCount).toBe(4)
    expect(report.issues.map((issue) => issue.code)).toEqual([
      'invalid_json',
      'read_error',
      'unsupported_schema_version',
      'invalid_snapshot_shape',
    ])
  })

  it('formats a human-readable report without suggesting a promotion decision', () => {
    const report = auditRecommendationReplayFiles([
      { fileName: 'replay-opening.json', value: makeSnapshot() },
    ])
    const markdown = formatRecommendationReplayAuditMarkdown(report)

    expect(markdown).toContain('# Recommendation Replay Audit')
    expect(markdown).toContain('Accepted runtime captures')
    expect(markdown).toContain('Mean top-8 Jaccard')
    expect(markdown).toContain('## Evidence quality')
    expect(markdown).toContain('## By draft phase')
    expect(markdown).toContain('Unique local draft sessions')
    expect(markdown).toContain('Exact replay measures evaluator reproducibility, not recommendation quality.')
    expect(markdown).toContain('No runtime cut-over or scoring promotion decision is made by this report.')
  })
})
