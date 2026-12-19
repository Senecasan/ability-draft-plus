import {
  isInertOnModel,
  type AbilityTag,
  type HeroAttackType,
  type RoleMustPosition,
  type UpgradeKind,
} from './ability-tags'

// @DEV-GUIDE: Pure recommendation evaluator for TDD stage 3.16.
// Stage 3.19 calls the evaluator through a read-only scan shadow adapter.
// Its output is diagnostic-only and never enters legacy scoring or the
// overlay. Profile semantics are confidence-weighted; hard constraints and
// deny-combos are honored only after review against a concrete game patch.

export type ProfileReviewStatus = 'migrated_unverified' | 'unreviewed' | 'reviewed'
export type AbilityDraftAvailability = 'unknown' | 'available' | 'unavailable'
export type DraftPosition = RoleMustPosition

export interface RecommendationAbilityProfile {
  abilityId: string
  abilityDraftAvailability: AbilityDraftAvailability
  review: {
    status: ProfileReviewStatus
    confidence: 'unverified' | 'low' | 'medium' | 'high'
    reviewedPatch: string | null
  }
  profile: {
    tags: readonly AbilityTag[]
    requires?: readonly string[]
    combos?: readonly string[]
    viaUpgrade?: Partial<Record<AbilityTag, 'shard' | 'scepter'>>
    with?: Partial<Record<AbilityTag, readonly string[]>>
    roleMust?: readonly DraftPosition[]
    roleAvoid?: readonly DraftPosition[]
  }
}

export interface RecommendationHeroProfile {
  heroId: string
  review: {
    status: ProfileReviewStatus
    confidence: 'unverified' | 'low' | 'medium' | 'high'
    reviewedPatch: string | null
  }
  model: {
    attackType?: HeroAttackType | null
  }
}

export interface DraftPlayerState {
  playerId: string
  heroModelId: string | null
  abilityIds: readonly string[]
  /** Positively observed local GSI item upgrades; unknown ownership stays omitted. */
  ownedUpgrades?: readonly UpgradeKind[]
}

export interface DraftRecommendationContext {
  myPlayerId: string
  ownTeam: readonly DraftPlayerState[]
  enemyTeam: readonly DraftPlayerState[]
  poolAbilityIds: readonly string[]
  role: DraftPosition | null
}

export interface TeamNeed {
  key: string
  /** A requirement is an AND of tags; the array is an OR of requirements. */
  anyOf: readonly (readonly AbilityTag[])[]
  weight: number
  /** How many allied picks should cover this need before it is considered met. */
  targetCount?: number
}

export interface RecommendationCandidateSignal {
  abilityId: string
  /** Existing Windrun/statistical rank, normalized to [0, 1]. */
  statisticalScore: number | null
  /** Empirical pair/triplet lift already contextualized for this draft. */
  statisticalSynergy?: {
    score: number
    partnerAbilityIds: readonly string[]
    sampleCount?: number
  }
  /** Empirical synergy between this candidate and the user's current model. */
  modelSynergy?: {
    score: number
    sampleCount?: number
  }
}

export interface RecommendationWeights {
  statistics: number
  teamNeeds: number
  synergy: number
  modelFit: number
  counter: number
}

export const DEFAULT_RECOMMENDATION_WEIGHTS: Readonly<RecommendationWeights> = {
  statistics: 0.55,
  teamNeeds: 0.2,
  synergy: 0.15,
  modelFit: 0.07,
  counter: 0.03,
}

export interface RecommendationFactors {
  statistics: number
  teamNeeds: number
  synergy: number
  modelFit: number
  counter: number
}

export interface CandidateRecommendation {
  abilityId: string
  score: number
  eligible: boolean
  factors: RecommendationFactors
  rawFactors: RecommendationFactors
  profileConfidence: number
  blockedReasons: string[]
  warnings: string[]
  reasons: string[]
  evidence: {
    statisticalSynergyPartners: string[]
    enemyComboPartners: string[]
    teamNeedsCovered: string[]
    statisticalSynergySamples: number | null
    modelSynergySamples: number | null
  }
}

