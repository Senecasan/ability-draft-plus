import type { AbilityInteractionMatch } from './ability-interaction-engine'
import type { DraftPlanMatch, DraftPlanKind } from './draft-plan-engine'
import type {
  MechanicDraftContextPlanResult,
  DraftContextCompleteness,
} from './mechanic-draft-context'
import type { RuntimeMechanicDraftContextCoverage } from './mechanic-draft-context-provider'

export const MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION = 2 as const

export type MechanicShadowComparisonState = 'comparable' | 'partial' | 'not_comparable'
export type MechanicShadowDiscrepancyDirection = 'canonical_only' | 'legacy_only'
export type MechanicShadowDiscrepancyFamily =
  | Exclude<DraftPlanKind, 'attackCarry'>
  | 'ability_interaction'

export interface MechanicShadowDiscrepancy {
  family: MechanicShadowDiscrepancyFamily
  direction: MechanicShadowDiscrepancyDirection
  sourceAbilityName: string
  candidateAbilityName: string
  /** Legacy IDs are stable per plan/rule output; canonical IDs are fact-match IDs. */
  legacyMatchIds: readonly string[]
  canonicalMatchIds: readonly string[]
  canonicalConfidence?: string
  interpretation: 'confirmed' | 'provisional'
}

export interface MechanicShadowComparisonSummary {
  legacyDraftPlanEdgeCount: number
  canonicalDraftPlanEdgeCount: number
  agreedDraftPlanEdgeCount: number
  potentialFalsePositiveDraftPlanCount: number
  potentialFalseNegativeDraftPlanCount: number
  legacyPairEdgeCount: number
  canonicalPairEdgeCount: number
  agreedPairEdgeCount: number
  potentialFalsePositivePairCount: number
  potentialFalseNegativePairCount: number
  unsupportedAttackCarryMatchCount: number
  unresolvedLegacySourceMatchCount: number
  skippedCanonicalReversePlanMatchCount: number
  skippedCanonicalOwnershipMatchCount: number
  /** Explanatory-only mechanic matches are tracked but excluded from parity counts. */
  skippedCanonicalExplanatoryMatchCount: number
  unresolvedLegacyPairMatchCount: number
  skippedLegacyPairOrientationMatchCount: number
  discrepancyCount: number
}

export interface MechanicShadowComparisonReport {
  schemaVersion: typeof MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION
  state: MechanicShadowComparisonState
  interpretation: 'confirmed' | 'provisional'
  coverageBlockers: readonly string[]
  contextCompleteness: DraftContextCompleteness
  summary: MechanicShadowComparisonSummary
  discrepancies: readonly MechanicShadowDiscrepancy[]
}

export interface BuildMechanicShadowComparisonInput {
  legacyDraftPlanMatches: readonly DraftPlanMatch[]
  legacyAbilityInteractionMatches: readonly AbilityInteractionMatch[]
  canonicalComposition: MechanicDraftContextPlanResult
  /** Display names in legacy plan output are mapped back to stable ability IDs. */
  sourceAbilityNamesByDisplayName: ReadonlyMap<string, readonly string[]>
  legacyDraftedAbilityNames: readonly string[]
  legacyEnemyAbilityNames: readonly string[]
  coverage: RuntimeMechanicDraftContextCoverage
  maxDiscrepancies?: number
}

interface EdgeRecord {
  family: MechanicShadowDiscrepancyFamily
  sourceAbilityName: string
  candidateAbilityName: string
  matchIds: string[]
  confidence?: string
}

const LEGACY_PLAN_TO_CANONICAL: Partial<
  Record<DraftPlanKind, Exclude<DraftPlanKind, 'attackCarry'>>
> = {
  controlledUnits: 'controlledUnits',
  statusFollowup: 'statusFollowup',
  statusCounter: 'statusCounter',
}

const CANONICAL_MATCH_TO_LEGACY: Readonly<
  Record<
    'unit_recipient' | 'status_follow_up' | 'dispel_counter',
    Exclude<DraftPlanKind, 'attackCarry'>
  >
> = {
  unit_recipient: 'controlledUnits',
  status_follow_up: 'statusFollowup',
  dispel_counter: 'statusCounter',
}

