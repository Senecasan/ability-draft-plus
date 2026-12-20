// @DEV-GUIDE: Deterministic offline audit for locally captured recommendation replays.
// It accepts only recorder-marked runtime snapshots, re-runs the pure evaluator, and never uploads data.
import {
  replayRecommendationSnapshot,
  type RecommendationReplayContext,
  type RecommendationReplayInput,
  type RecommendationReplaySnapshot,
  type RecommendationReplaySnapshotDraft,
} from './recommendation-replay'
import type { RecommendationShadowReport } from './recommendation-shadow'

export interface RecommendationReplayAuditFile {
  fileName: string
  value?: unknown
  readError?: 'invalid_json' | 'read_error'
}

export type RecommendationReplayAuditIssueCode =
  | 'invalid_json'
  | 'read_error'
  | 'unsupported_schema_version'
  | 'capture_source_unverified'
  | 'invalid_snapshot_shape'
  | 'replay_failed'

export interface RecommendationReplayAuditIssue {
  fileName: string
  code: RecommendationReplayAuditIssueCode
}

export interface RecommendationReplayAuditMismatch {
  fileName: string
  fields: string[]
  baselineLegacyTopPickId: string | null
  baselineShadowTopPickId: string | null
  replayLegacyTopPickId: string | null
  replayShadowTopPickId: string | null
}

export interface RecommendationReplayAuditPatchMetrics {
  patch: string
  snapshotCount: number
  draftSessionCount: number
  firstPickAgreementCount: number
  firstPickEvaluatedCount: number
  meanTopKJaccard: number | null
  profileCoverageRate: number | null
  blockedCandidateRate: number | null
  sessionFirstPickAgreementRate: number | null
  sessionMeanTopKJaccard: number | null
  sessionProfileCoverageRate: number | null
  sessionBlockedCandidateRate: number | null
}

export interface RecommendationReplayAuditSegmentMetrics {
  value: string
  snapshotCount: number
  draftSessionCount: number
  firstPickAgreementRate: number | null
  meanTopKJaccard: number | null
  profileCoverageRate: number | null
  blockedCandidateRate: number | null
}

export interface RecommendationReplayAuditEvidenceQuality {
  draftSessionCount: number
  contextCaptureCount: number
  unsegmentedLegacyCaptureCount: number
  unknownPhaseCaptureCount: number
  unknownTeamSideCaptureCount: number
  unknownMySpotCaptureCount: number
  completePoolCaptureCount: number
  partialPoolCaptureCount: number
  unknownPoolCaptureCount: number
  completeModelAttributionCaptureCount: number
  partialModelAttributionCaptureCount: number
  unknownModelAttributionCaptureCount: number
  notStartedModelAttributionCaptureCount: number
}

export interface RecommendationReplayAuditReport {
  schemaVersion: 2
  generatedAt: string
  status: 'replayable' | 'issues' | 'empty'
  source: 'accepted-runtime-scan'
  summary: {
    inputFileCount: number
    acceptedCaptureCount: number
    invalidFileCount: number
    exactReplayCount: number
    replayMismatchCount: number
    deterministicReplayRate: number | null
    firstPickAgreementCount: number
    firstPickEvaluatedCount: number
    firstPickAgreementRate: number | null
    meanTopKJaccard: number | null
    candidateCount: number
    candidatesWithProfiles: number
    profileCoverageRate: number | null
    blockedCandidateCount: number
    blockedCandidateRate: number | null
    draftSessionCount: number
    unsegmentedLegacyCaptureCount: number
    sessionFirstPickAgreementRate: number | null
    sessionMeanTopKJaccard: number | null
    sessionProfileCoverageRate: number | null
    sessionBlockedCandidateRate: number | null
  }
  evidenceQuality: RecommendationReplayAuditEvidenceQuality
  segmentations: {
    draftPhase: RecommendationReplayAuditSegmentMetrics[]
    teamSide: RecommendationReplayAuditSegmentMetrics[]
    mySpotState: RecommendationReplayAuditSegmentMetrics[]
    poolCompleteness: RecommendationReplayAuditSegmentMetrics[]
    modelAttribution: RecommendationReplayAuditSegmentMetrics[]
  }
  patches: RecommendationReplayAuditPatchMetrics[]
  issues: RecommendationReplayAuditIssue[]
  mismatches: RecommendationReplayAuditMismatch[]
  interpretation: string[]
}

interface AcceptedReplay {
  fileName: string
  replayReport: RecommendationShadowReport
  exactMatch: boolean
  draftSessionId: string | null
  context: RecommendationReplayContext | null
}

type LegacyRecommendationReplaySnapshot = {
  schemaVersion: 1
  capturedAt: string
  captureSource: 'accepted-runtime-scan'
  profileIndex: RecommendationReplaySnapshotDraft['profileIndex']
  input: RecommendationReplayInput
  baselineReport: RecommendationShadowReport
}

type ValidatedRecommendationReplaySnapshot =
  | LegacyRecommendationReplaySnapshot
  | RecommendationReplaySnapshot

function isVersion2Snapshot(
  snapshot: ValidatedRecommendationReplaySnapshot,
): snapshot is RecommendationReplaySnapshot {
  return 'draftSessionId' in snapshot && 'context' in snapshot
}

type UnknownRecord = Record<string, unknown>

const ROOT_KEYS_V1 = [
  'schemaVersion',
  'captureSource',
  'capturedAt',
  'profileIndex',
  'input',
  'baselineReport',
] as const

const ROOT_KEYS_V2 = [
  ...ROOT_KEYS_V1,
  'draftSessionId',
  'context',
] as const

const INPUT_REQUIRED_KEYS = [
  'myPlayerIndex',
  'myHeroModelId',
  'pickedAbilities',
  'poolAbilityIds',
  'identifiedHeroModels',
  'modelAssignments',
  'candidates',
  'rolePositions',
  'legacyTopPickIds',
] as const

const PROFILE_DIAGNOSTIC_KEYS = [
  'abilityProfileCount',
  'heroProfileCount',
  'invalidAbilityProfileCount',
  'invalidHeroProfileCount',
  'staleAbilityProfileCount',
  'staleHeroProfileCount',
  'unknownTagCount',
] as const

