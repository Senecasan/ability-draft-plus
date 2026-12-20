import {
  matchMechanicFactInteractions,
  type MechanicFactBinding,
  type MechanicFactMatch,
  type MechanicMatchConfidence,
} from './mechanic-fact-matcher'
import type { MechanicCondition } from './mechanic-fact-model'

export type MechanicPlanDirection = 'draft_to_pool' | 'pool_to_draft'

export interface ComposeMechanicPlansInput {
  /** Facts already active in the draft; their owner side must be explicit. */
  draftedFacts: readonly MechanicFactBinding[]
  /** Facts from abilities that can still be selected by the friendly team. */
  candidateFacts: readonly MechanicFactBinding[]
  patch?: string
  /** Known picked ability names for this player, even when their facts are undocumented. */
  draftedAbilityNames?: readonly string[]
  /** Number of missing abilities in a path. Defaults to three. */
  maxDepth?: number
  /** Maximum number of plans returned. Defaults to fifty. */
  maxPlans?: number
}

export interface MechanicPlanStep {
  abilityName: string
  role: 'enabler' | 'follow_up'
  /** Fact IDs used by the incoming edge and, when needed, the outgoing edge. */
  factIds: readonly string[]
}

export interface MechanicPlan {
  id: string
  direction: MechanicPlanDirection
  /** First already-drafted ability anchoring the plan. */
  sourceAbilityName: string
  /** Existing abilities whose facts participate in this plan. */
  existingAbilityNames: readonly string[]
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
  /** Unique matcher outputs observed before the returned plan list is capped. */
  matches: readonly MechanicFactMatch[]
  /** True when bounded search stopped before every reachable matcher call could be evaluated. */
  matcherResultsTruncated: boolean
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

function weakestConfidence(
  matches: readonly MechanicFactMatch[],
  bindingsByFactId: ReadonlyMap<string, MechanicFactBinding>,
): MechanicMatchConfidence {
  let confidence = matches.reduce<MechanicMatchConfidence>(
    (current, match) =>
      CONFIDENCE_RANK[match.confidence] > CONFIDENCE_RANK[current] ? match.confidence : current,
    'verified',
  )
  const usedFactIds = unique(
    matches.flatMap((match) => [match.sourceFactId, match.candidateFactId]),
  )
  if (usedFactIds.some((factId) => bindingsByFactId.get(factId)?.ownerSide === 'unknown')) {
    confidence = 'possible'
  }
  return confidence
}

function buildCommonPlanFields(
  matches: readonly MechanicFactMatch[],
  bindingsByFactId: ReadonlyMap<string, MechanicFactBinding>,
): Pick<MechanicPlan, 'matches' | 'confidence' | 'evidenceUrls' | 'conditions'> {
  return {
    matches: [...matches],
    confidence: weakestConfidence(matches, bindingsByFactId),
    evidenceUrls: unique(matches.flatMap((match) => match.evidenceUrls)),
    conditions: uniqueConditions(matches.flatMap((match) => match.conditions)),
  }
}

function buildForwardPlan(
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
      role: 'follow_up' as const,
      factIds: unique(factIds),
    }
  })

  return {
    id: `mechanic-plan:draft_to_pool:${matches.map((match) => match.id).join('>')}`,
    direction: 'draft_to_pool',
    sourceAbilityName: matches[0].sourceAbilityName,
    existingAbilityNames: [matches[0].sourceAbilityName],
    steps,
    reason: matches
      .map(
        (match) =>
          `${match.sourceAbilityName} enables ${match.candidateAbilityName}: ${match.reason}`,
      )
      .join(' '),
    ...buildCommonPlanFields(matches, bindingsByFactId),
  }
}