function edgeKey(
  family: MechanicShadowDiscrepancyFamily,
  sourceAbilityName: string,
  candidateAbilityName: string,
  detail = '',
): string {
  return [family, sourceAbilityName, candidateAbilityName, detail].join('::')
}

function addEdge(edges: Map<string, EdgeRecord>, key: string, edge: EdgeRecord): void {
  const existing = edges.get(key)
  if (existing) {
    existing.matchIds.push(...edge.matchIds)
    if (
      edge.confidence === 'possible' ||
      (edge.confidence === 'conditional' && existing.confidence === 'verified')
    ) {
      existing.confidence = edge.confidence
    }
    return
  }
  edges.set(key, { ...edge, matchIds: [...edge.matchIds] })
}

function resolveLegacySourceAbilityNames(
  displayName: string,
  namesByDisplayName: ReadonlyMap<string, readonly string[]>,
): readonly string[] {
  const names = namesByDisplayName.get(displayName)
  return names?.length === 1 ? names : []
}

function getCoverageBlockers(
  completeness: DraftContextCompleteness,
  coverage: RuntimeMechanicDraftContextCoverage,
): string[] {
  const blockers: string[] = []
  if (
    coverage.abilityFacts === 'legacy_curated_subset' ||
    coverage.abilityFacts === 'injected_with_legacy_fallback'
  ) {
    blockers.push('ability_facts_are_a_curated_subset')
  }
  if (coverage.heroModelFacts !== 'injected') blockers.push('hero_model_facts_unavailable')
  if (coverage.patch !== 'known') blockers.push('current_patch_unknown')
  for (const [section, state] of Object.entries(completeness)) {
    if (state !== 'known') blockers.push(`context_${section}_${state}`)
  }
  return blockers
}

/**
 * Compare legacy one-hop draft-plan/pair suggestions with the canonical
 * composer while keeping unsupported legacy heuristics and incomplete fact
 * coverage out of the false-positive/false-negative counts.
 *
 * Only direct draft-to-pool canonical edges are comparable with legacy output.
 * Reverse and multi-step paths are retained as a separate skipped count because
 * the legacy plan engine does not emit the same proposal shape.
 */