const REPORT_KEYS = [
  'status',
  'coverage',
  'legacyTopPickId',
  'shadowTopPickId',
  'topPickAgreement',
  'legacyTopPickRank',
  'legacyTopPickIds',
  'shadowTopPickIds',
  'shadowTopCandidates',
  'blockedCandidateCount',
  'blockedCandidates',
  'topKOverlap',
  'teamNeeds',
  'diagnostics',
] as const

const COVERAGE_KEYS = [
  'currentPatch',
  'poolAbilityCount',
  'candidateCount',
  'candidatesWithProfiles',
  'candidatesMissingProfiles',
  'eligibleCandidateCount',
  'blockedCandidateCount',
  'abilityProfileCount',
  'heroProfileCount',
  'invalidAbilityProfileCount',
  'invalidHeroProfileCount',
  'staleAbilityProfileCount',
  'staleHeroProfileCount',
  'unknownTagCount',
] as const

const DIAGNOSTIC_KEYS = [
  'ownPicksWithoutProfile',
  'ownPicksUnreviewed',
  'enemyPicksWithoutProfile',
  'enemyPicksUnreviewed',
  'poolAbilitiesWithoutProfile',
  'poolAbilitiesUnreviewed',
] as const

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasExactKeys(
  value: UnknownRecord,
  required: readonly string[],
  optional: readonly string[] = [],
): boolean {
  const allowed = new Set([...required, ...optional])
  return (
    required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => allowed.has(key))
  )
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString)
}

function isStringRecordOfStringArrays(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every(isStringArray)
}

function isReview(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ['status', 'confidence', 'reviewedPatch']) ||
    !isString(value.status) ||
    !isString(value.confidence) ||
    !isNullableString(value.reviewedPatch)
  ) {
    return false
  }
  return (
    ['migrated_unverified', 'unreviewed', 'reviewed'].includes(value.status) &&
    ['unverified', 'low', 'medium', 'high'].includes(value.confidence)
  )
}

function isAbilityProfileRow(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ['key', 'profile']) ||
    !isString(value.key) ||
    !isRecord(value.profile)
  ) {
    return false
  }
  const profile = value.profile
  if (
    !hasExactKeys(profile, ['abilityId', 'abilityDraftAvailability', 'review', 'profile']) ||
    !isString(profile.abilityId) ||
    profile.abilityId !== value.key ||
    !['unknown', 'available', 'unavailable'].includes(String(profile.abilityDraftAvailability)) ||
    !isReview(profile.review) ||
    !isRecord(profile.profile)
  ) {
    return false
  }
  const semantics = profile.profile
  if (
    !hasExactKeys(
      semantics,
      ['tags'],
      ['requires', 'combos', 'viaUpgrade', 'with', 'roleMust', 'roleAvoid'],
    ) ||
    !isStringArray(semantics.tags)
  ) {
    return false
  }
  for (const key of ['requires', 'combos', 'roleMust', 'roleAvoid']) {
    if (Object.hasOwn(semantics, key) && !isStringArray(semantics[key])) return false
  }
  if (Object.hasOwn(semantics, 'with') && !isStringRecordOfStringArrays(semantics.with)) {
    return false
  }
  if (
    Object.hasOwn(semantics, 'viaUpgrade') &&
    (!isRecord(semantics.viaUpgrade) ||
      !Object.values(semantics.viaUpgrade).every((item) => item === 'shard' || item === 'scepter'))
  ) {
    return false
  }
  return true
}

function isHeroProfileRow(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, ['key', 'profile']) ||
    !isString(value.key) ||
    !isRecord(value.profile)
  ) {
    return false
  }
  const profile = value.profile
  if (
    !hasExactKeys(profile, ['heroId', 'review', 'model']) ||
    !isString(profile.heroId) ||
    !isReview(profile.review) ||
    !isRecord(profile.model) ||
    !hasExactKeys(profile.model, [], ['attackType'])
  ) {
    return false
  }
  return (
    !Object.hasOwn(profile.model, 'attackType') ||
    profile.model.attackType === null ||
    ['Melee', 'Ranged'].includes(String(profile.model.attackType))
  )
}

function isRecommendationInput(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, INPUT_REQUIRED_KEYS, ['myOwnedUpgrades']) ||
    !(
      value.myPlayerIndex === null ||
      (isInteger(value.myPlayerIndex) &&
        Number(value.myPlayerIndex) >= 0 &&
        Number(value.myPlayerIndex) < 10)
    ) ||
    !isNullableString(value.myHeroModelId) ||
    !Array.isArray(value.pickedAbilities) ||
    !Array.isArray(value.poolAbilityIds) ||
    !Array.isArray(value.identifiedHeroModels) ||
    !Array.isArray(value.modelAssignments) ||
    !Array.isArray(value.candidates) ||
    !isStringArray(value.rolePositions) ||
    !isStringArray(value.legacyTopPickIds)
  ) {
    return false
  }
  if (
    value.myOwnedUpgrades !== undefined &&
    (!Array.isArray(value.myOwnedUpgrades) ||
      !value.myOwnedUpgrades.every((item) => item === 'shard' || item === 'scepter'))
  ) {
    return false
  }
  if (
    !value.pickedAbilities.every(
      (pick) =>
        isRecord(pick) &&
        hasExactKeys(pick, ['abilityId', 'playerIndex']) &&
        isString(pick.abilityId) &&
        isInteger(pick.playerIndex) &&
        Number(pick.playerIndex) >= 0 &&
        Number(pick.playerIndex) < 10,
    )
  ) {
    return false
  }
  if (!isStringArray(value.poolAbilityIds)) return false
  if (
    !value.identifiedHeroModels.every(
      (model) =>
        isRecord(model) &&
        hasExactKeys(model, ['heroOrder', 'heroName', 'dbHeroId']) &&
        isInteger(model.heroOrder) &&
        isString(model.heroName) &&
        (model.dbHeroId === null || isInteger(model.dbHeroId)),
    )
  ) {
    return false
  }
  if (
    !value.modelAssignments.every(
      (assignment) =>
        isRecord(assignment) &&
        hasExactKeys(assignment, ['poolHeroOrder', 'playerIndex']) &&
        isInteger(assignment.poolHeroOrder) &&
        isInteger(assignment.playerIndex),
    )
  ) {
    return false
  }
  return value.candidates.every((candidate) => {
    if (
      !isRecord(candidate) ||
      !hasExactKeys(
        candidate,
        ['abilityId', 'statisticalScore'],
        ['statisticalSynergy', 'modelSynergy'],
      ) ||
      !isString(candidate.abilityId) ||
      !(candidate.statisticalScore === null || isFiniteNumber(candidate.statisticalScore))
    ) {
      return false
    }
    if (Object.hasOwn(candidate, 'statisticalSynergy')) {
      const synergy = candidate.statisticalSynergy
      if (
        !isRecord(synergy) ||
        !hasExactKeys(synergy, ['score', 'partnerAbilityIds'], ['sampleCount']) ||
        !isFiniteNumber(synergy.score) ||
        !isStringArray(synergy.partnerAbilityIds) ||
        (Object.hasOwn(synergy, 'sampleCount') && !isFiniteNumber(synergy.sampleCount))
      ) {
        return false
      }
    }
    if (Object.hasOwn(candidate, 'modelSynergy')) {
      const synergy = candidate.modelSynergy
      if (
        !isRecord(synergy) ||
        !hasExactKeys(synergy, ['score'], ['sampleCount']) ||
        !isFiniteNumber(synergy.score) ||
        (Object.hasOwn(synergy, 'sampleCount') && !isFiniteNumber(synergy.sampleCount))
      ) {
        return false
      }
    }
    return true
  })
}

