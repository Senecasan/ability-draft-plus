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

export const MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION = 5 as const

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

export type MechanicShadowComparableEdgeAuditState = 'agreed' | 'canonical_only' | 'legacy_only'

export interface MechanicShadowComparableEdgeAuditSummary {
  edgeCount: number
  agreedEdgeCount: number
  canonicalOnlyEdgeCount: number
  legacyOnlyEdgeCount: number
  edgesTruncated: boolean
}

export interface MechanicShadowComparableEdgeAuditEntry {
  family: MechanicShadowDiscrepancyFamily
  state: MechanicShadowComparableEdgeAuditState
  sourceAbilityName: string
  candidateAbilityName: string
  comparisonDetail?: string
  legacyMatchIds: readonly string[]
  canonicalMatchIds: readonly string[]
  canonicalEvidence: {
    matcherKinds: readonly MechanicInteractionKind[]
    sourceFactIds: readonly string[]
    candidateFactIds: readonly string[]
    sourceAbilityIds: readonly string[]
    candidateAbilityIds: readonly string[]
    sourceOwnerIds: readonly string[]
    candidateOwnerIds: readonly string[]
    sourceOwnerRoles: readonly MechanicShadowDiagnosticOwnerRole[]
    candidateOwnerRoles: readonly MechanicShadowDiagnosticOwnerRole[]
    conditions: readonly MechanicCondition[]
    evidenceUrls: readonly string[]
    weakestConfidence?: MechanicMatchConfidence
  }
  /** Legacy comparison records do not carry typed fact/condition/evidence metadata. */
  legacyFieldAvailability: {
    sourceFactIds: 'unavailable'
    candidateFactIds: 'unavailable'
    conditions: 'unavailable'
    evidenceUrls: 'unavailable'
    ownerIds: 'unavailable'
    ownerRoles: 'membership_only' | 'not_emitted'
  }
}

export interface MechanicShadowComparisonReport {
  schemaVersion: typeof MECHANIC_SHADOW_COMPARISON_SCHEMA_VERSION
  state: MechanicShadowComparisonState
  interpretation: 'confirmed' | 'provisional'
  coverageBlockers: readonly string[]
  contextCompleteness: DraftContextCompleteness
  summary: MechanicShadowComparisonSummary
  matcherDiagnostics: MechanicShadowMatcherDiagnostics
  comparableEdgeAuditSummary: MechanicShadowComparableEdgeAuditSummary
  comparableEdgeAudit: readonly MechanicShadowComparableEdgeAuditEntry[]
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

export type MechanicShadowDiagnosticDirection = MechanicPlanDirection | 'pool_to_pool' | 'unknown'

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
  /** Maximum comparable legacy/canonical edges retained in the local audit. */
  maxComparableEdgeAudit?: number
}

export type MechanicShadowParityProvenanceRequirement =
  | 'fact_ids'
  | 'same_owner_identity'
  | 'damage_mechanism'

export interface MechanicInteractionParityContractRow {
  matcherSupport: 'supported' | 'unsupported'
  legacyFamily: MechanicShadowDiscrepancyFamily | null
  acceptedDirection: 'draft_to_pool' | 'actor_local'
  requiredSourceOwnerRoles: readonly MechanicShadowDiagnosticOwnerRole[]
  requiredCandidateOwnerRoles: readonly MechanicShadowDiagnosticOwnerRole[]
  patchRequirement: 'known'
  requiredProvenance: readonly MechanicShadowParityProvenanceRequirement[]
  nonLegacyTreatment: 'not_applicable' | 'canonical_only' | 'canonical_only_or_explanatory'
  explanatoryOnlyTreatment: 'exclude'
}

/** Exhaustive compatibility contract for every canonical matcher kind. */
export const MECHANIC_INTERACTION_PARITY_CONTRACT: Record<
  MechanicInteractionKind,
  MechanicInteractionParityContractRow