function buildReversePlan(
  rootMatches: readonly MechanicFactMatch[],
  followUpMatches: readonly MechanicFactMatch[],
  bindingsByFactId: ReadonlyMap<string, MechanicFactBinding>,
): MechanicPlan {
  const matches = [...rootMatches, ...followUpMatches]
  const steps: MechanicPlanStep[] = [
    {
      abilityName: rootMatches[0].sourceAbilityName,
      role: 'enabler',
      factIds: unique(rootMatches.map((match) => match.sourceFactId)),
    },
    ...followUpMatches.map((match, index) => {
      const factIds = [match.candidateFactId]
      const nextMatch = followUpMatches[index + 1]
      if (nextMatch?.sourceAbilityName === match.candidateAbilityName) {
        factIds.push(nextMatch.sourceFactId)
      }
      return {
        abilityName: match.candidateAbilityName,
        role: 'follow_up' as const,
        factIds: unique(factIds),
      }
    }),
  ]

  return {
    id: `mechanic-plan:pool_to_draft:${matches.map((match) => match.id).join('>')}`,
    direction: 'pool_to_draft',
    sourceAbilityName: rootMatches[0].candidateAbilityName,
    existingAbilityNames: unique(rootMatches.map((match) => match.candidateAbilityName)),
    steps,
    reason: [
      ...rootMatches.map(
        (match) =>
          `${match.sourceAbilityName} can enable existing ${match.candidateAbilityName}: ${match.reason}`,
      ),
      ...followUpMatches.map(
        (match) =>
          `${match.sourceAbilityName} enables ${match.candidateAbilityName}: ${match.reason}`,
      ),
    ].join(' '),
    ...buildCommonPlanFields(matches, bindingsByFactId),
  }
}

function comparePlans(left: MechanicPlan, right: MechanicPlan): number {
  const confidenceDifference = CONFIDENCE_RANK[left.confidence] - CONFIDENCE_RANK[right.confidence]
  if (confidenceDifference !== 0) return confidenceDifference
  if (left.steps.length !== right.steps.length) return left.steps.length - right.steps.length
  if (left.direction !== right.direction) return left.direction.localeCompare(right.direction)
  return left.id.localeCompare(right.id)
}

function groupByAbility(
  bindings: readonly MechanicFactBinding[],
): Map<string, MechanicFactBinding[]> {
  const grouped = new Map<string, MechanicFactBinding[]>()
  for (const binding of bindings) {
    const abilityName = binding.fact.source.name
    const group = grouped.get(abilityName) ?? []
    group.push(binding)
    grouped.set(abilityName, group)
  }
  return grouped
}