const FACTOR_KEYS = ['statistics', 'teamNeeds', 'synergy', 'modelFit', 'counter'] as const

function isFactorRecord(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasExactKeys(value, FACTOR_KEYS) &&
    Object.values(value).every(isFiniteNumber)
  )
}

function isShadowCandidate(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      'rank',
      'abilityId',
      'score',
      'factors',
      'rawFactors',
      'profileConfidence',
      'reasons',
      'warnings',
      'evidence',
    ]) ||
    !isFiniteNumber(value.rank) ||
    !isString(value.abilityId) ||
    !isFiniteNumber(value.score) ||
    !isFactorRecord(value.factors) ||
    !isFactorRecord(value.rawFactors) ||
    !isFiniteNumber(value.profileConfidence) ||
    !isStringArray(value.reasons) ||
    !isStringArray(value.warnings) ||
    !isRecord(value.evidence) ||
    !hasExactKeys(value.evidence, [
      'statisticalSynergyPartners',
      'enemyComboPartners',
      'teamNeedsCovered',
      'statisticalSynergySamples',
      'modelSynergySamples',
    ])
  ) {
    return false
  }
  return (
    isStringArray(value.evidence.statisticalSynergyPartners) &&
    isStringArray(value.evidence.enemyComboPartners) &&
    isStringArray(value.evidence.teamNeedsCovered) &&
    (value.evidence.statisticalSynergySamples === null ||
      isFiniteNumber(value.evidence.statisticalSynergySamples)) &&
    (value.evidence.modelSynergySamples === null ||
      isFiniteNumber(value.evidence.modelSynergySamples))
  )
}

function isBlockedCandidate(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasExactKeys(value, ['abilityId', 'blockedReasons', 'warnings']) &&
    isString(value.abilityId) &&
    isStringArray(value.blockedReasons) &&
    isStringArray(value.warnings)
  )
}

function isTeamNeed(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasExactKeys(value, ['key', 'state', 'priorityScore', 'poolSupplyCount']) &&
    isString(value.key) &&
    ['covered', 'partial', 'uncovered', 'no_pool_supply'].includes(String(value.state)) &&
    isFiniteNumber(value.priorityScore) &&
    isFiniteNumber(value.poolSupplyCount)
  )
}

function isShadowReport(value: unknown): value is RecommendationShadowReport {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, REPORT_KEYS, ['disabledReason']) ||
    (value.status !== 'ready' && value.status !== 'disabled') ||
    (value.status === 'ready' && Object.hasOwn(value, 'disabledReason')) ||
    (value.status === 'disabled' &&
      !['profile_index_unavailable', 'my_spot_unknown'].includes(String(value.disabledReason))) ||
    !isRecord(value.coverage) ||
    !hasExactKeys(value.coverage, COVERAGE_KEYS) ||
    !isRecord(value.topKOverlap) ||
    !hasExactKeys(value.topKOverlap, [
      'legacyCount',
      'shadowCount',
      'intersectionCount',
      'jaccard',
    ]) ||
    !isRecord(value.diagnostics) ||
    !hasExactKeys(value.diagnostics, DIAGNOSTIC_KEYS)
  ) {
    return false
  }
  if (
    !isNullableString(value.coverage.currentPatch) ||
    !Object.entries(value.coverage).every(([key, item]) =>
      key === 'currentPatch' ? isNullableString(item) : isFiniteNumber(item),
    ) ||
    !isNullableString(value.legacyTopPickId) ||
    !isNullableString(value.shadowTopPickId) ||
    !(value.topPickAgreement === null || typeof value.topPickAgreement === 'boolean') ||
    !(value.legacyTopPickRank === null || isFiniteNumber(value.legacyTopPickRank)) ||
    !isStringArray(value.legacyTopPickIds) ||
    !isStringArray(value.shadowTopPickIds) ||
    !Array.isArray(value.shadowTopCandidates) ||
    !value.shadowTopCandidates.every(isShadowCandidate) ||
    !isFiniteNumber(value.blockedCandidateCount) ||
    !Array.isArray(value.blockedCandidates) ||
    !value.blockedCandidates.every(isBlockedCandidate) ||
    !isFiniteNumber(value.topKOverlap.legacyCount) ||
    !isFiniteNumber(value.topKOverlap.shadowCount) ||
    !isFiniteNumber(value.topKOverlap.intersectionCount) ||
    !(value.topKOverlap.jaccard === null || isFiniteNumber(value.topKOverlap.jaccard)) ||
    !Array.isArray(value.teamNeeds) ||
    !value.teamNeeds.every(isTeamNeed) ||
    !Object.values(value.diagnostics).every(isFiniteNumber)
  ) {
    return false
  }
  if (
    value.status === 'disabled' &&
    (value.legacyTopPickId !== null ||
      value.shadowTopPickId !== null ||
      value.topPickAgreement !== null ||
      value.legacyTopPickRank !== null ||
      value.legacyTopPickIds.length !== 0 ||
      value.shadowTopPickIds.length !== 0 ||
      value.shadowTopCandidates.length !== 0 ||
      value.blockedCandidateCount !== 0 ||
      value.blockedCandidates.length !== 0 ||
      value.topKOverlap.jaccard !== null ||
      value.topKOverlap.legacyCount !== 0 ||
      value.topKOverlap.shadowCount !== 0 ||
      value.topKOverlap.intersectionCount !== 0 ||
      value.teamNeeds.length !== 0)
  ) {
    return false
  }
  return true
}

