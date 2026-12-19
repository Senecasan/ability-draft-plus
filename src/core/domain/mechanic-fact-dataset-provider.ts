import type { MechanicFactsLookup } from './types'
import type { MechanicFactDataset, MechanicalFact } from './mechanic-fact-model'
import { validateMechanicFactDataset } from './mechanic-fact-validator'
import type { CurrentDotaPatchSnapshot } from './current-dota-patch'

export interface MechanicFactDatasetLookup {
  lookup: MechanicFactsLookup
  abilityCount: number
  factCount: number
  /** Number of canonical facts owned by hero models. */
  heroModelFactCount: number
  /** Number of hero models represented by at least one canonical fact. */
  heroModelCount: number
  /** True when model-owned facts exist; this does not imply full roster coverage. */
  heroModelFactsAvailable: boolean
}

export type CurrentPatchSnapshotReader = () => CurrentDotaPatchSnapshot

/**
 * Index a validated local fact dataset by ability and hero-model ownership.
 * Hero facts are read only from explicit hero_innate / hero_model_adaptation
 * records; they are never synthesized from legacy InnateRule selectors.
 */
export function createMechanicFactDatasetLookup(
  dataset: MechanicFactDataset,
  getCurrentPatchSnapshot: CurrentPatchSnapshotReader,
): MechanicFactDatasetLookup {
  const validation = validateMechanicFactDataset(dataset)
  if (!validation.valid) {
    throw new Error(
      `Cannot create mechanic lookup from an invalid dataset: ${validation.issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join('; ')}`,
    )
  }

  const byAbility = new Map<string, MechanicalFact[]>()
  const byHeroModel = new Map<string, MechanicalFact[]>()
  for (const fact of dataset.facts) {
    if (fact.source.kind === 'hero_innate' || fact.source.kind === 'hero_model_adaptation') {
      const heroName = fact.source.heroName
      if (!heroName) {
        throw new Error(`Model-owned mechanic fact ${fact.id} has no heroName.`)
      }
      const current = byHeroModel.get(heroName) ?? []
      current.push(fact)
      byHeroModel.set(heroName, current)
      continue
    }

    if (
      fact.source.kind !== 'ability' &&
      fact.source.kind !== 'ability_grant' &&
      fact.source.kind !== 'ability_variant'
    ) {
      continue
    }
    const current = byAbility.get(fact.source.name) ?? []
    current.push(fact)
    byAbility.set(fact.source.name, current)
  }

  const lookup: MechanicFactsLookup = {
    getAbilityFacts: (abilityName) => byAbility.get(abilityName),
    getCurrentPatch: () => {
      const snapshot = getCurrentPatchSnapshot()
      return snapshot.state === 'known' ? snapshot.version : null
    },
    getCurrentPatchSnapshot,
    ...(byHeroModel.size > 0
      ? { getHeroModelFacts: (heroName: string) => byHeroModel.get(heroName) }
      : {}),
  }

  return {
    lookup,
    abilityCount: byAbility.size,
    factCount: dataset.facts.length,
    heroModelFactCount: [...byHeroModel.values()].reduce((total, facts) => total + facts.length, 0),
    heroModelCount: byHeroModel.size,
    heroModelFactsAvailable: byHeroModel.size > 0,
  }
}
