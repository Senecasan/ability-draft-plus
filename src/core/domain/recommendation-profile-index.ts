import {
  TAG_VOCABULARY,
  type AbilityTag,
  type HeroAttackType,
  type RoleMustPosition,
  type UpgradeKind,
} from './ability-tags'
import type {
  RecommendationAbilityProfile,
  RecommendationHeroProfile,
  ProfileReviewStatus,
} from './recommendation-engine'

export interface RecommendationProfileIndex {
  /** Indexed by the live ability internal name (the stable catalogue id). */
  abilityProfiles: ReadonlyMap<string, RecommendationAbilityProfile>
  /** Indexed by both catalogue internal name and stable profile id. */
  heroProfiles: ReadonlyMap<string, RecommendationHeroProfile>
  currentPatch: string
  diagnostics: {
    abilityProfileCount: number
    heroProfileCount: number
    invalidAbilityProfileCount: number
    invalidHeroProfileCount: number
    staleAbilityProfileCount: number
    staleHeroProfileCount: number
    unknownTagCount: number
  }
}

const ABILITY_TAGS: ReadonlySet<string> = new Set(TAG_VOCABULARY)
const PROFILE_STATUSES: ReadonlySet<string> = new Set([
  'migrated_unverified',
  'unreviewed',
  'reviewed',
])
const REVIEW_CONFIDENCES: ReadonlySet<string> = new Set([
  'unverified',
  'low',
  'medium',
  'high',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNames(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return [
    ...new Set(
      value.filter(
        (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0,
      ),
    ),
  ]
}

function readPositions(value: unknown): RoleMustPosition[] | undefined {
  if (!Array.isArray(value)) return undefined
  return [
    ...new Set(
      value.filter(
        (entry): entry is RoleMustPosition =>
          Number.isInteger(entry) && Number(entry) >= 1 && Number(entry) <= 5,
      ),
    ),
  ]
}

function readReview(value: unknown): RecommendationAbilityProfile['review'] | null {
  if (!isRecord(value)) return null
  const status = value.status
  const confidence = value.confidence
  const reviewedPatch = value.reviewedPatch
  if (
    typeof status !== 'string' ||
    !PROFILE_STATUSES.has(status) ||
    typeof confidence !== 'string' ||
    !REVIEW_CONFIDENCES.has(confidence) ||
    (reviewedPatch !== null && typeof reviewedPatch !== 'string')
  ) {
    return null
  }
  if (
    status === 'reviewed' &&
    (typeof reviewedPatch !== 'string' ||
      !/^[0-9]+[.][0-9]+[a-z]?$/.test(reviewedPatch) ||
      confidence === 'unverified')
  ) {
    return null
  }
  return {
    status: status as ProfileReviewStatus,
    confidence: confidence as RecommendationAbilityProfile['review']['confidence'],
    reviewedPatch: typeof reviewedPatch === 'string' ? reviewedPatch : null,
  }
}

function readCurrentPatch(value: unknown): string | null {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    typeof value.gamePatch !== 'string' ||
    !/^[0-9]+[.][0-9]+[a-z]?$/.test(value.gamePatch)
  ) {
    return null
  }
  return value.gamePatch
}

function alignReviewToSnapshot(
  review: RecommendationAbilityProfile['review'],
  currentPatch: string,
): { review: RecommendationAbilityProfile['review']; stale: boolean } {
  if (review.status !== 'reviewed' || review.reviewedPatch === currentPatch) {
    return { review, stale: false }
  }
  return {
    review: { ...review, status: 'migrated_unverified' },
    stale: true,
  }
}

function readConditionalTags(
  value: unknown,
  knownTags: ReadonlySet<string>,
): Partial<Record<AbilityTag, readonly string[]>> | undefined {
  if (!isRecord(value)) return undefined
  const result: Partial<Record<AbilityTag, readonly string[]>> = {}
  for (const [rawTag, rawDependencies] of Object.entries(value)) {
    if (!knownTags.has(rawTag)) continue
    const dependencies = readNames(rawDependencies)
    if (dependencies && dependencies.length > 0) result[rawTag as AbilityTag] = dependencies
  }
  return Object.keys(result).length > 0 ? result : undefined
}

function readViaUpgrade(
  value: unknown,
  knownTags: ReadonlySet<string>,
  profileTags: ReadonlySet<AbilityTag>,
): {
  viaUpgrade: Partial<Record<AbilityTag, UpgradeKind>> | undefined
  suppressedTags: ReadonlySet<AbilityTag>
  unknownTags: number
} {
  if (!isRecord(value)) {
    return { viaUpgrade: undefined, suppressedTags: new Set(), unknownTags: 0 }
  }
  const viaUpgrade: Partial<Record<AbilityTag, UpgradeKind>> = {}
  const suppressedTags = new Set<AbilityTag>()
  let unknownTags = 0

  for (const [rawTag, rawUpgrade] of Object.entries(value)) {
    if (!knownTags.has(rawTag)) {
      unknownTags += 1
      continue
    }
    if (!profileTags.has(rawTag as AbilityTag)) continue

    suppressedTags.add(rawTag as AbilityTag)
    if (rawUpgrade === 'shard' || rawUpgrade === 'scepter') {
      viaUpgrade[rawTag as AbilityTag] = rawUpgrade
    } else {
      unknownTags += 1
    }
  }

  return {
    viaUpgrade: Object.keys(viaUpgrade).length > 0 ? viaUpgrade : undefined,
    suppressedTags,
    unknownTags,
  }
}

function parseAbilityProfile(
  value: unknown,
  knownTags: ReadonlySet<string>,
  currentPatch: string,
): {
  profile: RecommendationAbilityProfile | null
  unknownTags: number
  staleReview: boolean
} {
  if (!isRecord(value) || typeof value.abilityId !== 'string' || !isRecord(value.profile)) {
    return { profile: null, unknownTags: 0, staleReview: false }
  }
  const availability = value.abilityDraftAvailability
  if (
    availability !== 'unknown' &&
    availability !== 'available' &&
    availability !== 'unavailable'
  ) {
    return { profile: null, unknownTags: 0, staleReview: false }
  }
  if (
    value.profile.viaUpgrade !== undefined &&
    value.profile.viaUpgrade !== null &&
    !isRecord(value.profile.viaUpgrade)
  ) {
    return { profile: null, unknownTags: 0, staleReview: false }
  }
  const sourceReview = readReview(value.review)
  const rawTags = value.profile.tags
  if (sourceReview === null || !Array.isArray(rawTags)) {
    return { profile: null, unknownTags: 0, staleReview: false }
  }
  const alignedReview = alignReviewToSnapshot(sourceReview, currentPatch)

  const tags = new Set<AbilityTag>()
  let unknownTags = 0
  for (const rawTag of rawTags) {
    if (typeof rawTag !== 'string' || !knownTags.has(rawTag)) {
      unknownTags += 1
      continue
    }
    tags.add(rawTag as AbilityTag)
  }

  const requires = readNames(value.profile.requires)
  const combos = readNames(value.profile.combos)
  const withTags = readConditionalTags(value.profile.with, knownTags)
  const viaUpgrade = readViaUpgrade(value.profile.viaUpgrade, knownTags, tags)
  const roleMust = readPositions(value.profile.roleMust)
  const roleAvoid = readPositions(value.profile.roleAvoid)

  return {
    profile: {
      abilityId: value.abilityId,
      abilityDraftAvailability: availability,
      review: alignedReview.review,
      profile: {
        tags: [...tags].filter((tag) => !viaUpgrade.suppressedTags.has(tag)),
        ...(requires !== undefined ? { requires } : {}),
        ...(combos !== undefined ? { combos } : {}),
        ...(withTags !== undefined ? { with: withTags } : {}),
        ...(viaUpgrade.viaUpgrade !== undefined
          ? { viaUpgrade: viaUpgrade.viaUpgrade }
          : {}),
        ...(roleMust !== undefined ? { roleMust } : {}),
        ...(roleAvoid !== undefined ? { roleAvoid } : {}),
      },
    },
    unknownTags: unknownTags + viaUpgrade.unknownTags,
    staleReview: alignedReview.stale,
  }
}

function parseHeroProfile(
  value: unknown,
  currentPatch: string,
): {
  profile: RecommendationHeroProfile | null
  indexKeys: string[]
  staleReview: boolean
} {
  if (
    !isRecord(value) ||
    typeof value.heroId !== 'string' ||
    !isRecord(value.catalog) ||
    typeof value.catalog.internalName !== 'string' ||
    !isRecord(value.model)
  ) {
    return { profile: null, indexKeys: [], staleReview: false }
  }
  const sourceReview = readReview(value.review)
  if (sourceReview === null) {
    return { profile: null, indexKeys: [], staleReview: false }
  }
  const alignedReview = alignReviewToSnapshot(sourceReview, currentPatch)
  const attackType: HeroAttackType | null =
    value.model.attackType === 'Melee' || value.model.attackType === 'Ranged'
      ? value.model.attackType
      : null
  const profile: RecommendationHeroProfile = {
    heroId: value.heroId,
    review: alignedReview.review,
    model: { attackType },
  }
  return {
    profile,
    indexKeys: [...new Set([value.catalog.internalName, value.heroId])],
    staleReview: alignedReview.stale,
  }
}

/**
 * Parses the generated schema-v2 profile artifacts for the shadow evaluator.
 * Unknown vocabulary entries are dropped (forward-compatible); malformed rows
 * are omitted so the evaluator reports missing evidence instead of guessing.
 */
export function parseRecommendationProfileIndex(input: {
  abilityProfiles: unknown
  heroProfiles: unknown
  manifest: unknown
}): RecommendationProfileIndex | null {
  const abilityDocument = input.abilityProfiles
  const heroDocument = input.heroProfiles
  const currentPatch = readCurrentPatch(input.manifest)
  if (
    currentPatch === null ||
    !isRecord(abilityDocument) ||
    abilityDocument.schemaVersion !== 2 ||
    !Array.isArray(abilityDocument.profiles) ||
    !isRecord(heroDocument) ||
    heroDocument.schemaVersion !== 2 ||
    !Array.isArray(heroDocument.profiles)
  ) {
    return null
  }

  const abilityProfiles = new Map<string, RecommendationAbilityProfile>()
  const heroProfiles = new Map<string, RecommendationHeroProfile>()
  let invalidAbilityProfileCount = 0
  let invalidHeroProfileCount = 0
  let staleAbilityProfileCount = 0
  let staleHeroProfileCount = 0
  let unknownTagCount = 0

  for (const entry of abilityDocument.profiles) {
    const parsed = parseAbilityProfile(entry, ABILITY_TAGS, currentPatch)
    if (parsed.profile === null || abilityProfiles.has(parsed.profile.abilityId)) {
      invalidAbilityProfileCount += 1
      continue
    }
    abilityProfiles.set(parsed.profile.abilityId, parsed.profile)
    if (parsed.staleReview) staleAbilityProfileCount += 1
    unknownTagCount += parsed.unknownTags
  }

  for (const entry of heroDocument.profiles) {
    const parsed = parseHeroProfile(entry, currentPatch)
    if (
      parsed.profile === null ||
      parsed.indexKeys.some((key) => heroProfiles.has(key))
    ) {
      invalidHeroProfileCount += 1
      continue
    }
    if (parsed.staleReview) staleHeroProfileCount += 1
    for (const key of parsed.indexKeys) heroProfiles.set(key, parsed.profile)
  }

  return {
    abilityProfiles,
    heroProfiles,
    currentPatch,
    diagnostics: {
      abilityProfileCount: abilityProfiles.size,
      heroProfileCount: new Set(
        [...heroProfiles.values()].map((profile) => profile.heroId),
      ).size,
      invalidAbilityProfileCount,
      invalidHeroProfileCount,
      staleAbilityProfileCount,
      staleHeroProfileCount,
      unknownTagCount,
    },
  }
}