function isReplayContext(value: unknown): value is RecommendationReplayContext {
  if (
    !isRecord(value) ||
    !hasExactKeys(value, [
      'draftPhase',
      'phaseSource',
      'teamSide',
      'mySpotState',
      'pool',
      'modelAttribution',
    ]) ||
    !['opening', 'midgame', 'late', 'unknown'].includes(String(value.draftPhase)) ||
    !['gsi_clock', 'unknown'].includes(String(value.phaseSource)) ||
    !['radiant', 'dire', 'unknown'].includes(String(value.teamSide)) ||
    !['known', 'unknown'].includes(String(value.mySpotState)) ||
    !isRecord(value.pool) ||
    !hasExactKeys(value.pool, [
      'completeness',
      'totalSlotCount',
      'observedSlotCount',
      'unknownSlotCount',
      'uniqueAbilityCount',
    ]) ||
    !['complete', 'partial', 'unknown'].includes(String(value.pool.completeness)) ||
    !isInteger(value.pool.totalSlotCount) ||
    !isInteger(value.pool.observedSlotCount) ||
    !isInteger(value.pool.unknownSlotCount) ||
    !isInteger(value.pool.uniqueAbilityCount) ||
    Number(value.pool.totalSlotCount) < 0 ||
    Number(value.pool.observedSlotCount) < 0 ||
    Number(value.pool.unknownSlotCount) < 0 ||
    Number(value.pool.uniqueAbilityCount) < 0 ||
    Number(value.pool.observedSlotCount) + Number(value.pool.unknownSlotCount) !==
      Number(value.pool.totalSlotCount) ||
    !isRecord(value.modelAttribution) ||
    !hasExactKeys(value.modelAttribution, [
      'status',
      'pickedModelCount',
      'attributedModelCount',
    ]) ||
    !['complete', 'partial', 'not_started', 'unknown'].includes(
      String(value.modelAttribution.status),
    ) ||
    !isInteger(value.modelAttribution.pickedModelCount) ||
    !isInteger(value.modelAttribution.attributedModelCount) ||
    Number(value.modelAttribution.pickedModelCount) < 0 ||
    Number(value.modelAttribution.attributedModelCount) < 0 ||
    Number(value.modelAttribution.attributedModelCount) >
      Number(value.modelAttribution.pickedModelCount)
  ) {
    return false
  }
  if (
    (value.phaseSource === 'unknown' && value.draftPhase !== 'unknown') ||
    (value.phaseSource === 'gsi_clock' && value.draftPhase === 'unknown') ||
    (value.mySpotState === 'unknown' && value.teamSide !== 'unknown') ||
    (value.mySpotState === 'known' && value.teamSide === 'unknown') ||
    Number(value.pool.uniqueAbilityCount) > Number(value.pool.observedSlotCount)
  ) {
    return false
  }
  if (
    value.pool.completeness === 'unknown' &&
    Number(value.pool.totalSlotCount) !== 0
  ) {
    return false
  }
  if (
    value.pool.completeness === 'complete' &&
    (Number(value.pool.totalSlotCount) === 0 || Number(value.pool.unknownSlotCount) !== 0)
  ) {
    return false
  }
  if (
    value.pool.completeness === 'partial' &&
    (Number(value.pool.totalSlotCount) === 0 || Number(value.pool.unknownSlotCount) === 0)
  ) {
    return false
  }
  if (
    value.modelAttribution.status === 'not_started' &&
    Number(value.modelAttribution.pickedModelCount) !== 0
  ) {
    return false
  }
  if (
    value.modelAttribution.status === 'complete' &&
    (Number(value.modelAttribution.pickedModelCount) === 0 ||
      Number(value.modelAttribution.attributedModelCount) !==
        Number(value.modelAttribution.pickedModelCount))
  ) {
    return false
  }
  if (
    value.modelAttribution.status === 'unknown' &&
    (Number(value.modelAttribution.pickedModelCount) === 0 ||
      Number(value.modelAttribution.attributedModelCount) !== 0)
  ) {
    return false
  }
  if (
    value.modelAttribution.status === 'partial' &&
    (Number(value.modelAttribution.attributedModelCount) === 0 ||
      Number(value.modelAttribution.attributedModelCount) >=
        Number(value.modelAttribution.pickedModelCount))
  ) {
    return false
  }
  return true
}