export interface NextPickRecommendation {
  recommended: CandidateRecommendation | null
  alternatives: CandidateRecommendation[]
  ranked: CandidateRecommendation[]
  blocked: CandidateRecommendation[]
}

const NEUTRAL = 0.5
const DEFAULT_ALTERNATIVE_COUNT = 3

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function readScore(value: number | null | undefined, label: string): number {
  if (value === null || value === undefined) return NEUTRAL
  if (!Number.isFinite(value)) throw new RangeError(label + ' must be finite')
  return clamp01(value)
}

export function recommendationHasHardReview(review: {
  status: ProfileReviewStatus
  confidence: 'unverified' | 'low' | 'medium' | 'high'
  reviewedPatch: string | null
}): boolean {
  return (
    review.status === 'reviewed' &&
    (review.confidence === 'medium' || review.confidence === 'high') &&
    review.reviewedPatch !== null
  )
}

export function recommendationProfileConfidence(profile: RecommendationAbilityProfile): number {
  if (profile.review.status === 'unreviewed') return 0
  if (profile.review.status === 'migrated_unverified') return 0.55
  if (profile.review.confidence === 'high') return 1
  if (profile.review.confidence === 'medium') return 0.8
  if (profile.review.confidence === 'low') return 0.6
  return 0
}

function shrinkTowardNeutral(value: number, confidence: number): number {
  return NEUTRAL + (value - NEUTRAL) * confidence
}

export function resolveEffectiveAbilityTags(
  profile: RecommendationAbilityProfile,
  ownedAbilityIds: ReadonlySet<string>,
  ownedUpgrades: readonly UpgradeKind[] = [],
): ReadonlySet<AbilityTag> {
  if (profile.review.status === 'unreviewed') return new Set<AbilityTag>()
  const tags = new Set(profile.profile.tags)
  const upgradeSet = new Set(ownedUpgrades)
  for (const [tag, upgrade] of Object.entries(profile.profile.viaUpgrade ?? {}) as [
    AbilityTag,
    UpgradeKind,
  ][]) {
    if (!upgradeSet.has(upgrade)) tags.delete(tag)
  }
  for (const [tag, dependencies] of Object.entries(profile.profile.with ?? {}) as [
    AbilityTag,
    readonly string[],
  ][]) {
    if (!dependencies.some((abilityId) => ownedAbilityIds.has(abilityId))) tags.delete(tag)
  }
  return tags
}

function requirementSatisfied(
  requirement: string,
  context: DraftRecommendationContext,
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>,
  ownPlayer: DraftPlayerState,
): boolean {
  const owned = new Set(ownPlayer.abilityIds)
  const pool = new Set(context.poolAbilityIds)
  if (requirement.startsWith('model:')) {
    return ownPlayer.heroModelId === requirement.slice('model:'.length)
  }
  if (requirement.startsWith('tag:')) {
    const requiredTag = requirement.slice('tag:'.length)
    for (const abilityId of [...ownPlayer.abilityIds, ...context.poolAbilityIds]) {
      const profile = abilityProfiles.get(abilityId)
      if (
        profile &&
        resolveEffectiveAbilityTags(profile, owned, ownPlayer.ownedUpgrades).has(
          requiredTag as AbilityTag,
        )
      )
        return true
    }
    return false
  }
  return owned.has(requirement) || pool.has(requirement)
}

function requirementFailures(
  profile: RecommendationAbilityProfile,
  context: DraftRecommendationContext,
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>,
  ownPlayer: DraftPlayerState,
): string[] {
  // Migrated and unreviewed dependencies may have changed in a later patch.
  // Never hard-gate a candidate on them until the profile was reviewed.
  if (!recommendationHasHardReview(profile.review)) return []
  const requirements = profile.profile.requires ?? []
  // The legacy tag contract defines requires as alternatives: any satisfied
  // entry opens the gate. It is not an AND-list.
  if (
    requirements.some((requirement) =>
      requirementSatisfied(requirement, context, abilityProfiles, ownPlayer),
    )
  )
    return []
  return [...requirements]
}

function tagsMatchNeed(tags: ReadonlySet<AbilityTag>, need: TeamNeed): boolean {
  return need.anyOf.some((requirement) => requirement.every((tag) => tags.has(tag)))
}

