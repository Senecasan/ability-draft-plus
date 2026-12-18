import { describe, it, expect } from 'vitest'
import { applyModelTileFallback, identifyHeroModels } from '@core/domain/hero-identification'
import type { HeroLookup } from '@core/domain/types'
import type { SlotCoordinate } from '@shared/types'
import type { ModelTileMatch } from '@shared/types/ml'

function makeCoord(heroOrder: number): SlotCoordinate {
  return { x: 0, y: 0, width: 64, height: 64, hero_order: heroOrder }
}

const mockHeroLookup: HeroLookup = {
  getAllShifts() {
    return []
  },
  getByName(heroName: string) {
    const map: Record<string, { heroId: number; displayName: string }> = {
      lina: { heroId: 1, displayName: 'Lina' },
      antimage: { heroId: 2, displayName: 'Anti-Mage' },
    }
    return map[heroName] ?? null
  },
  getByAbilityName(abilityName: string) {
    const map: Record<
      string,
      { heroId: number; heroName: string; heroDisplayName: string | null }
    > = {
      firestorm: { heroId: 1, heroName: 'lina', heroDisplayName: 'Lina' },
      blink: { heroId: 2, heroName: 'antimage', heroDisplayName: 'Anti-Mage' },
    }
    return map[abilityName] ?? null
  },
  getById(heroId: number) {
    const map: Record<
      number,
      {
        heroId: number
        name: string
        displayName: string
        winrate: number | null
        highSkillWinrate: number | null
        pickRate: number | null
        hsPickRate: number | null
      }
    > = {
      1: {
        heroId: 1,
        name: 'lina',
        displayName: 'Lina',
        winrate: 0.52,
        highSkillWinrate: 0.54,
        pickRate: 15,
        hsPickRate: 12,
      },
      2: {
        heroId: 2,
        name: 'antimage',
        displayName: 'Anti-Mage',
        winrate: 0.48,
        highSkillWinrate: 0.50,
        pickRate: 20,
        hsPickRate: 18,
      },
    }
    return map[heroId] ?? null
  },
}

describe('identifyHeroModels', () => {
  it('identifies a hero from its defining ability', () => {
    const result = identifyHeroModels(
      [{ name: 'firestorm', confidence: 0.95, hero_order: 0 }],
      [makeCoord(0)],
      mockHeroLookup,
    )
    expect(result).toHaveLength(1)
    expect(result[0].heroName).toBe('lina')
    expect(result[0].heroDisplayName).toBe('Lina')
    expect(result[0].dbHeroId).toBe(1)
    expect(result[0].winrate).toBe(0.52)
    expect(result[0].identificationConfidence).toBe(0.95)
  })

  it('returns Unknown Hero when ability name is null', () => {
    const result = identifyHeroModels(
      [{ name: null, confidence: 0.3, hero_order: 0 }],
      [makeCoord(0)],
      mockHeroLookup,
    )
    expect(result[0].heroDisplayName).toBe('Unknown Hero')
    expect(result[0].dbHeroId).toBeNull()
    expect(result[0].identificationConfidence).toBe(0)
  })

  it('returns Unknown Hero when ability not found in DB', () => {
    const result = identifyHeroModels(
      [{ name: 'nonexistent_ability', confidence: 0.92, hero_order: 0 }],
      [makeCoord(0)],
      mockHeroLookup,
    )
    expect(result[0].heroDisplayName).toBe('Unknown Hero')
    expect(result[0].dbHeroId).toBeNull()
  })

  it('returns Unknown Hero for model coords without matching defining ability', () => {
    const result = identifyHeroModels(
      [{ name: 'firestorm', confidence: 0.95, hero_order: 0 }],
      [makeCoord(0), makeCoord(1)],
      mockHeroLookup,
    )
    expect(result).toHaveLength(2)
    expect(result[0].heroDisplayName).toBe('Lina')
    expect(result[1].heroDisplayName).toBe('Unknown Hero')
  })

  it('handles multiple heroes preserving order from modelCoords', () => {
    const result = identifyHeroModels(
      [
        { name: 'blink', confidence: 0.91, hero_order: 1 },
        { name: 'firestorm', confidence: 0.95, hero_order: 0 },
      ],
      [makeCoord(0), makeCoord(1)],
      mockHeroLookup,
    )
    expect(result[0].heroName).toBe('lina')
    expect(result[1].heroName).toBe('antimage')
  })

  it('handles empty hero defining abilities', () => {
    const result = identifyHeroModels(
      [],
      [makeCoord(0), makeCoord(1)],
      mockHeroLookup,
    )
    expect(result).toHaveLength(2)
    expect(result[0].heroDisplayName).toBe('Unknown Hero')
    expect(result[1].heroDisplayName).toBe('Unknown Hero')
  })

  it('handles empty model coords', () => {
    const result = identifyHeroModels(
      [{ name: 'firestorm', confidence: 0.95, hero_order: 0 }],
      [],
      mockHeroLookup,
    )
    expect(result).toHaveLength(0)
  })

  it('returns Unknown Hero when hero lookup returns null for getById', () => {
    const partialLookup: HeroLookup = {
      getByAbilityName() {
        return { heroId: 999, heroName: 'missing', heroDisplayName: null }
      },
      getById() {
        return null
      },
    }
    const result = identifyHeroModels(
      [{ name: 'some_ability', confidence: 0.95, hero_order: 0 }],
      [makeCoord(0)],
      partialLookup,
    )
    expect(result[0].heroDisplayName).toBe('Unknown Hero')
    expect(result[0].dbHeroId).toBeNull()
  })
})