function validateSnapshot(value: unknown): value is ValidatedRecommendationReplaySnapshot {
  if (!isRecord(value)) return false
  const isV2 = value.schemaVersion === 2
  if (value.schemaVersion !== 1 && !isV2) return false
  if (!hasExactKeys(value, isV2 ? ROOT_KEYS_V2 : ROOT_KEYS_V1)) return false
  const snapshotInput = value.input
  if (
    value.captureSource !== 'accepted-runtime-scan' ||
    !isString(value.capturedAt) ||
    Number.isNaN(Date.parse(value.capturedAt)) ||
    !isRecord(value.profileIndex) ||
    !hasExactKeys(value.profileIndex, [
      'currentPatch',
      'diagnostics',
      'abilityProfiles',
      'heroProfiles',
    ]) ||
    !isString(value.profileIndex.currentPatch) ||
    !isRecord(value.profileIndex.diagnostics) ||
    !hasExactKeys(value.profileIndex.diagnostics, PROFILE_DIAGNOSTIC_KEYS) ||
    !Object.values(value.profileIndex.diagnostics).every(isFiniteNumber) ||
    !Array.isArray(value.profileIndex.abilityProfiles) ||
    !value.profileIndex.abilityProfiles.every(isAbilityProfileRow) ||
    !Array.isArray(value.profileIndex.heroProfiles) ||
    !value.profileIndex.heroProfiles.every(isHeroProfileRow) ||
    !isShadowReport(value.baselineReport)
  ) {
    return false
  }
  if (!isRecommendationInput(snapshotInput)) return false

  if (value.schemaVersion === 2) {
    const snapshotContext = value.context
    if (
      !isString(value.draftSessionId) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value.draftSessionId,
      ) ||
      !isReplayContext(snapshotContext)
    ) {
      return false
    }

    const playerIndex = snapshotInput.myPlayerIndex
    const expectedSide =
      playerIndex === null ? 'unknown' : playerIndex < 5 ? 'radiant' : 'dire'
    const expectedMySpot = playerIndex === null ? 'unknown' : 'known'
    if (
      snapshotContext.teamSide !== expectedSide ||
      snapshotContext.mySpotState !== expectedMySpot ||
      snapshotContext.pool.uniqueAbilityCount !== snapshotInput.poolAbilityIds.length ||
      snapshotContext.pool.totalSlotCount < snapshotInput.poolAbilityIds.length
    ) {
      return false
    }
  }
  return true
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue)
  if (!isRecord(value)) return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, stableValue(value[key])]),
  )
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value))
}

function mismatchFields(
  baseline: RecommendationShadowReport,
  replay: RecommendationShadowReport,
): string[] {
  const fields: string[] = []
  if (
    baseline.legacyTopPickId !== replay.legacyTopPickId ||
    baseline.shadowTopPickId !== replay.shadowTopPickId ||
    baseline.topPickAgreement !== replay.topPickAgreement
  ) {
    fields.push('first_pick')
  }
  if (stableJson(baseline.topKOverlap) !== stableJson(replay.topKOverlap)) {
    fields.push('top_k_overlap')
  }
  if (stableJson(baseline.coverage) !== stableJson(replay.coverage)) {
    fields.push('coverage')
  }
  if (
    baseline.blockedCandidateCount !== replay.blockedCandidateCount ||
    stableJson(baseline.blockedCandidates) !== stableJson(replay.blockedCandidates)
  ) {
    fields.push('blocked_candidates')
  }
  if (stableJson(baseline.teamNeeds) !== stableJson(replay.teamNeeds)) {
    fields.push('team_needs')
  }
  if (fields.length === 0 && stableJson(baseline) !== stableJson(replay)) {
    fields.push('other_report_fields')
  }
  return fields
}

function mean(values: readonly number[]): number | null {
  return values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length
}
function sessionWeightedMean(
  entries: readonly AcceptedReplay[],
  select: (report: RecommendationShadowReport) => number | null,
): number | null {
  const valuesBySession = new Map<string, number[]>()
  for (const entry of entries) {
    if (entry.draftSessionId === null) continue
    const value = select(entry.replayReport)
    if (value === null) continue
    const values = valuesBySession.get(entry.draftSessionId) ?? []
    values.push(value)
    valuesBySession.set(entry.draftSessionId, values)
  }
  const sessionMeans = [...valuesBySession.values()]
    .map((values) => mean(values))
    .filter((value): value is number => value !== null)
  return mean(sessionMeans)
}

function buildSegmentMetrics(
  entries: readonly AcceptedReplay[],
  select: (context: RecommendationReplayContext) => string,
): RecommendationReplayAuditSegmentMetrics[] {
  const byValue = new Map<string, Map<string, AcceptedReplay[]>>()
  for (const entry of entries) {
    if (entry.context === null || entry.draftSessionId === null) continue
    const value = select(entry.context)
    const bySession = byValue.get(value) ?? new Map<string, AcceptedReplay[]>()
    const sessionEntries = bySession.get(entry.draftSessionId) ?? []
    sessionEntries.push(entry)
    bySession.set(entry.draftSessionId, sessionEntries)
    byValue.set(value, bySession)
  }

  return [...byValue.entries()]
    .map(([value, bySession]) => {
      const sessionEntries = [...bySession.values()]
      const segmentEntries = sessionEntries.flat()
      return {
        value,
        snapshotCount: segmentEntries.length,
        draftSessionCount: bySession.size,
        firstPickAgreementRate: sessionWeightedMean(segmentEntries, (report) =>
          report.topPickAgreement === null ? null : report.topPickAgreement ? 1 : 0,
        ),
        meanTopKJaccard: sessionWeightedMean(segmentEntries, (report) =>
          report.topKOverlap.jaccard,
        ),
        profileCoverageRate: sessionWeightedMean(segmentEntries, (report) =>
          report.coverage.candidateCount > 0
            ? report.coverage.candidatesWithProfiles / report.coverage.candidateCount
            : null,
        ),
        blockedCandidateRate: sessionWeightedMean(segmentEntries, (report) =>
          report.coverage.candidateCount > 0
            ? report.blockedCandidateCount / report.coverage.candidateCount
            : null,
        ),
      }
    })
    .sort((left, right) => left.value.localeCompare(right.value))
}


