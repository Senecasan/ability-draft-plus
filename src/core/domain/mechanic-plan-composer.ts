import {
  matchMechanicFactInteractions,
  type MechanicFactBinding,
  type MechanicFactMatch,
  type MechanicMatchConfidence,
} from './mechanic-fact-matcher'
import type { MechanicCondition } from './mechanic-fact-model'

export interface ComposeMechanicPlansInput {
  /** Facts already active in the draft; their owner side must be explicit. */
  draftedFacts: readonly MechanicFactBinding[]
  /** Facts from abilities that can still be selected by the friendly team. */
  candidateFacts: readonly MechanicFactBinding[]
  patch?: string
  /** Number of missing abilities in a path. Defaults to three. */
  maxDepth?: number
  /** Maximum number of plans returned. Defaults to fifty. */
  maxPlans?: number
}

export interface MechanicPlanStep {
  abilityName: string
  /** Fact IDs used by the incoming edge and, when needed, the outgoing edge. */
  factIds: readonly string[]
}

export interface MechanicPlan {
  id: string
  sourceAbilityName: string
  /** Missing abilities, ordered from the first enabler to the final follow-up. */
  steps: readonly MechanicPlanStep[]
  matches: readonly MechanicFactMatch[]
  confidence: MechanicMatchConfidence
  reason: string
  evidenceUrls: readonly string[]
  conditions: readonly MechanicCondition[]
}

export interface MechanicPlanCompositionResult {
  plans: readonly MechanicPlan[]
  /** True when a result cap or the internal search-safety cap was reached. */
  truncated: boolean
  exploredPaths: number
}

const DEFAULT_MAX_DEPTH = 3
const DEFAULT_MAX_PLANS = 50
const MAX_ALLOWED_DEPTH = 5
const MAX_ALLOWED_PLANS = 500
const MAX_EXPLORED_PATHS = 20_000