> = {
  status_follow_up: {
    matcherSupport: 'supported',
    legacyFamily: 'statusFollowup',
    acceptedDirection: 'draft_to_pool',
    requiredSourceOwnerRoles: ['self'],
    requiredCandidateOwnerRoles: ['candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids'],
    nonLegacyTreatment: 'not_applicable',
    explanatoryOnlyTreatment: 'exclude',
  },
  dispel_counter: {
    matcherSupport: 'supported',
    legacyFamily: 'statusCounter',
    acceptedDirection: 'draft_to_pool',
    requiredSourceOwnerRoles: ['opponent'],
    requiredCandidateOwnerRoles: ['candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids'],
    nonLegacyTreatment: 'not_applicable',
    explanatoryOnlyTreatment: 'exclude',
  },
  unit_recipient: {
    matcherSupport: 'supported',
    legacyFamily: 'controlledUnits',
    acceptedDirection: 'draft_to_pool',
    requiredSourceOwnerRoles: ['self'],
    requiredCandidateOwnerRoles: ['candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids'],
    nonLegacyTreatment: 'not_applicable',
    explanatoryOnlyTreatment: 'exclude',
  },
  ability_dependency: {
    matcherSupport: 'supported',
    legacyFamily: null,
    acceptedDirection: 'actor_local',
    requiredSourceOwnerRoles: ['self', 'candidate'],
    requiredCandidateOwnerRoles: ['self', 'candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids', 'same_owner_identity'],
    nonLegacyTreatment: 'canonical_only_or_explanatory',
    explanatoryOnlyTreatment: 'exclude',
  },
  event_reaction: {
    matcherSupport: 'supported',
    legacyFamily: 'ability_interaction',
    acceptedDirection: 'draft_to_pool',
    requiredSourceOwnerRoles: ['self'],
    requiredCandidateOwnerRoles: ['candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids', 'damage_mechanism'],
    nonLegacyTreatment: 'not_applicable',
    explanatoryOnlyTreatment: 'exclude',
  },
  resource_interaction: {
    matcherSupport: 'supported',
    legacyFamily: null,
    acceptedDirection: 'actor_local',
    requiredSourceOwnerRoles: ['self', 'candidate'],
    requiredCandidateOwnerRoles: ['self', 'candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids', 'same_owner_identity'],
    nonLegacyTreatment: 'canonical_only',
    explanatoryOnlyTreatment: 'exclude',
  },
  ability_grant: {
    matcherSupport: 'supported',
    legacyFamily: null,
    acceptedDirection: 'actor_local',
    requiredSourceOwnerRoles: ['self', 'candidate'],
    requiredCandidateOwnerRoles: ['self', 'candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids', 'same_owner_identity'],
    nonLegacyTreatment: 'canonical_only',
    explanatoryOnlyTreatment: 'exclude',
  },
  cooldown_interaction: {
    matcherSupport: 'supported',
    legacyFamily: null,
    acceptedDirection: 'actor_local',
    requiredSourceOwnerRoles: ['self', 'candidate'],
    requiredCandidateOwnerRoles: ['self', 'candidate'],
    patchRequirement: 'known',
    requiredProvenance: ['fact_ids', 'same_owner_identity'],
    nonLegacyTreatment: 'canonical_only',
    explanatoryOnlyTreatment: 'exclude',
  },
}

interface EdgeRecord {
  family: MechanicShadowDiscrepancyFamily
  sourceAbilityName: string
  candidateAbilityName: string
  matchIds: string[]
  confidence?: string
  comparisonDetail?: string
  canonicalMatches?: MechanicFactMatch[]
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
    for (const matchId of edge.matchIds) {
      if (!existing.matchIds.includes(matchId)) existing.matchIds.push(matchId)
    }
    for (const match of edge.canonicalMatches ?? []) {
      if (!(existing.canonicalMatches ?? []).some((current) => current.id === match.id)) {
        existing.canonicalMatches = [...(existing.canonicalMatches ?? []), match]
      }
    }
    if (!existing.comparisonDetail && edge.comparisonDetail) {
      existing.comparisonDetail = edge.comparisonDetail
    }
    if (
      edge.confidence === 'possible' ||
      (edge.confidence === 'conditional' && existing.confidence === 'verified')
    ) {
      existing.confidence = edge.confidence
    }
    return
  }
  edges.set(key, {
    ...edge,
    matchIds: [...edge.matchIds],
    ...(edge.canonicalMatches ? { canonicalMatches: [...edge.canonicalMatches] } : {}),
  })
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

function getDiagnosticDirection(match: MechanicFactMatch): MechanicShadowDiagnosticDirection {
  const sourceRole = match.sourceOwnerRole ?? 'unknown'
  const candidateRole = match.candidateOwnerRole ?? 'unknown'
  if (sourceRole === 'candidate') {
    if (candidateRole === 'candidate') return 'pool_to_pool'
    return candidateRole === 'unknown' ? 'unknown' : 'pool_to_draft'
  }
  if (candidateRole === 'candidate' && sourceRole !== 'unknown') return 'draft_to_pool'
  return 'unknown'
}

