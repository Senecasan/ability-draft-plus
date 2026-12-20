import type { AbilityInteractionMatch } from './ability-interaction-engine'
import type { DraftPlanMatch, DraftPlanKind } from './draft-plan-engine'
import type {
  MechanicDraftContextPlanResult,
  DraftContextCompleteness,
} from './mechanic-draft-context'
import type { RuntimeMechanicDraftContextCoverage } from './mechanic-draft-context-provider'
import type { MechanicCondition } from './mechanic-fact-model'
import type {
  MechanicFactMatch,
  MechanicFactOwnerRole,
  MechanicInteractionKind,
  MechanicMatchConfidence,
} from './mechanic-fact-matcher'
import type { MechanicPlanDirection } from './mechanic-plan-composer'

export const MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION = 4 as const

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
  skippedCanonicalMultiStepPlanMatchCount: number
  skippedCanonicalOwnershipMatchCount: number
  /** Explanatory-only mechanic matches are tracked but excluded from parity counts. */
  skippedCanonicalExplanatoryMatchCount: number
  unresolvedLegacyPairMatchCount: number
  skippedLegacyPairOrientationMatchCount: number
  discrepancyCount: number
  matcherRawUniqueMatchCount: number
  matcherSemanticEdgeCount: number
  canonicalOnlySemanticEdgeCount: number
  notComparableSemanticEdgeCount: number
  excludedSemanticEdgeCount: number
}

export interface MechanicShadowComparisonReport {
  schemaVersion: typeof MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION
  state: MechanicShadowComparisonState
  interpretation: 'confirmed' | 'provisional'
  coverageBlockers: readonly string[]
  contextCompleteness: DraftContextCompleteness
  summary: MechanicShadowComparisonSummary
  matcherDiagnostics: MechanicShadowMatcherDiagnostics
  discrepancies: readonly MechanicShadowDiscrepancy[]
}

export type MechanicShadowDiagnosticClassification =
  | 'legacy_comparable'
  | 'canonical_only'
  | 'not_comparable'
  | 'excluded'

export type MechanicShadowDiagnosticOwnerRole = MechanicFactOwnerRole | 'unknown'

export interface MechanicShadowOwnerRoleCount {
  sourceOwnerRole: MechanicShadowDiagnosticOwnerRole
  candidateOwnerRole: MechanicShadowDiagnosticOwnerRole
  count: number
}

export type MechanicShadowDiagnosticDirection =
  | MechanicPlanDirection
  | 'pool_to_pool'
  | 'unknown'

export interface MechanicShadowMatcherKindDiagnostics {
  kind: MechanicInteractionKind
  support: 'supported' | 'unsupported'
  rawUniqueMatchCount: number
  semanticEdgeCount: number
  byDirection: Record<MechanicShadowDiagnosticDirection, number>
  byOwnerRole: readonly MechanicShadowOwnerRoleCount[]
  byConfidence: Record<MechanicMatchConfidence, number>
  byClassification: Record<MechanicShadowDiagnosticClassification, number>
  /** Every non-legacy result is grouped here by the reason it is outside parity. */
  excludedFromParityByReason: Readonly<Record<string, number>>
}

export interface MechanicShadowCanonicalOnlyExample {
  matcherKind: MechanicInteractionKind
  directions: readonly MechanicShadowDiagnosticDirection[]
  sourceAbilityName: string
  candidateAbilityName: string
  factIds: readonly string[]
  sourceOwnerId?: string
  candidateOwnerId?: string
  sourceOwnerRole: MechanicShadowDiagnosticOwnerRole
  candidateOwnerRole: MechanicShadowDiagnosticOwnerRole
  confidence: MechanicMatchConfidence
  conditions: readonly MechanicCondition[]
  evidenceUrls: readonly string[]
  reason: string
}

