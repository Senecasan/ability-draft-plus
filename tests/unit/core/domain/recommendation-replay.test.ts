import { describe, expect, it } from 'vitest'
import {
  buildRecommendationShadow,
  type RecommendationShadowReport,
} from '@core/domain/recommendation-shadow'
import type { RecommendationProfileIndex } from '@core/domain/recommendation-profile-index'
import {
  createRecommendationReplaySnapshotDraft,
  replayRecommendationSnapshot,
  resolveRecommendationDraftPhase,
  type RecommendationReplaySnapshotDraft,
} from '@core/domain/recommendation-replay'
import { RECOMMENDATION_REPLAY_FIXTURES } from './recommendation-replay-fixtures'

function replayInput(
  fixture: (typeof RECOMMENDATION_REPLAY_FIXTURES)[number],
) {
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

  return {
    profileIndex,
    myPlayerIndex: fixture.myPlayerIndex,
    myHeroModelId: fixture.myHeroModelId,
    myOwnedUpgrades: fixture.myOwnedUpgrades,
    pickedAbilities: fixture.pickedAbilities,
    poolAbilityIds: fixture.poolAbilityIds,
    identifiedHeroModels: fixture.identifiedHeroModels,
    modelAssignments: fixture.modelAssignments,
    candidates: fixture.candidates,
    rolePositions: fixture.rolePositions,
    legacyTopPickIds: fixture.legacyTopPickIds,
  }
}

function replay(
  fixture: (typeof RECOMMENDATION_REPLAY_FIXTURES)[number],
): RecommendationShadowReport {
  return buildRecommendationShadow(replayInput(fixture))
}

