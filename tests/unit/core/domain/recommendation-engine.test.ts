import { describe, expect, it } from 'vitest'
import {
  recommendNextPick,
  resolveEffectiveAbilityTags,
  type DraftRecommendationContext,
  type RecommendationAbilityProfile,
  type RecommendationCandidateSignal,
  type RecommendationHeroProfile,
  type TeamNeed,
} from '@core/domain/recommendation-engine'

function abilityProfile(
  abilityId: string,
  tags: RecommendationAbilityProfile['profile']['tags'],
  options: Partial<RecommendationAbilityProfile> = {},
): RecommendationAbilityProfile {
  return {
    abilityId,
    abilityDraftAvailability: 'unknown',
    review: { status: 'migrated_unverified', confidence: 'unverified', reviewedPatch: null },
    profile: { tags },
    ...options,
  }
}

function context(overrides: Partial<DraftRecommendationContext> = {}): DraftRecommendationContext {
  return {
    myPlayerId: 'player-1',
    ownTeam: [
      { playerId: 'player-1', heroModelId: 'my_hero', abilityIds: [] },
      { playerId: 'player-2', heroModelId: null, abilityIds: [] },
    ],
    enemyTeam: [{ playerId: 'enemy-1', heroModelId: 'enemy_hero', abilityIds: [] }],
    poolAbilityIds: ['candidate_a', 'candidate_b', 'candidate_c'],
    role: 4,
    ...overrides,
  }
}

function candidate(
  abilityId: string,
  statisticalScore: number | null = 0.5,
  extras: Partial<RecommendationCandidateSignal> = {},
): RecommendationCandidateSignal {
  return { abilityId, statisticalScore, ...extras }
}

const meleeHero: RecommendationHeroProfile = {
  heroId: 'my_hero',
  review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
  model: { attackType: 'Melee' },
}

