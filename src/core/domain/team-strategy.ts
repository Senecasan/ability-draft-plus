import type { AbilityTag } from './ability-tags'
import {
  recommendationHasHardReview,
  recommendationProfileConfidence,
  resolveEffectiveAbilityTags,
  type DraftPlayerState,
  type DraftRecommendationContext,
  type RecommendationAbilityProfile,
  type TeamNeed,
} from './recommendation-engine'

// @DEV-GUIDE: Aggregates patch-aware functional evidence into a draft strategy.
// It reports capability coverage and remaining pool supply; it does not infer
// precise spell counters, damage interactions or mechanics from tag names.
// Unreviewed profiles contribute no tags; migrated profiles carry lower
// confidence. The result can feed the stage-3.16 recommendation evaluator.

export type TeamNeedState = 'covered' | 'partial' | 'uncovered' | 'no_pool_supply'

export interface CapabilityContributor {
  playerId: string
  abilityId: string
  profileStatus: RecommendationAbilityProfile['review']['status']
  confidence: number
}

export interface CapabilitySummary {
  tag: AbilityTag
  pickCount: number
  confidenceWeightedCount: number
  contributors: CapabilityContributor[]
}

export interface TeamNeedAssessment extends TeamNeed {
  currentCount: number
  confidenceWeightedCoverage: number
  targetCount: number
  remainingCount: number
  poolSupplyCount: number
  poolSupplyAbilityIds: string[]
  state: TeamNeedState
  scarcityMultiplier: number
  priorityScore: number
}

export interface TeamStrategyResult {
  teamCapabilities: CapabilitySummary[]
  enemyCapabilities: CapabilitySummary[]
  needs: TeamNeedAssessment[]
  priorityNeeds: TeamNeedAssessment[]
  /** Ready to pass to recommendNextPick(). */
  teamNeedsForRanking: TeamNeed[]
  poolAbilityCount: number
  diagnostics: {
    ownPicksWithoutProfile: number
    ownPicksUnreviewed: number
    enemyPicksWithoutProfile: number
    enemyPicksUnreviewed: number
    poolAbilitiesWithoutProfile: number
    poolAbilitiesUnreviewed: number
  }
}

interface AggregatedCapabilities {
  capabilities: Map<AbilityTag, CapabilitySummary>
  withoutProfile: number
  unreviewed: number
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)]
}

function assertNeed(need: TeamNeed): void {
  if (typeof need.key !== 'string' || need.key.trim().length === 0) {
    throw new Error('Team need key must be a non-empty string')
  }
  if (!Number.isFinite(need.weight) || need.weight < 0) {
    throw new RangeError('Team need weight must be non-negative and finite: ' + need.key)
  }
  if (need.anyOf.length === 0 || need.anyOf.some((group) => group.length === 0)) {
    throw new Error('Team need must define non-empty tag requirements: ' + need.key)
  }
  if (
    need.anyOf.some((group) => group.some((tag) => typeof tag !== 'string' || tag.length === 0))
  ) {
    throw new Error('Team need contains an invalid tag: ' + need.key)
  }
  if (
    need.targetCount !== undefined &&
    (!Number.isFinite(need.targetCount) || need.targetCount <= 0)
  ) {
    throw new RangeError('Team need targetCount must be positive and finite: ' + need.key)
  }
}

function tagsSatisfyNeed(tags: ReadonlySet<AbilityTag>, need: TeamNeed): boolean {
  return need.anyOf.some((group) => group.every((tag) => tags.has(tag)))
}

function collectCapabilities(
  team: readonly DraftPlayerState[],
  profiles: ReadonlyMap<string, RecommendationAbilityProfile>,
): AggregatedCapabilities {
  const capabilities = new Map<AbilityTag, CapabilitySummary>()
  let withoutProfile = 0
  let unreviewed = 0
  const seenPlayerAbilities = new Set<string>()

  for (const player of team) {
    const owned = new Set(player.abilityIds)
    for (const abilityId of owned) {
      const identity = player.playerId + '\u0000' + abilityId
      if (seenPlayerAbilities.has(identity)) continue
      seenPlayerAbilities.add(identity)
      const profile = profiles.get(abilityId)
      if (!profile) {
        withoutProfile += 1
        continue
      }
      if (profile.review.status === 'unreviewed') {
        unreviewed += 1
        continue
      }
      const confidence = recommendationProfileConfidence(profile)
      const tags = resolveEffectiveAbilityTags(profile, owned, player.ownedUpgrades)
      for (const tag of tags) {
        let summary = capabilities.get(tag)
        if (!summary) {
          summary = {
            tag,
            pickCount: 0,
            confidenceWeightedCount: 0,
            contributors: [],
          }
          capabilities.set(tag, summary)
        }
        summary.pickCount += 1
        summary.confidenceWeightedCount += confidence
        summary.contributors.push({
          playerId: player.playerId,
          abilityId,
          profileStatus: profile.review.status,
          confidence,
        })
      }
    }
  }

  return { capabilities, withoutProfile, unreviewed }
}