describe('recommendation replay contract fixtures', () => {
  it.each([
    [-59, 'opening'],
    [-1, 'opening'],
    [0, 'opening'],
    [69, 'opening'],
    [70, 'midgame'],
    [74, 'midgame'],
    [75, 'midgame'],
    [220, 'late'],
    [225, 'late'],
  ] as const)('maps authoritative hero-selection clock %i to %s', (clockTime, phase) => {
    expect(
      resolveRecommendationDraftPhase({
        gamePhase: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
        clockTime,
      }),
    ).toBe(phase)
  })

  it('keeps phase unknown when the GSI phase or clock is unavailable', () => {
    expect(
      resolveRecommendationDraftPhase({
        gamePhase: 'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS',
        clockTime: 90,
      }),
    ).toBe('unknown')
    expect(
      resolveRecommendationDraftPhase({
        gamePhase: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
        clockTime: null,
      }),
    ).toBe('unknown')
  })

  it('round-trips an opt-in replay snapshot without retaining raw or identifying scan data', () => {
    const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'dire-midgame-enemy-combo',
    )!
    const input = replayInput(fixture)
    const baseline = buildRecommendationShadow(input)
    const knownPoolCount = fixture.poolAbilityIds.length
    const unknownPoolCount = fixture.unreadableOcrSlotCount
    const snapshot = createRecommendationReplaySnapshotDraft(input, baseline, {
      draftPhase: 'unknown',
      phaseSource: 'unknown',
      teamSide: fixture.myPlayerIndex === null
        ? 'unknown'
        : fixture.myPlayerIndex < 5
          ? 'radiant'
          : 'dire',
      mySpotState: fixture.myPlayerIndex === null ? 'unknown' : 'known',
      pool: {
        completeness:
          unknownPoolCount === 0 && knownPoolCount === 0
            ? 'unknown'
            : unknownPoolCount === 0
              ? 'complete'
              : 'partial',
        totalSlotCount: knownPoolCount + unknownPoolCount,
        observedSlotCount: knownPoolCount,
        unknownSlotCount: unknownPoolCount,
        uniqueAbilityCount: knownPoolCount,
      },
      modelAttribution: {
        status: 'complete',
        pickedModelCount: 2,
        attributedModelCount: 2,
      },
    })

    expect(snapshot).not.toBeNull()
    expect(snapshot?.schemaVersion).toBe(2)
    expect(snapshot?.context).toMatchObject({
      draftPhase: 'unknown',
      phaseSource: 'unknown',
      teamSide: 'dire',
      mySpotState: 'known',
      pool: { completeness: 'partial', totalSlotCount: 5 },
      modelAttribution: { status: 'complete', pickedModelCount: 2, attributedModelCount: 2 },
    })
    expect(snapshot?.input.identifiedHeroModels[0]).toHaveProperty('heroName')
    expect(Object.keys(snapshot?.input.identifiedHeroModels[0] ?? {}).sort()).toEqual([
      'dbHeroId',
      'heroName',
      'heroOrder',
    ])
    const serialized = JSON.stringify(snapshot)
    expect(serialized).not.toMatch(/steam.?id|account.?id|player.?name|match.?id|screenshot|imageBase64/i)

    const restored = JSON.parse(serialized) as RecommendationReplaySnapshotDraft
    expect(replayRecommendationSnapshot(restored)).toEqual(baseline)
  })

  it.each(RECOMMENDATION_REPLAY_FIXTURES)(
    '$id — $description',
    (fixture) => {
      const report = replay(fixture)

      expect(report.status).toBe(fixture.expected.status)
      expect(report.disabledReason ?? null).toBe(fixture.expected.disabledReason ?? null)
      expect(report.shadowTopPickId).toBe(fixture.expected.shadowTopPickId)
      expect(report.topPickAgreement).toBe(fixture.expected.topPickAgreement)
      if (fixture.expected.topKJaccard === null) {
        expect(report.topKOverlap.jaccard).toBeNull()
      } else {
        expect(report.topKOverlap.jaccard).toBeCloseTo(fixture.expected.topKJaccard, 6)
      }
      if (report.status === 'ready') {
        expect(report.legacyTopPickId).toBe(fixture.legacyTopPickIds[0] ?? null)
        expect(fixture.candidates.map((candidate) => candidate.abilityId)).toEqual(
          fixture.poolAbilityIds,
        )
        expect(
          fixture.pickedAbilities.every((pick) => !fixture.poolAbilityIds.includes(pick.abilityId)),
        ).toBe(true)
        expect(report.coverage.poolAbilityCount).toBe(new Set(fixture.poolAbilityIds).size)
        expect(report.coverage.candidateCount).toBe(fixture.candidates.length)
        expect(report.shadowTopPickIds.every((id) => fixture.poolAbilityIds.includes(id))).toBe(
          true,
        )
        expect(
          report.blockedCandidates.every((item) => fixture.poolAbilityIds.includes(item.abilityId)),
        ).toBe(true)
      } else {
        expect(report.legacyTopPickId).toBeNull()
        expect(report.coverage.candidateCount).toBe(0)
        expect(report.shadowTopPickIds).toEqual([])
      }

      if (fixture.unreadableOcrSlotCount > 0) {
        // OCR misses remain anonymous slots; no synthetic ability identity is introduced.
        expect(
          fixture.pickedAbilities.every((pick) => !pick.abilityId.startsWith('ocr_unknown_')),
        ).toBe(true)
      }
    },
  )

  it('keeps enemy evidence, deny-reason provenance and the ten-seat side split explicit', () => {
    const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'dire-midgame-enemy-combo',
    )!
    const report = replay(fixture)
    const counter = report.shadowTopCandidates.find((item) => item.abilityId === 'counter_pick')

    expect(report.diagnostics).toMatchObject({
      ownPicksWithoutProfile: 0,
      enemyPicksWithoutProfile: 1,
    })
    expect(counter?.reasons).toContain('deny_combo:enemy_unprofiled')
    expect(counter?.evidence.enemyComboPartners).toEqual(['enemy_unprofiled'])
    expect(report.legacyTopPickRank).toBeGreaterThan(1)
  })

  it('keeps unreviewed role restrictions neutral while reporting the missing team need supply', () => {
    const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'late-depleted-pool-unreviewed-profile',
    )!
    const report = replay(fixture)
    const lastPick = report.shadowTopCandidates[0]

    expect(report.coverage).toMatchObject({
      poolAbilityCount: 1,
      candidateCount: 1,
      candidatesWithProfiles: 1,
      eligibleCandidateCount: 1,
    })
    expect(lastPick).toBeDefined()
    expect(lastPick.profileConfidence).toBe(0)
    expect(lastPick.warnings).toContain('profile_unreviewed')
    expect(lastPick.reasons).not.toContain('fits_curated_role')
    expect(report.teamNeeds.find((need) => need.key === 'hard_cc')?.state).toBe(
      'no_pool_supply',
    )
  })

  it('does not enforce model-inert restrictions when the model-seat assignment is ambiguous', () => {
    const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'ambiguous-model-seat-assignment',
    )!
    const report = replay(fixture)

    expect(report.shadowTopPickId).toBe('ranged_only_candidate')
    expect(report.blockedCandidates).toEqual([])
    expect(report.shadowTopCandidates[0]?.warnings).toContain(
      'model_restriction_not_patch_verified',
    )
  })

  it('blocks an unprofiled candidate without inventing functional semantics', () => {
    const fixture = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'missing-candidate-profile',
    )!
    const report = replay(fixture)

    expect(report.coverage).toMatchObject({
      candidatesWithProfiles: 0,
      candidatesMissingProfiles: 1,
      eligibleCandidateCount: 0,
    })
    expect(report.blockedCandidates[0]).toMatchObject({
      abilityId: 'unprofiled_candidate',
      blockedReasons: ['missing_profile'],
    })
  })

  it('activates an upgrade-derived requirement only with positively observed local GSI ownership', () => {
    const withoutShard = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'upgrade-gate-without-confirmed-shard',
    )!
    const withShard = RECOMMENDATION_REPLAY_FIXTURES.find(
      (item) => item.id === 'upgrade-gate-with-confirmed-shard',
    )!
    const withoutReport = replay(withoutShard)
    const withReport = replay(withShard)

    expect(withoutReport.blockedCandidates[0]?.blockedReasons).toContain(
      'unmet_requirement:tag:reposition_ally',
    )
    expect(withShard.myOwnedUpgrades).toEqual(['shard'])
    expect(withReport.shadowTopPickId).toBe('upgrade_candidate')
    expect(withReport.blockedCandidateCount).toBe(0)
  })

  it('reports a measured corpus baseline without treating synthetic fixtures as live parity', () => {
    const reports = RECOMMENDATION_REPLAY_FIXTURES.map((fixture) => ({
      fixture,
      report: replay(fixture),
    }))
    const ready = reports.filter(
      (
        entry,
      ): entry is typeof entry & {
        report: RecommendationShadowReport & { status: 'ready' }
      } => entry.report.status === 'ready',
    )
    const meanTopKJaccard =
      ready.reduce((sum, entry) => sum + (entry.report.topKOverlap.jaccard ?? 0), 0) /
      ready.length
    const metrics = {
      readyFixtureCount: ready.length,
      disabledFixtureCount: reports.length - ready.length,
      firstPickAgreementCount: ready.filter(
        (entry) => entry.report.topPickAgreement === true,
      ).length,
      meanTopKJaccard,
      poolCandidateCount: ready.reduce(
        (sum, entry) => sum + entry.report.coverage.candidateCount,
        0,
      ),
      candidatesWithProfiles: ready.reduce(
        (sum, entry) => sum + entry.report.coverage.candidatesWithProfiles,
        0,
      ),
      eligibleCandidateCount: ready.reduce(
        (sum, entry) => sum + entry.report.coverage.eligibleCandidateCount,
        0,
      ),
      blockedCandidateCount: ready.reduce(
        (sum, entry) => sum + entry.report.blockedCandidateCount,
        0,
      ),
    }

    expect(metrics).toEqual({
      readyFixtureCount: 7,
      disabledFixtureCount: 1,
      firstPickAgreementCount: 4,
      meanTopKJaccard: 5 / 7,
      poolCandidateCount: 13,
      candidatesWithProfiles: 12,
      eligibleCandidateCount: 11,
      blockedCandidateCount: 2,
    })
  })
})
