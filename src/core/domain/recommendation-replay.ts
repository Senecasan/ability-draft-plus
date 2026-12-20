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
import { buildTurnSchedule, turnAt } from '../gsi/draft-clock'
import { GSI_HERO_SELECTION_PHASE } from '../gsi/types'

export type RecommendationReplayInput = Omit<RecommendationShadowInput, 'profileIndex'>

export type RecommendationReplayDraftPhase = 'opening' | 'midgame' | 'late' | 'unknown'
export type RecommendationReplayTeamSide = 'radiant' | 'dire' | 'unknown'
export type RecommendationReplayPoolCompleteness = 'complete' | 'partial' | 'unknown'
export type RecommendationReplayModelAttribution =
  | 'complete'
  | 'partial'
  | 'not_started'
  | 'unknown'

export interface RecommendationReplayContext {
  draftPhase: RecommendationReplayDraftPhase
  phaseSource: 'gsi_clock' | 'unknown'
  teamSide: RecommendationReplayTeamSide
  mySpotState: 'known' | 'unknown'
  pool: {
    completeness: RecommendationReplayPoolCompleteness
    totalSlotCount: number
    observedSlotCount: number
    unknownSlotCount: number
    uniqueAbilityCount: number
  }
  modelAttribution: {
    status: RecommendationReplayModelAttribution
    pickedModelCount: number
    attributedModelCount: number
  }
}

/** Maps only an authoritative GSI hero-selection clock to a broad draft phase. */
export function resolveRecommendationDraftPhase(input: {
  gamePhase: string | null
  clockTime: number | null
}): RecommendationReplayDraftPhase {
  const gamePhase = input.gamePhase
  const clockTime = input.clockTime
  if (
    gamePhase !== GSI_HERO_SELECTION_PHASE ||
    clockTime === null ||
    !Number.isFinite(clockTime)
  ) {
    return 'unknown'
  }

  if (clockTime < 0) return 'opening'

  const schedule = buildTurnSchedule()
  const activeTurn = turnAt(clockTime, schedule)
  const nextTurn = schedule.find((window) => window.startS > clockTime)
  const round = activeTurn?.round ?? nextTurn?.round ?? schedule.at(-1)?.round

  if (round === undefined) return 'unknown'
  if (round === 0) return 'opening'
  if (round <= 2) return 'midgame'
  return 'late'
}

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
  schemaVersion: 2
  context: RecommendationReplayContext
  profileIndex: RecommendationReplayProfileIndexSnapshot
  input: RecommendationReplayInput
  baselineReport: RecommendationShadowReport
}

export interface RecommendationReplaySnapshot extends RecommendationReplaySnapshotDraft {
  capturedAt: string
  captureSource: 'accepted-runtime-scan'
  /** Random local draft-session token; never derived from a Dota match/account ID. */
  draftSessionId: string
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
  context: RecommendationReplayContext,
): RecommendationReplaySnapshotDraft | null {
  const profileIndex = args.profileIndex
  if (profileIndex === undefined) return null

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
    schemaVersion: 2,
    context: {
      ...context,
      pool: { ...context.pool },
      modelAttribution: { ...context.modelAttribution },
    },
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
  snapshot: Pick<RecommendationReplaySnapshotDraft, 'profileIndex' | 'input'>,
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