function assessPoolSupply(
  poolAbilityIds: readonly string[],
  ownPlayer: DraftPlayerState | undefined,
  draftedAbilityIds: ReadonlySet<string>,
  profiles: ReadonlyMap<string, RecommendationAbilityProfile>,
  needs: ReadonlyMap<string, TeamNeed>,
): { byNeed: Map<string, string[]>; withoutProfile: number; unreviewed: number } {
  const byNeed = new Map<string, string[]>()
  const owned = new Set(ownPlayer?.abilityIds ?? [])
  let withoutProfile = 0
  let unreviewed = 0
  const seen = new Set<string>()

  for (const abilityId of poolAbilityIds) {
    if (seen.has(abilityId) || draftedAbilityIds.has(abilityId)) continue
    seen.add(abilityId)
    const profile = profiles.get(abilityId)
    if (!profile) {
      withoutProfile += 1
      continue
    }
    if (
      profile.abilityDraftAvailability === 'unavailable' &&
      recommendationHasHardReview(profile.review)
    )
      continue
    if (profile.review.status === 'unreviewed') {
      unreviewed += 1
      continue
    }
    const tags = resolveEffectiveAbilityTags(profile, owned, ownPlayer?.ownedUpgrades)
    for (const [needKey, need] of needs) {
      if (tagsSatisfyNeed(tags, need)) {
        const ids = byNeed.get(needKey) ?? []
        ids.push(abilityId)
        byNeed.set(needKey, ids)
      }
    }
  }
  return { byNeed, withoutProfile, unreviewed }
}

export function buildTeamStrategy(args: {
  context: DraftRecommendationContext
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>
  teamNeeds: readonly TeamNeed[]
}): TeamStrategyResult {
  const { context, abilityProfiles, teamNeeds } = args
  const needMap = new Map<string, TeamNeed>()
  for (const need of teamNeeds) {
    assertNeed(need)
    if (needMap.has(need.key)) throw new Error('Duplicate team need key: ' + need.key)
    needMap.set(need.key, need)
  }

  const team = collectCapabilities(context.ownTeam, abilityProfiles)
  const enemy = collectCapabilities(context.enemyTeam, abilityProfiles)
  const ownPlayer = context.ownTeam.find((player) => player.playerId === context.myPlayerId)
  const draftedAbilityIds = new Set([
    ...context.ownTeam.flatMap((player) => player.abilityIds),
    ...context.enemyTeam.flatMap((player) => player.abilityIds),
  ])

  // Keep the need configuration local to this invocation; no mutable global state
  // is used by scoring or the scan loop.
  const pool = assessPoolSupply(
    context.poolAbilityIds,
    ownPlayer,
    draftedAbilityIds,
    abilityProfiles,
    needMap,
  )

  const needs = [...needMap.values()]
    .map((need): TeamNeedAssessment => {
      const targetCount = Math.max(1, Math.floor(need.targetCount ?? 1))
      let currentCount = 0
      let confidenceWeightedCoverage = 0
      for (const player of context.ownTeam) {
        const owned = new Set(player.abilityIds)
        for (const abilityId of owned) {
          const profile = abilityProfiles.get(abilityId)
          if (!profile || profile.review.status === 'unreviewed') continue
          if (
            !tagsSatisfyNeed(
              resolveEffectiveAbilityTags(profile, owned, player.ownedUpgrades),
              need,
            )
          ) {
            continue
          }
          currentCount += 1
          confidenceWeightedCoverage += recommendationProfileConfidence(profile)
        }
      }
      const remainingCount = Math.max(0, targetCount - confidenceWeightedCoverage)
      const remainingFraction = Math.max(0, Math.min(1, remainingCount / targetCount))
      const poolSupplyAbilityIds = pool.byNeed.get(need.key) ?? []
      const poolSupplyCount = poolSupplyAbilityIds.length
      const state: TeamNeedState =
        remainingCount <= 0
          ? 'covered'
          : poolSupplyCount === 0
            ? 'no_pool_supply'
            : currentCount > 0
              ? 'partial'
              : 'uncovered'
      const scarcityMultiplier = poolSupplyCount === 0 ? 0 : 1 + 1 / poolSupplyCount
      const priorityScore = need.weight * remainingFraction * scarcityMultiplier

      return {
        ...need,
        currentCount,
        confidenceWeightedCoverage,
        targetCount,
        remainingCount,
        poolSupplyCount,
        poolSupplyAbilityIds,
        state,
        scarcityMultiplier,
        priorityScore,
      }
    })
    .sort((a, b) => b.priorityScore - a.priorityScore || a.key.localeCompare(b.key))

  const priorityNeeds = needs.filter((need) => need.remainingCount > 0 && need.poolSupplyCount > 0)
  const teamNeedsForRanking: TeamNeed[] = priorityNeeds.map((need) => ({
    key: need.key,
    anyOf: need.anyOf,
    weight: need.priorityScore,
    targetCount: need.targetCount,
  }))

  const poolUniqueCount = unique(context.poolAbilityIds).filter(
    (abilityId) => !draftedAbilityIds.has(abilityId),
  ).length

  return {
    teamCapabilities: [...team.capabilities.values()].sort((a, b) => a.tag.localeCompare(b.tag)),
    enemyCapabilities: [...enemy.capabilities.values()].sort((a, b) => a.tag.localeCompare(b.tag)),
    needs,
    priorityNeeds,
    teamNeedsForRanking,
    poolAbilityCount: poolUniqueCount,
    diagnostics: {
      ownPicksWithoutProfile: team.withoutProfile,
      ownPicksUnreviewed: team.unreviewed,
      enemyPicksWithoutProfile: enemy.withoutProfile,
      enemyPicksUnreviewed: enemy.unreviewed,
      poolAbilitiesWithoutProfile: pool.withoutProfile,
      poolAbilitiesUnreviewed: pool.unreviewed,
    },
  }
}
