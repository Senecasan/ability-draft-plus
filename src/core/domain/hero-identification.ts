import type { SlotCoordinate } from '@shared/types'
import { MODEL_TILE_MATCH_MIN_MARGIN, MODEL_TILE_MATCH_MIN_NCC } from '@shared/constants/thresholds'
import type { ModelTileMatch } from '@shared/types/ml'
import type { HeroLookup, IdentifiedHeroModel } from './types'

// @DEV-GUIDE: Identifies which hero each "model slot" in the draft represents.
// In Dota 2 Ability Draft, each player has a random hero. The hero is identified by
// its "hero-defining ability" -- the ability at ability_order === 2 in the draft grid.
// The ML model classifies this ability icon, then this function looks up which hero owns it.

/**
 * Identify heroes from their defining abilities (ability_order === 2).
 * For each hero-defining ability with a non-null name, looks up the hero in the DB.
 * Returns an array of identified hero models matching modelCoords order,
 * with "Unknown Hero" fallback for unidentified slots.
 */
/** Name given to a pool hero whose defining ability was not recognized. */
export const UNKNOWN_MODEL_PREFIX = 'unknown_model_'

/** True for a pool entry the scan could not identify (see identifyHeroModels). */
export function isUnidentifiedModel(heroName: string | null): boolean {
  return heroName === null || heroName.startsWith(UNKNOWN_MODEL_PREFIX)
}

export function identifyHeroModels(
  heroDefiningAbilities: Array<{
    name: string | null
    confidence: number
    hero_order: number
  }>,
  modelCoords: SlotCoordinate[],
  heroLookup: HeroLookup,
): IdentifiedHeroModel[] {
  const identifiedMap = new Map<number, IdentifiedHeroModel>()

  for (const ability of heroDefiningAbilities) {
    if (!ability.name) continue

    const heroIdentity = heroLookup.getByAbilityName(ability.name)
    if (!heroIdentity) continue

    const fullHero = heroLookup.getById(heroIdentity.heroId)
    if (!fullHero) continue

    identifiedMap.set(ability.hero_order, {
      heroOrder: ability.hero_order,
      heroName: fullHero.name,
      heroDisplayName: fullHero.displayName,
      dbHeroId: fullHero.heroId,
      winrate: fullHero.winrate,
      highSkillWinrate: fullHero.highSkillWinrate,
      pickRate: fullHero.pickRate,
      hsPickRate: fullHero.hsPickRate,
      identificationConfidence: ability.confidence,
      identificationSource: 'hero_defining_ability',
    })
  }

  return modelCoords.map((coord) => {
    const matched = identifiedMap.get(coord.hero_order)
    if (matched) return matched
    return {
      heroOrder: coord.hero_order,
      heroName: `${UNKNOWN_MODEL_PREFIX}${coord.hero_order}`,
      heroDisplayName: 'Unknown Hero',
      dbHeroId: null,
      winrate: null,
      highSkillWinrate: null,
      pickRate: null,
      hsPickRate: null,
      identificationConfidence: 0,
    }
  })
}

/**
 * Fill only unresolved model slots from high-confidence portrait templates.
 * Defining-ability identity always wins; model tiles are an independent fallback.
 */
export function applyModelTileFallback(
  heroModels: IdentifiedHeroModel[],
  matches: readonly ModelTileMatch[] | undefined,
  heroLookup: HeroLookup,
): IdentifiedHeroModel[] {
  if (!matches || matches.length === 0) return heroModels

  const matchesByOrder = new Map<number, ModelTileMatch>()
  for (const match of matches) {
    if (
      !Number.isInteger(match.heroOrder) ||
      match.name === null ||
      !/^[a-z0-9_]+$/.test(match.name) ||
      match.bestName !== match.name ||
      !Number.isFinite(match.score) ||
      match.score < MODEL_TILE_MATCH_MIN_NCC ||
      match.margin === null ||
      !Number.isFinite(match.margin) ||
      match.margin < MODEL_TILE_MATCH_MIN_MARGIN ||
      match.secondName === null ||
      !/^[a-z0-9_]+$/.test(match.secondName) ||
      match.secondName.replace(/_/g, '') === match.name.replace(/_/g, '')
    ) {
      continue
    }
    if (matchesByOrder.has(match.heroOrder)) {
      matchesByOrder.delete(match.heroOrder)
      continue
    }
    matchesByOrder.set(match.heroOrder, match)
  }

  return heroModels.map((model) => {
    if (!isUnidentifiedModel(model.heroName)) return model

    const match = matchesByOrder.get(model.heroOrder)
    if (!match || match.name === null) return model

    // DB hero names intentionally omit underscores (e.g. queenofpain).
    const heroIdentity = heroLookup.getByName(match.name.replace(/_/g, ''))
    if (!heroIdentity) return model

    const hero = heroLookup.getById(heroIdentity.heroId)
    if (!hero) return model

    return {
      heroOrder: model.heroOrder,
      heroName: hero.name,
      heroDisplayName: hero.displayName,
      dbHeroId: hero.heroId,
      winrate: hero.winrate,
      highSkillWinrate: hero.highSkillWinrate,
      pickRate: hero.pickRate,
      hsPickRate: hero.hsPickRate,
      identificationConfidence: match.score,
      identificationSource: 'model_tile',
    }
  })
}
