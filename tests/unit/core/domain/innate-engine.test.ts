import { describe, expect, it } from 'vitest'
import { evaluateInnateModifiers, type InnateRule } from '@core/domain/innate-engine'

const rules: InnateRule[] = [
  {
    heroName: 'lina',
    id: 'lina-spell-damage',
    innateName: 'Flame Cloak',
    effect: 'spell_damage',
    abilityNames: ['laguna_blade'],
    reason: 'This innate modifier increases the impact of the listed spell.',
    verifiedPatch: 'test-patch',
    evidence: 'Test fixture only',
  },
  {
    heroName: 'beastmaster',
    id: 'beastmaster-summons',
    innateName: 'Wild Hunt',
    effect: 'summon_attack_speed',
    allTags: ['summon'],
    reason: 'This innate modifier benefits abilities tagged as summons.',
    verifiedPatch: 'test-patch',
    evidence: 'Test fixture only',
  },
]

describe('evaluateInnateModifiers', () => {
  it('returns no matches until the hero model is known', () => {
    expect(
      evaluateInnateModifiers({
        heroName: null,
        candidates: [{ abilityName: 'laguna_blade', displayName: 'Laguna Blade' }],
        rules,
      }),
    ).toEqual([])
  })

  it('matches exact ability names for the selected model only', () => {
    const result = evaluateInnateModifiers({
      heroName: 'lina',
      candidates: [
        { abilityName: 'laguna_blade', displayName: 'Laguna Blade' },
        { abilityName: 'dragon_slave', displayName: 'Dragon Slave' },
      ],
      rules,
    })

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      heroName: 'lina',
      abilityName: 'laguna_blade',
      ruleId: 'lina-spell-damage',
      effect: 'spell_damage',
    })
  })

  it('matches tag-driven rules for abilities with summon mechanics', () => {
    const result = evaluateInnateModifiers({
      heroName: 'beastmaster',
      candidates: [
        { abilityName: 'hawk', displayName: 'Hawk', tags: new Set(['summon']) },
        { abilityName: 'roar', displayName: 'Roar', tags: new Set(['hard_cc']) },
      ],
      rules,
    })

    expect(result).toHaveLength(1)
    expect(result[0].abilityName).toBe('hawk')
    expect(result[0].effect).toBe('summon_attack_speed')
  })

  it('does not match rules that have no usable selector', () => {
    const invalidRule: InnateRule = {
      heroName: 'lina',
      id: 'empty',
      innateName: 'Unknown',
      effect: 'custom',
      reason: 'No selector',
      verifiedPatch: 'test-patch',
      evidence: 'Test fixture only',
    }

    expect(
      evaluateInnateModifiers({
        heroName: 'lina',
        candidates: [{ abilityName: 'laguna_blade', displayName: 'Laguna Blade' }],
        rules: [invalidRule],
      }),
    ).toEqual([])
  })

  it('applies exclusions and does not duplicate identical rule matches', () => {
    const excludedRule: InnateRule = {
      ...rules[1],
      id: 'summons-except-hawk',
      excludedAbilityNames: ['hawk'],
    }
    const result = evaluateInnateModifiers({
      heroName: 'beastmaster',
      candidates: [
        { abilityName: 'hawk', displayName: 'Hawk', tags: new Set(['summon']) },
        { abilityName: 'boar', displayName: 'Boar', tags: new Set(['summon']) },
      ],
      rules: [rules[1], rules[1], excludedRule],
    })

    expect(result.map((match) => [match.abilityName, match.ruleId])).toEqual([
      ['hawk', 'beastmaster-summons'],
      ['boar', 'beastmaster-summons'],
      ['boar', 'summons-except-hawk'],
    ])
  })
})
