// @DEV-GUIDE: Deterministic offline audit for locally captured recommendation replays.
// It accepts only recorder-marked runtime snapshots, re-runs the pure evaluator, and never uploads data.
import {
  replayRecommendationSnapshot,
  type RecommendationReplaySnapshot,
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
  firstPickAgreementCount: number
  firstPickEvaluatedCount: number
  meanTopKJaccard: number | null
}

export interface RecommendationReplayAuditReport {
  schemaVersion: 1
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
  }
  patches: RecommendationReplayAuditPatchMetrics[]
  issues: RecommendationReplayAuditIssue[]
  mismatches: RecommendationReplayAuditMismatch[]
  interpretation: string[]
}

interface AcceptedReplay {
  fileName: string
  snapshot: RecommendationReplaySnapshot
  replayReport: RecommendationShadowReport
  exactMatch: boolean
}

type UnknownRecord = Record<string, unknown>

const ROOT_KEYS = [
  'schemaVersion',
  'captureSource',
  'capturedAt',
  'profileIndex',
  'input',
  'baselineReport',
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
    !hasExactKeys(value, REPORT_KEYS) ||
    value.status !== 'ready' ||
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
  return true
}

function validateSnapshot(value: unknown): value is RecommendationReplaySnapshot {
  if (!isRecord(value) || !hasExactKeys(value, ROOT_KEYS)) return false
  if (
    value.schemaVersion !== 1 ||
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
    !isRecommendationInput(value.input) ||
    !isShadowReport(value.baselineReport)
  ) {
    return false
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
    if (!isRecord(file.value) || file.value.schemaVersion !== 1) {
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
      accepted.push({ fileName: file.fileName, snapshot, replayReport, exactMatch })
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

  const patchGroups = new Map<string, RecommendationShadowReport[]>()
  for (const report of reports) {
    const patch = report.coverage.currentPatch ?? 'unknown'
    const patchReports = patchGroups.get(patch) ?? []
    patchReports.push(report)
    patchGroups.set(patch, patchReports)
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
    schemaVersion: 1,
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
    },
    patches: [...patchGroups.entries()]
      .map(([patch, patchReports]) => {
        const agreements = patchReports.filter((report) => report.topPickAgreement !== null)
        return {
          patch,
          snapshotCount: patchReports.length,
          firstPickAgreementCount: agreements.filter((report) => report.topPickAgreement === true)
            .length,
          firstPickEvaluatedCount: agreements.length,
          meanTopKJaccard: mean(
            patchReports.flatMap((report) =>
              report.topKOverlap.jaccard === null ? [] : [report.topKOverlap.jaccard],
            ),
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
      'No runtime cut-over or scoring promotion decision is made by this report.',
    ],
  }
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
    '',
    '## By patch',
    '',
    '| Patch | Captures | First-pick agreement | Mean top-8 Jaccard |',
    '| --- | ---: | ---: | ---: |',
    ...report.patches.map(
      (patch) =>
        '| ' +
        patch.patch +
        ' | ' +
        patch.snapshotCount +
        ' | ' +
        patch.firstPickAgreementCount +
        '/' +
        patch.firstPickEvaluatedCount +
        ' | ' +
        mean(patch.meanTopKJaccard) +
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