describe('applyModelTileFallback', () => {
  function makeMatch(
    heroOrder: number,
    name: string,
    score = 0.94,
    margin: number | null = 0.08,
  ): ModelTileMatch {
    return {
      heroOrder,
      name,
      score,
      bestName: name,
      secondName: 'lina',
      margin,
    }
  }

  it('identifies an unknown hero from a high-confidence, high-margin tile', () => {
    const unknown = identifyHeroModels([], [makeCoord(0)], mockHeroLookup)
    const result = applyModelTileFallback(
      unknown,
      [makeMatch(0, 'antimage')],
      mockHeroLookup,
    )

    expect(result[0]).toMatchObject({
      heroName: 'antimage',
      heroDisplayName: 'Anti-Mage',
      dbHeroId: 2,
      identificationConfidence: 0.94,
    })
  })

  it('never overrides a hero already identified by its defining ability', () => {
    const byAbility = identifyHeroModels(
      [{ name: 'firestorm', confidence: 0.97, hero_order: 0 }],
      [makeCoord(0)],
      mockHeroLookup,
    )
    const result = applyModelTileFallback(
      byAbility,
      [makeMatch(0, 'antimage')],
      mockHeroLookup,
    )

    expect(result[0].heroName).toBe('lina')
    expect(result[0].identificationConfidence).toBe(0.97)
  })

  it('rejects weak, ambiguous, single-candidate, and database-unknown matches', () => {
    const coords = [makeCoord(0), makeCoord(1), makeCoord(2), makeCoord(3)]
    const unknown = identifyHeroModels([], coords, mockHeroLookup)
    const result = applyModelTileFallback(
      unknown,
      [
        makeMatch(0, 'antimage', 0.84, 0.2),
        makeMatch(1, 'antimage', 0.94, 0.02),
        { ...makeMatch(2, 'antimage'), margin: null, secondName: null },
        makeMatch(3, 'not_in_database'),
      ],
      mockHeroLookup,
    )

    expect(result.every((model) => model.heroDisplayName === 'Unknown Hero')).toBe(true)
    expect(result.every((model) => model.dbHeroId === null)).toBe(true)
  })
})


describe('model-tile alias margin', () => {
  it('rejects a margin between two directory aliases of the same hero', () => {
    const unknown = identifyHeroModels([], [makeCoord(0)], mockHeroLookup)
    const result = applyModelTileFallback(
      unknown,
      [
        {
          heroOrder: 0,
          name: 'antimage',
          score: 0.96,
          bestName: 'antimage',
          secondName: 'anti_mage',
          margin: 0.12,
        },
      ],
      mockHeroLookup,
    )

    expect(result[0].heroDisplayName).toBe('Unknown Hero')
  })
})