/**
 * Composes bounded mechanic paths in both directions:
 * - an existing pick enables a missing pool ability;
 * - a missing pool ability supplies a mechanic required by an existing pick.
 *
 * Reverse-seeded paths may continue through the existing pick into further
 * friendly pool abilities. Enemy picks remain sources only for typed dispel
 * counters; they are never treated as friendly offensive enablers.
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

  const draftedAbilityNames = new Set(input.draftedFacts.map((binding) => binding.fact.source.name))
  const friendlyDraftedAbilityNames = [
    ...new Set([
      ...(input.draftedAbilityNames ?? []),
      ...input.draftedFacts
        .filter(
          (binding) =>
            binding.ownerSide === 'friendly' &&
            (binding.ownerRole === undefined || binding.ownerRole === 'self') &&
            binding.fact.source.kind === 'ability',
        )
        .map((binding) => binding.fact.source.name),
    ]),
  ]
  const candidateFacts = input.candidateFacts.filter(
    (binding) =>
      binding.ownerSide !== 'enemy' && !draftedAbilityNames.has(binding.fact.source.name),
  )
  const candidatesByAbility = groupByAbility(candidateFacts)
  const friendlyDraftedFacts = input.draftedFacts.filter(
    (binding) => binding.ownerSide === 'friendly',
  )
  const draftedFactsByAbility = groupByAbility(friendlyDraftedFacts)
  const bindingsByFactId = new Map<string, MechanicFactBinding>()
  for (const binding of [...input.draftedFacts, ...candidateFacts]) {
    bindingsByFactId.set(binding.fact.id, binding)
  }

  const plans = new Map<string, MechanicPlan>()
  const matcherResults = new Map<string, MechanicFactMatch>()
  const rememberMatches = (
    matches: readonly MechanicFactMatch[],
  ): readonly MechanicFactMatch[] => {
    for (const match of matches) matcherResults.set(match.id, match)
    return matches
  }
  let exploredPaths = 0
  let truncated = false
  let matcherResultsTruncated = false

  const addPlan = (plan: MechanicPlan) => {
    if (exploredPaths >= MAX_EXPLORED_PATHS) {
      truncated = true
      matcherResultsTruncated = true
      return false
    }
    exploredPaths += 1
    plans.set(plan.id, plan)
    return true
  }

  const visitForward = (
    matches: readonly MechanicFactMatch[],
    pathAbilityNames: readonly string[],
  ) => {
    if (!addPlan(buildForwardPlan(matches, bindingsByFactId))) return
    if (matches.length >= maxDepth) return

    const currentAbility = pathAbilityNames[pathAbilityNames.length - 1]
    const sourceFacts = candidatesByAbility.get(currentAbility) ?? []
    if (sourceFacts.length === 0) return

    const pathNames = new Set(pathAbilityNames)
    const nextCandidateFacts = candidateFacts.filter(
      (binding) => !pathNames.has(binding.fact.source.name),
    )
    if (nextCandidateFacts.length === 0) return

    const nextMatches = rememberMatches(
      matchMechanicFactInteractions({
        sourceFacts,
        candidateFacts: nextCandidateFacts,
        patch: input.patch,
        draftedAbilityNames: friendlyDraftedAbilityNames,
      }),
    )

    for (const match of nextMatches) {
      if (pathNames.has(match.candidateAbilityName)) continue
      visitForward([...matches, match], [...pathAbilityNames, match.candidateAbilityName])
      if (truncated) return
    }
  }

  for (const source of input.draftedFacts) {
    const firstMatches = rememberMatches(
      matchMechanicFactInteractions({
        sourceFacts: [source],
        candidateFacts,
        patch: input.patch,
        draftedAbilityNames: friendlyDraftedAbilityNames,
      }),
    )
    for (const match of firstMatches) {
      if (source.ownerSide === 'enemy' && match.kind !== 'dispel_counter') continue
      visitForward([match], [match.sourceAbilityName, match.candidateAbilityName])
      if (truncated) break
    }
    if (truncated) break
  }

  if (!truncated) {
    const reverseMatches = rememberMatches(
      matchMechanicFactInteractions({
        sourceFacts: candidateFacts,
        candidateFacts: friendlyDraftedFacts,
        patch: input.patch,
        draftedAbilityNames: friendlyDraftedAbilityNames,
      }),
    ).filter((match) => match.kind !== 'dispel_counter')
    const reverseGroups = new Map<string, MechanicFactMatch[]>()
    for (const match of reverseMatches) {
      const key = `${match.sourceAbilityName}::${match.candidateAbilityName}`
      const group = reverseGroups.get(key) ?? []
      group.push(match)
      reverseGroups.set(key, group)
    }

    for (const rootMatches of reverseGroups.values()) {
      const orderedRootMatches = [...rootMatches].sort((a, b) => a.id.localeCompare(b.id))
      const candidateAbility = orderedRootMatches[0].sourceAbilityName
      const existingAbility = orderedRootMatches[0].candidateAbilityName
      const visitReverse = (
        followUpMatches: readonly MechanicFactMatch[],
        pathAbilityNames: readonly string[],
        currentAbilityName: string,
        useDraftFacts: boolean,
      ) => {
        if (!addPlan(buildReversePlan(orderedRootMatches, followUpMatches, bindingsByFactId))) {
          return
        }
        if (pathAbilityNames.length >= maxDepth) return

        const sourceFacts = useDraftFacts
          ? (draftedFactsByAbility.get(currentAbilityName) ?? [])
          : (candidatesByAbility.get(currentAbilityName) ?? [])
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
          draftedAbilityNames: friendlyDraftedAbilityNames,
        })

        for (const match of nextMatches) {
          if (pathNames.has(match.candidateAbilityName)) continue
          visitReverse(
            [...followUpMatches, match],
            [...pathAbilityNames, match.candidateAbilityName],
            match.candidateAbilityName,
            false,
          )
          if (truncated) return
        }
      }

      visitReverse([], [candidateAbility], existingAbility, true)
      if (truncated) break
    }
  }

  const rankedPlans = [...plans.values()].sort(comparePlans)
  if (rankedPlans.length > maxPlans) truncated = true

  return {
    plans: rankedPlans.slice(0, maxPlans),
    matches: [...matcherResults.values()].sort((left, right) => left.id.localeCompare(right.id)),
    matcherResultsTruncated,
    truncated,
    exploredPaths,
  }
}