describe('patch-resilient recommendation engine', () => {
  it('ranks eligible candidates by the weighted empirical and contextual factors', () => {
    const profiles = new Map([
      ['candidate_a', abilityProfile('candidate_a', ['hard_cc'])],
      ['candidate_b', abilityProfile('candidate_b', ['mobility'])],
    ])
    const needs: TeamNeed[] = [{
      key: 'disable',
      anyOf: [['hard_cc']],
      weight: 1,
    }]
    const result = recommendNextPick({
      candidates: [candidate('candidate_b', 0.8), candidate('candidate_a', 0.8)],
      abilityProfiles: profiles,
      heroProfiles: new Map([['my_hero', meleeHero]]),
      context: context({ poolAbilityIds: ['candidate_a', 'candidate_b'] }),
      teamNeeds: needs,
    })

    expect(result.recommended?.abilityId).toBe('candidate_a')
    expect(result.alternatives.map((item) => item.abilityId)).toEqual(['candidate_b'])
    expect(result.recommended?.reasons).toContain('fills_team_need:disable')
    expect(result.recommended?.warnings).toContain('ability_draft_availability_unknown')
  })

  it('shrinks migrated semantic signals toward neutral instead of treating them as current-patch facts', () => {
    const migrated = abilityProfile('candidate_a', ['hard_cc'])
    const reviewed = abilityProfile('candidate_b', ['hard_cc'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
    })
    const profiles = new Map([
      ['candidate_a', migrated],
      ['candidate_b', reviewed],
    ])
    const result = recommendNextPick({
      candidates: [candidate('candidate_a', 0.5), candidate('candidate_b', 0.5)],
      abilityProfiles: profiles,
      heroProfiles: new Map([['my_hero', meleeHero]]),
      context: context({ poolAbilityIds: ['candidate_a', 'candidate_b'] }),
      teamNeeds: [{ key: 'disable', anyOf: [['hard_cc']], weight: 1 }],
    })
    const byId = new Map(result.ranked.map((item) => [item.abilityId, item]))
    expect(byId.get('candidate_b')?.score).toBeGreaterThan(byId.get('candidate_a')?.score ?? 0)
    expect(byId.get('candidate_a')?.profileConfidence).toBe(0.55)
    expect(byId.get('candidate_b')?.profileConfidence).toBe(1)
  })

  it('does not interpret an unreviewed empty tag list as proof that the ability fills no team need', () => {
    const profile = abilityProfile('candidate_a', [], {
      review: { status: 'unreviewed', confidence: 'unverified', reviewedPatch: null },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a', 0.5)],
      abilityProfiles: new Map([['candidate_a', profile]]),
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_a'] }),
      teamNeeds: [{ key: 'disable', anyOf: [['hard_cc']], weight: 1 }],
    })
    expect(result.recommended?.rawFactors.teamNeeds).toBe(0.5)
    expect(result.recommended?.factors.teamNeeds).toBe(0.5)
    expect(result.recommended?.warnings).toContain('profile_unreviewed')
  })

  it('does not hard-gate on migrated requires, but enforces them after patch review', () => {
    const migrated = abilityProfile('candidate_a', ['nuke'], {
      profile: { tags: ['nuke'], requires: ['missing_enabler'] },
    })
    const reviewed = abilityProfile('candidate_b', ['nuke'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: { tags: ['nuke'], requires: ['missing_enabler'] },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a'), candidate('candidate_b')],
      abilityProfiles: new Map([
        ['candidate_a', migrated],
        ['candidate_b', reviewed],
      ]),
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_a', 'candidate_b'] }),
    })
    expect(result.ranked.find((item) => item.abilityId === 'candidate_a')?.eligible).toBe(true)
    expect(result.ranked.find((item) => item.abilityId === 'candidate_a')?.warnings).toContain(
      'requires_not_used_until_patch_review',
    )
    expect(result.blocked.find((item) => item.abilityId === 'candidate_b')?.blockedReasons).toContain(
      'unmet_requirement:missing_enabler',
    )
  })

  it('does not apply an inert filter when the hero chassis profile is not patch-reviewed', () => {
    const ability = abilityProfile('candidate_a', ['ranged_only'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: { tags: ['ranged_only'] },
    })
    const unreviewedHero: RecommendationHeroProfile = {
      heroId: 'my_hero',
      review: { status: 'migrated_unverified', confidence: 'unverified', reviewedPatch: null },
      model: { attackType: 'Melee' },
    }
    const result = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: new Map([['candidate_a', ability]]),
      heroProfiles: new Map([['my_hero', unreviewedHero]]),
      context: context({ poolAbilityIds: ['candidate_a'] }),
    })
    expect(result.recommended?.eligible).toBe(true)
    expect(result.recommended?.warnings).toContain('hero_model_not_patch_verified')
  })

  it('does not hard-exclude stale unavailable flags until the ability profile is patch-reviewed', () => {
    const ability = abilityProfile('candidate_a', [], {
      abilityDraftAvailability: 'unavailable',
      review: { status: 'migrated_unverified', confidence: 'unverified', reviewedPatch: null },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: new Map([['candidate_a', ability]]),
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_a'] }),
    })
    expect(result.recommended?.eligible).toBe(true)
    expect(result.recommended?.warnings).toContain('availability_not_patch_verified')
  })

  it('keeps low-confidence patch reviews from activating hard dependency gates', () => {
    const ability = abilityProfile('candidate_a', ['nuke'], {
      review: { status: 'reviewed', confidence: 'low', reviewedPatch: '7.42a' },
      profile: { tags: ['nuke'], requires: ['missing_enabler'] },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: new Map([['candidate_a', ability]]),
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_a'] }),
    })
    expect(result.recommended?.eligible).toBe(true)
    expect(result.recommended?.warnings).toContain('requires_not_used_until_patch_review')
  })

  it('treats requires entries as alternatives rather than an AND-list', () => {
    const ability = abilityProfile('candidate_a', ['nuke'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: { tags: ['nuke'], requires: ['missing_enabler', 'available_enabler'] },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: new Map([['candidate_a', ability]]),
      heroProfiles: new Map(),
      context: context({
        poolAbilityIds: ['candidate_a', 'available_enabler'],
      }),
    })
    expect(result.recommended?.eligible).toBe(true)
    expect(result.recommended?.blockedReasons).toEqual([])
  })

  it('only uses exact deny-combos after current-patch review', () => {
    const migrated = abilityProfile('candidate_a', ['good_deny'], {
      profile: { tags: ['good_deny'], combos: ['enemy_spell'] },
    })
    const reviewed = abilityProfile('candidate_b', ['good_deny'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: { tags: ['good_deny'], combos: ['enemy_spell'] },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a'), candidate('candidate_b')],
      abilityProfiles: new Map([['candidate_a', migrated], ['candidate_b', reviewed]]),
      heroProfiles: new Map(),
      context: context({
        poolAbilityIds: ['candidate_a', 'candidate_b'],
        enemyTeam: [{ playerId: 'enemy-1', heroModelId: null, abilityIds: ['enemy_spell'] }],
      }),
    })
    const migratedResult = result.ranked.find((item) => item.abilityId === 'candidate_a')
    const reviewedResult = result.ranked.find((item) => item.abilityId === 'candidate_b')
    expect(migratedResult?.rawFactors.counter).toBe(0.5)
    expect(reviewedResult?.rawFactors.counter).toBe(1)
    expect(reviewedResult?.evidence.enemyComboPartners).toEqual(['enemy_spell'])
  })

  it('does not apply roleAvoid or model-inert hard filters before review', () => {
    const migrated = abilityProfile('candidate_a', ['ranged_only'], {
      profile: { tags: ['ranged_only'], roleAvoid: [4] },
    })
    const reviewed = abilityProfile('candidate_b', ['ranged_only'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: { tags: ['ranged_only'], roleAvoid: [4] },
    })
    const result = recommendNextPick({
      candidates: [candidate('candidate_a'), candidate('candidate_b')],
      abilityProfiles: new Map([['candidate_a', migrated], ['candidate_b', reviewed]]),
      heroProfiles: new Map([['my_hero', meleeHero]]),
      context: context({ poolAbilityIds: ['candidate_a', 'candidate_b'], role: 4 }),
    })
    expect(result.ranked.find((item) => item.abilityId === 'candidate_a')?.eligible).toBe(true)
    expect(result.ranked.find((item) => item.abilityId === 'candidate_a')?.warnings).toContain(
      'model_restriction_not_patch_verified',
    )
    expect(result.blocked.find((item) => item.abilityId === 'candidate_b')?.blockedReasons).toEqual(
      expect.arrayContaining(['role_avoided', 'inert_on_current_model']),
    )
  })

  it('keeps Shard and Scepter gated tags inactive until ownership is positively known', () => {
    const ability = abilityProfile('candidate_a', ['reposition_ally'], {
      review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      profile: {
        tags: ['reposition_ally'],
        viaUpgrade: { reposition_ally: 'shard' },
      },
    })
    const owned = new Set<string>()

    expect(resolveEffectiveAbilityTags(ability, owned).has('reposition_ally')).toBe(false)
    expect(resolveEffectiveAbilityTags(ability, owned, []).has('reposition_ally')).toBe(false)
    expect(resolveEffectiveAbilityTags(ability, owned, ['shard']).has('reposition_ally')).toBe(true)
    expect(resolveEffectiveAbilityTags(ability, owned, ['scepter']).has('reposition_ally')).toBe(false)
  })

  it('resolves conditional tags against the same player, not the whole team', () => {
    const partner = abilityProfile('greater_bash', ['hard_cc'])
    const conditional = abilityProfile('candidate_a', ['reposition_enemy'], {
      profile: {
        tags: ['reposition_enemy'],
        with: { reposition_enemy: ['greater_bash'] },
      },
    })
    const profiles = new Map([
      ['greater_bash', partner],
      ['candidate_a', conditional],
    ])
    const need: TeamNeed[] = [{ key: 'catch', anyOf: [['reposition_enemy']], weight: 1 }]
    const withoutOwnerDependency = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: profiles,
      heroProfiles: new Map(),
      context: context({
        poolAbilityIds: ['candidate_a'],
        ownTeam: [
          { playerId: 'player-1', heroModelId: null, abilityIds: [] },
          { playerId: 'player-2', heroModelId: null, abilityIds: ['greater_bash'] },
        ],
      }),
      teamNeeds: need,
    })
    const withOwnerDependency = recommendNextPick({
      candidates: [candidate('candidate_a')],
      abilityProfiles: profiles,
      heroProfiles: new Map(),
      context: context({
        poolAbilityIds: ['candidate_a'],
        ownTeam: [
          { playerId: 'player-1', heroModelId: null, abilityIds: ['greater_bash'] },
          { playerId: 'player-2', heroModelId: null, abilityIds: [] },
        ],
      }),
      teamNeeds: need,
    })
    expect(withoutOwnerDependency.recommended?.rawFactors.teamNeeds).toBe(0.5)
    expect(withOwnerDependency.recommended?.rawFactors.teamNeeds).toBe(1)
  })

  it('requires pool membership and patch review before excluding unavailable abilities', () => {
    const profiles = new Map([
      ['candidate_a', abilityProfile('candidate_a', ['nuke'])],
      ['candidate_b', abilityProfile('candidate_b', ['nuke'], {
        abilityDraftAvailability: 'unavailable',
      })],
      ['candidate_d', abilityProfile('candidate_d', ['nuke'], {
        abilityDraftAvailability: 'unavailable',
        review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.42a' },
      })],
    ])
    const result = recommendNextPick({
      candidates: [
        candidate('candidate_a'),
        candidate('candidate_b'),
        candidate('candidate_c'),
        candidate('candidate_d'),
      ],
      abilityProfiles: profiles,
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_b', 'candidate_d'] }),
    })
    expect(result.recommended?.abilityId).toBe('candidate_b')
    expect(result.recommended?.warnings).toContain('availability_not_patch_verified')
    expect(
      result.blocked.find((item) => item.abilityId === 'candidate_a')?.blockedReasons,
    ).toContain('not_in_pool')
    expect(
      result.blocked.find((item) => item.abilityId === 'candidate_c')?.blockedReasons,
    ).toContain('missing_profile')
    expect(
      result.blocked.find((item) => item.abilityId === 'candidate_d')?.blockedReasons,
    ).toContain('ability_unavailable')
  })

  it('deduplicates candidates and resolves ties deterministically', () => {
    const profiles = new Map([
      ['candidate_a', abilityProfile('candidate_a', [])],
      ['candidate_b', abilityProfile('candidate_b', [])],
    ])
    const result = recommendNextPick({
      candidates: [candidate('candidate_b', 0.7), candidate('candidate_a', 0.7), candidate('candidate_b', 1)],
      abilityProfiles: profiles,
      heroProfiles: new Map(),
      context: context({ poolAbilityIds: ['candidate_a', 'candidate_b'] }),
    })
    expect(result.ranked.map((item) => item.abilityId)).toEqual(['candidate_a', 'candidate_b'])
    expect(result.ranked).toHaveLength(2)
  })

  it('rejects invalid recommendation weights rather than silently changing the formula', () => {
    expect(() => recommendNextPick({
      candidates: [],
      abilityProfiles: new Map(),
      heroProfiles: new Map(),
      context: context(),
      weights: { statistics: 1, teamNeeds: 1, synergy: 1, modelFit: 1, counter: 1 },
    })).toThrow('must sum to 1')
  })
})