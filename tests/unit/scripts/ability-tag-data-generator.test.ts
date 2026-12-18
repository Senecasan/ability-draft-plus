import { execFileSync } from 'node:child_process'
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
    expect(output).toContain('513 abilities, 127 heroes')
  })
})