export function auditRecommendationReplayFiles(
  files: readonly RecommendationReplayAuditFile[],
  generatedAt = new Date().toISOString(),
): RecommendationReplayAuditReport {
  const issues: RecommendationReplayAuditIssue[] = []
  const mismatches: RecommendationReplayAuditMismatch[] = []
  const accepted: AcceptedReplay[] = []

  for (const file of files) {
    if (file.readError !== undefined) {
      issues.push({ fileName: file.fileName, code: file.readError })
      continue
    }
    if (
      !isRecord(file.value) ||
      (file.value.schemaVersion !== 1 && file.value.schemaVersion !== 2)
    ) {
      issues.push({ fileName: file.fileName, code: 'unsupported_schema_version' })
      continue
    }
    if (file.value.captureSource !== 'accepted-runtime-scan') {
      issues.push({ fileName: file.fileName, code: 'capture_source_unverified' })
      continue
    }
    if (!validateSnapshot(file.value)) {
      issues.push({ fileName: file.fileName, code: 'invalid_snapshot_shape' })
      continue
    }

    try {
      const snapshot = file.value
      const replayReport = replayRecommendationSnapshot(snapshot)
      const fields = mismatchFields(snapshot.baselineReport, replayReport)
      const exactMatch = fields.length === 0
      accepted.push({
        fileName: file.fileName,
        replayReport,
        exactMatch,
        draftSessionId: isVersion2Snapshot(snapshot) ? snapshot.draftSessionId : null,
        context: isVersion2Snapshot(snapshot) ? snapshot.context : null,
      })
      if (!exactMatch) {
        mismatches.push({
          fileName: file.fileName,
          fields,
          baselineLegacyTopPickId: snapshot.baselineReport.legacyTopPickId,
          baselineShadowTopPickId: snapshot.baselineReport.shadowTopPickId,
          replayLegacyTopPickId: replayReport.legacyTopPickId,
          replayShadowTopPickId: replayReport.shadowTopPickId,
        })
      }
    } catch {
      issues.push({ fileName: file.fileName, code: 'replay_failed' })
    }
  }

  const reports = accepted.map((entry) => entry.replayReport)
  const firstPickEvaluated = reports.filter((report) => report.topPickAgreement !== null)
  const jaccards = reports.flatMap((report) =>
    report.topKOverlap.jaccard === null ? [] : [report.topKOverlap.jaccard],
  )
  const candidateCount = reports.reduce(
    (total, report) => total + report.coverage.candidateCount,
    0,
  )
  const candidatesWithProfiles = reports.reduce(
    (total, report) => total + report.coverage.candidatesWithProfiles,
    0,
  )
  const blockedCandidateCount = reports.reduce(
    (total, report) => total + report.blockedCandidateCount,
    0,
  )

  const patchGroups = new Map<string, AcceptedReplay[]>()
  for (const entry of accepted) {
    const patch = entry.replayReport.coverage.currentPatch ?? 'unknown'
    const patchEntries = patchGroups.get(patch) ?? []
    patchEntries.push(entry)
    patchGroups.set(patch, patchEntries)
  }

  const contextEntries = accepted.filter(
    (entry): entry is AcceptedReplay & {
      context: RecommendationReplayContext
      draftSessionId: string
    } => entry.context !== null && entry.draftSessionId !== null,
  )
  const draftSessionCount = new Set(contextEntries.map((entry) => entry.draftSessionId)).size
  const sessionFirstPickAgreementRate = sessionWeightedMean(contextEntries, (report) =>
    report.topPickAgreement === null ? null : report.topPickAgreement ? 1 : 0,
  )
  const sessionMeanTopKJaccard = sessionWeightedMean(
    contextEntries,
    (report) => report.topKOverlap.jaccard,
  )
  const sessionProfileCoverageRate = sessionWeightedMean(contextEntries, (report) =>
    report.coverage.candidateCount > 0
      ? report.coverage.candidatesWithProfiles / report.coverage.candidateCount
      : null,
  )
  const sessionBlockedCandidateRate = sessionWeightedMean(contextEntries, (report) =>
    report.coverage.candidateCount > 0
      ? report.blockedCandidateCount / report.coverage.candidateCount
      : null,
  )

  const contextCaptureCount = contextEntries.length
  const evidenceQuality: RecommendationReplayAuditEvidenceQuality = {
    draftSessionCount,
    contextCaptureCount,
    unsegmentedLegacyCaptureCount: accepted.length - contextCaptureCount,
    unknownPhaseCaptureCount: contextEntries.filter(
      (entry) => entry.context.draftPhase === 'unknown',
    ).length,
    unknownTeamSideCaptureCount: contextEntries.filter(
      (entry) => entry.context.teamSide === 'unknown',
    ).length,
    unknownMySpotCaptureCount: contextEntries.filter(
      (entry) => entry.context.mySpotState === 'unknown',
    ).length,
    completePoolCaptureCount: contextEntries.filter(
      (entry) => entry.context.pool.completeness === 'complete',
    ).length,
    partialPoolCaptureCount: contextEntries.filter(
      (entry) => entry.context.pool.completeness === 'partial',
    ).length,
    unknownPoolCaptureCount: contextEntries.filter(
      (entry) => entry.context.pool.completeness === 'unknown',
    ).length,
    completeModelAttributionCaptureCount: contextEntries.filter(
      (entry) => entry.context.modelAttribution.status === 'complete',
    ).length,
    partialModelAttributionCaptureCount: contextEntries.filter(
      (entry) => entry.context.modelAttribution.status === 'partial',
    ).length,
    unknownModelAttributionCaptureCount: contextEntries.filter(
      (entry) => entry.context.modelAttribution.status === 'unknown',
    ).length,
    notStartedModelAttributionCaptureCount: contextEntries.filter(
      (entry) => entry.context.modelAttribution.status === 'not_started',
    ).length,
  }

  const segmentations = {
    draftPhase: buildSegmentMetrics(contextEntries, (context) => context.draftPhase),
    teamSide: buildSegmentMetrics(contextEntries, (context) => context.teamSide),
    mySpotState: buildSegmentMetrics(contextEntries, (context) => context.mySpotState),
    poolCompleteness: buildSegmentMetrics(
      contextEntries,
      (context) => context.pool.completeness,
    ),
    modelAttribution: buildSegmentMetrics(
      contextEntries,
      (context) => context.modelAttribution.status,
    ),
  }

  const acceptedCount = accepted.length
  const exactReplayCount = accepted.filter((entry) => entry.exactMatch).length
  const replayMismatchCount = acceptedCount - exactReplayCount
  const firstPickAgreementCount = firstPickEvaluated.filter(
    (report) => report.topPickAgreement === true,
  ).length
  const meanTopKJaccard = mean(jaccards)
  const profileCoverageRate = candidateCount > 0 ? candidatesWithProfiles / candidateCount : null
  const blockedCandidateRate = candidateCount > 0 ? blockedCandidateCount / candidateCount : null

  return {
    schemaVersion: 2,
    generatedAt,
    status:
      acceptedCount === 0
        ? 'empty'
        : issues.length > 0 || replayMismatchCount > 0
          ? 'issues'
          : 'replayable',
    source: 'accepted-runtime-scan',
    summary: {
      inputFileCount: files.length,
      acceptedCaptureCount: acceptedCount,
      invalidFileCount: issues.length,
      exactReplayCount,
      replayMismatchCount,
      deterministicReplayRate: acceptedCount > 0 ? exactReplayCount / acceptedCount : null,
      firstPickAgreementCount,
      firstPickEvaluatedCount: firstPickEvaluated.length,
      firstPickAgreementRate:
        firstPickEvaluated.length > 0 ? firstPickAgreementCount / firstPickEvaluated.length : null,
      meanTopKJaccard,
      candidateCount,
      candidatesWithProfiles,
      profileCoverageRate,
      blockedCandidateCount,
      blockedCandidateRate,
      draftSessionCount,
      unsegmentedLegacyCaptureCount: accepted.length - contextCaptureCount,
      sessionFirstPickAgreementRate,
      sessionMeanTopKJaccard,
      sessionProfileCoverageRate,
      sessionBlockedCandidateRate,
    },
    evidenceQuality,
    segmentations,
    patches: [...patchGroups.entries()]
      .map(([patch, patchEntries]) => {
        const patchReports = patchEntries.map((entry) => entry.replayReport)
        const agreements = patchReports.filter((report) => report.topPickAgreement !== null)
        const patchSessions = new Set(
          patchEntries.flatMap((entry) =>
            entry.draftSessionId === null ? [] : [entry.draftSessionId],
          ),
        )
        const patchCandidateCount = patchReports.reduce(
          (total, report) => total + report.coverage.candidateCount,
          0,
        )
        const patchCandidatesWithProfiles = patchReports.reduce(
          (total, report) => total + report.coverage.candidatesWithProfiles,
          0,
        )
        const patchBlockedCandidateCount = patchReports.reduce(
          (total, report) => total + report.blockedCandidateCount,
          0,
        )
        return {
          patch,
          snapshotCount: patchReports.length,
          draftSessionCount: patchSessions.size,
          firstPickAgreementCount: agreements.filter((report) => report.topPickAgreement === true)
            .length,
          firstPickEvaluatedCount: agreements.length,
          meanTopKJaccard: mean(
            patchReports.flatMap((report) =>
              report.topKOverlap.jaccard === null ? [] : [report.topKOverlap.jaccard],
            ),
          ),
          profileCoverageRate:
            patchCandidateCount > 0
              ? patchCandidatesWithProfiles / patchCandidateCount
              : null,
          blockedCandidateRate:
            patchCandidateCount > 0 ? patchBlockedCandidateCount / patchCandidateCount : null,
          sessionFirstPickAgreementRate: sessionWeightedMean(patchEntries, (report) =>
            report.topPickAgreement === null ? null : report.topPickAgreement ? 1 : 0,
          ),
          sessionMeanTopKJaccard: sessionWeightedMean(
            patchEntries,
            (report) => report.topKOverlap.jaccard,
          ),
          sessionProfileCoverageRate: sessionWeightedMean(patchEntries, (report) =>
            report.coverage.candidateCount > 0
              ? report.coverage.candidatesWithProfiles / report.coverage.candidateCount
              : null,
          ),
          sessionBlockedCandidateRate: sessionWeightedMean(patchEntries, (report) =>
            report.coverage.candidateCount > 0
              ? report.blockedCandidateCount / report.coverage.candidateCount
              : null,
          ),
        }
      })
      .sort((left, right) => left.patch.localeCompare(right.patch)),
    issues,
    mismatches,
    interpretation: [
      'Exact replay measures evaluator reproducibility, not recommendation quality.',
      'First-pick agreement and top-8 overlap compare shadow against the captured legacy baseline; they are descriptive metrics, not promotion thresholds.',
      'Synthetic contract fixtures are not accepted-runtime captures and are excluded from this audit.',
      'Capture counts are observations, not independent matches; session-weighted metrics give each local draft-session token one vote.',
      'Schema-v1 captures remain replayable but are unsegmented and are not counted as known draft sessions.',
      'Unknown phase, team side, pool completeness or model attribution is reported as unknown rather than inferred.',
      'No runtime cut-over or scoring promotion decision is made by this report.',
    ],
  }
}

