import type { AbilityDetail } from '@shared/types'
import type {
  HeroAbilitySynergyRow,
  SynergyPartner,
} from '@core/database/repositories/synergy-repository'
import { POSITION_NEEDS, type DraftPosition } from './role-scoring'
import { calculateConsolidatedScore } from './scoring'
import type { IdentifiedHeroModel } from './types'
import type { UpgradeKind } from './ability-tags'
import type { ModelAssignment } from './model-pick-attribution'
import {
  recommendNextPick,
  type RecommendationCandidateSignal,
  type CandidateRecommendation,
  type TeamNeed,
} from './recommendation-engine'
import { buildTeamStrategy } from './team-strategy'
import type { RecommendationProfileIndex } from './recommendation-profile-index'

const DRAFT_SEAT_COUNT = 10
const TEAM_SIZE = 5

export interface RecommendationShadowPickedAbility {
  abilityId: string
  playerIndex: number
}

export interface RecommendationShadowReport {
  status: 'ready' | 'disabled'
  disabledReason?: 'profile_index_unavailable' | 'my_spot_unknown'
  coverage: {
    currentPatch: string | null
    poolAbilityCount: number
    candidateCount: number
    candidatesWithProfiles: number
    candidatesMissingProfiles: number
    eligibleCandidateCount: number
    blockedCandidateCount: number
    abilityProfileCount: number
    heroProfileCount: number
    invalidAbilityProfileCount: number
    invalidHeroProfileCount: number
    staleAbilityProfileCount: number
    staleHeroProfileCount: number
    unknownTagCount: number
  }
  legacyTopPickId: string | null
  shadowTopPickId: string | null
  topPickAgreement: boolean | null
  legacyTopPickRank: number | null
  legacyTopPickIds: string[]
  shadowTopPickIds: string[]
  shadowTopCandidates: Array<{
    rank: number
    abilityId: string
    score: number
    factors: CandidateRecommendation['factors']
    rawFactors: CandidateRecommendation['rawFactors']
    profileConfidence: number
    reasons: string[]
    warnings: string[]
    evidence: CandidateRecommendation['evidence']
  }>
  blockedCandidateCount: number
  blockedCandidates: Array<{
    abilityId: string
    blockedReasons: string[]
    warnings: string[]
  }>
  topKOverlap: {
    legacyCount: number
    shadowCount: number
    intersectionCount: number
    jaccard: number | null
  }
  teamNeeds: Array<{
    key: string
    state: 'covered' | 'partial' | 'uncovered' | 'no_pool_supply'
    priorityScore: number
    poolSupplyCount: number
  }>
  diagnostics: {
    ownPicksWithoutProfile: number
    ownPicksUnreviewed: number
    enemyPicksWithoutProfile: number
    enemyPicksUnreviewed: number
    poolAbilitiesWithoutProfile: number
    poolAbilitiesUnreviewed: number
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

/**
 * Converts empirical Windrun lifts to a neutral-centred [0, 1] input. A
 * missing lift is omitted; a pair's raw win rate alone is not evidence of lift.
 */
function liftToSignalScore(lift: number): number {
  return clamp01(0.5 + lift)
}

/** Build only from measured pair lifts; no profile tag is used as synergy evidence. */
export function buildRecommendationCandidateSignals(args: {
  poolAbilityIds: readonly string[]
  abilityDetails: ReadonlyMap<string, AbilityDetail>
  ownPickedAbilityIds: readonly string[]
  abilitySynergiesByPickedAbility: ReadonlyMap<string, readonly SynergyPartner[]>
  heroModelId?: string | null
  heroAbilitySynergies?: readonly HeroAbilitySynergyRow[]
}): RecommendationCandidateSignal[] {
  const {
    poolAbilityIds,
    abilityDetails,
    ownPickedAbilityIds,
    abilitySynergiesByPickedAbility,
    heroModelId,
    heroAbilitySynergies = [],
  } = args

  const pairEvidenceByCandidate = new Map<
    string,
    Array<{ partnerId: string; lift: number; samples: number | null }>
  >()
  for (const ownAbilityId of new Set(ownPickedAbilityIds)) {
    const partners = abilitySynergiesByPickedAbility.get(ownAbilityId) ?? []
    for (const partner of partners) {
      if (
        !Number.isFinite(partner.synergyIncrease) ||
        partner.synergyIncrease === null ||
        partner.synergyIncrease === undefined
      ) {
        continue
      }
      const evidence = pairEvidenceByCandidate.get(partner.partnerInternalName) ?? []
      evidence.push({
        partnerId: ownAbilityId,
        lift: partner.synergyIncrease,
        samples:
          typeof partner.numPicks === 'number' && Number.isFinite(partner.numPicks)
            ? partner.numPicks
            : null,
      })
      pairEvidenceByCandidate.set(partner.partnerInternalName, evidence)
    }
  }

  const modelEvidence = new Map<string, HeroAbilitySynergyRow>()
  if (heroModelId !== null && heroModelId !== undefined) {
    for (const row of heroAbilitySynergies) {
      if (row.heroInternalName === heroModelId && row.synergyIncrease != null) {
        modelEvidence.set(row.abilityInternalName, row)
      }
    }
  }

  return [...new Set(poolAbilityIds)].map((abilityId) => {
    const detail = abilityDetails.get(abilityId)
    const pairEvidence = pairEvidenceByCandidate.get(abilityId) ?? []
    const pairWeights = pairEvidence.map((item) =>
      item.samples !== null && item.samples > 0 ? item.samples : 1,
    )
    const totalPairWeight = pairWeights.reduce((sum, weight) => sum + weight, 0)
    const pairLift =
      pairEvidence.length > 0
        ? pairEvidence.reduce((sum, item, index) => sum + item.lift * pairWeights[index], 0) /
          totalPairWeight
        : null
    const pairSampleCount = pairEvidence.reduce(
      (sum, item) => sum + (item.samples !== null && item.samples > 0 ? item.samples : 0),
      0,
    )
    const modelRow = modelEvidence.get(abilityId)

    return {
      abilityId,
      statisticalScore:
        detail === undefined ? null : calculateConsolidatedScore(detail.winrate, detail.pickRate),
      ...(pairLift !== null
        ? {
            statisticalSynergy: {
              score: liftToSignalScore(pairLift),
              partnerAbilityIds: [...new Set(pairEvidence.map((item) => item.partnerId))].sort(),
              ...(pairSampleCount > 0 ? { sampleCount: pairSampleCount } : {}),
            },
          }
        : {}),
      ...(modelRow?.synergyIncrease != null
        ? {
            modelSynergy: {
              score: liftToSignalScore(modelRow.synergyIncrease),
              ...(typeof modelRow.numPicks === 'number' && modelRow.numPicks > 0
                ? { sampleCount: modelRow.numPicks }
                : {}),
            },
          }
        : {}),
    }
  })
}

function buildTeamNeeds(positions: readonly DraftPosition[]): TeamNeed[] {
  const byKey = new Map<string, TeamNeed>()
  for (const position of new Set(positions)) {
    for (const need of POSITION_NEEDS[position]) {
      const current = byKey.get(need.key)
      const groups = current?.anyOf ?? []
      const combinedGroups = [...groups]
      for (const group of need.anyOf) {
        if (
          !combinedGroups.some(
            (existing) =>
              existing.length === group.length &&
              existing.every((tag, index) => tag === group[index]),
          )
        ) {
          combinedGroups.push([...group])
        }
      }
      byKey.set(need.key, {
        key: need.key,
        anyOf: combinedGroups,
        weight: Math.max(current?.weight ?? 0, need.priority),
        targetCount: 1,
      })
    }
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key))
}

function resolvePlayerModels(args: {
  myPlayerIndex: number
  myHeroModelId: string | null
  modelAssignments: readonly ModelAssignment[]
  identifiedHeroModels: readonly Pick<
    IdentifiedHeroModel,
    'heroOrder' | 'heroName' | 'dbHeroId'
  >[]
}): Map<number, string> {
  const { myPlayerIndex, myHeroModelId, modelAssignments, identifiedHeroModels } = args
  const byPlayer = new Map<number, ModelAssignment[]>()
  for (const assignment of modelAssignments) {
    const entries = byPlayer.get(assignment.playerIndex) ?? []
    entries.push(assignment)
    byPlayer.set(assignment.playerIndex, entries)
  }

  const result = new Map<number, string>()
  if (myHeroModelId !== null) result.set(myPlayerIndex, myHeroModelId)

  for (const [playerIndex, assignments] of byPlayer) {
    if (
      !Number.isInteger(playerIndex) ||
      playerIndex < 0 ||
      playerIndex >= DRAFT_SEAT_COUNT ||
      assignments.length !== 1 ||
      (playerIndex === myPlayerIndex && result.has(playerIndex))
    ) {
      continue
    }
    const assignment = assignments[0]
    if (
      !Number.isInteger(assignment.poolHeroOrder) ||
      assignment.poolHeroOrder < 0 ||
      assignment.poolHeroOrder > 11
    ) {
      continue
    }
    const claimedBy = modelAssignments.filter(
      (candidate) => candidate.poolHeroOrder === assignment.poolHeroOrder,
    )
    if (claimedBy.length !== 1) continue
    const models = identifiedHeroModels.filter(
      (model) =>
        model.heroOrder === assignment.poolHeroOrder &&
        model.dbHeroId !== null &&
        model.heroName.trim().length > 0,
    )
    if (models.length === 1) result.set(playerIndex, models[0].heroName)
  }
  return result
}

function disabledReport(
  reason: 'profile_index_unavailable' | 'my_spot_unknown',
  profileIndex?: RecommendationProfileIndex,
): RecommendationShadowReport {
  const diagnostics = profileIndex?.diagnostics
  return {
    status: 'disabled',
    disabledReason: reason,
    coverage: {
      currentPatch: profileIndex?.currentPatch ?? null,
      poolAbilityCount: 0,
      candidateCount: 0,
      candidatesWithProfiles: 0,
      candidatesMissingProfiles: 0,
      eligibleCandidateCount: 0,
      blockedCandidateCount: 0,
      abilityProfileCount: diagnostics?.abilityProfileCount ?? 0,
      heroProfileCount: diagnostics?.heroProfileCount ?? 0,
      invalidAbilityProfileCount: diagnostics?.invalidAbilityProfileCount ?? 0,
      invalidHeroProfileCount: diagnostics?.invalidHeroProfileCount ?? 0,
      staleAbilityProfileCount: diagnostics?.staleAbilityProfileCount ?? 0,
      staleHeroProfileCount: diagnostics?.staleHeroProfileCount ?? 0,
      unknownTagCount: diagnostics?.unknownTagCount ?? 0,
    },
    legacyTopPickId: null,
    shadowTopPickId: null,
    topPickAgreement: null,
    legacyTopPickRank: null,
    legacyTopPickIds: [],
    shadowTopPickIds: [],
    shadowTopCandidates: [],
    blockedCandidateCount: 0,
    blockedCandidates: [],
    topKOverlap: {
      legacyCount: 0,
      shadowCount: 0,
      intersectionCount: 0,
      jaccard: null,
    },
    teamNeeds: [],
    diagnostics: {
      ownPicksWithoutProfile: 0,
      ownPicksUnreviewed: 0,
      enemyPicksWithoutProfile: 0,
      enemyPicksUnreviewed: 0,
      poolAbilitiesWithoutProfile: 0,
      poolAbilitiesUnreviewed: 0,
    },
  }
}

/**
 * Builds the same-owner/team context from accepted scan seats and evaluates it
 * beside the existing legacy top-tier list. The returned report is diagnostic
 * only and is never part of OverlayDataPayload.
 */
export interface RecommendationShadowInput {
  profileIndex?: RecommendationProfileIndex
  myPlayerIndex: number | null
  myHeroModelId: string | null
  /** Positive local GSI upgrade snapshot. Omitted ownership is treated as unknown. */
  myOwnedUpgrades?: readonly UpgradeKind[]
  pickedAbilities: readonly RecommendationShadowPickedAbility[]
  poolAbilityIds: readonly string[]
  identifiedHeroModels: readonly Pick<
    IdentifiedHeroModel,
    'heroOrder' | 'heroName' | 'dbHeroId'
  >[]
  modelAssignments?: readonly ModelAssignment[]
  candidates: readonly RecommendationCandidateSignal[]
  rolePositions: readonly DraftPosition[]
  legacyTopPickIds: readonly string[]
}

export function buildRecommendationShadow(
  args: RecommendationShadowInput,
): RecommendationShadowReport {
  const { profileIndex, myPlayerIndex } = args
  if (profileIndex === undefined) return disabledReport('profile_index_unavailable')
  if (
    myPlayerIndex === null ||
    !Number.isInteger(myPlayerIndex) ||
    myPlayerIndex < 0 ||
    myPlayerIndex >= DRAFT_SEAT_COUNT
  ) {
    return disabledReport('my_spot_unknown', profileIndex)
  }

  const modelByPlayer = resolvePlayerModels({
    myPlayerIndex,
    myHeroModelId: args.myHeroModelId,
    modelAssignments: args.modelAssignments ?? [],
    identifiedHeroModels: args.identifiedHeroModels,
  })
  const players = Array.from({ length: DRAFT_SEAT_COUNT }, (_, playerIndex) => ({
    playerId: String(playerIndex),
    heroModelId: modelByPlayer.get(playerIndex) ?? null,
    ...(playerIndex === myPlayerIndex && args.myOwnedUpgrades !== undefined
      ? { ownedUpgrades: args.myOwnedUpgrades }
      : {}),
    abilityIds: [
      ...new Set(
        args.pickedAbilities
          .filter((pick) => pick.playerIndex === playerIndex)
          .map((pick) => pick.abilityId),
      ),
    ],
  }))
  const mySide = myPlayerIndex < TEAM_SIZE
  const ownTeam = players.filter((_, index) => index < TEAM_SIZE === mySide)
  const enemyTeam = players.filter((_, index) => index < TEAM_SIZE !== mySide)
  const role = args.rolePositions.length === 1 ? args.rolePositions[0] : null
  const context = {
    myPlayerId: String(myPlayerIndex),
    ownTeam,
    enemyTeam,
    poolAbilityIds: [...new Set(args.poolAbilityIds)],
    role,
  }

  const strategy = buildTeamStrategy({
    context,
    abilityProfiles: profileIndex.abilityProfiles,
    teamNeeds: buildTeamNeeds(args.rolePositions),
  })
  const evaluated = recommendNextPick({
    candidates: args.candidates,
    abilityProfiles: profileIndex.abilityProfiles,
    heroProfiles: profileIndex.heroProfiles,
    context,
    teamNeeds: strategy.teamNeedsForRanking,
  })
  const legacyTopPickIds = [...new Set(args.legacyTopPickIds)]
  const legacyTopPickId = legacyTopPickIds[0] ?? null
  const shadowTopPickId = evaluated.recommended?.abilityId ?? null
  const eligibleCandidates = evaluated.ranked.filter((candidate) => candidate.eligible)
  const eligibleShadowIds = eligibleCandidates.map((candidate) => candidate.abilityId)
  const legacyTopK = legacyTopPickIds.slice(0, 8)
  const shadowTopK = eligibleShadowIds.slice(0, 8)
  const overlapSet = new Set(shadowTopK)
  const intersectionCount = legacyTopK.filter((abilityId) => overlapSet.has(abilityId)).length
  const unionCount = new Set([...legacyTopK, ...shadowTopK]).size
  const legacyTopPickRank =
    legacyTopPickId === null
      ? null
      : eligibleShadowIds.indexOf(legacyTopPickId) >= 0
        ? eligibleShadowIds.indexOf(legacyTopPickId) + 1
        : null

  return {
    status: 'ready',
    coverage: {
      currentPatch: profileIndex.currentPatch,
      poolAbilityCount: context.poolAbilityIds.length,
      candidateCount: args.candidates.length,
      candidatesWithProfiles: args.candidates.filter((candidate) =>
        profileIndex.abilityProfiles.has(candidate.abilityId),
      ).length,
      candidatesMissingProfiles: args.candidates.filter(
        (candidate) => !profileIndex.abilityProfiles.has(candidate.abilityId),
      ).length,
      eligibleCandidateCount: eligibleCandidates.length,
      blockedCandidateCount: evaluated.blocked.length,
      abilityProfileCount: profileIndex.diagnostics.abilityProfileCount,
      heroProfileCount: profileIndex.diagnostics.heroProfileCount,
      invalidAbilityProfileCount: profileIndex.diagnostics.invalidAbilityProfileCount,
      invalidHeroProfileCount: profileIndex.diagnostics.invalidHeroProfileCount,
      staleAbilityProfileCount: profileIndex.diagnostics.staleAbilityProfileCount,
      staleHeroProfileCount: profileIndex.diagnostics.staleHeroProfileCount,
      unknownTagCount: profileIndex.diagnostics.unknownTagCount,
    },
    legacyTopPickId,
    shadowTopPickId,
    topPickAgreement: legacyTopPickId !== null ? legacyTopPickId === shadowTopPickId : null,
    legacyTopPickRank,
    legacyTopPickIds,
    shadowTopPickIds: shadowTopK,
    shadowTopCandidates: eligibleCandidates.slice(0, 8).map((candidate, index) => ({
      rank: index + 1,
      abilityId: candidate.abilityId,
      score: candidate.score,
      factors: candidate.factors,
      rawFactors: candidate.rawFactors,
      profileConfidence: candidate.profileConfidence,
      reasons: candidate.reasons,
      warnings: candidate.warnings,
      evidence: candidate.evidence,
    })),
    blockedCandidateCount: evaluated.blocked.length,
    blockedCandidates: evaluated.blocked.slice(0, 8).map((candidate) => ({
      abilityId: candidate.abilityId,
      blockedReasons: candidate.blockedReasons,
      warnings: candidate.warnings,
    })),
    topKOverlap: {
      legacyCount: legacyTopK.length,
      shadowCount: shadowTopK.length,
      intersectionCount,
      jaccard: unionCount > 0 ? intersectionCount / unionCount : null,
    },
    teamNeeds: strategy.needs.map((need) => ({
      key: need.key,
      state: need.state,
      priorityScore: need.priorityScore,
      poolSupplyCount: need.poolSupplyCount,
    })),
    diagnostics: strategy.diagnostics,
  }
}
