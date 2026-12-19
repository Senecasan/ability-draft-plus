import type { MechanicFactDataset, MechanicalFact } from './mechanic-fact-model'

const ABILITY_FACT_SOURCE_KINDS = new Set<MechanicalFact['source']['kind']>([
  'ability',
  'ability_grant',
  'ability_variant',
])

export interface MechanicAbilityDependencyReference {
  /** Fact containing the dependency declaration. */
  dependentFactId: string
  dependentAbilityName: string
  /** Ability name required by the relationship or required-ability condition. */
  requiredAbilityName: string
  /** Every fact that can supply this ability, including explicitly typed variants. */
  sourceFactIds: readonly string[]
  /** Schema locations that declare the same dependency. */
  referencePaths: readonly string[]
}

export interface MechanicFactDependencyAudit {
  /** Unique dependent-fact / required-ability pairs. */
  referenceCount: number
  resolvedReferenceCount: number
  unresolvedReferenceCount: number
  references: readonly MechanicAbilityDependencyReference[]
  unresolvedReferences: readonly MechanicAbilityDependencyReference[]
  /** Unique missing ability names, sorted for stable reporting. */
  missingSourceAbilityNames: readonly string[]
}

/**
 * Audits every explicit ability dependency in a canonical mechanic dataset.
 *
 * A dependency is declared by either a `requires` relationship with a
 * targetAbilityName or a required ability condition. Duplicate declarations
 * on the same fact are coalesced, while their schema paths are retained.
 * Only ability-owned facts can resolve an ability reference; hero-model facts
 * are deliberately not treated as ability source records.
 */
export function auditMechanicFactDependencies(
  dataset: MechanicFactDataset,
): MechanicFactDependencyAudit {
  const abilityFactsByName = new Map<string, string[]>()
  for (const fact of dataset.facts) {
    if (!ABILITY_FACT_SOURCE_KINDS.has(fact.source.kind)) continue
    const sourceFactIds = abilityFactsByName.get(fact.source.name) ?? []
    sourceFactIds.push(fact.id)
    abilityFactsByName.set(fact.source.name, sourceFactIds)
  }

  const references: MechanicAbilityDependencyReference[] = []
  dataset.facts.forEach((fact, factIndex) => {
    const pathsByRequiredAbility = new Map<string, string[]>()
    const addPath = (abilityName: string, path: string) => {
      if (abilityName.trim().length === 0) return
      const paths = pathsByRequiredAbility.get(abilityName) ?? []
      paths.push(path)
      pathsByRequiredAbility.set(abilityName, paths)
    }

    fact.relationships?.forEach((relationship, relationshipIndex) => {
      if (relationship.kind === 'requires' && relationship.targetAbilityName) {
        addPath(
          relationship.targetAbilityName,
          `facts[${factIndex}].relationships[${relationshipIndex}]`,
        )
      }
    })
    fact.conditions?.forEach((condition, conditionIndex) => {
      if (condition.kind === 'ability' && condition.state === 'required') {
        addPath(condition.abilityName, `facts[${factIndex}].conditions[${conditionIndex}]`)
      }
    })

    for (const [requiredAbilityName, referencePaths] of pathsByRequiredAbility) {
      references.push({
        dependentFactId: fact.id,
        dependentAbilityName: fact.source.name,
        requiredAbilityName,
        sourceFactIds: [...(abilityFactsByName.get(requiredAbilityName) ?? [])].sort(),
        referencePaths: [...new Set(referencePaths)].sort(),
      })
    }
  })

  references.sort(
    (left, right) =>
      left.dependentAbilityName.localeCompare(right.dependentAbilityName) ||
      left.dependentFactId.localeCompare(right.dependentFactId) ||
      left.requiredAbilityName.localeCompare(right.requiredAbilityName),
  )
  const unresolvedReferences = references.filter(
    (reference) => reference.sourceFactIds.length === 0,
  )
  const missingSourceAbilityNames = [
    ...new Set(unresolvedReferences.map((reference) => reference.requiredAbilityName)),
  ].sort()

  return {
    referenceCount: references.length,
    resolvedReferenceCount: references.length - unresolvedReferences.length,
    unresolvedReferenceCount: unresolvedReferences.length,
    references,
    unresolvedReferences,
    missingSourceAbilityNames,
  }
}
