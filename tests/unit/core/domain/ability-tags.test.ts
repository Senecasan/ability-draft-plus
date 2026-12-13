import { describe, it, expect } from 'vitest'
import abilityTagsData from '../../../../resources/data/ability_tags.json'
import heroMetaData from '../../../../resources/data/hero_meta.json'
import {
  parseAbilityTagsDataset,
  parseHeroMeta,
  isInertOnModel,
  TAG_VOCABULARY,
  type AbilityTag,
} from '@core/domain/ability-tags'

describe('parseAbilityTagsDataset', () => {
  it('parses a valid dataset into tag sets', () => {
    const parsed = parseAbilityTagsDataset({
      version: 1,
      abilities: {
        sven_great_cleave: { tags: ['farm_tool', 'steroid', 'melee_only', 'aoe'] },
        chaos_knight_chaos_bolt: { tags: ['hard_cc'] },
        empty_one: { tags: [] },
      },
    })!

    expect(parsed.tagsByAbility.size).toBe(3)
    expect(parsed.tagsByAbility.get('sven_great_cleave')!.has('melee_only')).toBe(true)
    expect(parsed.tagsByAbility.get('empty_one')!.size).toBe(0)
    expect(parsed.droppedTags).toEqual([])
  })

  it('drops unknown tags instead of failing (newer dataset, older app)', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: { x: { tags: ['hard_cc', 'brand_new_tag'] } },
    })!

    expect([...parsed.tagsByAbility.get('x')!]).toEqual(['hard_cc'])
    expect(parsed.droppedTags).toEqual(['brand_new_tag'])
  })

  it('returns null for structurally invalid input', () => {
    expect(parseAbilityTagsDataset(null)).toBeNull()
    expect(parseAbilityTagsDataset('nope')).toBeNull()
    expect(parseAbilityTagsDataset({})).toBeNull()
  })

  it('parses requires dependency gates; junk dropped, empty omitted', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: {
        luna_eclipse: { tags: [], requires: ['luna_lucent_beam'] },
        nevermore_requiem: { tags: [], requires: ['model:nevermore'] },
        junk: { tags: [], requires: [42, '', 'ok_one', 'ok_one'] },
        none: { tags: [] },
        empty: { tags: [], requires: [] },
      },
    })!

    expect(parsed.requiresByAbility.get('luna_eclipse')).toEqual(['luna_lucent_beam'])
    expect(parsed.requiresByAbility.get('nevermore_requiem')).toEqual(['model:nevermore'])
    expect(parsed.requiresByAbility.get('junk')).toEqual(['ok_one'])
    expect(parsed.requiresByAbility.has('none')).toBe(false)
    expect(parsed.requiresByAbility.has('empty')).toBe(false)
  })

  it('parses round-5 fields: combos like requires, viaUpgrade and with validated against the entry tags', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: {
        axe_counter_helix: { tags: ['aoe'], combos: ['axe_berserkers_call', '', 7, 'axe_berserkers_call'] },
        rubick_telekinesis: {
          tags: ['hard_cc', 'save_ally'],
          viaUpgrade: { save_ally: 'shard', hard_cc: 'talent', nuke: 'scepter' },
        },
        spirit_breaker_nether_strike: {
          tags: ['hard_cc', 'mobility'],
          with: { hard_cc: ['spirit_breaker_greater_bash', ''], mobility: [], nuke: ['x'] },
        },
        plain: { tags: ['nuke'], combos: [], viaUpgrade: [], with: 'nope' },
      },
    })!

    expect(parsed.combosByAbility.get('axe_counter_helix')).toEqual(['axe_berserkers_call'])
    expect(parsed.combosByAbility.has('plain')).toBe(false)
    const via = parsed.viaUpgradeByAbility.get('rubick_telekinesis')!
    expect([...via]).toEqual([['save_ally', 'shard']])
    expect(parsed.viaUpgradeByAbility.has('plain')).toBe(false)
    const cond = parsed.withByAbility.get('spirit_breaker_nether_strike')!
    expect([...cond]).toEqual([['hard_cc', ['spirit_breaker_greater_bash']]])
    expect(parsed.withByAbility.has('plain')).toBe(false)
  })

  it('accepts only explicitly verified and complete damage profiles', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: {
        verified: {
          tags: ['teamfight_ult'],
          damage: {
            types: ['magical'], mechanisms: ['periodic'], verified: true,
            source: 'valve_kv', sourcePatch: '7.42a', evidence: 'npc_abilities.txt#verified',
          },
        },
        noConditionalTags: {
          damage: {
            types: ['physical'], mechanisms: ['direct'], verified: true,
            source: 'dotaconstants', sourcePatch: '7.42a', evidence: 'abilities.json#verified',
          },
        },
        mixed: {
          tags: [],
          damage: {
            types: ['physical', 'pure'], mechanisms: ['direct', 'attack_modifier'], verified: true,
            source: 'manual_review', sourcePatch: '7.42a', evidence: 'review:case-001',
          },
        },
        unverified: { tags: ['nuke'], damage: { types: ['magical'], mechanisms: ['direct'], verified: false } },
        incomplete: { tags: [], damage: { types: ['magical'], mechanisms: [], verified: true } },
        malformed: { tags: [], damage: { types: ['lightning'], mechanisms: ['unknown'], verified: true } },
        partiallyMalformed: {
          tags: [],
          damage: {
            types: ['magical', 'unknown'], mechanisms: ['direct'], verified: true,
            source: 'valve_kv', sourcePatch: '7.42a', evidence: 'npc_abilities.txt#partial',
          },
        },
        partiallyMalformedMechanism: {
          tags: [],
          damage: {
            types: ['magical'], mechanisms: ['direct', 'unknown'], verified: true,
            source: 'valve_kv', sourcePatch: '7.42a', evidence: 'npc_abilities.txt#partial',
          },
        },
        noProvenance: { tags: [], damage: { types: ['magical'], mechanisms: ['direct'], verified: true } },
        unknownSource: {
          tags: [],
          damage: {
            types: ['magical'], mechanisms: ['direct'], verified: true,
            source: 'community_guess', sourcePatch: '7.42a', evidence: 'unverified',
          },
        },
        blankEvidence: {
          tags: [],
          damage: {
            types: ['magical'], mechanisms: ['direct'], verified: true,
            source: 'valve_kv', sourcePatch: '7.42a', evidence: '   ',
          },
        },
      },
    })!

    expect([...parsed.damageByAbility.get('verified')!.types]).toEqual(['magical'])
    expect([...parsed.damageByAbility.get('verified')!.mechanisms]).toEqual(['periodic'])
    expect([...parsed.damageByAbility.get('mixed')!.types]).toEqual(['physical', 'pure'])
    expect([...parsed.damageByAbility.get('noConditionalTags')!.types]).toEqual(['physical'])
    expect(parsed.tagsByAbility.has('noConditionalTags')).toBe(true)
    expect(parsed.tagsByAbility.get('noConditionalTags')!.size).toBe(0)
    expect(parsed.damageByAbility.get('verified')!.source).toBe('valve_kv')
    expect(parsed.damageByAbility.get('verified')!.sourcePatch).toBe('7.42a')
    expect(parsed.damageByAbility.has('unverified')).toBe(false)
    expect(parsed.damageByAbility.has('incomplete')).toBe(false)
    expect(parsed.damageByAbility.has('malformed')).toBe(false)
    expect(parsed.damageByAbility.has('partiallyMalformed')).toBe(false)
    expect(parsed.damageByAbility.has('partiallyMalformedMechanism')).toBe(false)
    expect(parsed.damageByAbility.has('noProvenance')).toBe(false)
    expect(parsed.damageByAbility.has('unknownSource')).toBe(false)
    expect(parsed.damageByAbility.has('blankEvidence')).toBe(false)
  })

  it('parses roleAvoid never-recommend positions like roleMust', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: {
        meepo_ransack: { tags: [], roleAvoid: [1, 2, 3, 4, 5] },
        partial: { tags: [], roleAvoid: [4, 5, 9] },
        none: { tags: [] },
      },
    })!

    expect([...parsed.roleAvoidByAbility.get('meepo_ransack')!]).toEqual([1, 2, 3, 4, 5])
    expect([...parsed.roleAvoidByAbility.get('partial')!]).toEqual([4, 5])
    expect(parsed.roleAvoidByAbility.has('none')).toBe(false)
  })

  it('parses curated roleMust positions; invalid values dropped, empty omitted', () => {
    const parsed = parseAbilityTagsDataset({
      abilities: {
        disruptor_glimpse: { tags: ['initiation', 'setup_cc'], roleMust: [4, 5] },
        junk_positions: { tags: [], roleMust: [0, 6, 2.5, 'five', 3] },
        all_junk: { tags: [], roleMust: [99] },
        no_role_must: { tags: ['nuke'] },
      },
    })!

    expect([...parsed.roleMustByAbility.get('disruptor_glimpse')!]).toEqual([4, 5])
    expect([...parsed.roleMustByAbility.get('junk_positions')!]).toEqual([3])
    expect(parsed.roleMustByAbility.has('all_junk')).toBe(false)
    expect(parsed.roleMustByAbility.has('no_role_must')).toBe(false)
  })

  it('vocabulary matches the build script contract (25 tags)', () => {
    expect(TAG_VOCABULARY).toHaveLength(40)
    expect(new Set(TAG_VOCABULARY).size).toBe(40)
  })
})