export function buildMechanicShadowComparison(
  input: BuildMechanicShadowComparisonInput,
): MechanicShadowComparisonReport {
  const legacyDrafted = new Set(input.legacyDraftedAbilityNames)
  const legacyEnemies = new Set(input.legacyEnemyAbilityNames)
  const legacyPlanEdges = new Map<string, EdgeRecord>()
  const canonicalPlanEdges = new Map<string, EdgeRecord>()
  const legacyPairEdges = new Map<string, EdgeRecord>()
  const canonicalPairEdges = new Map<string, EdgeRecord>()

  let unsupportedAttackCarryMatchCount = 0
  let unresolvedLegacySourceMatchCount = 0
  let skippedCanonicalReversePlanMatchCount = 0
  let skippedCanonicalOwnershipMatchCount = 0
  let skippedCanonicalExplanatoryMatchCount = 0
  let unresolvedLegacyPairMatchCount = 0
  let skippedLegacyPairOrientationMatchCount = 0

  for (const match of input.legacyDraftPlanMatches) {
    if (match.plan === 'attackCarry') {
      unsupportedAttackCarryMatchCount += 1
      continue
    }
    const family = LEGACY_PLAN_TO_CANONICAL[match.plan]
    if (!family) continue

    for (const sourceDisplayName of match.sourceNames) {
      const [sourceAbilityName] = resolveLegacySourceAbilityNames(
        sourceDisplayName,
        input.sourceAbilityNamesByDisplayName,
      )
      if (!sourceAbilityName) {
        unresolvedLegacySourceMatchCount += 1
        continue
      }

      const sourceIsValid =
        family === 'statusCounter'
          ? legacyEnemies.has(sourceAbilityName)
          : legacyDrafted.has(sourceAbilityName)
      const candidateIsAvailable =
        !legacyDrafted.has(match.abilityName) && !legacyEnemies.has(match.abilityName)
      if (!sourceIsValid || !candidateIsAvailable) {
        unresolvedLegacySourceMatchCount += 1
        continue
      }

      const key = edgeKey(family, sourceAbilityName, match.abilityName)
      addEdge(legacyPlanEdges, key, {
        family,
        sourceAbilityName,
        candidateAbilityName: match.abilityName,
        matchIds: [match.matchId],
        confidence: match.confidence,
      })
    }
  }

  for (const match of input.legacyAbilityInteractionMatches) {
    if (!match.damageEvents.length) {
      unresolvedLegacyPairMatchCount += 1
      continue
    }
    // The canonical event matcher currently supports drafted source -> pool
    // listener only. A drafted listener reacting to a pool source is a reverse
    // orientation the legacy engine can emit, but must not count as an FN.
    if (
      !legacyDrafted.has(match.sourceAbilityName) ||
      legacyDrafted.has(match.candidateAbilityName) ||
      legacyEnemies.has(match.candidateAbilityName)
    ) {
      skippedLegacyPairOrientationMatchCount += 1
      continue
    }
    for (const event of match.damageEvents) {
      const key = edgeKey(
        'ability_interaction',
        match.sourceAbilityName,
        match.candidateAbilityName,
        event.damageMechanism,
      )
      addEdge(legacyPairEdges, key, {
        family: 'ability_interaction',
        sourceAbilityName: match.sourceAbilityName,
        candidateAbilityName: match.candidateAbilityName,
        matchIds: [match.matchId],
      })
    }
  }

  for (const plan of input.canonicalComposition.plans) {
    if (plan.direction !== 'draft_to_pool') {
      skippedCanonicalReversePlanMatchCount += plan.matches.length
      continue
    }

    for (const match of plan.matches) {
      if (match.numericBonusEligibility === 'explanatory_only') {
        skippedCanonicalExplanatoryMatchCount += 1
        continue
      }

      if (match.candidateOwnerRole !== 'candidate') {
        skippedCanonicalOwnershipMatchCount += 1
        continue
      }

      if (match.kind === 'event_reaction') {
        if (match.sourceOwnerRole !== 'self' || !match.damageMechanism) {
          skippedCanonicalOwnershipMatchCount += 1
          continue
        }
        const key = edgeKey(
          'ability_interaction',
          match.sourceAbilityName,
          match.candidateAbilityName,
          match.damageMechanism,
        )
        addEdge(canonicalPairEdges, key, {
          family: 'ability_interaction',
          sourceAbilityName: match.sourceAbilityName,
          candidateAbilityName: match.candidateAbilityName,
          matchIds: [match.id],
          confidence: match.confidence,
        })
        continue
      }

      if (
        match.kind !== 'unit_recipient' &&
        match.kind !== 'status_follow_up' &&
        match.kind !== 'dispel_counter'
      ) {
        continue
      }
      const family = CANONICAL_MATCH_TO_LEGACY[match.kind]
      const expectedSourceRole = family === 'statusCounter' ? 'opponent' : 'self'
      if (match.sourceOwnerRole !== expectedSourceRole) {
        skippedCanonicalOwnershipMatchCount += 1
        continue
      }
      const key = edgeKey(family, match.sourceAbilityName, match.candidateAbilityName)
      addEdge(canonicalPlanEdges, key, {
        family,
        sourceAbilityName: match.sourceAbilityName,
        candidateAbilityName: match.candidateAbilityName,
        matchIds: [match.id],
        confidence: match.confidence,
      })
    }
  }

  const discrepancies: MechanicShadowDiscrepancy[] = []
  const blockers = getCoverageBlockers(
    input.canonicalComposition.contextCompleteness,
    input.coverage,
  )
  const comparisonState: MechanicShadowComparisonState =
    input.canonicalComposition.contextCompleteness.self === 'unknown' ||
    input.canonicalComposition.contextCompleteness.candidatePool === 'unknown'
      ? 'not_comparable'
      : blockers.length > 0
        ? 'partial'
        : 'comparable'
  const interpretation = comparisonState === 'comparable' ? 'confirmed' : 'provisional'
  const maxDiscrepancies = input.maxDiscrepancies ?? 40

  const collectDiscrepancies = (
    family: MechanicShadowDiscrepancyFamily,
    legacy: ReadonlyMap<string, EdgeRecord>,
    canonical: ReadonlyMap<string, EdgeRecord>,
  ) => {
    const legacyForFamily = new Map([...legacy].filter(([, edge]) => edge.family === family))
    const canonicalForFamily = new Map([...canonical].filter(([, edge]) => edge.family === family))
    const keys = new Set([...legacyForFamily.keys(), ...canonicalForFamily.keys()])
    for (const key of keys) {
      const legacyEdge = legacyForFamily.get(key)
      const canonicalEdge = canonicalForFamily.get(key)
      if (legacyEdge && canonicalEdge) continue
      const edge = canonicalEdge ?? legacyEdge
      if (!edge) continue
      discrepancies.push({
        family,
        direction: canonicalEdge ? 'canonical_only' : 'legacy_only',
        sourceAbilityName: edge.sourceAbilityName,
        candidateAbilityName: edge.candidateAbilityName,
        legacyMatchIds: legacyEdge?.matchIds ?? [],
        canonicalMatchIds: canonicalEdge?.matchIds ?? [],
        ...(canonicalEdge?.confidence ? { canonicalConfidence: canonicalEdge.confidence } : {}),
        interpretation,
      })
    }
  }

  collectDiscrepancies('controlledUnits', legacyPlanEdges, canonicalPlanEdges)
  collectDiscrepancies('statusFollowup', legacyPlanEdges, canonicalPlanEdges)
  collectDiscrepancies('statusCounter', legacyPlanEdges, canonicalPlanEdges)
  collectDiscrepancies('ability_interaction', legacyPairEdges, canonicalPairEdges)

  const legacyDraftPlanEdgeCount = legacyPlanEdges.size
  const canonicalDraftPlanEdgeCount = canonicalPlanEdges.size
  const legacyPairEdgeCount = legacyPairEdges.size
  const canonicalPairEdgeCount = canonicalPairEdges.size
  const potentialFalsePositiveDraftPlanCount = [...canonicalPlanEdges.keys()].filter(
    (key) => !legacyPlanEdges.has(key),
  ).length
  const potentialFalseNegativeDraftPlanCount = [...legacyPlanEdges.keys()].filter(
    (key) => !canonicalPlanEdges.has(key),
  ).length
  const agreedDraftPlanEdgeCount = [...legacyPlanEdges.keys()].filter((key) =>
    canonicalPlanEdges.has(key),
  ).length
  const potentialFalsePositivePairCount = [...canonicalPairEdges.keys()].filter(
    (key) => !legacyPairEdges.has(key),
  ).length
  const potentialFalseNegativePairCount = [...legacyPairEdges.keys()].filter(
    (key) => !canonicalPairEdges.has(key),
  ).length
  const agreedPairEdgeCount = [...legacyPairEdges.keys()].filter((key) =>
    canonicalPairEdges.has(key),
  ).length
  const allDiscrepancies = discrepancies
  const summary: MechanicShadowComparisonSummary = {
    legacyDraftPlanEdgeCount,
    canonicalDraftPlanEdgeCount,
    agreedDraftPlanEdgeCount,
    potentialFalsePositiveDraftPlanCount,
    potentialFalseNegativeDraftPlanCount,
    legacyPairEdgeCount,
    canonicalPairEdgeCount,
    agreedPairEdgeCount,
    potentialFalsePositivePairCount,
    potentialFalseNegativePairCount,
    unsupportedAttackCarryMatchCount,
    unresolvedLegacySourceMatchCount,
    skippedCanonicalReversePlanMatchCount,
    skippedCanonicalOwnershipMatchCount,
    skippedCanonicalExplanatoryMatchCount,
    unresolvedLegacyPairMatchCount,
    skippedLegacyPairOrientationMatchCount,
    discrepancyCount: allDiscrepancies.length,
  }

  return {
    schemaVersion: MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION,
    state: comparisonState,
    interpretation,
    coverageBlockers: blockers,
    contextCompleteness: input.canonicalComposition.contextCompleteness,
    summary,
    discrepancies: allDiscrepancies.slice(0, Math.max(0, maxDiscrepancies)),
  }
}
