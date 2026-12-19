import { describe, expect, it } from 'vitest'
import type { AbilityDetail } from '@shared/types'
import type {
  HeroAbilitySynergyRow,
  SynergyPartner,
} from '@core/database/repositories/synergy-repository'
import type {
  RecommendationAbilityProfile,
  RecommendationHeroProfile,
} from '@core/domain/recommendation-engine'
import type { IdentifiedHeroModel } from '@core/domain/types'
import {
  buildRecommendationCandidateSignals,
  buildRecommendationShadow,
} from '@core/domain/recommendation-shadow'
import type { RecommendationProfileIndex } from '@core/domain/recommendation-profile-index'

function abilityProfile(
  abilityId: string,
  tags: RecommendationAbilityProfile['profile']['tags'],
  options: Partial<RecommendationAbilityProfile> = {},
): RecommendationAbilityProfile {
  return {
    abilityId,
    abilityDraftAvailability: 'unknown',
    review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
    profile: { tags },
    ...options,
  }
}

function modelProfile(
  heroId: string,
  attackType: 'Melee' | 'Ranged',
): RecommendationHeroProfile {
  return {
    heroId,
    review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
    model: { attackType },
  }
}

function profileIndex(
  abilityProfiles: RecommendationAbilityProfile[],
  heroProfiles: RecommendationHeroProfile[] = [],
): RecommendationProfileIndex {
  return {
    abilityProfiles: new Map(abilityProfiles.map((profile) => [profile.abilityId, profile])),
    heroProfiles: new Map(heroProfiles.map((profile) => [profile.heroId, profile])),
    currentPatch: '7.42a',
    diagnostics: {
      abilityProfileCount: abilityProfiles.length,
      heroProfileCount: heroProfiles.length,
      invalidAbilityProfileCount: 0,
      invalidHeroProfileCount: 0,
      staleAbilityProfileCount: 0,
      staleHeroProfileCount: 0,
      unknownTagCount: 0,
    },
  }
}

function identifiedModel(heroOrder: number, heroName: string): IdentifiedHeroModel {
  return {
    heroOrder,
    heroName,
    heroDisplayName: heroName,
    dbHeroId: heroOrder + 100,
    winrate: null,
    highSkillWinrate: null,
    pickRate: null,
    hsPickRate: null,
    identificationConfidence: 0.99,
  }
}

function abilityDetail(overrides: Partial<AbilityDetail> = {}): AbilityDetail {
  return {
    abilityId: 1,
    name: 'candidate',
    displayName: 'Candidate',
    heroId: 2,
    winrate: 0.6,
    highSkillWinrate: 0.61,
    pickRate: 5,
    hsPickRate: 4,
    isUltimate: false,
    abilityOrder: 1,
    ...overrides,
  }
}