export interface MechanicShadowMatcherDiagnosticsSummary {
  rawUniqueMatchCount: number
  semanticEdgeCount: number
  /** True only when the graph-search safety cap prevented further matcher calls. */
  matcherResultsTruncated: boolean
  byClassification: Record<MechanicShadowDiagnosticClassification, number>
  excludedFromParityByReason: Readonly<Record<string, number>>
  canonicalOnlyExampleCount: number
  canonicalOnlyExamplesTruncated: boolean
}

export interface MechanicShadowMatcherDiagnostics {
  summary: MechanicShadowMatcherDiagnosticsSummary
  byKind: Record<MechanicInteractionKind, MechanicShadowMatcherKindDiagnostics>
  canonicalOnlyExamples: readonly MechanicShadowCanonicalOnlyExample[]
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
  /** Maximum local canonical-only examples retained in the diagnostic report. */
  maxCanonicalOnlyExamples?: number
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

const MECHANIC_INTERACTION_KIND_SUPPORT: Record<
  MechanicInteractionKind,
  'supported' | 'unsupported'
> = {
  status_follow_up: 'supported',
  dispel_counter: 'supported',
  unit_recipient: 'supported',
  ability_dependency: 'supported',
  event_reaction: 'supported',
  resource_interaction: 'supported',
  ability_grant: 'supported',
  cooldown_interaction: 'supported',
}

interface DiagnosticClassificationResult {
  classification: MechanicShadowDiagnosticClassification
  reason?: string
}

interface MutableMatcherDiagnosticEdge {
  key: string
  kind: MechanicInteractionKind
  sourceAbilityName: string
  candidateAbilityName: string
  sourceOwnerId?: string
  candidateOwnerId?: string
  sourceOwnerRole: MechanicShadowDiagnosticOwnerRole
  candidateOwnerRole: MechanicShadowDiagnosticOwnerRole
  matches: Map<string, MechanicFactMatch>
  directions: Set<MechanicShadowDiagnosticDirection>
  classifications: DiagnosticClassificationResult[]
}

function emptyClassificationCounts(): Record<MechanicShadowDiagnosticClassification, number> {
  return {
    legacy_comparable: 0,
    canonical_only: 0,
    not_comparable: 0,
    excluded: 0,
  }
}

function emptyConfidenceCounts(): Record<MechanicMatchConfidence, number> {
  return { verified: 0, conditional: 0, possible: 0 }
}

function roleIsKnown(role: MechanicShadowDiagnosticOwnerRole): boolean {
  return role !== 'unknown'
}

function actorRoleKey(role: MechanicShadowDiagnosticOwnerRole): string {
  return role === 'self' || role === 'candidate' ? 'self_actor' : role
}

function semanticOwnerKey(
  ownerId: string | undefined,
  role: MechanicShadowDiagnosticOwnerRole,
): string {
  return ownerId ? 'id:' + ownerId : 'role:' + actorRoleKey(role)
}

function diagnosticEdgeKey(match: MechanicFactMatch): string {
  const sourceRole = match.sourceOwnerRole ?? 'unknown'
  const candidateRole = match.candidateOwnerRole ?? 'unknown'
  return [
    match.kind,
    match.sourceAbilityName,
    match.candidateAbilityName,
    semanticOwnerKey(match.sourceOwnerId, sourceRole),
    semanticOwnerKey(match.candidateOwnerId, candidateRole),
  ].join('::')
}

function getDiagnosticDirection(
  match: MechanicFactMatch,
): MechanicShadowDiagnosticDirection {
  const sourceRole = match.sourceOwnerRole ?? 'unknown'
  const candidateRole = match.candidateOwnerRole ?? 'unknown'
  if (sourceRole === 'candidate') {
    if (candidateRole === 'candidate') return 'pool_to_pool'
    return candidateRole === 'unknown' ? 'unknown' : 'pool_to_draft'
  }
  if (candidateRole === 'candidate' && sourceRole !== 'unknown') return 'draft_to_pool'
  return 'unknown'
}

function classifyDiagnosticMatch(
  match: MechanicFactMatch,
  composition: MechanicDraftContextPlanResult,
): DiagnosticClassificationResult {
  if (match.numericBonusEligibility === 'explanatory_only') {
    return { classification: 'excluded', reason: 'explanatory_only' }
  }
  if (composition.contextCompleteness.patch !== 'known') {
    return { classification: 'not_comparable', reason: 'current_patch_unknown' }
  }

  const sourceRole = match.sourceOwnerRole ?? 'unknown'
  const candidateRole = match.candidateOwnerRole ?? 'unknown'
  const direction = getDiagnosticDirection(match)
  const legacySourceRole =
    match.kind === 'dispel_counter'
      ? 'opponent'
      : match.kind === 'unit_recipient' ||
          match.kind === 'status_follow_up' ||
          match.kind === 'event_reaction'
        ? 'self'
        : null

  if (legacySourceRole !== null) {
    if (direction === 'pool_to_draft') {
      return { classification: 'not_comparable', reason: 'reverse_plan_orientation' }
    }
    if (direction === 'pool_to_pool') {
      return { classification: 'not_comparable', reason: 'multi_step_plan' }
    }
    if (direction === 'unknown') {
      return { classification: 'not_comparable', reason: 'owner_role_unknown' }
    }
    if (!roleIsKnown(candidateRole)) {
      return { classification: 'not_comparable', reason: 'candidate_owner_role_unknown' }
    }
    if (candidateRole !== 'candidate') {
      return { classification: 'excluded', reason: 'candidate_owner_role_mismatch' }
    }
    if (legacySourceRole === 'self' && sourceRole === 'teammate') {
      return { classification: 'canonical_only' }
    }
    if (!roleIsKnown(sourceRole)) {
      return { classification: 'not_comparable', reason: 'source_owner_role_unknown' }
    }
    if (sourceRole !== legacySourceRole) {
      return { classification: 'excluded', reason: 'source_owner_role_mismatch' }
    }
    if (match.kind === 'event_reaction' && !match.damageMechanism) {
      return { classification: 'not_comparable', reason: 'damage_mechanism_unknown' }
    }
    return { classification: 'legacy_comparable' }
  }

  // Resource, ability-grant, cooldown and non-explanatory dependency matches
  // are actor-local. Team-side equality alone is never sufficient.
  if (match.sourceOwnerId && match.candidateOwnerId) {
    if (match.sourceOwnerId !== match.candidateOwnerId) {
      return { classification: 'excluded', reason: 'owner_identity_mismatch' }
    }
    if (
      sourceRole !== 'unknown' &&
      sourceRole !== 'self' &&
      sourceRole !== 'candidate'
    ) {
      return { classification: 'excluded', reason: 'owner_identity_mismatch' }
    }
    if (
      candidateRole !== 'unknown' &&
      candidateRole !== 'self' &&
      candidateRole !== 'candidate'
    ) {
      return { classification: 'excluded', reason: 'owner_identity_mismatch' }
    }
    return { classification: 'canonical_only' }
  }

  const allowedActorRoles = new Set<MechanicShadowDiagnosticOwnerRole>(['self', 'candidate'])
  if (
    (roleIsKnown(sourceRole) && !allowedActorRoles.has(sourceRole)) ||
    (roleIsKnown(candidateRole) && !allowedActorRoles.has(candidateRole))
  ) {
    return { classification: 'excluded', reason: 'owner_identity_mismatch' }
  }
  if (!roleIsKnown(sourceRole) || !roleIsKnown(candidateRole)) {
    return { classification: 'not_comparable', reason: 'owner_identity_unknown' }
  }
  if (actorRoleKey(sourceRole) !== actorRoleKey(candidateRole)) {
    return { classification: 'excluded', reason: 'owner_identity_mismatch' }
  }
  return { classification: 'canonical_only' }
}

const CLASSIFICATION_PRIORITY: Record<MechanicShadowDiagnosticClassification, number> = {
  legacy_comparable: 0,
  canonical_only: 1,
  not_comparable: 2,
  excluded: 3,
}

function resolvedEdgeClassification(
  edge: MutableMatcherDiagnosticEdge,
): DiagnosticClassificationResult {
  const sorted = [...edge.classifications].sort(
    (left, right) =>
      CLASSIFICATION_PRIORITY[left.classification] -
        CLASSIFICATION_PRIORITY[right.classification] ||
      (left.reason ?? '').localeCompare(right.reason ?? ''),
  )
  return sorted[0] ?? { classification: 'not_comparable', reason: 'classification_missing' }
}

function weakestDiagnosticConfidence(
  matches: readonly MechanicFactMatch[],
): MechanicMatchConfidence {
  const rank: Record<MechanicMatchConfidence, number> = {
    verified: 0,
    conditional: 1,
    possible: 2,
  }
  return matches.reduce<MechanicMatchConfidence>(
    (current, match) => (rank[match.confidence] > rank[current] ? match.confidence : current),
    'verified',
  )
}

function buildMechanicMatcherDiagnostics(
  composition: MechanicDraftContextPlanResult,
  maxExamplesInput?: number,
): MechanicShadowMatcherDiagnostics {
  const kinds = Object.keys(MECHANIC_INTERACTION_KIND_SUPPORT) as MechanicInteractionKind[]
  const rawMatchesByKind = new Map<MechanicInteractionKind, Map<string, MechanicFactMatch>>()
  const edgesByKind = new Map<MechanicInteractionKind, Map<string, MutableMatcherDiagnosticEdge>>()
  for (const kind of kinds) {
    rawMatchesByKind.set(kind, new Map())
    edgesByKind.set(kind, new Map())
  }

  // This inventory is sourced from the matcher's full observed result set,
  // not from composition.plans, whose returned list is intentionally capped.
  for (const match of composition.matches) {
    const rawMatches = rawMatchesByKind.get(match.kind)
    const edges = edgesByKind.get(match.kind)
    if (!rawMatches || !edges) continue

    rawMatches.set(match.id, match)
    const key = diagnosticEdgeKey(match)
    let edge = edges.get(key)
    if (!edge) {
      edge = {
        key,
        kind: match.kind,
        sourceAbilityName: match.sourceAbilityName,
        candidateAbilityName: match.candidateAbilityName,
        sourceOwnerId: match.sourceOwnerId,
        candidateOwnerId: match.candidateOwnerId,
        sourceOwnerRole: match.sourceOwnerRole ?? 'unknown',
        candidateOwnerRole: match.candidateOwnerRole ?? 'unknown',
        matches: new Map(),
        directions: new Set(),
        classifications: [],
      }
      edges.set(key, edge)
    }
    edge.matches.set(match.id, match)
    edge.directions.add(getDiagnosticDirection(match))
    edge.classifications.push(classifyDiagnosticMatch(match, composition))
  }

  const byKind = {} as Record<MechanicInteractionKind, MechanicShadowMatcherKindDiagnostics>
  const allEdges: MutableMatcherDiagnosticEdge[] = []
  const totalClassificationCounts = emptyClassificationCounts()
  const totalExcludedFromParityByReason: Record<string, number> = {}
  let totalRawUniqueMatchCount = 0

  for (const kind of kinds) {
    const rawMatches = rawMatchesByKind.get(kind) ?? new Map<string, MechanicFactMatch>()
    const edges = [...(edgesByKind.get(kind)?.values() ?? [])]
    allEdges.push(...edges)
    const byDirection: Record<MechanicShadowDiagnosticDirection, number> = {
      draft_to_pool: 0,
      pool_to_draft: 0,
      pool_to_pool: 0,
      unknown: 0,
    }
    const byConfidence = emptyConfidenceCounts()
    const byClassification = emptyClassificationCounts()
    const byOwnerRoleMap = new Map<string, MechanicShadowOwnerRoleCount>()
    const excludedFromParityByReason: Record<string, number> = {}

    for (const edge of edges) {
      const classification = resolvedEdgeClassification(edge)
      const matches = [...edge.matches.values()]
      const confidence = weakestDiagnosticConfidence(matches)
      byConfidence[confidence] += 1
      byClassification[classification.classification] += 1
      totalClassificationCounts[classification.classification] += 1

      for (const direction of edge.directions) byDirection[direction] += 1

      const ownerRoleKey = edge.sourceOwnerRole + '::' + edge.candidateOwnerRole
      const ownerRoleCount = byOwnerRoleMap.get(ownerRoleKey)
      if (ownerRoleCount) {
        ownerRoleCount.count += 1
      } else {
        byOwnerRoleMap.set(ownerRoleKey, {
          sourceOwnerRole: edge.sourceOwnerRole,
          candidateOwnerRole: edge.candidateOwnerRole,
          count: 1,
        })
      }

      if (classification.classification !== 'legacy_comparable') {
        const reason =
          classification.classification === 'canonical_only'
            ? 'no_legacy_equivalent'
            : (classification.reason ?? classification.classification)
        excludedFromParityByReason[reason] = (excludedFromParityByReason[reason] ?? 0) + 1
        totalExcludedFromParityByReason[reason] =
          (totalExcludedFromParityByReason[reason] ?? 0) + 1
      }
    }

    totalRawUniqueMatchCount += rawMatches.size
    byKind[kind] = {
      kind,
      support: MECHANIC_INTERACTION_KIND_SUPPORT[kind],
      rawUniqueMatchCount: rawMatches.size,
      semanticEdgeCount: edges.length,
      byDirection,
      byOwnerRole: [...byOwnerRoleMap.values()].sort(
        (left, right) =>
          left.sourceOwnerRole.localeCompare(right.sourceOwnerRole) ||
          left.candidateOwnerRole.localeCompare(right.candidateOwnerRole),
      ),
      byConfidence,
      byClassification,
      excludedFromParityByReason,
    }
  }

  const canonicalOnlyEdges = allEdges
    .filter((edge) => resolvedEdgeClassification(edge).classification === 'canonical_only')
    .sort(
      (left, right) =>
        left.kind.localeCompare(right.kind) ||
        left.sourceAbilityName.localeCompare(right.sourceAbilityName) ||
        left.candidateAbilityName.localeCompare(right.candidateAbilityName) ||
        left.key.localeCompare(right.key),
    )
  const canonicalOnlyExamples = canonicalOnlyEdges.map((edge) => {
    const matches = [...edge.matches.values()].sort((left, right) =>
      left.id.localeCompare(right.id),
    )
    const first = matches[0]
    const conditionsByKey = new Map<string, MechanicCondition>()
    for (const match of matches) {
      for (const condition of match.conditions) {
        conditionsByKey.set(JSON.stringify(condition), condition)
      }
    }
    return {
      matcherKind: edge.kind,
      directions: [...edge.directions].sort((left, right) => left.localeCompare(right)),
      sourceAbilityName: edge.sourceAbilityName,
      candidateAbilityName: edge.candidateAbilityName,
      factIds: [
        ...new Set(matches.flatMap((match) => [match.sourceFactId, match.candidateFactId])),
      ].sort(),
      ...(edge.sourceOwnerId ? { sourceOwnerId: edge.sourceOwnerId } : {}),
      ...(edge.candidateOwnerId ? { candidateOwnerId: edge.candidateOwnerId } : {}),
      sourceOwnerRole: edge.sourceOwnerRole,
      candidateOwnerRole: edge.candidateOwnerRole,
      confidence: weakestDiagnosticConfidence(matches),
      conditions: [...conditionsByKey.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([, condition]) => condition),
      evidenceUrls: [...new Set(matches.flatMap((match) => match.evidenceUrls))].sort(),
      reason: first?.reason ?? 'Canonical matcher edge without a legacy comparator.',
    }
  })

  const maxExamples =
    maxExamplesInput === undefined || !Number.isFinite(maxExamplesInput)
      ? 20
      : Math.max(0, Math.floor(maxExamplesInput))

  return {
    summary: {
      rawUniqueMatchCount: totalRawUniqueMatchCount,
      semanticEdgeCount: allEdges.length,
      matcherResultsTruncated: composition.matcherResultsTruncated,
      byClassification: totalClassificationCounts,
      excludedFromParityByReason: totalExcludedFromParityByReason,
      canonicalOnlyExampleCount: canonicalOnlyEdges.length,
      canonicalOnlyExamplesTruncated: canonicalOnlyExamples.length > maxExamples,
    },
    byKind,
    canonicalOnlyExamples: canonicalOnlyExamples.slice(0, maxExamples),
  }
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

  const matcherDiagnostics = buildMechanicMatcherDiagnostics(
    input.canonicalComposition,
    input.maxCanonicalOnlyExamples,
  )
  const canonicalPairEdges = new Map<string, EdgeRecord>()

  let unsupportedAttackCarryMatchCount = 0
  let unresolvedLegacySourceMatchCount = 0
  let skippedCanonicalReversePlanMatchCount = 0
  let skippedCanonicalMultiStepPlanMatchCount = 0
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

  for (const match of input.canonicalComposition.matches) {
    const classification = classifyDiagnosticMatch(match, input.canonicalComposition)

    if (match.numericBonusEligibility === 'explanatory_only') {
      skippedCanonicalExplanatoryMatchCount += 1
    }
    if (classification.classification !== 'legacy_comparable') {
      if (classification.reason === 'reverse_plan_orientation') {
        skippedCanonicalReversePlanMatchCount += 1
      }
      if (classification.reason === 'multi_step_plan') {
        skippedCanonicalMultiStepPlanMatchCount += 1
      }
      if (
        classification.classification === 'excluded' &&
        classification.reason?.includes('owner')
      ) {
        skippedCanonicalOwnershipMatchCount += 1
      }
      continue
    }

    if (match.kind === 'event_reaction') {
      const key = edgeKey(
        'ability_interaction',
        match.sourceAbilityName,
        match.candidateAbilityName,
        match.damageMechanism!,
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
    const key = edgeKey(family, match.sourceAbilityName, match.candidateAbilityName)
    addEdge(canonicalPlanEdges, key, {
      family,
      sourceAbilityName: match.sourceAbilityName,
      candidateAbilityName: match.candidateAbilityName,
      matchIds: [match.id],
      confidence: match.confidence,
    })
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
    skippedCanonicalMultiStepPlanMatchCount,
    skippedCanonicalOwnershipMatchCount,
    skippedCanonicalExplanatoryMatchCount,
    unresolvedLegacyPairMatchCount,
    skippedLegacyPairOrientationMatchCount,
    discrepancyCount: allDiscrepancies.length,
    matcherRawUniqueMatchCount: matcherDiagnostics.summary.rawUniqueMatchCount,
    matcherSemanticEdgeCount: matcherDiagnostics.summary.semanticEdgeCount,
    canonicalOnlySemanticEdgeCount: matcherDiagnostics.summary.byClassification.canonical_only,
    notComparableSemanticEdgeCount: matcherDiagnostics.summary.byClassification.not_comparable,
    excludedSemanticEdgeCount: matcherDiagnostics.summary.byClassification.excluded,
  }

  return {
    schemaVersion: MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION,
    state: comparisonState,
    interpretation,
    coverageBlockers: blockers,
    contextCompleteness: input.canonicalComposition.contextCompleteness,
    summary,
    matcherDiagnostics,
    discrepancies: allDiscrepancies.slice(0, Math.max(0, maxDiscrepancies)),
  }
}
