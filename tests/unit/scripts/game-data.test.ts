import { describe, expect, it } from 'vitest'
import {
  diffCatalogs,
  normalizeDotaconstants,
  sha256,
  stableStringify,
  validateGameData,
} from '../../../scripts/game-data/core.mjs'

const source = {
  abilities: {
    antimage_blink: { dname: 'Blink', img: '/blink.png' },
    bex_cosmic_horrors: { dname: 'Cosmic Horrors', img: '/cosmic.png' },
    invoker_alacrity_ad: { dname: 'Alacrity', img: '/alacrity.png' },
  },
  heroes: {
    '1': {
      name: 'npc_dota_hero_antimage',
      localized_name: 'Anti-Mage',
      primary_attr: 'agi',
      attack_type: 'Melee',
      roles: ['Carry'],
      base_health: 200,
    },
    '74': {
      name: 'npc_dota_hero_invoker',
      localized_name: 'Invoker',
      primary_attr: 'int',
      attack_type: 'Ranged',
      roles: ['Nuker'],
      base_health: 200,
    },
    '22': {
      name: 'npc_dota_hero_zuus',
      localized_name: 'Zeus',
      primary_attr: 'int',
      attack_type: 'Ranged',
      roles: ['Nuker'],
      base_health: 200,
    },
    '128': {
      name: 'npc_dota_hero_bex',
      localized_name: 'Bex & Bogg',
      primary_attr: 'int',
      attack_type: 'Ranged',
      roles: ['Support'],
      base_health: 200,
    },
  },
  heroAbilities: {
    npc_dota_hero_antimage: { abilities: ['antimage_blink', 'generic_hidden'] },
    npc_dota_hero_invoker: { abilities: ['invoker_quas', 'generic_hidden'] },
    npc_dota_hero_zuus: { abilities: ['zuus_arc_lightning', 'generic_hidden'] },
    npc_dota_hero_bex: { abilities: ['bex_cosmic_horrors', 'generic_hidden'] },
  },
  abilityProfiles: {
    abilities: {
      antimage_blink: { tags: ['mobility'], roleMust: [1, 2] },
      invoker_alacrity_ad: { tags: ['steroid'] },
    },
  },
  heroProfiles: {
    antimage: { attackType: 'Melee', primaryAttr: 'agi', baseHealth: 120, tags: ['rc_talents'] },
    zeus: { attackType: 'Ranged', primaryAttr: 'int', baseHealth: 120, tags: [] },
  },
}

describe('patch-aware game-data builder', () => {
  it('keeps new abilities unreviewed and carries their model owner', () => {
    const data = normalizeDotaconstants(source)
    expect(data.catalog.abilities.find((item) => item.id === 'bex_cosmic_horrors')).toMatchObject({
      ownerHeroes: ['bex'],
      profileStatus: 'unreviewed',
      sourceStatus: 'present',
    })
    expect(data.catalog.abilities.find((item) => item.id === 'antimage_blink')).toMatchObject({
      ownerHeroes: ['antimage'],
      profileStatus: 'seeded_profile',
    })
  })

  it('preserves curated Ability Draft-only Invoker variants and their hero owner', () => {
    const data = normalizeDotaconstants(source)
    expect(data.catalog.abilities.find((item) => item.id === 'invoker_alacrity_ad')).toMatchObject({
      ownerHeroes: ['invoker'],
      profileStatus: 'seeded_profile',
    })
  })

  it('maps Valve internal token zuus to the stable Zeus hero identity', () => {
    const data = normalizeDotaconstants(source)
    expect(data.catalog.heroes.find((item) => item.internalName === 'zuus')).toMatchObject({ id: 'zeus' })
    expect(data.heroProfiles.profiles.find((item) => item.heroId === 'zeus')).toMatchObject({ reviewStatus: 'migrated_seed' })
  })

  it('creates a review-needed chassis profile for a new hero model', () => {
    const data = normalizeDotaconstants(source)
    expect(data.heroProfiles.profiles.find((item) => item.heroId === 'bex')).toMatchObject({
      reviewStatus: 'needs_review',
      metadata: { primaryAttr: 'int', attackType: 'Ranged', baseHealth: 200, tags: [] },
    })
  })

  it('validates catalog-to-profile references and rejects unknown owners', () => {
    const data = normalizeDotaconstants(source)
    data.catalog.abilities[0].ownerHeroes = ['missing_hero']
    const result = validateGameData(data)
    expect(result.valid).toBe(false)
    expect(result.issues.some((issue) => issue.includes('references unknown hero'))).toBe(true)
  })

  it('separates numeric hero changes and explicit ability renames', () => {
    const previous = {
      heroes: [{ id: 'antimage', stats: { baseHealth: 120 } }],
      abilities: [{ id: 'old_spell', sourceFingerprint: 'a'.repeat(64) }],
    }
    const current = {
      heroes: [{ id: 'antimage', stats: { baseHealth: 200 } }],
      abilities: [{ id: 'new_spell', sourceFingerprint: 'b'.repeat(64) }],
    }
    const result = diffCatalogs(previous, current, {
      abilities: { new_spell: ['old_spell'] },
      heroes: {},
    })
    expect(result.summary).toMatchObject({ abilitiesRenamed: 1, heroNumericChanges: 1 })
    expect(result.abilities.renamed).toEqual([{ from: 'old_spell', to: 'new_spell' }])
    expect(result.heroes.numericChanges).toEqual([{
      heroId: 'antimage',
      field: 'baseHealth',
      previous: 120,
      current: 200,
    }])
  })

  it('hashes objects canonically regardless of property order', () => {
    expect(stableStringify({ b: 2, a: 1 })).toBe(stableStringify({ a: 1, b: 2 }))
    expect(sha256({ b: 2, a: 1 })).toBe(sha256({ a: 1, b: 2 }))
  })
})