describe('recommendation shadow adapter', () => {
  it('uses the canonical Windrun score and sample-weighted empirical synergy lifts', () => {
    const pairRows = new Map<string, readonly SynergyPartner[]>([
      [
        'own_one',
        [{
          partnerInternalName: 'candidate',
          partnerDisplayName: 'Candidate',
          synergyWinrate: 0.68,
          synergyIncrease: 0.1,
          numPicks: 10,
        }],
      ],
      [
        'own_two',
        [{
          partnerInternalName: 'candidate',
          partnerDisplayName: 'Candidate',
          synergyWinrate: 0.42,
          synergyIncrease: -0.1,
          numPicks: 30,
        }],
      ],
    ])
    const modelRows: HeroAbilitySynergyRow[] = [{
      heroInternalName: 'melee_chassis',
      heroDisplayName: 'Melee Chassis',
      abilityInternalName: 'candidate',
      abilityDisplayName: 'Candidate',
      synergyWinrate: 0.7,
      synergyIncrease: 0.2,
      numPicks: 100,
    }]
    const result = buildRecommendationCandidateSignals({
      poolAbilityIds: ['candidate'],
      abilityDetails: new Map([['candidate', abilityDetail()]]),
      ownPickedAbilityIds: ['own_one', 'own_two'],
      abilitySynergiesByPickedAbility: pairRows,
      heroModelId: 'melee_chassis',
      heroAbilitySynergies: modelRows,
    })

    expect(result).toHaveLength(1)
    expect(result[0].statisticalScore).toBeCloseTo(0.4 * 0.6 + 0.6 * (45 / 49), 10)
    expect(result[0].statisticalSynergy).toMatchObject({
      score: 0.45,
      partnerAbilityIds: ['own_one', 'own_two'],
      sampleCount: 40,
    })
    expect(result[0].modelSynergy).toMatchObject({ score: 0.7, sampleCount: 100 })
  })

  it('omits unsupported synergy signals rather than substituting raw pair win rate', () => {
    const pairs = new Map<string, readonly SynergyPartner[]>([
      ['own', [{
        partnerInternalName: 'candidate',
        partnerDisplayName: 'Candidate',
        synergyWinrate: 0.9,
        synergyIncrease: null,
        numPicks: 200,
      }]],
    ])
    const result = buildRecommendationCandidateSignals({
      poolAbilityIds: ['candidate'],
      abilityDetails: new Map(),
      ownPickedAbilityIds: ['own'],
      abilitySynergiesByPickedAbility: pairs,
    })

    expect(result[0].statisticalScore).toBeNull()
    expect(result[0].statisticalSynergy).toBeUndefined()
  })

  it('compares shadow recommendations with the legacy order using the actual 10-seat team split', () => {
    const index = profileIndex([
      abilityProfile('ally_hard_cc', ['hard_cc']),
      abilityProfile('enemy_dispel', ['dispel_self']),
      abilityProfile('candidate_a', ['hard_cc']),
      abilityProfile('candidate_b', ['mobility']),
    ])
    const report = buildRecommendationShadow({
      profileIndex: index,
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [
        { abilityId: 'ally_hard_cc', playerIndex: 1 },
        { abilityId: 'enemy_dispel', playerIndex: 7 },
      ],
      poolAbilityIds: ['candidate_a', 'candidate_b'],
      identifiedHeroModels: [],
      candidates: [
        { abilityId: 'candidate_a', statisticalScore: 0.6 },
        { abilityId: 'candidate_b', statisticalScore: 0.56 },
      ],
      rolePositions: [4],
      legacyTopPickIds: ['candidate_b', 'candidate_a'],
    })

    expect(report.status).toBe('ready')
    expect(report.coverage).toMatchObject({
      poolAbilityCount: 2,
      candidateCount: 2,
      candidatesWithProfiles: 2,
      candidatesMissingProfiles: 0,
    })
    expect(report.teamNeeds.find((need) => need.key === 'hard_cc')?.state).toBe('covered')
    expect(report.shadowTopPickIds).toContain(report.shadowTopPickId)
    expect(report.shadowTopCandidates[0]).toMatchObject({
      abilityId: report.shadowTopPickId,
      rank: 1,
      factors: { statistics: expect.any(Number) },
      reasons: expect.any(Array),
    })
    expect(report.legacyTopPickId).toBe('candidate_b')
    expect(report.legacyTopPickRank).not.toBeNull()
    expect(report.topKOverlap.intersectionCount).toBeGreaterThan(0)
    expect(report.topKOverlap.jaccard).not.toBeNull()
    expect(report.diagnostics.enemyPicksWithoutProfile).toBe(0)
  })

  it('uses only positive model-seat attribution before enforcing reviewed model restrictions', () => {
    const index = profileIndex(
      [abilityProfile('pool_spell', ['ranged_only'])],
      [modelProfile('melee_chassis', 'Melee')],
    )
    const report = buildRecommendationShadow({
      profileIndex: index,
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: ['pool_spell'],
      identifiedHeroModels: [identifiedModel(2, 'melee_chassis')],
      modelAssignments: [{ poolHeroOrder: 2, playerIndex: 0 }],
      candidates: [{ abilityId: 'pool_spell', statisticalScore: 0.95 }],
      rolePositions: [],
      legacyTopPickIds: ['pool_spell'],
    })

    expect(report.status).toBe('ready')
    expect(report.shadowTopPickId).toBeNull()
    expect(report.topPickAgreement).toBe(false)
    expect(report.legacyTopPickRank).toBeNull()
  })

  it('does not infer model ownership when the scan has no positive assignment', () => {
    const index = profileIndex(
      [abilityProfile('pool_spell', ['ranged_only'])],
      [modelProfile('melee_chassis', 'Melee')],
    )
    const report = buildRecommendationShadow({
      profileIndex: index,
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: ['pool_spell'],
      identifiedHeroModels: [identifiedModel(2, 'melee_chassis')],
      candidates: [{ abilityId: 'pool_spell', statisticalScore: 0.95 }],
      rolePositions: [],
      legacyTopPickIds: [],
    })

    expect(report.shadowTopPickId).toBe('pool_spell')
  })

  it('activates upgrade-derived same-team requirements only from the local GSI snapshot', () => {
    const index = profileIndex([
      abilityProfile('picked_shard_ability', ['reposition_ally'], {
        profile: {
          tags: ['reposition_ally'],
          viaUpgrade: { reposition_ally: 'shard' },
        },
      }),
      abilityProfile('candidate', ['nuke'], {
        profile: { tags: ['nuke'], requires: ['tag:reposition_ally'] },
      }),
    ])
    const args = {
      profileIndex: index,
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [{ abilityId: 'picked_shard_ability', playerIndex: 0 }],
      poolAbilityIds: ['candidate'],
      identifiedHeroModels: [],
      candidates: [{ abilityId: 'candidate', statisticalScore: 0.8 }],
      rolePositions: [],
      legacyTopPickIds: [],
    }
    const withoutGsi = buildRecommendationShadow(args)
    const withShard = buildRecommendationShadow({
      ...args,
      myOwnedUpgrades: ['shard'],
    })

    expect(withoutGsi.shadowTopPickId).toBeNull()
    expect(withoutGsi.blockedCandidates[0]?.blockedReasons).toContain(
      'unmet_requirement:tag:reposition_ally',
    )
    expect(withShard.shadowTopPickId).toBe('candidate')
    expect(withShard.blockedCandidateCount).toBe(0)
  })

  it('disables shadow scoring when profiles or the local player seat are unavailable', () => {
    const noProfiles = buildRecommendationShadow({
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: ['candidate'],
      identifiedHeroModels: [],
      candidates: [],
      rolePositions: [],
      legacyTopPickIds: [],
    })
    const noSpot = buildRecommendationShadow({
      profileIndex: profileIndex([]),
      myPlayerIndex: null,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: ['candidate'],
      identifiedHeroModels: [],
      candidates: [],
      rolePositions: [],
      legacyTopPickIds: [],
    })

    expect(noProfiles).toMatchObject({
      status: 'disabled',
      disabledReason: 'profile_index_unavailable',
    })
    expect(noSpot).toMatchObject({
      status: 'disabled',
      disabledReason: 'my_spot_unknown',
    })
  })

  it('reports candidates missing a profile instead of ranking them as usable', () => {
    const report = buildRecommendationShadow({
      profileIndex: profileIndex([]),
      myPlayerIndex: 0,
      myHeroModelId: null,
      pickedAbilities: [],
      poolAbilityIds: ['missing_profile'],
      identifiedHeroModels: [],
      candidates: [{ abilityId: 'missing_profile', statisticalScore: 0.99 }],
      rolePositions: [],
      legacyTopPickIds: [],
    })

    expect(report.coverage).toMatchObject({
      candidatesWithProfiles: 0,
      candidatesMissingProfiles: 1,
    })
    expect(report.shadowTopPickId).toBeNull()
    expect(report.blockedCandidateCount).toBe(1)
    expect(report.blockedCandidates[0]).toMatchObject({
      abilityId: 'missing_profile',
      blockedReasons: ['missing_profile'],
    })
    expect(report.diagnostics.poolAbilitiesWithoutProfile).toBe(1)
  })
})
