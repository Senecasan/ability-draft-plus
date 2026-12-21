import { describe, expect, it } from 'vitest'
import { parseRuntimeDatabaseAdditions } from '@core/database/runtime-additions'

const validManifest = {
  schemaVersion: 1,
  heroes: [{ name: 'bex', displayName: 'Bex' }],
  abilities: [
    { name: 'bex_cosmic_horrors', displayName: 'Cosmic Horrors', heroName: 'bex', slot: 'Q', abilityOrder: 1, isUltimate: false },
    { name: 'bex_eldritch_grasp', displayName: 'Eldritch Grasp', heroName: 'bex', slot: 'W', abilityOrder: 2, isUltimate: false },
    { name: 'bex_shriek', displayName: 'Shriek of Shuggoth', heroName: 'bex', slot: 'E', abilityOrder: 3, isUltimate: false },
    { name: 'bex_howling_mass', displayName: 'The Howling Mass', heroName: 'bex', slot: 'R', abilityOrder: 0, isUltimate: true },
  ],
  evidence: {
    officialCatalogueUrl: 'https://www.dota2.com/bex',
    abilityDraftReportUrl: 'https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/',
    abilityDraftReportedAt: '2026-12-10',
    abilityDraftStatus: 'community_reported',
  },
}

describe('parseRuntimeDatabaseAdditions', () => {
  it('accepts Bex Q/W/E/R with explicit community-reported evidence status', () => {
    const result = parseRuntimeDatabaseAdditions(validManifest)
    expect(result.abilities.map((ability) => [ability.name, ability.slot, ability.abilityOrder])).toEqual([
      ['bex_cosmic_horrors', 'Q', 1],
      ['bex_eldritch_grasp', 'W', 2],
      ['bex_shriek', 'E', 3],
      ['bex_howling_mass', 'R', 0],
    ])
    expect(result.evidence.abilityDraftStatus).toBe('community_reported')
  })

  it('rejects duplicate ability identifiers', () => {
    const duplicate = {
      ...validManifest,
      abilities: [...validManifest.abilities, validManifest.abilities[0]],
    }
    expect(() => parseRuntimeDatabaseAdditions(duplicate)).toThrow(/duplicate ability names/)
  })

  it('rejects an incorrect slot order or ultimate flag', () => {
    const incorrect = {
      ...validManifest,
      abilities: validManifest.abilities.map((ability, index) =>
        index === 0 ? { ...ability, abilityOrder: 2 } : ability,
      ),
    }
    expect(() => parseRuntimeDatabaseAdditions(incorrect)).toThrow(/slot\/order mismatch/)
  })

  it('rejects an ability whose hero is not part of the additions manifest', () => {
    const incorrect = {
      ...validManifest,
      abilities: validManifest.abilities.map((ability, index) =>
        index === 0 ? { ...ability, heroName: 'unknown_hero' } : ability,
      ),
    }
    expect(() => parseRuntimeDatabaseAdditions(incorrect)).toThrow(/unknown runtime hero/)
  })

  it('rejects a claim that Ability Draft availability was officially verified', () => {
    const incorrect = {
      ...validManifest,
      evidence: { ...validManifest.evidence, abilityDraftStatus: 'verified' },
    }
    expect(() => parseRuntimeDatabaseAdditions(incorrect)).toThrow(/must remain community_reported/)
  })
})
