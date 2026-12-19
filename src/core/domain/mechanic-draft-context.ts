import { composeMechanicPlans, type MechanicPlanCompositionResult } from './mechanic-plan-composer'
import type { MechanicFactBinding, MechanicFactOwnerRole } from './mechanic-fact-matcher'
import type { MechanicalFact } from './mechanic-fact-model'

export type DraftContextValue<T> =
  | { state: 'known'; value: T }
  | { state: 'unknown'; reason?: string }

export type DraftContextCollection<T> =
  | { state: 'known'; items: readonly T[] }
  | { state: 'partial'; items: readonly T[]; unknownCount?: number }
  | { state: 'unknown'; items: readonly T[]; reason?: string }

export interface DraftContextActor {
  /** Stable identity of the player/hero seat in this draft. */
  id: string
  heroName: DraftContextValue<string | null>
  /** Known null means no model is selected; unknown means detection is incomplete. */
  modelName: DraftContextValue<string | null>
  modelDisplayName?: string
  /** Positively identified picked abilities, independent of mechanic-fact coverage. */
  pickedAbilityNames?: readonly string[]
  /** Only facts active for this actor should be supplied. */
  facts: readonly MechanicalFact[]
  /** Whether this actor's picked-ability scan is complete. */
  factsState?: 'known' | 'partial' | 'unknown'
}

export interface DraftContextCandidate {
  abilityName: string
  /** Canonical facts describing this Ability Draft pool option. */
  facts: readonly MechanicalFact[]
}

export interface NormalizeMechanicDraftContextInput {
  patch: DraftContextValue<string>
  self: DraftContextValue<DraftContextActor>
  teammates: DraftContextCollection<DraftContextActor>
  opponents: DraftContextCollection<DraftContextActor>
  candidatePool: DraftContextCollection<DraftContextCandidate>
}

export interface DraftContextCompleteness {
  patch: 'known' | 'unknown'
  self: 'known' | 'partial' | 'unknown'
  teammates: 'known' | 'partial' | 'unknown'
  opponents: 'known' | 'partial' | 'unknown'
  candidatePool: 'known' | 'partial' | 'unknown'
}

export interface NormalizedMechanicDraftContext extends NormalizeMechanicDraftContextInput {
  draftedFacts: readonly MechanicFactBinding[]
  candidateFacts: readonly MechanicFactBinding[]
  completeness: DraftContextCompleteness
}

export interface ComposeMechanicPlansFromContextOptions {
  maxDepth?: number
  maxPlans?: number
}

export interface MechanicDraftContextPlanResult extends MechanicPlanCompositionResult {
  contextCompleteness: DraftContextCompleteness
}