function getRequiredProvenanceFailure(
  match: MechanicFactMatch,
  contract: MechanicInteractionParityContractRow,
): 'fact_provenance_missing' | 'damage_mechanism_unknown' | undefined {
  if (
    contract.requiredProvenance.includes('fact_ids') &&
    (!match.sourceFactId.trim() || !match.candidateFactId.trim())
  ) {
    return 'fact_provenance_missing'
  }
  if (contract.requiredProvenance.includes('damage_mechanism') && !match.damageMechanism) {
    return 'damage_mechanism_unknown'
  }
  return undefined
}

function classifyDiagnosticMatch(
  match: MechanicFactMatch,
  composition: MechanicDraftContextPlanResult,
): DiagnosticClassificationResult {
  const contract = MECHANIC_INTERACTION_PARITY_CONTRACT[match.kind]
  if (
    contract.explanatoryOnlyTreatment === 'exclude' &&
    match.numericBonusEligibility === 'explanatory_only'
  ) {
    return { classification: 'excluded', reason: 'explanatory_only' }
  }
  if (contract.patchRequirement === 'known' && composition.contextCompleteness.patch !== 'known') {
    return { classification: 'not_comparable', reason: 'current_patch_unknown' }
  }
  const sourceRole = match.sourceOwnerRole ?? 'unknown'
  const candidateRole = match.candidateOwnerRole ?? 'unknown'
  const direction = getDiagnosticDirection(match)

  if (contract.legacyFamily !== null) {
    if (contract.acceptedDirection === 'draft_to_pool') {
      if (direction === 'pool_to_draft') {
        return { classification: 'not_comparable', reason: 'reverse_plan_orientation' }
      }
      if (direction === 'pool_to_pool') {
        return { classification: 'not_comparable', reason: 'multi_step_plan' }
      }
      if (direction === 'unknown') {
        return { classification: 'not_comparable', reason: 'owner_role_unknown' }
      }
    }
    if (!roleIsKnown(candidateRole)) {
      return { classification: 'not_comparable', reason: 'candidate_owner_role_unknown' }
    }
    if (!contract.requiredCandidateOwnerRoles.includes(candidateRole)) {
      return { classification: 'excluded', reason: 'candidate_owner_role_mismatch' }
    }
    if (contract.requiredSourceOwnerRoles.includes('self') && sourceRole === 'teammate') {
      const provenanceFailure = getRequiredProvenanceFailure(match, contract)
      if (provenanceFailure) {
        return { classification: 'not_comparable', reason: provenanceFailure }
      }
      return { classification: 'canonical_only' }
    }
    if (!roleIsKnown(sourceRole)) {
      return { classification: 'not_comparable', reason: 'source_owner_role_unknown' }
    }
    if (!contract.requiredSourceOwnerRoles.includes(sourceRole)) {
      return { classification: 'excluded', reason: 'source_owner_role_mismatch' }
    }
    const provenanceFailure = getRequiredProvenanceFailure(match, contract)
    if (provenanceFailure) {
      return { classification: 'not_comparable', reason: provenanceFailure }
    }
    return { classification: 'legacy_comparable' }
  }

  // Non-legacy contracts are actor-local; matching owners are required even
  // when their team-side labels happen to be equal.
  if (match.sourceOwnerId && match.candidateOwnerId) {
    if (match.sourceOwnerId !== match.candidateOwnerId) {
      return { classification: 'excluded', reason: 'owner_identity_mismatch' }
    }
    if (
      (roleIsKnown(sourceRole) && !contract.requiredSourceOwnerRoles.includes(sourceRole)) ||
      (roleIsKnown(candidateRole) && !contract.requiredCandidateOwnerRoles.includes(candidateRole))
    ) {
      return { classification: 'excluded', reason: 'owner_identity_mismatch' }
    }
    const provenanceFailure = getRequiredProvenanceFailure(match, contract)
    if (provenanceFailure) {
      return { classification: 'not_comparable', reason: provenanceFailure }
    }
    return { classification: 'canonical_only' }
  }

  if (
    (roleIsKnown(sourceRole) && !contract.requiredSourceOwnerRoles.includes(sourceRole)) ||
    (roleIsKnown(candidateRole) && !contract.requiredCandidateOwnerRoles.includes(candidateRole))
  ) {
    return { classification: 'excluded', reason: 'owner_identity_mismatch' }
  }
  if (!roleIsKnown(sourceRole) || !roleIsKnown(candidateRole)) {
    return { classification: 'not_comparable', reason: 'owner_identity_unknown' }
  }
  if (actorRoleKey(sourceRole) !== actorRoleKey(candidateRole)) {
    return { classification: 'excluded', reason: 'owner_identity_mismatch' }
  }
  const provenanceFailure = getRequiredProvenanceFailure(match, contract)
  if (provenanceFailure) {
    return { classification: 'not_comparable', reason: provenanceFailure }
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
  const kinds = Object.keys(MECHANIC_INTERACTION_PARITY_CONTRACT) as MechanicInteractionKind[]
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
        totalExcludedFromParityByReason[reason] = (totalExcludedFromParityByReason[reason] ?? 0) + 1
      }
    }

    totalRawUniqueMatchCount += rawMatches.size
    byKind[kind] = {
      kind,
      support: MECHANIC_INTERACTION_PARITY_CONTRACT[kind].matcherSupport,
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

function getComparableLegacyFamilies(): MechanicShadowDiscrepancyFamily[] {
  const families = new Set<MechanicShadowDiscrepancyFamily>()
  for (const contract of Object.values(MECHANIC_INTERACTION_PARITY_CONTRACT)) {
    if (contract.legacyFamily !== null) families.add(contract.legacyFamily)
  }
  return [...families].sort((left, right) => left.localeCompare(right))
}

function sortedUniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right))
}

