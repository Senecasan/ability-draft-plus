import { describe, expect, it } from 'vitest'
import { evaluateInnateModifiers, type InnateRule } from '@core/domain/innate-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { INNATE_HERO_CATALOG } from '@core/domain/innate-hero-catalog'
import heroMeta from '../../../../resources/data/hero_meta.json'

const exactMatchRule: InnateRule = {
  heroName: 'test_hero',
  id: 'test-exact',
  innateName: 'Test Innate',
  effect: 'custom',
  abilityNames: ['test_spell'],
  reason: 'Test-only exact ability match.',
  verifiedPatch: 'test-fixture',
  evidence: 'Test fixture only',
}

describe('INNATE_HERO_CATALOG', () => {
  it('covers every generated hero model exactly once', () => {
    const generatedHeroNames = Object.keys(heroMeta).sort()
    const catalogHeroNames = INNATE_HERO_CATALOG.map((profile) => profile.heroName).sort()

    expect(catalogHeroNames).toEqual(generatedHeroNames)
    expect(new Set(catalogHeroNames).size).toBe(generatedHeroNames.length)
    expect(INNATE_HERO_CATALOG.every((profile) => profile.verifiedPatch === '7.42a')).toBe(true)
  })

  it('includes the 7.42 innate replacements for Chaos Knight, Lycan and Nyx Assassin', () => {
    expect(INNATE_HERO_CATALOG).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ heroName: 'chaosknight', innateName: 'Ahead, Armageddon' }),
        expect.objectContaining({ heroName: 'lycan', innateName: 'Pack Hunter' }),
        expect.objectContaining({ heroName: 'nyxassassin', innateName: 'Scarab Metabolism' }),
      ]),
    )
  })
})

describe('INNATE_RULES', () => {
  it('uses unique rule ids, known hero models, and explicit evidence/selectors', () => {
    const catalogHeroes = new Set(INNATE_HERO_CATALOG.map((profile) => profile.heroName))
    const ruleKeys = INNATE_RULES.map((rule) => `${rule.heroName}:${rule.id}`)

    expect(new Set(ruleKeys).size).toBe(ruleKeys.length)
    for (const rule of INNATE_RULES) {
      expect(catalogHeroes.has(rule.heroName)).toBe(true)
      expect(rule.id.trim().length).toBeGreaterThan(0)
      expect(rule.innateName.trim().length).toBeGreaterThan(0)
      expect(rule.reason.trim().length).toBeGreaterThan(0)
      expect(rule.verifiedPatch.trim().length).toBeGreaterThan(0)
      expect(rule.evidence.trim().length).toBeGreaterThan(0)
      expect(
        (rule.abilityNames?.length ?? 0) +
          (rule.allTags?.length ?? 0) +
          (rule.anyTags?.length ?? 0),
      ).toBeGreaterThan(0)
    }
  })
})

describe('evaluateInnateModifiers', () => {
  it('returns no matches until the hero model is known', () => {
    expect(
      evaluateInnateModifiers({
        heroName: null,
        candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
        rules: [exactMatchRule],
      }),
    ).toEqual([])
  })

  it('matches exact ability names for the selected model only', () => {
    const result = evaluateInnateModifiers({
      heroName: 'test_hero',
      candidates: [
        { abilityName: 'test_spell', displayName: 'Test Spell' },
        { abilityName: 'other_spell', displayName: 'Other Spell' },
      ],
      rules: [exactMatchRule],
    })

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      heroName: 'test_hero',
      abilityName: 'test_spell',
      ruleId: 'test-exact',
      effect: 'custom',
    })
  })

  it('matches Beastmaster Inner Beast against summon-tagged abilities', () => {
    const rule = INNATE_RULES.find((item) => item.id === 'beastmaster-inner-beast-controlled-summons')
    expect(rule).toBeDefined()

    const result = evaluateInnateModifiers({
      heroName: 'beastmaster',
      candidates: [
        // These are draftable abilities from OTHER heroes; Beastmaster's own
        // abilities are not candidates when Beastmaster is the selected model.
        {
          abilityName: 'broodmother_spawn_spiderlings',
          displayName: 'Spawn Spiderlings',
          tags: new Set(['summon']),
        },
        {
          abilityName: 'chen_holy_persuasion',
          displayName: 'Holy Persuasion',
          tags: new Set(['summon']),
        },
        { abilityName: 'axe_berserkers_call', displayName: "Berserker's Call", tags: new Set(['hard_cc']) },
      ],
      rules: INNATE_RULES,
    })

    expect(result.map((match) => match.abilityName)).toEqual([
      'broodmother_spawn_spiderlings',
      'chen_holy_persuasion',
    ])
    expect(result[0]).toMatchObject({
      innateName: 'Inner Beast',
      effect: 'summon_attack_speed',
      verifiedPatch: '7.42a',
    })
  })

  it('does not claim a Lina match while damage-type tags are unavailable', () => {
    expect(INNATE_RULES.some((rule) => rule.heroName === 'lina')).toBe(false)
  })

  it('does not match rules that have no usable selector', () => {
    const invalidRule: InnateRule = {
      heroName: 'test_hero',
      id: 'empty',
      innateName: 'Unknown',
      effect: 'custom',
      reason: 'No selector',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }

    expect(
      evaluateInnateModifiers({
        heroName: 'test_hero',
        candidates: [{ abilityName: 'test_spell', displayName: 'Test Spell' }],
        rules: [invalidRule],
      }),
    ).toEqual([])
  })

  it('applies exclusions and de-duplicates the same ability/rule pair', () => {
    const summonRule: InnateRule = {
      heroName: 'test_hero',
      id: 'test-summon',
      innateName: 'Test Summon Innate',
      effect: 'summon_attack_speed',
      allTags: ['summon'],
      reason: 'Test-only summon match.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only',
    }
    const excludedRule: InnateRule = {
      ...summonRule,
      id: 'test-summon-except-hawk',
      excludedAbilityNames: ['test_hawk'],
    }
    const result = evaluateInnateModifiers({
      heroName: 'test_hero',
      candidates: [
        // Same ability can be present in both the remaining pool and drafted picks.
        { abilityName: 'test_hawk', displayName: 'Hawk', tags: new Set(['summon']) },
        { abilityName: 'test_boar', displayName: 'Boar', tags: new Set(['summon']) },
        { abilityName: 'test_hawk', displayName: 'Hawk', tags: new Set(['summon']) },
      ],
      rules: [summonRule, summonRule, excludedRule],
    })

    expect(result.map((match) => [match.abilityName, match.ruleId])).toEqual([
      ['test_hawk', 'test-summon'],
      ['test_boar', 'test-summon'],
      ['test_boar', 'test-summon-except-hawk'],
    ])
  })
})