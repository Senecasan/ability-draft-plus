// @DEV-GUIDE: Stable, privacy-bounded serialization for recommendation shadow replay.
// Only evaluator inputs and referenced profile rows are retained; runtime/UI data is excluded.
import type {
  RecommendationAbilityProfile,
  RecommendationHeroProfile,
} from './recommendation-engine'
import {
  buildRecommendationShadow,
  type RecommendationShadowInput,
  type RecommendationShadowReport,
} from './recommendation-shadow'
import type { RecommendationProfileIndex } from './recommendation-profile-index'

export type RecommendationReplayInput = Omit<RecommendationShadowInput, 'profileIndex'>

export interface RecommendationReplayProfileIndexSnapshot {
  currentPatch: string
  diagnostics: RecommendationProfileIndex['diagnostics']
  abilityProfiles: Array<{ key: string; profile: RecommendationAbilityProfile }>
  heroProfiles: Array<{ key: string; profile: RecommendationHeroProfile }>
}

/**
 * A normalized, replayable view of an accepted draft scan.
 *
 * The contract intentionally has no screenshot, raw OCR text, player names,
 * Steam/account identifiers, match identifiers, filesystem paths or network
 * destinations. Player seats are represented only by their 0-9 draft indices.
 */
export interface RecommendationReplaySnapshotDraft {
  schemaVersion: 1
  profileIndex: RecommendationReplayProfileIndexSnapshot
  input: RecommendationReplayInput
  baselineReport: RecommendationShadowReport
}

export interface RecommendationReplaySnapshot extends RecommendationReplaySnapshotDraft {
  capturedAt: string
  captureSource: 'accepted-runtime-scan'
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)]
}

/**
 * Captures only the schema-v2 profile rows referenced by this draft. This keeps
 * the replay self-contained without copying the complete game catalogue.
 */
export function createRecommendationReplaySnapshotDraft(
  args: RecommendationShadowInput,
  baselineReport: RecommendationShadowReport,
): RecommendationReplaySnapshotDraft | null {
  const profileIndex = args.profileIndex
  if (profileIndex === undefined || baselineReport.status !== 'ready') return null

  const abilityKeys = unique([
    ...args.poolAbilityIds,
    ...args.pickedAbilities.map((pick) => pick.abilityId),
  ])
  const abilityProfiles = abilityKeys.flatMap((key) => {
    const profile = profileIndex.abilityProfiles.get(key)
    return profile === undefined ? [] : [{ key, profile }]
  })

  const heroKeys = unique([
    ...(args.myHeroModelId === null ? [] : [args.myHeroModelId]),
    ...args.identifiedHeroModels.map((model) => model.heroName),
  ])
  const heroProfiles = heroKeys.flatMap((key) => {
    const profile = profileIndex.heroProfiles.get(key)
    return profile === undefined ? [] : [{ key, profile }]
  })

  return {
    schemaVersion: 1,
    profileIndex: {
      currentPatch: profileIndex.currentPatch,
      diagnostics: { ...profileIndex.diagnostics },
      abilityProfiles,
      heroProfiles,
    },
    input: {
      myPlayerIndex: args.myPlayerIndex,
      myHeroModelId: args.myHeroModelId,
      ...(args.myOwnedUpgrades === undefined ? {} : { myOwnedUpgrades: [...args.myOwnedUpgrades] }),
      pickedAbilities: args.pickedAbilities.map((pick) => ({ ...pick })),
      poolAbilityIds: [...args.poolAbilityIds],
      identifiedHeroModels: args.identifiedHeroModels.map((model) => ({
        heroOrder: model.heroOrder,
        heroName: model.heroName,
        dbHeroId: model.dbHeroId,
      })),
      modelAssignments: (args.modelAssignments ?? []).map((assignment) => ({ ...assignment })),
      candidates: args.candidates.map((candidate) => ({
        ...candidate,
        ...(candidate.statisticalSynergy === undefined
          ? {}
          : {
              statisticalSynergy: {
                ...candidate.statisticalSynergy,
                partnerAbilityIds: [...candidate.statisticalSynergy.partnerAbilityIds],
              },
            }),
        ...(candidate.modelSynergy === undefined
          ? {}
          : { modelSynergy: { ...candidate.modelSynergy } }),
      })),
      rolePositions: [...args.rolePositions],
      legacyTopPickIds: [...args.legacyTopPickIds],
    },
    baselineReport,
  }
}

/** Re-evaluates a captured scan using its exact profile subset and evaluator inputs. */
export function replayRecommendationSnapshot(
  snapshot: RecommendationReplaySnapshotDraft,
): RecommendationShadowReport {
  const profileIndex: RecommendationProfileIndex = {
    currentPatch: snapshot.profileIndex.currentPatch,
    diagnostics: { ...snapshot.profileIndex.diagnostics },
    abilityProfiles: new Map(
      snapshot.profileIndex.abilityProfiles.map(({ key, profile }) => [key, profile]),
    ),
    heroProfiles: new Map(
      snapshot.profileIndex.heroProfiles.map(({ key, profile }) => [key, profile]),
    ),
  }

  return buildRecommendationShadow({
    ...snapshot.input,
    profileIndex,
  })
}