function countTeamNeedCoverage(
  need: TeamNeed,
  team: readonly DraftPlayerState[],
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>,
): number {
  let count = 0
  for (const player of team) {
    const owned = new Set(player.abilityIds)
    for (const abilityId of player.abilityIds) {
      const profile = abilityProfiles.get(abilityId)
      if (!profile || profile.review.status === 'unreviewed') continue
      if (tagsMatchNeed(resolveEffectiveAbilityTags(profile, owned, player.ownedUpgrades), need)) {
        count += recommendationProfileConfidence(profile)
      }
    }
  }
  return count
}

function calculateTeamNeedScore(
  candidateTags: ReadonlySet<AbilityTag>,
  candidateProfile: RecommendationAbilityProfile,
  needs: readonly TeamNeed[],
  ownTeam: readonly DraftPlayerState[],
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>,
): { score: number; covered: string[] } {
  if (
    candidateProfile.review.status === 'unreviewed' ||
    candidateTags.size === 0 ||
    needs.length === 0
  ) {
    return { score: NEUTRAL, covered: [] }
  }
  let weightedScore = 0
  let totalWeight = 0
  const covered: string[] = []
  for (const need of needs) {
    if (!Number.isFinite(need.weight) || need.weight < 0) {
      throw new RangeError('Team need weight must be a non-negative finite number: ' + need.key)
    }
    if (need.weight === 0 || need.anyOf.length === 0) continue
    const targetCount = Math.max(1, Math.floor(need.targetCount ?? 1))
    const currentCount = countTeamNeedCoverage(need, ownTeam, abilityProfiles)
    const remaining = clamp01((targetCount - currentCount) / targetCount)
    const candidateCovers = tagsMatchNeed(candidateTags, need)
    weightedScore += need.weight * (candidateCovers ? remaining : 0)
    totalWeight += need.weight
    if (candidateCovers && remaining > 0) covered.push(need.key)
  }
  return {
    score: totalWeight === 0 ? NEUTRAL : clamp01(weightedScore / totalWeight),
    covered,
  }
}

function calculateCounterScore(
  profile: RecommendationAbilityProfile,
  enemyTeam: readonly DraftPlayerState[],
): { score: number; partners: string[] } {
  // combos is a directional deny-partner list, not a generic synergy graph.
  // Migrated facts need current-patch review before they can affect this factor.
  if (!recommendationHasHardReview(profile.review) || !profile.profile.combos?.length) {
    return { score: NEUTRAL, partners: [] }
  }
  const enemyAbilityIds = new Set(enemyTeam.flatMap((player) => player.abilityIds))
  const enemyModelIds = new Set(
    enemyTeam.flatMap((player) => (player.heroModelId ? [player.heroModelId] : [])),
  )
  const partners = profile.profile.combos.filter((partner) => {
    if (partner.startsWith('model:')) return enemyModelIds.has(partner.slice('model:'.length))
    return enemyAbilityIds.has(partner)
  })
  return {
    // No matched deny partner means "no extra counter value", not a penalty.
    score: NEUTRAL + 0.5 * clamp01(partners.length / profile.profile.combos.length),
    partners: [...partners],
  }
}

function validateWeights(weights: RecommendationWeights): void {
  const values = Object.values(weights)
  if (values.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    throw new RangeError('Recommendation weights must be non-negative finite numbers')
  }
  const total = values.reduce((sum, weight) => sum + weight, 0)
  if (Math.abs(total - 1) > 0.000001) {
    throw new RangeError('Recommendation weights must sum to 1')
  }
}

function roundScore(value: number): number {
  return Math.round(clamp01(value) * 1_000_000) / 1_000_000
}

