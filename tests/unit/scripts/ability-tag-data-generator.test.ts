import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  generateAbilityTagData,
  readClosedVocabularies,
} from '../../../scripts/lib/ability-tag-data-generator.mjs'

const vocabularies = {
  abilityTags: ['mobility', 'nuke', 'bkb_piercing'],
  communityAbilityTags: ['mobility', 'nuke'],
  mechanicalTags: ['bkb_piercing'],
  heroTags: ['innate_team'],
}
const abilitySeed = {
  version: 1,
  vocab: ['mobility', 'nuke'],
  mechanicalVocab: ['bkb_piercing'],
  heroVocab: ['innate_team'],
  attribution: 'fixture',
  abilities: {
    hero_blink: { tags: ['mobility'] },
    hero_nuke: { tags: ['nuke'] },
  },
}
const heroMetaSeed = {
  hero: { attackType: 'Melee', primaryAttr: 'str', baseStr: 20, tags: ['innate_team'] },
}
const emptyOverrides = { schemaVersion: 1, entries: {} }

describe('ability-tag data generator', () => {
  it('reads the closed vocabularies from the application domain module', () => {
    const source = [
      "export const TAG_VOCABULARY = ['mobility', 'nuke', 'bkb_piercing'] as const",
      "export const MECHANICAL_TAGS: ReadonlySet<AbilityTag> = new Set<AbilityTag>(['bkb_piercing'])",
      "export const HERO_TAG_VOCABULARY = ['innate_team'] as const",
    ].join('\n')
    expect(readClosedVocabularies(source)).toEqual(vocabularies)
  })

  it('applies explicit ability and hero deltas without mutating migration inputs', () => {
    const generated = generateAbilityTagData({
      abilitySeed,
      heroMetaSeed,
      abilityOverrides: {
        schemaVersion: 1,
        entries: {
          hero_blink: {
            tags: { add: ['nuke'], remove: ['mobility'] },
            roleMust: [1, 2],
            requires: ['hero_nuke'],
          },
        },
      },
      heroTagOverrides: {
        schemaVersion: 1,
        entries: {
          hero: { tags: { add: [], remove: ['innate_team'] }, roleAvoid: [5] },
        },
      },
      vocabularies,
    })
    expect(generated.abilityTags.abilities.hero_blink).toEqual({
      tags: ['nuke'], roleMust: [1, 2], requires: ['hero_nuke'],
    })
    expect(generated.heroMeta.hero.tags).toEqual([])
    expect(generated.heroMeta.hero.roleAvoid).toEqual([5])
    expect(abilitySeed.abilities.hero_blink.tags).toEqual(['mobility'])
    expect(heroMetaSeed.hero.tags).toEqual(['innate_team'])
  })

  it('adds runtime-only hero metadata without mutating migrated seed provenance', () => {
    const bex = {
      attackType: 'Ranged',
      primaryAttr: 'int',
      baseStr: 20,
      baseAgi: 18,
      baseInt: 26,
      tags: [],
    }
    const generated = generateAbilityTagData({
      abilitySeed,
      heroMetaSeed,
      heroMetaRuntimeAdditions: { schemaVersion: 1, entries: { bex } },
      abilityOverrides: emptyOverrides,
      heroTagOverrides: emptyOverrides,
      vocabularies,
    })

    expect(generated.heroMeta.bex).toEqual(bex)
    expect(heroMetaSeed).not.toHaveProperty('bex')
  })

  it('rejects runtime hero additions that collide with migrated heroes or use an unsupported schema', () => {
    expect(() => generateAbilityTagData({
      abilitySeed,
      heroMetaSeed,
      heroMetaRuntimeAdditions: { schemaVersion: 1, entries: { hero: { tags: [] } } },
      abilityOverrides: emptyOverrides,
      heroTagOverrides: emptyOverrides,
      vocabularies,
    })).toThrow(/already exists/)

    expect(() => generateAbilityTagData({
      abilitySeed,
      heroMetaSeed,
      heroMetaRuntimeAdditions: { schemaVersion: 2, entries: {} },
      abilityOverrides: emptyOverrides,
      heroTagOverrides: emptyOverrides,
      vocabularies,
    })).toThrow(/schemaVersion must equal 1/)
  })

  it('keeps Bex shadow profiles unreviewed and out of the ability-recognition vocabulary', () => {
    const runtimeAdditions = JSON.parse(
      readFileSync('resources/data/source/hero_meta.runtime_additions.json', 'utf8'),
    ) as { entries: Record<string, unknown> }
    const runtimeHeroMeta = JSON.parse(
      readFileSync('resources/data/hero_meta.json', 'utf8'),
    ) as Record<string, unknown>
    const migratedHeroSeed = JSON.parse(
      readFileSync('resources/data/source/hero_meta.seed.json', 'utf8'),
    ) as Record<string, unknown>
    const gameCatalog = JSON.parse(
      readFileSync('resources/data/current/catalog.json', 'utf8'),
    ) as {
      heroes: Array<{
        id: string
        primaryAttr: string
        attackType: string
        stats: Record<string, number>
      }>
    }
    const heroProfiles = JSON.parse(
      readFileSync('resources/data/current/hero_profiles.json', 'utf8'),
    ) as {
      profiles: Array<{
        heroId: string
        review: { status: string }
        model: { tags: string[] }
      }>
    }
    const abilityProfiles = JSON.parse(
      readFileSync('resources/data/current/ability_profiles.json', 'utf8'),
    ) as {
      profiles: Array<{
        abilityId: string
        abilityDraftAvailability: string
        review: { status: string }
        profile: { tags: string[] }
      }>
    }
    const abilityTags = JSON.parse(
      readFileSync('resources/data/ability_tags.json', 'utf8'),
    ) as { abilities: Record<string, unknown> }
    const modelClasses = JSON.parse(
      readFileSync('resources/model/class_names.json', 'utf8'),
    ) as string[]

    expect(runtimeHeroMeta.bex).toEqual(runtimeAdditions.entries.bex)
    const bexCatalogue = gameCatalog.heroes.find((hero) => hero.id === 'bex')
    expect(bexCatalogue).toBeDefined()
    if (!bexCatalogue) throw new Error('Pinned game-data catalogue is missing Bex')
    expect(runtimeHeroMeta.bex as Record<string, unknown>).toMatchObject({
      primaryAttr: bexCatalogue.primaryAttr,
      attackType: bexCatalogue.attackType,
      ...bexCatalogue.stats,
    })
    expect(migratedHeroSeed).not.toHaveProperty('bex')

    const bexHeroProfile = heroProfiles.profiles.find((profile) => profile.heroId === 'bex')
    expect(bexHeroProfile?.review.status).toBe('unreviewed')
    expect(bexHeroProfile?.model.tags).toEqual([])

    const bexAbilityIds = [
      'bex_cosmic_horrors',
      'bex_eldritch_grasp',
      'bex_engorge',
      'bex_howling_mass',
      'bex_madness',
      'bex_shriek',
      'bex_shriek_stop',
      'bex_tendril',
    ]
    const bexProfiles = abilityProfiles.profiles.filter((profile) =>
      bexAbilityIds.includes(profile.abilityId),
    )
    expect(bexProfiles).toHaveLength(bexAbilityIds.length)
    expect(bexProfiles.every((profile) =>
      profile.abilityDraftAvailability === 'unknown' &&
      profile.review.status === 'unreviewed' &&
      profile.profile.tags.length === 0,
    )).toBe(true)

    for (const abilityId of bexAbilityIds) {
      expect(abilityTags.abilities).not.toHaveProperty(abilityId)
    }
    expect(Object.keys(abilityTags.abilities)).toHaveLength(513)
    expect(modelClasses).toHaveLength(528)
    expect(modelClasses.some((className) => className.startsWith('bex_'))).toBe(false)
  })

  it('rejects override names that are not in the verified baseline catalog', () => {
    expect(() => generateAbilityTagData({
      abilitySeed,
      heroMetaSeed,
      abilityOverrides: {
        schemaVersion: 1,
        entries: { unverified_ability: { tags: { add: ['nuke'], remove: [] } } },
      },
      heroTagOverrides: emptyOverrides,
      vocabularies,
    })).toThrow(/unknown ability/)
  })

  it('rejects unknown tags, malformed fields, and invalid role positions', () => {
    const invalidTag = {
      schemaVersion: 1,
      entries: { hero_blink: { tags: { add: ['invented_tag'], remove: [] } } },
    }
    expect(() => generateAbilityTagData({
      abilitySeed, heroMetaSeed, abilityOverrides: invalidTag,
      heroTagOverrides: emptyOverrides, vocabularies,
    })).toThrow(/unknown value/)
    const invalidPosition = {
      schemaVersion: 1,
      entries: { hero_blink: { roleMust: [6] } },
    }
    expect(() => generateAbilityTagData({
      abilitySeed, heroMetaSeed, abilityOverrides: invalidPosition,
      heroTagOverrides: emptyOverrides, vocabularies,
    })).toThrow(/invalid position/)
    const malformed = {
      schemaVersion: 1,
      entries: { hero_blink: { inventedField: true } },
    }
    expect(() => generateAbilityTagData({
      abilitySeed, heroMetaSeed, abilityOverrides: malformed,
      heroTagOverrides: emptyOverrides, vocabularies,
    })).toThrow(/unsupported field/)
  })

  it('requires all cross-references to resolve before generating output', () => {
    const invalidReference = {
      schemaVersion: 1,
      entries: { hero_blink: { requires: ['missing_ability'] } },
    }
    expect(() => generateAbilityTagData({
      abilitySeed, heroMetaSeed, abilityOverrides: invalidReference,
      heroTagOverrides: emptyOverrides, vocabularies,
    })).toThrow(/unknown ability/)
  })

  it('checks the checked-in generated files against the migrated source and overrides', () => {
    const output = execFileSync(
      process.execPath,
      ['scripts/generate-ability-tag-data.mjs', '--check'],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    expect(output).toContain('513 abilities, 128 heroes')
  })
})
