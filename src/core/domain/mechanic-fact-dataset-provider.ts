import type { MechanicFactsLookup } from './types'
import type { MechanicFactDataset, MechanicalFact } from './mechanic-fact-model'
import { validateMechanicFactDataset } from './mechanic-fact-validator'
import type { CurrentDotaPatchSnapshot } from './current-dota-patch'

export interface MechanicFactDatasetLookup {
  lookup: MechanicFactsLookup
  abilityCount: number
  factCount: number
  /** Hero-model innate facts are not part of the current shipped ability dataset. */
  heroModelFactsAvailable: false
}

export type CurrentPatchSnapshotReader = () => CurrentDotaPatchSnapshot

/**
 * Index a validated local fact dataset for runtime lookup. Ability-grant facts
 * remain attached to their source ability. Hero innate/model facts are
 * intentionally not synthesized from the InnateRule registry.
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
  for (const fact of dataset.facts) {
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

  return {
    lookup: {
      getAbilityFacts: (abilityName) => byAbility.get(abilityName),
      getCurrentPatch: () => {
        const snapshot = getCurrentPatchSnapshot()
        return snapshot.state === 'known' ? snapshot.version : null
      },
      // Do not define getHeroModelFacts until actual model-owned MechanicalFacts
      // exist in the shipped dataset. Runtime coverage must continue to say unavailable.
    },
    abilityCount: byAbility.size,
    factCount: dataset.facts.length,
    heroModelFactsAvailable: false,
  }
}