function evaluateCandidate(args: {
  candidate: RecommendationCandidateSignal
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>
  heroProfiles: ReadonlyMap<string, RecommendationHeroProfile>
  context: DraftRecommendationContext
  teamNeeds: readonly TeamNeed[]
  weights: RecommendationWeights
}): CandidateRecommendation {
  const { candidate, abilityProfiles, heroProfiles, context, teamNeeds, weights } = args
  const profile = abilityProfiles.get(candidate.abilityId)
  const blockedReasons: string[] = []
  const warnings: string[] = []
  const reasons: string[] = []
  if (!context.poolAbilityIds.includes(candidate.abilityId)) blockedReasons.push('not_in_pool')
  if (!profile) {
    blockedReasons.push('missing_profile')
    const statistics = readScore(candidate.statisticalScore, 'statisticalScore')
    const rawFactors = {
      statistics,
      teamNeeds: NEUTRAL,
      synergy: readScore(candidate.statisticalSynergy?.score, 'statisticalSynergy.score'),
      modelFit: readScore(candidate.modelSynergy?.score, 'modelSynergy.score'),
      counter: NEUTRAL,
    }
    const factors = { ...rawFactors }
    const score = roundScore(
      factors.statistics * weights.statistics +
        factors.teamNeeds * weights.teamNeeds +
        factors.synergy * weights.synergy +
        factors.modelFit * weights.modelFit +
        factors.counter * weights.counter,
    )
    return {
      abilityId: candidate.abilityId,
      score,
      eligible: false,
      factors,
      rawFactors,
      profileConfidence: 0,
      blockedReasons,
      warnings: ['profile_missing'],
      reasons,
      evidence: {
        statisticalSynergyPartners: [...(candidate.statisticalSynergy?.partnerAbilityIds ?? [])],
        enemyComboPartners: [],
        teamNeedsCovered: [],
        statisticalSynergySamples: candidate.statisticalSynergy?.sampleCount ?? null,
        modelSynergySamples: candidate.modelSynergy?.sampleCount ?? null,
      },
    }
  }

  const abilityProfileReviewed = recommendationHasHardReview(profile.review)
  if (profile.abilityDraftAvailability === 'unavailable') {
    if (abilityProfileReviewed) blockedReasons.push('ability_unavailable')
    else warnings.push('availability_not_patch_verified')
  } else if (profile.abilityDraftAvailability === 'unknown') {
    warnings.push('ability_draft_availability_unknown')
  }
  if (profile.review.status === 'unreviewed') warnings.push('profile_unreviewed')
  else if (profile.review.status === 'migrated_unverified') {
    warnings.push('profile_not_reverified_for_current_patch')
  }

  const ownPlayer = context.ownTeam.find((player) => player.playerId === context.myPlayerId) ?? {
    playerId: context.myPlayerId,
    heroModelId: null,
    abilityIds: [],
  }
  const currentModel = ownPlayer.heroModelId ? heroProfiles.get(ownPlayer.heroModelId) : undefined
  const confidence = recommendationProfileConfidence(profile)
  const candidateTags = resolveEffectiveAbilityTags(
    profile,
    new Set(ownPlayer.abilityIds),
    ownPlayer.ownedUpgrades,
  )

  if (abilityProfileReviewed && context.role !== null) {
    if (profile.profile.roleAvoid?.includes(context.role)) blockedReasons.push('role_avoided')
    else if (profile.profile.roleMust?.includes(context.role)) reasons.push('fits_curated_role')
  }

  const modelProfileReviewed =
    currentModel !== undefined && recommendationHasHardReview(currentModel.review)
  if (
    abilityProfileReviewed &&
    modelProfileReviewed &&
    currentModel?.model.attackType &&
    isInertOnModel(candidateTags, currentModel.model.attackType)
  ) {
    blockedReasons.push('inert_on_current_model')
  } else if (candidateTags.has('melee_only') || candidateTags.has('ranged_only')) {
    warnings.push('model_restriction_not_patch_verified')
    if (abilityProfileReviewed && currentModel !== undefined && !modelProfileReviewed) {
      warnings.push('hero_model_not_patch_verified')
    }
  }

  const unmetRequirements = requirementFailures(profile, context, abilityProfiles, ownPlayer)
  if (unmetRequirements.length > 0) {
    blockedReasons.push(
      ...unmetRequirements.map((requirement) => 'unmet_requirement:' + requirement),
    )
  } else if (profile.profile.requires?.length && !abilityProfileReviewed) {
    warnings.push('requires_not_used_until_patch_review')
  }

  const teamNeed = calculateTeamNeedScore(
    candidateTags,
    profile,
    teamNeeds,
    context.ownTeam,
    abilityProfiles,
  )
  const synergy = readScore(candidate.statisticalSynergy?.score, 'statisticalSynergy.score')
  const modelFit = readScore(candidate.modelSynergy?.score, 'modelSynergy.score')
  const counter = calculateCounterScore(profile, context.enemyTeam)
  const rawFactors: RecommendationFactors = {
    statistics: readScore(candidate.statisticalScore, 'statisticalScore'),
    teamNeeds: teamNeed.score,
    synergy,
    modelFit,
    counter: counter.score,
  }
  const factors: RecommendationFactors = {
    statistics: rawFactors.statistics,
    teamNeeds: shrinkTowardNeutral(rawFactors.teamNeeds, confidence),
    synergy: rawFactors.synergy,
    modelFit: rawFactors.modelFit,
    counter: shrinkTowardNeutral(rawFactors.counter, confidence),
  }
  const score = roundScore(
    factors.statistics * weights.statistics +
      factors.teamNeeds * weights.teamNeeds +
      factors.synergy * weights.synergy +
      factors.modelFit * weights.modelFit +
      factors.counter * weights.counter,
  )
  if (rawFactors.statistics >= 0.65) reasons.push('strong_empirical_performance')
  if (teamNeed.covered.length > 0) {
    reasons.push(...teamNeed.covered.map((key) => 'fills_team_need:' + key))
  }
  if (synergy >= 0.65) reasons.push('empirical_synergy_with_drafted_build')
  if (modelFit >= 0.65) reasons.push('empirical_model_synergy')
  if (counter.partners.length > 0) {
    reasons.push(...counter.partners.map((partner) => 'deny_combo:' + partner))
  }

  return {
    abilityId: candidate.abilityId,
    score,
    eligible: blockedReasons.length === 0,
    factors,
    rawFactors,
    profileConfidence: confidence,
    blockedReasons,
    warnings,
    reasons,
    evidence: {
      statisticalSynergyPartners: [...(candidate.statisticalSynergy?.partnerAbilityIds ?? [])],
      enemyComboPartners: counter.partners,
      teamNeedsCovered: teamNeed.covered,
      statisticalSynergySamples: candidate.statisticalSynergy?.sampleCount ?? null,
      modelSynergySamples: candidate.modelSynergy?.sampleCount ?? null,
    },
  }
}

