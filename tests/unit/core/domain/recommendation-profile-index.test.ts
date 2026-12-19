import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseRecommendationProfileIndex } from '@core/domain/recommendation-profile-index'

const reviewed = {
  status: 'reviewed',
  confidence: 'high',
  reviewedPatch: '7.42a',
}
const currentManifest = { schemaVersion: 1, gamePatch: '7.42a' }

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
      manifest: currentManifest,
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
              viaUpgrade: { hard_cc: 'shard', future_tag: 'scepter' },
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
      manifest: currentManifest,
    })

    expect(index?.abilityProfiles.get('candidate')?.profile.tags).toEqual(['hard_cc'])
    expect(index?.abilityProfiles.get('candidate')?.profile.with).toEqual({
      hard_cc: ['pudge_meat_hook'],
    })
    expect(index?.abilityProfiles.get('candidate')?.profile.viaUpgrade).toEqual({
      hard_cc: 'shard',
    })
    expect(index?.abilityProfiles.has('broken')).toBe(false)
    expect(index?.diagnostics).toMatchObject({
      invalidAbilityProfileCount: 1,
      invalidHeroProfileCount: 1,
      unknownTagCount: 2,
    })
  })

  it('suppresses upgrade-gated tags when their upgrade metadata is malformed', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: ['hard_cc'],
        profiles: [{
          abilityId: 'candidate',
          abilityDraftAvailability: 'unknown',
          review: {
            status: 'migrated_unverified',
            confidence: 'unverified',
            reviewedPatch: null,
          },
          profile: {
            tags: ['hard_cc'],
            viaUpgrade: { hard_cc: 'unknown_upgrade' },
          },
        }],
      },
      heroProfiles: { schemaVersion: 2, vocabulary: [], profiles: [] },
      manifest: currentManifest,
    })

    expect(index?.abilityProfiles.get('candidate')?.profile.tags).toEqual([])
    expect(index?.abilityProfiles.get('candidate')?.profile.viaUpgrade).toBeUndefined()
    expect(index?.diagnostics.unknownTagCount).toBe(1)
  })

  it('rejects invalid reviewed provenance and duplicate IDs', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: [],
        profiles: [
          {
            abilityId: 'bad_review',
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
          {
            abilityId: 'candidate',
            abilityDraftAvailability: 'unknown',
            review: reviewed,
            profile: { tags: [] },
          },
        ],
      },
      heroProfiles: { schemaVersion: 2, vocabulary: [], profiles: [] },
      manifest: currentManifest,
    })

    expect(index?.abilityProfiles.has('bad_review')).toBe(false)
    expect(index?.abilityProfiles.has('candidate')).toBe(true)
    expect(index?.diagnostics.invalidAbilityProfileCount).toBe(2)
  })

  it('downgrades ability and hero reviews that do not match the snapshot patch', () => {
    const index = parseRecommendationProfileIndex({
      abilityProfiles: {
        schemaVersion: 2,
        vocabulary: [],
        profiles: [{
          abilityId: 'stale_ability',
          abilityDraftAvailability: 'unknown',
          review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.41' },
          profile: { tags: ['hard_cc'], roleAvoid: [4] },
        }],
      },
      heroProfiles: {
        schemaVersion: 2,
        vocabulary: [],
        profiles: [{
          heroId: 'stale_hero',
          catalog: { internalName: 'stale_hero_model' },
          review: { status: 'reviewed', confidence: 'high', reviewedPatch: '7.41' },
          model: { attackType: 'Melee' },
        }],
      },
      manifest: currentManifest,
    })

    expect(index?.currentPatch).toBe('7.42a')
    expect(index?.abilityProfiles.get('stale_ability')?.review).toMatchObject({
      status: 'migrated_unverified',
      confidence: 'high',
      reviewedPatch: '7.41',
    })
    expect(index?.heroProfiles.get('stale_hero_model')?.review.status).toBe(
      'migrated_unverified',
    )
    expect(index?.diagnostics).toMatchObject({
      staleAbilityProfileCount: 1,
      staleHeroProfileCount: 1,
    })
  })

  it('loads the checked-in generated snapshots with one-to-one ability and hero coverage', () => {
    const currentDir = join(process.cwd(), 'resources', 'data', 'current')
    const catalog = JSON.parse(readFileSync(join(currentDir, 'catalog.json'), 'utf8')) as {
      abilities: unknown[]
      heroes: unknown[]
    }
    const index = parseRecommendationProfileIndex({
      abilityProfiles: JSON.parse(
        readFileSync(join(currentDir, 'ability_profiles.json'), 'utf8'),
      ) as unknown,
      heroProfiles: JSON.parse(
        readFileSync(join(currentDir, 'hero_profiles.json'), 'utf8'),
      ) as unknown,
      manifest: JSON.parse(
        readFileSync(join(currentDir, 'manifest.json'), 'utf8'),
      ) as unknown,
    })

    expect(index).not.toBeNull()
    expect(index?.diagnostics.abilityProfileCount).toBe(catalog.abilities.length)
    expect(index?.diagnostics.heroProfileCount).toBe(catalog.heroes.length)
    expect(index?.diagnostics.invalidAbilityProfileCount).toBe(0)
    expect(index?.diagnostics.invalidHeroProfileCount).toBe(0)
  })

  it('returns null when either generated artifact is missing or not schema v2', () => {
    expect(
      parseRecommendationProfileIndex({
        abilityProfiles: { schemaVersion: 1, profiles: [] },
        heroProfiles: { schemaVersion: 2, profiles: [] },
        manifest: currentManifest,
      }),
    ).toBeNull()
  })
})