function formatSegments(
  segments: readonly RecommendationReplayAuditSegmentMetrics[],
  percentage: (value: number | null) => string,
  mean: (value: number | null) => string,
): string[] {
  if (segments.length === 0) return ['No segmented captures.']
  return [
    '| Segment | Captures | Draft sessions | Session first-pick agreement | Session mean top-8 Jaccard | Session profile coverage | Session blocked-candidate rate |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...segments.map(
      (segment) =>
        '| ' +
        segment.value +
        ' | ' +
        segment.snapshotCount +
        ' | ' +
        segment.draftSessionCount +
        ' | ' +
        percentage(segment.firstPickAgreementRate) +
        ' | ' +
        mean(segment.meanTopKJaccard) +
        ' | ' +
        percentage(segment.profileCoverageRate) +
        ' | ' +
        percentage(segment.blockedCandidateRate) +
        ' |',
    ),
  ]
}

export function formatRecommendationReplayAuditMarkdown(
  report: RecommendationReplayAuditReport,
): string {
  const percentage = (value: number | null): string =>
    value === null ? 'n/a' : (value * 100).toFixed(1) + '%'
  const mean = (value: number | null): string => (value === null ? 'n/a' : value.toFixed(3))

  const lines = [
    '# Recommendation Replay Audit',
    '',
    '- Status: **' + report.status + '**',
    '- Generated: ' + report.generatedAt,
    '- Source: ' + report.source,
    '',
    '## Summary',
    '',
    '| Metric | Result |',
    '| --- | ---: |',
    '| Input files | ' + report.summary.inputFileCount + ' |',
    '| Accepted runtime captures | ' + report.summary.acceptedCaptureCount + ' |',
    '| Invalid / unverified files | ' + report.summary.invalidFileCount + ' |',
    '| Exact replay matches | ' + report.summary.exactReplayCount + ' |',
    '| Replay mismatches | ' + report.summary.replayMismatchCount + ' |',
    '| Deterministic replay rate | ' + percentage(report.summary.deterministicReplayRate) + ' |',
    '| Legacy / shadow first-pick agreement | ' +
      report.summary.firstPickAgreementCount +
      '/' +
      report.summary.firstPickEvaluatedCount +
      ' (' +
      percentage(report.summary.firstPickAgreementRate) +
      ') |',
    '| Mean top-8 Jaccard | ' + mean(report.summary.meanTopKJaccard) + ' |',
    '| Profile coverage | ' +
      report.summary.candidatesWithProfiles +
      '/' +
      report.summary.candidateCount +
      ' (' +
      percentage(report.summary.profileCoverageRate) +
      ') |',
    '| Blocked candidates / observed candidates | ' +
      report.summary.blockedCandidateCount +
      '/' +
      report.summary.candidateCount +
      ' (' +
      percentage(report.summary.blockedCandidateRate) +
      ') |',
    '| Unique local draft sessions | ' + report.summary.draftSessionCount + ' |',
    '| Legacy unsegmented captures | ' + report.summary.unsegmentedLegacyCaptureCount + ' |',
    '| Session-weighted first-pick agreement | ' +
      percentage(report.summary.sessionFirstPickAgreementRate) +
      ' |',
    '| Session-weighted mean top-8 Jaccard | ' +
      mean(report.summary.sessionMeanTopKJaccard) +
      ' |',
    '| Session-weighted profile coverage | ' +
      percentage(report.summary.sessionProfileCoverageRate) +
      ' |',
    '| Session-weighted blocked-candidate rate | ' +
      percentage(report.summary.sessionBlockedCandidateRate) +
      ' |',
    '',
    '## Evidence quality',
    '',
    '| Evidence field | Captures |',
    '| --- | ---: |',
    '| Context-bearing captures | ' + report.evidenceQuality.contextCaptureCount + ' |',
    '| Unknown draft phase | ' + report.evidenceQuality.unknownPhaseCaptureCount + ' |',
    '| Unknown team side | ' + report.evidenceQuality.unknownTeamSideCaptureCount + ' |',
    '| Unknown My Spot | ' + report.evidenceQuality.unknownMySpotCaptureCount + ' |',
    '| Complete pool | ' + report.evidenceQuality.completePoolCaptureCount + ' |',
    '| Partial pool | ' + report.evidenceQuality.partialPoolCaptureCount + ' |',
    '| Unknown pool | ' + report.evidenceQuality.unknownPoolCaptureCount + ' |',
    '| Complete model attribution | ' +
      report.evidenceQuality.completeModelAttributionCaptureCount +
      ' |',
    '| Partial model attribution | ' +
      report.evidenceQuality.partialModelAttributionCaptureCount +
      ' |',
    '| Unknown model attribution | ' +
      report.evidenceQuality.unknownModelAttributionCaptureCount +
      ' |',
    '| Model attribution not started | ' +
      report.evidenceQuality.notStartedModelAttributionCaptureCount +
      ' |',
    '',
    '## By draft phase',
    '',
    ...formatSegments(report.segmentations.draftPhase, percentage, mean),
    '',
    '## By team side',
    '',
    ...formatSegments(report.segmentations.teamSide, percentage, mean),
    '',
    '## By My Spot',
    '',
    ...formatSegments(report.segmentations.mySpotState, percentage, mean),
    '',
    '## By pool completeness',
    '',
    ...formatSegments(report.segmentations.poolCompleteness, percentage, mean),
    '',
    '## By model attribution',
    '',
    ...formatSegments(report.segmentations.modelAttribution, percentage, mean),
    '',
    '## By patch',
    '',
    '| Patch | Captures | Draft sessions | Snapshot first-pick | Session first-pick | Snapshot top-8 Jaccard | Session top-8 Jaccard | Session profile coverage | Session blocked-candidate rate |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.patches.map(
      (patch) =>
        '| ' +
        patch.patch +
        ' | ' +
        patch.snapshotCount +
        ' | ' +
        patch.draftSessionCount +
        ' | ' +
        patch.firstPickAgreementCount +
        '/' +
        patch.firstPickEvaluatedCount +
        ' | ' +
        percentage(patch.sessionFirstPickAgreementRate) +
        ' | ' +
        mean(patch.meanTopKJaccard) +
        ' | ' +
        mean(patch.sessionMeanTopKJaccard) +
        ' | ' +
        percentage(patch.sessionProfileCoverageRate) +
        ' | ' +
        percentage(patch.sessionBlockedCandidateRate) +
        ' |',
    ),
    '',
    '## Issues',
    '',
    ...(report.issues.length === 0
      ? ['None.']
      : report.issues.map((issue) => '- ' + issue.fileName + ': ' + issue.code)),
    '',
    '## Mismatches',
    '',
    ...(report.mismatches.length === 0
      ? ['None.']
      : report.mismatches.map(
          (item) =>
            '- ' +
            item.fileName +
            ': ' +
            item.fields.join(', ') +
            ' (legacy ' +
            (item.baselineLegacyTopPickId ?? '—') +
            ' → ' +
            (item.replayLegacyTopPickId ?? '—') +
            '; shadow ' +
            (item.baselineShadowTopPickId ?? '—') +
            ' → ' +
            (item.replayShadowTopPickId ?? '—') +
            ')',
        )),
    '',
    '## Interpretation',
    '',
    ...report.interpretation.map((item) => '- ' + item),
    '',
  ]
  return lines.join('\n')
}