const CONFIDENCE_RANK: Record<MechanicMatchConfidence, number> = {
  verified: 0,
  conditional: 1,
  possible: 2,
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function uniqueConditions(conditions: readonly MechanicCondition[]): MechanicCondition[] {
  const seen = new Set<string>()
  return conditions.filter((condition) => {
    const key = JSON.stringify(condition)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function buildPlan(
  matches: readonly MechanicFactMatch[],
  bindingsByFactId: ReadonlyMap<string, MechanicFactBinding>,
): MechanicPlan {
  const steps = matches.map((match, index) => {
    const factIds = [match.candidateFactId]
    const nextMatch = matches[index + 1]
    if (nextMatch?.sourceAbilityName === match.candidateAbilityName) {
      factIds.push(nextMatch.sourceFactId)
    }
    return {
      abilityName: match.candidateAbilityName,
      factIds: unique(factIds),
    }
  })

  let confidence = matches.reduce<MechanicMatchConfidence>(
    (current, match) =>
      CONFIDENCE_RANK[match.confidence] > CONFIDENCE_RANK[current]
        ? match.confidence
        : current,
    'verified',
  )
  const usedFactIds = unique(
    matches.flatMap((match) => [match.sourceFactId, match.candidateFactId]),
  )
  if (usedFactIds.some((factId) => bindingsByFactId.get(factId)?.ownerSide === 'unknown')) {
    confidence = 'possible'
  }

  return {
    id: `mechanic-plan:${matches.map((match) => match.id).join('>')}`,
    sourceAbilityName: matches[0].sourceAbilityName,
    steps,
    matches: [...matches],
    confidence,
    reason: matches
      .map((match) => `${match.sourceAbilityName} → ${match.candidateAbilityName}: ${match.reason}`)
      .join(' '),
    evidenceUrls: unique(matches.flatMap((match) => match.evidenceUrls)),
    conditions: uniqueConditions(matches.flatMap((match) => match.conditions)),
  }
}

function comparePlans(left: MechanicPlan, right: MechanicPlan): number {
  const confidenceDifference = CONFIDENCE_RANK[left.confidence] - CONFIDENCE_RANK[right.confidence]
  if (confidenceDifference !== 0) return confidenceDifference
  if (left.steps.length !== right.steps.length) return left.steps.length - right.steps.length
  return left.id.localeCompare(right.id)
}

/**
 * Composes bounded multi-ability paths over the generic mechanic matcher.
 *
 * The first edge starts at a fact already present in the draft. Every later
 * edge starts from any fact owned by the previously selected ability, allowing
 * separate facts on one ability to participate in the same plan. A candidate
 * ability can appear only once in a path. Enemy-owned candidates are excluded:
 * this input represents the friendly team's remaining pick pool. Enemy-owned
 * drafted facts may seed only a typed dispel-counter edge.
 *
 * This is a pure domain utility. It does not construct draft context or alter
 * the legacy scan output.
 */
export function composeMechanicPlans(
  input: ComposeMechanicPlansInput,
): MechanicPlanCompositionResult {
  const maxDepth = input.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxPlans = input.maxPlans ?? DEFAULT_MAX_PLANS
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > MAX_ALLOWED_DEPTH) {
    throw new RangeError(`maxDepth must be an integer between 1 and ${MAX_ALLOWED_DEPTH}.`)
  }
  if (!Number.isInteger(maxPlans) || maxPlans < 1 || maxPlans > MAX_ALLOWED_PLANS) {
    throw new RangeError(`maxPlans must be an integer between 1 and ${MAX_ALLOWED_PLANS}.`)
  }

  const draftedAbilityNames = new Set(
    input.draftedFacts.map((binding) => binding.fact.source.name),
  )
  const candidateFacts = input.candidateFacts.filter(
    (binding) =>
      binding.ownerSide !== 'enemy' && !draftedAbilityNames.has(binding.fact.source.name),
  )
  const candidatesByAbility = new Map<string, MechanicFactBinding[]>()
  for (const binding of candidateFacts) {
    const abilityName = binding.fact.source.name
    const group = candidatesByAbility.get(abilityName) ?? []
    group.push(binding)
    candidatesByAbility.set(abilityName, group)
  }

  const bindingsByFactId = new Map<string, MechanicFactBinding>()
  for (const binding of [...input.draftedFacts, ...candidateFacts]) {
    bindingsByFactId.set(binding.fact.id, binding)
  }

  const plans = new Map<string, MechanicPlan>()
  let exploredPaths = 0
  let truncated = false

  const visit = (matches: readonly MechanicFactMatch[], pathAbilityNames: readonly string[]) => {
    if (exploredPaths >= MAX_EXPLORED_PATHS) {
      truncated = true
      return
    }

    exploredPaths += 1
    const plan = buildPlan(matches, bindingsByFactId)
    plans.set(plan.id, plan)

    if (matches.length >= maxDepth) return
    const currentAbility = pathAbilityNames[pathAbilityNames.length - 1]
    const sourceFacts = candidatesByAbility.get(currentAbility) ?? []
    if (sourceFacts.length === 0) return

    const pathNames = new Set(pathAbilityNames)
    const nextCandidateFacts = candidateFacts.filter(
      (binding) => !pathNames.has(binding.fact.source.name),
    )
    if (nextCandidateFacts.length === 0) return

    const nextMatches = matchMechanicFactInteractions({
      sourceFacts,
      candidateFacts: nextCandidateFacts,
      patch: input.patch,
    })

    for (const match of nextMatches) {
      if (pathNames.has(match.candidateAbilityName)) continue
      visit([...matches, match], [...pathAbilityNames, match.candidateAbilityName])
      if (truncated) return
    }
  }

  for (const source of input.draftedFacts) {
    const firstMatches = matchMechanicFactInteractions({
      sourceFacts: [source],
      candidateFacts,
      patch: input.patch,
    })
    for (const match of firstMatches) {
      if (source.ownerSide === 'enemy' && match.kind !== 'dispel_counter') continue
      visit([match], [match.sourceAbilityName, match.candidateAbilityName])
      if (truncated) break
    }
    if (truncated) break
  }

  const rankedPlans = [...plans.values()].sort(comparePlans)
  if (rankedPlans.length > maxPlans) truncated = true

  return {
    plans: rankedPlans.slice(0, maxPlans),
    truncated,
    exploredPaths,
  }
}