function assertNonEmpty(value: string, label: string): void {
  if (value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`)
  }
}

function validateActor(actor: DraftContextActor, role: string): void {
  assertNonEmpty(actor.id, `${role}.id`)
  if (actor.heroName.state === 'known' && actor.heroName.value !== null) {
    assertNonEmpty(actor.heroName.value, `${role}.heroName`)
  }
  if (actor.modelName.state === 'known' && actor.modelName.value !== null) {
    assertNonEmpty(actor.modelName.value, `${role}.modelName`)
  }
  if (actor.pickedAbilityNames !== undefined) {
    const pickedNames = new Set<string>()
    for (const abilityName of actor.pickedAbilityNames) {
      assertNonEmpty(abilityName, `${role}.pickedAbilityNames entry`)
      if (pickedNames.has(abilityName)) {
        throw new TypeError(`Duplicate picked ability "${abilityName}" for ${role}.`)
      }
      pickedNames.add(abilityName)
    }
  }
}

function actorBindings(
  actor: DraftContextActor,
  ownerSide: 'friendly' | 'enemy',
  ownerRole: MechanicFactOwnerRole,
): MechanicFactBinding[] {
  const modelName = actor.modelName.state === 'known' ? actor.modelName.value : null
  const modelIsKnown = modelName !== null
  return actor.facts
    .filter((fact) => {
      if (fact.source.kind !== 'hero_innate' && fact.source.kind !== 'hero_model_adaptation') {
        return true
      }
      if (!modelIsKnown) return false
      return !fact.source.heroName || fact.source.heroName === modelName
    })
    .map((fact) => ({
      fact,
      ownerSide,
      ownerId: actor.id,
      ownerRole,
    }))
}

function assertUniqueFactIds(bindings: readonly MechanicFactBinding[]): void {
  const seen = new Set<string>()
  for (const binding of bindings) {
    assertNonEmpty(binding.fact.id, 'mechanic fact id')
    if (seen.has(binding.fact.id)) {
      throw new TypeError(`Duplicate mechanic fact id "${binding.fact.id}" in draft context.`)
    }
    seen.add(binding.fact.id)
  }
}

function assertUniqueActorIds(actors: readonly DraftContextActor[]): void {
  const seen = new Set<string>()
  for (const actor of actors) {
    if (seen.has(actor.id)) {
      throw new TypeError(`Duplicate draft actor id "${actor.id}".`)
    }
    seen.add(actor.id)
  }
}

export function normalizeMechanicDraftContext(
  input: NormalizeMechanicDraftContextInput,
): NormalizedMechanicDraftContext {
  if (input.patch.state === 'known') {
    assertNonEmpty(input.patch.value, 'patch')
  }
  if (input.self.state === 'known') validateActor(input.self.value, 'self')
  input.teammates.items.forEach((actor, index) => validateActor(actor, `teammates[${index}]`))
  input.opponents.items.forEach((actor, index) => validateActor(actor, `opponents[${index}]`))

  const actors = [
    ...(input.self.state === 'known' ? [input.self.value] : []),
    ...input.teammates.items,
    ...input.opponents.items,
  ]
  assertUniqueActorIds(actors)

  const candidateNames = new Set<string>()
  for (const candidate of input.candidatePool.items) {
    assertNonEmpty(candidate.abilityName, 'candidatePool.abilityName')
    if (candidateNames.has(candidate.abilityName)) {
      throw new TypeError(`Duplicate candidate ability "${candidate.abilityName}".`)
    }
    candidateNames.add(candidate.abilityName)
    for (const fact of candidate.facts) {
      if (fact.source.name !== candidate.abilityName) {
        throw new TypeError(
          `Candidate fact "${fact.id}" belongs to "${fact.source.name}", not "${candidate.abilityName}".`,
        )
      }
    }
  }

  const selfActor = input.self.state === 'known' ? input.self.value : undefined
  const draftedFacts = [
    ...(selfActor ? actorBindings(selfActor, 'friendly', 'self') : []),
    ...input.teammates.items.flatMap((actor) => actorBindings(actor, 'friendly', 'teammate')),
    ...input.opponents.items.flatMap((actor) => actorBindings(actor, 'enemy', 'opponent')),
  ]
  const candidateFacts = input.candidatePool.items.flatMap((candidate) =>
    candidate.facts.map((fact) => ({
      fact,
      ownerSide: 'friendly' as const,
      ownerId: selfActor?.id,
      ownerRole: 'candidate' as const,
    })),
  )
  assertUniqueFactIds([...draftedFacts, ...candidateFacts])

  return {
    ...input,
    draftedFacts,
    candidateFacts,
    completeness: {
      patch: input.patch.state,
      self: input.self.state === 'known' ? (input.self.value.factsState ?? 'known') : 'unknown',
      teammates: input.teammates.state,
      opponents: input.opponents.state,
      candidatePool: input.candidatePool.state,
    },
  }
}

export function composeMechanicPlansFromContext(
  context: NormalizedMechanicDraftContext,
  options: ComposeMechanicPlansFromContextOptions = {},
): MechanicDraftContextPlanResult {
  const result = composeMechanicPlans({
    draftedFacts: context.draftedFacts,
    candidateFacts: context.candidateFacts,
    draftedAbilityNames:
      context.self.state === 'known' ? context.self.value.pickedAbilityNames : undefined,
    patch: context.patch.state === 'known' ? context.patch.value : undefined,
    ...options,
  })

  if (context.patch.state === 'known') {
    return { ...result, contextCompleteness: context.completeness }
  }

  return {
    ...result,
    plans: result.plans.map((plan) => ({
      ...plan,
      confidence: 'possible',
      reason: `${plan.reason} Patch context is unknown, so current-patch validity is unconfirmed.`,
    })),
    contextCompleteness: context.completeness,
  }
}
