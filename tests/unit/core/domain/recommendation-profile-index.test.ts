import { describe, expect, it } from 'vitest'
import { parseRecommendationProfileIndex } from '@core/domain/recommendation-profile-index'

const reviewed = {
  status: 'reviewed',
  confidence: 'high',
  reviewedPatch: '7.42a',
}

describe('schema-v2 recommendation profile index', () => {
  it('indexes ability IDs and both stable/live hero identifiers', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: ['hard_cc'],
        profiles: [
          {
            abilityId: 'pudge_meat_hook',
            abilityDraftAvailability: 'unknown',
            review: reviewed,
            profile: { tags: ['hard_cc'], combos: ['model:abyssalunderlord'] },
          },
        ],
      },
      heroProfiles: {
        schemaVersion: 2,
        vocabulary: ['tank_talents'],
        profiles: [
          {
            heroId: 'abyssalunderlord',
            catalog: { internalName: 'abyssal_underlord' },
            review: reviewed,
            model: { attackType: 'Melee' },
          },
        ],
      },
    })

    expect(index?.abilityProfiles.get('pudge_meat_hook')).toMatchObject({
      abilityId: 'pudge_meat_hook',
      profile: { tags: ['hard_cc'], combos: ['model:abyssalunderlord'] },
    })
    expect(index?.heroProfiles.get('abyssal_underlord')).toBe(
      index?.heroProfiles.get('abyssalunderlord'),
    )
    expect(index?.heroProfiles.get('abyssal_underlord')).toMatchObject({
      heroId: 'abyssalunderlord',
      model: { attackType: 'Melee' },
    })
    expect(index?.diagnostics).toMatchObject({
      abilityProfileCount: 1,
      heroProfileCount: 1,
      invalidAbilityProfileCount: 0,
      invalidHeroProfileCount: 0,
      unknownTagCount: 0,
    })
  })

  it('drops unknown tags and omits malformed rows without inventing evidence', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: ['hard_cc', 'future_tag'],
        profiles: [
          {
            abilityId: 'candidate',
            abilityDraftAvailability: 'unknown',
            review: {
              status: 'migrated_unverified',
              confidence: 'unverified',
              reviewedPatch: null,
            },
            profile: {
              tags: ['hard_cc', 'future_tag'],
              with: { hard_cc: ['pudge_meat_hook'], future_tag: ['unknown'] },
            },
          },
          { abilityId: 'broken', abilityDraftAvailability: 'maybe', review: reviewed, profile: { tags: [] } },
        ],
      },
      heroProfiles: {
        schemaVersion: 2,
        vocabulary: [],
        profiles: [
          { heroId: 'missing_catalog', review: reviewed, model: { attackType: 'Melee' } },
        ],
      },
    })

    expect(index?.abilityProfiles.get('candidate')?.profile.tags).toEqual(['hard_cc'])
    expect(index?.abilityProfiles.get('candidate')?.profile.with).toEqual({
      hard_cc: ['pudge_meat_hook'],
    })
    expect(index?.abilityProfiles.has('broken')).toBe(false)
    expect(index?.diagnostics).toMatchObject({
      invalidAbilityProfileCount: 1,
      invalidHeroProfileCount: 1,
      unknownTagCount: 1,
    })
  })

  it('rejects invalid reviewed provenance and duplicate IDs', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: [],
        profiles: [
          {
            abilityId: 'candidate',
            abilityDraftAvailability: 'unknown',
            review: { status: 'reviewed', confidence: 'high', reviewedPatch: null },
            profile: { tags: [] },
          },
          {
            abilityId: 'candidate',
            abilityDraftAvailability: 'unknown',
            review: reviewed,
            profile: { tags: [] },
          },
        ],
      },
      heroProfiles: { schemaVersion: 2, vocabulary: [], profiles: [] },
    })

    expect(index?.abilityProfiles.has('candidate')).toBe(false)
    expect(index?.diagnostics.invalidAbilityProfileCount).toBe(2)
  })

  it('returns null when either generated artifact is missing or not schema v2', () => {
    expect(
      parseRecommendationProfileIndex({
        abilityProfiles: { schemaVersion: 1, profiles: [] },
        heroProfiles: { schemaVersion: 2, profiles: [] },
      }),
    ).toBeNull()
  })
})