function buildComparableEdgeAudit(
  legacyPlanEdges: ReadonlyMap<string, EdgeRecord>,
  canonicalPlanEdges: ReadonlyMap<string, EdgeRecord>,
  legacyPairEdges: ReadonlyMap<string, EdgeRecord>,
  canonicalPairEdges: ReadonlyMap<string, EdgeRecord>,
  maxEntriesInput?: number,
): {
  summary: MechanicShadowComparableEdgeAuditSummary
  entries: MechanicShadowComparableEdgeAuditEntry[]
} {
  const entries: MechanicShadowComparableEdgeAuditEntry[] = []

  for (const family of getComparableLegacyFamilies()) {
    const isPairFamily = family === 'ability_interaction'
    const legacy = isPairFamily ? legacyPairEdges : legacyPlanEdges
    const canonical = isPairFamily ? canonicalPairEdges : canonicalPlanEdges
    const legacyForFamily = new Map([...legacy].filter(([, edge]) => edge.family === family))
    const canonicalForFamily = new Map([...canonical].filter(([, edge]) => edge.family === family))
    const keys = new Set([...legacyForFamily.keys(), ...canonicalForFamily.keys()])

    for (const key of keys) {
      const legacyEdge = legacyForFamily.get(key)
      const canonicalEdge = canonicalForFamily.get(key)
      const edge = canonicalEdge ?? legacyEdge
      if (!edge) continue
      const state: MechanicShadowComparableEdgeAuditState =
        legacyEdge && canonicalEdge ? 'agreed' : canonicalEdge ? 'canonical_only' : 'legacy_only'
      const canonicalMatches = [...(canonicalEdge?.canonicalMatches ?? [])].sort((left, right) =>
        left.id.localeCompare(right.id),
      )
      const conditionsByKey = new Map<string, MechanicCondition>()
      for (const match of canonicalMatches) {
        for (const condition of match.conditions) {
          conditionsByKey.set(JSON.stringify(condition), condition)
        }
      }
      const roleValues = (
        values: readonly (MechanicFactOwnerRole | undefined)[],
      ): MechanicShadowDiagnosticOwnerRole[] =>
        sortedUniqueStrings(
          values.map((role) => role ?? 'unknown'),
        ) as MechanicShadowDiagnosticOwnerRole[]

      entries.push({
        family,
        state,
        sourceAbilityName: edge.sourceAbilityName,
        candidateAbilityName: edge.candidateAbilityName,
        ...(edge.comparisonDetail ? { comparisonDetail: edge.comparisonDetail } : {}),
        legacyMatchIds: legacyEdge ? sortedUniqueStrings(legacyEdge.matchIds) : [],
        canonicalMatchIds: canonicalEdge ? sortedUniqueStrings(canonicalEdge.matchIds) : [],
        canonicalEvidence: {
          matcherKinds: sortedUniqueStrings(
            canonicalMatches.map((match) => match.kind),
          ) as MechanicInteractionKind[],
          sourceFactIds: sortedUniqueStrings(canonicalMatches.map((match) => match.sourceFactId)),
          candidateFactIds: sortedUniqueStrings(
            canonicalMatches.map((match) => match.candidateFactId),
          ),
          sourceAbilityIds: sortedUniqueStrings(
            canonicalMatches.map((match) => match.sourceAbilityName),
          ),
          candidateAbilityIds: sortedUniqueStrings(
            canonicalMatches.map((match) => match.candidateAbilityName),
          ),
          sourceOwnerIds: sortedUniqueStrings(
            canonicalMatches.flatMap((match) => (match.sourceOwnerId ? [match.sourceOwnerId] : [])),
          ),
          candidateOwnerIds: sortedUniqueStrings(
            canonicalMatches.flatMap((match) =>
              match.candidateOwnerId ? [match.candidateOwnerId] : [],
            ),
          ),
          sourceOwnerRoles: roleValues(canonicalMatches.map((match) => match.sourceOwnerRole)),
          candidateOwnerRoles: roleValues(
            canonicalMatches.map((match) => match.candidateOwnerRole),
          ),
          conditions: [...conditionsByKey.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([, condition]) => condition),
          evidenceUrls: sortedUniqueStrings(
            canonicalMatches.flatMap((match) => match.evidenceUrls),
          ),
          ...(canonicalMatches.length > 0
            ? { weakestConfidence: weakestDiagnosticConfidence(canonicalMatches) }
            : {}),
        },
        legacyFieldAvailability: {
          sourceFactIds: 'unavailable',
          candidateFactIds: 'unavailable',
          conditions: 'unavailable',
          evidenceUrls: 'unavailable',
          ownerIds: 'unavailable',
          ownerRoles: legacyEdge ? 'membership_only' : 'not_emitted',
        },
      })
    }
  }

  entries.sort(
    (left, right) =>
      left.family.localeCompare(right.family) ||
      left.sourceAbilityName.localeCompare(right.sourceAbilityName) ||
      left.candidateAbilityName.localeCompare(right.candidateAbilityName) ||
      (left.comparisonDetail ?? '').localeCompare(right.comparisonDetail ?? '') ||
      left.state.localeCompare(right.state),
  )
  const maxEntries =
    maxEntriesInput === undefined || !Number.isFinite(maxEntriesInput)
      ? 100
      : Math.max(0, Math.floor(maxEntriesInput))
  const summary: MechanicShadowComparableEdgeAuditSummary = {
    edgeCount: entries.length,
    agreedEdgeCount: entries.filter((entry) => entry.state === 'agreed').length,
    canonicalOnlyEdgeCount: entries.filter((entry) => entry.state === 'canonical_only').length,
    legacyOnlyEdgeCount: entries.filter((entry) => entry.state === 'legacy_only').length,
    edgesTruncated: entries.length > maxEntries,
  }
  return { summary, entries: entries.slice(0, maxEntries) }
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
    if (
      match.plan !== 'controlledUnits' &&
      match.plan !== 'statusFollowup' &&
      match.plan !== 'statusCounter'
    ) {
      continue
    }
    const family = match.plan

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
        comparisonDetail: event.damageMechanism,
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

    const contract = MECHANIC_INTERACTION_PARITY_CONTRACT[match.kind]
    const family = contract.legacyFamily
    if (family === null) continue

    if (family === 'ability_interaction') {
      const detail = match.damageMechanism
      if (!detail) continue
      const key = edgeKey(family, match.sourceAbilityName, match.candidateAbilityName, detail)
      addEdge(canonicalPairEdges, key, {
        family,
        sourceAbilityName: match.sourceAbilityName,
        candidateAbilityName: match.candidateAbilityName,
        matchIds: [match.id],
        confidence: match.confidence,
        comparisonDetail: detail,
        canonicalMatches: [match],
      })
      continue
    }

    const key = edgeKey(family, match.sourceAbilityName, match.candidateAbilityName)
    addEdge(canonicalPlanEdges, key, {
      family,
      sourceAbilityName: match.sourceAbilityName,
      candidateAbilityName: match.candidateAbilityName,
      matchIds: [match.id],
      confidence: match.confidence,
      canonicalMatches: [match],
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

  for (const family of getComparableLegacyFamilies()) {
    const isPairFamily = family === 'ability_interaction'
    collectDiscrepancies(
      family,
      isPairFamily ? legacyPairEdges : legacyPlanEdges,
      isPairFamily ? canonicalPairEdges : canonicalPlanEdges,
    )
  }

  const comparableAudit = buildComparableEdgeAudit(
    legacyPlanEdges,
    canonicalPlanEdges,
    legacyPairEdges,
    canonicalPairEdges,
    input.maxComparableEdgeAudit,
  )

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
    comparableEdgeAuditSummary: comparableAudit.summary,
    comparableEdgeAudit: comparableAudit.entries,
    discrepancies: allDiscrepancies.slice(0, Math.max(0, maxDiscrepancies)),
  }
}
