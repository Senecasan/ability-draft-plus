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

function makeSnapshot() {
  const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
    (item) => item.id === 'radiant-opening-known-model',
  )!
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
    candidates: fixture.candidates,
    rolePositions: fixture.rolePositions,
    legacyTopPickIds: fixture.legacyTopPickIds,
  }
  const baseline = buildRecommendationShadow(input)
  const draft = createRecommendationReplaySnapshotDraft(input, baseline)
  if (draft === null) throw new Error('Test fixture should produce a ready replay snapshot')

  return {
    ...draft,
    capturedAt: '2026-12-20T05:30:00.000Z',
    captureSource: 'accepted-runtime-scan' as const,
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
        firstPickAgreementCount: 2,
        firstPickEvaluatedCount: 2,
        meanTopKJaccard: 1,
      },
    ])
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
      { fileName: 'v2.json', value: { schemaVersion: 2 } },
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
    expect(markdown).toContain('Exact replay measures evaluator reproducibility, not recommendation quality.')
    expect(markdown).toContain('No runtime cut-over or scoring promotion decision is made by this report.')
  })
})