describe('parseHeroMeta', () => {
  it('parses attributes; junk fields become undefined, never fatal', () => {
    const meta = parseHeroMeta({
      lina: {
        attackType: 'Ranged', primaryAttr: 'int',
        baseStr: 18, baseAgi: 23, baseInt: 25,
        strGain: 2.2, agiGain: 2.3, intGain: 3.7,
        attackRange: 670, attackRate: 1.6, moveSpeed: 300,
        baseArmor: 1, baseHealth: 120, baseMana: 75,
      },
      sven: { attackType: 'Melee' },
      broken: { attackType: 42, strGain: 'lots' },
    })!

    expect(meta.get('lina')!.attackType).toBe('Ranged')
    expect(meta.get('lina')!.intGain).toBe(3.7)
    expect(meta.get('lina')!.attackRange).toBe(670)
    expect(meta.get('lina')!.attackRate).toBe(1.6)
    expect(meta.get('lina')!.moveSpeed).toBe(300)
    expect(meta.get('sven')!.attackRange).toBeUndefined()
    expect(meta.get('sven')!.attackType).toBe('Melee')
    expect(meta.get('sven')!.strGain).toBeUndefined()
    expect(meta.get('broken')!.attackType).toBeUndefined()
    expect(meta.get('broken')!.strGain).toBeUndefined()
  })

  it('parses hero tags (unknown dropped) and hero roleMust/roleAvoid', () => {
    const meta = parseHeroMeta({
      nevermore: { attackType: 'Ranged', tags: ['innate_offense', 'not_a_tag'], roleMust: [2] },
      drowranger: { attackType: 'Ranged', tags: ['innate_team'], roleAvoid: [4, 5, 7] },
      sven: { attackType: 'Melee', tags: [], roleMust: [0, 9] },
    })!

    expect([...meta.get('nevermore')!.tags!]).toEqual(['innate_offense'])
    expect([...meta.get('nevermore')!.roleMust!]).toEqual([2])
    expect([...meta.get('drowranger')!.roleAvoid!]).toEqual([4, 5])
    expect(meta.get('sven')!.tags).toBeUndefined()
    expect(meta.get('sven')!.roleMust).toBeUndefined()
    expect(meta.get('sven')!.roleAvoid).toBeUndefined()
  })

  it('returns null for invalid input', () => {
    expect(parseHeroMeta(null)).toBeNull()
  })
})

