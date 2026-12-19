import { describe, expect, it } from 'vitest'
import {
  buildTeamStrategy,
  type TeamNeedAssessment,
} from '@core/domain/team-strategy'
import type {
  DraftRecommendationContext,
  RecommendationAbilityProfile,
  TeamNeed,
} from '@core/domain/recommendation-engine'

function profile(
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

function context(overrides: Partial<DraftRecommendationContext> = {}): DraftRecommendationContext {
  return {
    myPlayerId: 'player-1',
    ownTeam: [
      { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: [] },
      { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
    ],
    enemyTeam: [
      { playerId: 'enemy-1', heroModelId: 'enemy_hero', abilityIds: [] },
    ],
    poolAbilityIds: [],
    role: 4,
    ...overrides,
  }
}

function byNeed(needs: readonly TeamNeedAssessment[], key: string): TeamNeedAssessment {
  const item = needs.find((need) => need.key === key)
  if (!item) throw new Error('Missing team need: ' + key)
  return item
}

describe('draft team strategy', () => {
  it('aggregates known allied capabilities and keeps enemy capabilities separate', () => {
    const profiles = new Map([
      ['ally_disable', profile('ally_disable', ['hard_cc'])],
      ['ally_wave', profile('ally_wave', ['waveclear'], {
        review: { status: 'migrated_unverified', confidence: 'unverified', reviewedPatch: null },
      })],
      ['enemy_dispel', profile('enemy_dispel', ['dispel_self'])],
    ])
    const result = buildTeamStrategy({
      context: context({
        ownTeam: [
          { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: ['ally_disable'] },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: ['ally_wave'] },
        ],
        enemyTeam: [
          { playerId: 'enemy-1', heroModelId: 'enemy_hero', abilityIds: ['enemy_dispel'] },
        ],
      }),
      abilityProfiles: profiles,
      teamNeeds: [],
    })

    expect(result.teamCapabilities.find((item) => item.tag === 'hard_cc')).toMatchObject({
      pickCount: 1,
      confidenceWeightedCount: 1,
      contributors: [{ playerId: 'player-1', abilityId: 'ally_disable' }],
    })
    expect(result.teamCapabilities.find((item) => item.tag === 'waveclear')).toMatchObject({
      pickCount: 1,
      confidenceWeightedCount: 0.55,
    })
    expect(result.teamCapabilities.some((item) => item.tag === 'dispel_self')).toBe(false)
    expect(result.enemyCapabilities.find((item) => item.tag === 'dispel_self')).toMatchObject({
      pickCount: 1,
      confidenceWeightedCount: 1,
      contributors: [{ playerId: 'enemy-1', abilityId: 'enemy_dispel' }],
    })
  })

  it('counts upgrade-derived capabilities only for players with confirmed ownership', () => {
    const profiles = new Map([
      ['shard_control', profile('shard_control', ['reposition_ally'], {
        profile: {
          tags: ['reposition_ally'],
          viaUpgrade: { reposition_ally: 'shard' },
        },
      })],
    ])
    const teamNeeds: TeamNeed[] = [{
      key: 'ally_reposition',
      anyOf: [['reposition_ally']],
      weight: 1,
    }]
    const withoutUpgrade = buildTeamStrategy({
      context: context({
        ownTeam: [
          { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: ['shard_control'] },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
      }),
      abilityProfiles: profiles,
      teamNeeds,
    })
    const withUpgrade = buildTeamStrategy({
      context: context({
        ownTeam: [
          {
            playerId: 'player-1',
            heroModelId: 'my_hero',
            abilityIds: ['shard_control'],
            ownedUpgrades: ['shard'],
          },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
      }),
      abilityProfiles: profiles,
      teamNeeds,
    })

    expect(withoutUpgrade.teamCapabilities.some((item) => item.tag === 'reposition_ally')).toBe(
      false,
    )
    expect(byNeed(withoutUpgrade.needs, 'ally_reposition').currentCount).toBe(0)
    expect(withUpgrade.teamCapabilities.find((item) => item.tag === 'reposition_ally')).toMatchObject({
      pickCount: 1,
      confidenceWeightedCount: 1,
    })
    expect(byNeed(withUpgrade.needs, 'ally_reposition').currentCount).toBe(1)
  })

  it('resolves conditional tags against the same owner, not another teammate', () => {
    const profiles = new Map([
      ['blink', profile('blink', ['mobility'])],
      ['conditional_hook', profile('conditional_hook', ['reposition_enemy'], {
        profile: {
          tags: ['reposition_enemy'],
          with: { reposition_enemy: ['blink'] },
        },
      })],
    ])
    const needs: TeamNeed[] = [{
      key: 'catch',
      anyOf: [['reposition_enemy']],
      weight: 1,
    }]
    const teammateOwnsDependency = buildTeamStrategy({
      context: context({
        ownTeam: [
          { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: ['conditional_hook'] },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: ['blink'] },
        ],
      }),
      abilityProfiles: profiles,
      teamNeeds: needs,
    })
    const sameOwnerHasDependency = buildTeamStrategy({
      context: context({
        ownTeam: [
          {
            playerId: 'player-1',
            heroModelId: 'my_hero',
            abilityIds: ['conditional_hook', 'blink'],
          },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
      }),
      abilityProfiles: profiles,
      teamNeeds: needs,
    })

    expect(
      teammateOwnsDependency.teamCapabilities.some((item) => item.tag === 'reposition_enemy'),
    ).toBe(false)
    const conditionalCapability = sameOwnerHasDependency.teamCapabilities.find(
      (item) => item.tag === 'reposition_enemy',
    )
    expect(conditionalCapability?.pickCount).toBe(1)
  })

  it('reports unmet needs with actual remaining pool supply and no-supply state', () => {
    const profiles = new Map([
      ['pool_disable', profile('pool_disable', ['hard_cc'])],
      ['pool_save', profile('pool_save', ['save_ally'])],
    ])
    const needs: TeamNeed[] = [
      { key: 'disable', anyOf: [['hard_cc']], weight: 1, targetCount: 1 },
      { key: 'save', anyOf: [['save_ally']], weight: 1, targetCount: 1 },
      { key: 'waveclear', anyOf: [['waveclear'], ['nuke']], weight: 0.8, targetCount: 1 },
    ]
    const result = buildTeamStrategy({
      context: context({ poolAbilityIds: ['pool_disable', 'pool_save'] }),
      abilityProfiles: profiles,
      teamNeeds: needs,
    })

    expect(byNeed(result.needs, 'disable')).toMatchObject({
      currentCount: 0,
      confidenceWeightedCoverage: 0,
      poolSupplyCount: 1,
      poolSupplyAbilityIds: ['pool_disable'],
      state: 'uncovered',
    })
    expect(byNeed(result.needs, 'save')).toMatchObject({
      poolSupplyCount: 1,
      state: 'uncovered',
    })
    expect(byNeed(result.needs, 'waveclear')).toMatchObject({
      poolSupplyCount: 0,
      state: 'no_pool_supply',
      priorityScore: 0,
    })
    expect(result.teamNeedsForRanking.map((need) => need.key)).toEqual(['disable', 'save'])
  })

  it('does not drop a pool candidate from stale unavailable metadata', () => {
    const staleUnavailable = profile('candidate', ['hard_cc'], {
      abilityDraftAvailability: 'unavailable',
      review: { status: 'migrated_unverified', confidence: 'unverified', reviewedPatch: null },
    })
    const reviewedUnavailable = profile('verified_unavailable', ['hard_cc'], {
      abilityDraftAvailability: 'unavailable',
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
    })
    const result = buildTeamStrategy({
      context: context({
        poolAbilityIds: ['candidate', 'verified_unavailable'],
      }),
      abilityProfiles: new Map([
        ['candidate', staleUnavailable],
        ['verified_unavailable', reviewedUnavailable],
      ]),
      teamNeeds: [{ key: 'disable', anyOf: [['hard_cc']], weight: 1 }],
    })
    expect(byNeed(result.needs, 'disable').poolSupplyAbilityIds).toEqual(['candidate'])
  })

  it('raises the priority of a capability with fewer remaining candidates', () => {
    const profiles = new Map([
      ['rare_disable', profile('rare_disable', ['hard_cc'])],
      ['wave_a', profile('wave_a', ['waveclear'])],
      ['wave_b', profile('wave_b', ['waveclear'])],
      ['wave_c', profile('wave_c', ['waveclear'])],
    ])
    const result = buildTeamStrategy({
      context: context({ poolAbilityIds: ['rare_disable', 'wave_a', 'wave_b', 'wave_c'] }),
      abilityProfiles: profiles,
      teamNeeds: [
        { key: 'disable', anyOf: [['hard_cc']], weight: 1 },
        { key: 'waveclear', anyOf: [['waveclear']], weight: 1 },
      ],
    })

    expect(result.priorityNeeds[0]?.key).toBe('disable')
    expect(byNeed(result.needs, 'disable').scarcityMultiplier).toBe(2)
    expect(byNeed(result.needs, 'waveclear').scarcityMultiplier).toBeCloseTo(1 + 1 / 3)
  })

  it('uses the drafter own picks to resolve conditional tags in pool supply', () => {
    const profiles = new Map([
      ['blink', profile('blink', ['mobility'])],
      ['pool_hook', profile('pool_hook', ['reposition_enemy'], {
        profile: {
          tags: ['reposition_enemy'],
          with: { reposition_enemy: ['blink'] },
        },
      })],
    ])
    const need: TeamNeed = { key: 'catch', anyOf: [['reposition_enemy']], weight: 1 }
    const withoutBlink = buildTeamStrategy({
      context: context({ poolAbilityIds: ['pool_hook'] }),
      abilityProfiles: profiles,
      teamNeeds: [need],
    })
    const withBlink = buildTeamStrategy({
      context: context({
        ownTeam: [
          { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: ['blink'] },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
        poolAbilityIds: ['pool_hook'],
      }),
      abilityProfiles: profiles,
      teamNeeds: [need],
    })

    expect(byNeed(withoutBlink.needs, 'catch').poolSupplyCount).toBe(0)
    expect(byNeed(withBlink.needs, 'catch').poolSupplyCount).toBe(1)
  })

  it('tracks missing and unreviewed profiles without inferring absent capabilities', () => {
    const profiles = new Map([
      ['known', profile('known', ['hard_cc'])],
      ['pending', profile('pending', ['waveclear'], {
        review: { status: 'unreviewed', confidence: 'unverified', reviewedPatch: null },
      })],
      ['pending_pool', profile('pending_pool', ['waveclear'], {
        review: { status: 'unreviewed', confidence: 'unverified', reviewedPatch: null },
      })],
    ])
    const result = buildTeamStrategy({
      context: context({
        ownTeam: [
          {
            playerId: 'player-1',
            heroModelId: 'my_hero',
            abilityIds: ['known', 'pending', 'no_profile'],
          },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
        poolAbilityIds: ['pending', 'pending_pool', 'pool_no_profile', 'known'],
      }),
      abilityProfiles: profiles,
      teamNeeds: [],
    })

    expect(result.diagnostics).toMatchObject({
      ownPicksUnreviewed: 1,
      ownPicksWithoutProfile: 1,
      poolAbilitiesWithoutProfile: 1,
    })
    expect(result.diagnostics.poolAbilitiesUnreviewed).toBe(1)
    expect(result.teamCapabilities.some((item) => item.tag === 'waveclear')).toBe(false)
  })

  it('deduplicates pool candidates and excludes already drafted abilities', () => {
    const profiles = new Map([
      ['disable', profile('disable', ['hard_cc'])],
    ])
    const result = buildTeamStrategy({
      context: context({
        ownTeam: [
          { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: ['disable'] },
          { playerId: 'player-2', heroModelId: 'ally_hero', abilityIds: [] },
        ],
        poolAbilityIds: ['disable', 'disable'],
      }),
      abilityProfiles: profiles,
      teamNeeds: [{ key: 'disable', anyOf: [['hard_cc']], weight: 1 }],
    })
    expect(result.poolAbilityCount).toBe(0)
    expect(byNeed(result.needs, 'disable').poolSupplyCount).toBe(0)
    expect(byNeed(result.needs, 'disable').state).toBe('covered')
  })

  it('rejects duplicate or malformed need definitions', () => {
    expect(() => buildTeamStrategy({
      context: context(),
      abilityProfiles: new Map(),
      teamNeeds: [
        { key: 'disable', anyOf: [['hard_cc']], weight: 1 },
        { key: 'disable', anyOf: [['hard_cc']], weight: 1 },
      ],
    })).toThrow('Duplicate team need key')
    expect(() => buildTeamStrategy({
      context: context(),
      abilityProfiles: new Map(),
      teamNeeds: [{ key: 'empty', anyOf: [], weight: 1 }],
    })).toThrow('non-empty tag requirements')
  })
})