export function recommendNextPick(args: {
  candidates: readonly RecommendationCandidateSignal[]
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>
  heroProfiles: ReadonlyMap<string, RecommendationHeroProfile>
  context: DraftRecommendationContext
  teamNeeds?: readonly TeamNeed[]
  weights?: RecommendationWeights
  alternativeCount?: number
}): NextPickRecommendation {
  const weights = args.weights ?? { ...DEFAULT_RECOMMENDATION_WEIGHTS }
  validateWeights(weights)
  const teamNeeds = args.teamNeeds ?? []
  const alternativeCount = Math.max(
    0,
    Math.floor(args.alternativeCount ?? DEFAULT_ALTERNATIVE_COUNT),
  )
  const seen = new Set<string>()
  const uniqueCandidates = args.candidates.filter((candidate) => {
    if (seen.has(candidate.abilityId)) return false
    seen.add(candidate.abilityId)
    return true
  })
  const ranked = uniqueCandidates
    .map((candidate) =>
      evaluateCandidate({
        candidate,
        abilityProfiles: args.abilityProfiles,
        heroProfiles: args.heroProfiles,
        context: args.context,
        teamNeeds,
        weights,
      }),
    )
    .sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1
      if (a.score !== b.score) return b.score - a.score
      return a.abilityId.localeCompare(b.abilityId)
    })
  const eligible = ranked.filter((candidate) => candidate.eligible)
  return {
    recommended: eligible[0] ?? null,
    alternatives: eligible.slice(1, alternativeCount + 1),
    ranked,
    blocked: ranked.filter((candidate) => !candidate.eligible),
  }
}