describe('isInertOnModel', () => {
  const tags = (...t: AbilityTag[]) => new Set<AbilityTag>(t)

  it('flags melee-only abilities on ranged models and vice versa', () => {
    expect(isInertOnModel(tags('melee_only', 'steroid'), 'Ranged')).toBe(true)
    expect(isInertOnModel(tags('melee_only'), 'Melee')).toBe(false)
    expect(isInertOnModel(tags('ranged_only'), 'Melee')).toBe(true)
    expect(isInertOnModel(tags('ranged_only'), 'Ranged')).toBe(false)
  })

  it('never flags without tags or without a known attack type', () => {
    expect(isInertOnModel(undefined, 'Ranged')).toBe(false)
    expect(isInertOnModel(tags('melee_only'), undefined)).toBe(false)
    expect(isInertOnModel(tags('nuke'), 'Ranged')).toBe(false)
  })

  it('the candidate is never inert on its own native model (Wukong on MK)', () => {
    expect(isInertOnModel(tags('ranged_only'), 'Melee', { nativeToModel: true })).toBe(false)
    expect(isInertOnModel(tags('melee_only'), 'Ranged', { nativeToModel: true })).toBe(false)
    expect(isInertOnModel(tags('ranged_only'), 'Melee', { nativeToModel: false })).toBe(true)
  })

  it('a drafted grants_ranged pick waives ranged_only on melee, not melee_only on ranged', () => {
    expect(isInertOnModel(tags('ranged_only'), 'Melee', { picksGrantRanged: true })).toBe(false)
    expect(isInertOnModel(tags('ranged_only'), 'Melee', { picksGrantRanged: false })).toBe(true)
    // nothing grants melee — the melee_only filter has no symmetric waiver
    expect(isInertOnModel(tags('melee_only'), 'Ranged', { picksGrantRanged: true })).toBe(true)
  })
})


describe('generated ability tag dataset integrity', () => {
  const dataset = abilityTagsData as {
    vocab: string[]
    mechanicalVocab: string[]
    abilities: Record<
      string,
      {
        tags?: string[]
        requires?: string[]
        combos?: string[]
        with?: Record<string, string[]>
        viaUpgrade?: Record<string, string>
        damage?: { types?: string[]; mechanisms?: string[]; verified?: boolean; source?: string; sourcePatch?: string; evidence?: string }
      }
    >
  }
  const abilityNames = new Set(Object.keys(dataset.abilities))
  const heroNames = new Set(Object.keys(heroMetaData))
  const vocabulary = new Set([...dataset.vocab, ...dataset.mechanicalVocab])

  it('keeps the generated vocabulary in sync with the runtime parser', () => {
    expect([...vocabulary].sort()).toEqual([...TAG_VOCABULARY].sort())
  })

  it('parses every generated ability without silently dropping tags or metadata', () => {
    const parsed = parseAbilityTagsDataset(abilityTagsData)

    expect(parsed).not.toBeNull()
    expect(parsed!.droppedTags).toEqual([])
    expect(parsed!.tagsByAbility.size).toBe(Object.keys(dataset.abilities).length)

    for (const [abilityName, entry] of Object.entries(dataset.abilities)) {
      expect(Array.isArray(entry.tags), abilityName).toBe(true)
      expect(new Set(entry.tags).size, abilityName).toBe(entry.tags.length)
      expect(parsed!.tagsByAbility.has(abilityName), abilityName).toBe(true)
    }
  })

  it('keeps every declared ability, model and tag dependency resolvable', () => {
    for (const [abilityName, entry] of Object.entries(dataset.abilities)) {
      for (const dependency of entry.requires ?? []) {
        if (dependency.startsWith('model:')) {
          expect(heroNames.has(dependency.slice('model:'.length)), abilityName).toBe(true)
        } else if (dependency.startsWith('tag:')) {
          expect(vocabulary.has(dependency.slice('tag:'.length)), abilityName).toBe(true)
        } else {
          expect(abilityNames.has(dependency), abilityName).toBe(true)
        }
      }

      for (const dependency of entry.combos ?? []) {
        if (dependency.startsWith('model:')) {
          expect(heroNames.has(dependency.slice('model:'.length)), abilityName).toBe(true)
        } else {
          expect(abilityNames.has(dependency), abilityName).toBe(true)
        }
      }

      for (const [tag, dependencies] of Object.entries(entry.with ?? {})) {
        expect((entry.tags ?? []).includes(tag), abilityName).toBe(true)
        expect(dependencies.length, abilityName + ':' + tag).toBeGreaterThan(0)
        for (const dependency of dependencies) {
          expect(abilityNames.has(dependency), abilityName + ':' + tag).toBe(true)
        }
      }

      if (entry.damage?.verified === true) {
        expect(parsed!.damageByAbility.has(abilityName), abilityName).toBe(true)
      }

      for (const [tag, upgrade] of Object.entries(entry.viaUpgrade ?? {})) {
        expect((entry.tags ?? []).includes(tag), abilityName).toBe(true)
        expect(['shard', 'scepter']).toContain(upgrade)
      }
    }
  })
})
