import { randomUUID } from 'node:crypto'
import log from 'electron-log/main'
import type { StoreApi } from 'zustand/vanilla'
import type { DraftStore } from '../store/draft-store'
import type { DatabaseService } from './database-service'
import type { LayoutService } from './layout-service'
import type { WindowManager } from './window-manager'
import type { ScanResult } from '@shared/types'
import type { InitialScanResults, ModelTileMatch } from '@shared/types/ml'
import { processScanResults } from '@core/domain/scan-processor'
import { getLocalOwnedUpgrades } from '@core/gsi/upgrade-state'
import type { UpgradeKind } from '@core/domain/ability-tags'
import {
  resolveRecommendationDraftPhase,
  type RecommendationReplaySnapshotDraft,
} from '@core/domain/recommendation-replay'
import type { RecommendationReplayCaptureService } from './recommendation-replay-capture-service'

// @DEV-GUIDE: Bridges ML scan results to the overlay UI. After the ML worker returns raw
// ability/hero detections, this service:
// 1. Reads current draft state from DraftStore (caches, user selections)
// 2. Queries DB repositories for ability stats, synergies, triplets, and thresholds
// 3. Delegates to the pure domain function processScanResults() in src/core/domain/
// 4. Updates DraftStore with new state (caches, selected hero/spot)
// 5. Broadcasts the enriched OverlayDataPayload to BOTH overlay and control panel windows
// Also exposes recomputeFromCache() so spot/model/setting changes re-score immediately.
//
// The pure domain logic (scoring, synergy filtering, OP/trap detection) lives in src/core/
// and has zero Electron imports. This service is the Electron-aware adapter that feeds it.

const logger = log.scope('scan-processing')

export interface ScanProcessingService {
  handleScanResults(
    results: InitialScanResults | ScanResult[],
    isInitialScan: boolean,
    resolution: string,
    scaleFactor: number,
    playerCardTiles?: import('@core/domain/slot-row-correlation').PlayerCardCapture[],
    modelTileMatches?: readonly ModelTileMatch[],
  ): void
  recomputeFromCache(): void
}

export function createScanProcessingService(
  store: StoreApi<DraftStore>,
  dbService: DatabaseService,
  layoutService: LayoutService,
  windowManager: WindowManager,
  streamService?: Pick<
    import('./stream-server-service').StreamServerService,
    'onScanProcessed' | 'getGsiState' | 'onGsiSnapshot'
  >,
  spotDetection?: Pick<
    import('./spot-detection-service').SpotDetectionService,
    'onInitialScanProcessed'
  >,
  slotMapping?: Pick<import('./slot-mapping-service').SlotMappingService, 'onCardTiles'>,
  abilityTags?: import('@core/domain/ability-tags').AbilityTagsLookup,
  mechanicFacts?: import('@core/domain/types').MechanicFactsLookup,
  recommendationProfiles?: import('@core/domain/recommendation-profile-index').RecommendationProfileIndex,
  recommendationReplayCapture?: RecommendationReplayCaptureService,
): ScanProcessingService {
  // Enrichment failures must reach the visible overlay: without this broadcast the
  // renderer's scanState stays pinned at 'scanning' with every button disabled.
  function broadcastError(message: string): void {
    const payload = { error: message }
    const overlay = windowManager.getOverlayWindow()
    if (overlay && !overlay.isDestroyed() && windowManager.isOverlayVisible?.() !== false) {
      overlay.webContents.send('ml:scanResults', payload)
    }
    const cp = windowManager.getControlPanelWindow()
    if (cp && !cp.isDestroyed()) {
      cp.webContents.send('ml:scanResults', payload)
    }
  }

  let lastResolution: string | null = null
  let lastScaleFactor = 1
  let lastModelTileMatches: readonly ModelTileMatch[] | undefined
  let lastShadowComparisonFingerprint: string | null = null
  let lastRecommendationShadowFingerprint: string | null = null
  let currentDraftSessionId: string | null = null

  function upgradeStateKey(upgrades: readonly UpgradeKind[] | undefined): string {
    return upgrades === undefined ? 'unknown' : `known:${[...upgrades].sort().join(',')}`
  }

  const initialGsiState = streamService?.getGsiState()
  let lastUpgradeStateKey = upgradeStateKey(
    getLocalOwnedUpgrades(initialGsiState?.snapshot ?? null, initialGsiState?.connected ?? false),
  )

  function runAndPublish(params: {
    rawResults: InitialScanResults | ScanResult[]
    isInitialScan: boolean
    resolution: string
    scaleFactor: number
    preserveGuardFlags: boolean
    modelTileMatches?: readonly ModelTileMatch[]
  }): void {
    const {
      rawResults,
      isInitialScan,
      resolution,
      scaleFactor,
      preserveGuardFlags,
      modelTileMatches,
    } = params
    const start = performance.now()

    try {
      const state = store.getState()
      const gsiState = streamService?.getGsiState()
      if (
        recommendationReplayCapture?.enabled &&
        (isInitialScan || currentDraftSessionId === null)
      ) {
        currentDraftSessionId = randomUUID()
      }
      const replayDraftPhase =
        gsiState?.connected === true
          ? resolveRecommendationDraftPhase({
              gamePhase: gsiState.snapshot?.gamePhase ?? null,
              clockTime: gsiState.snapshot?.clockTime ?? null,
            })
          : 'unknown'
      const ownedUpgrades = getLocalOwnedUpgrades(
        gsiState?.snapshot ?? null,
        gsiState?.connected ?? false,
      )
      lastUpgradeStateKey = upgradeStateKey(ownedUpgrades)

      const coords = layoutService.getLayout(resolution)
      if (!coords) {
        logger.error('No layout coordinates for resolution', { resolution })
        if (!preserveGuardFlags) {
          broadcastError(`No layout coordinates for resolution: ${resolution}`)
        }
        return
      }

      const output = processScanResults({
        rawResults,
        isInitialScan,
        ownedUpgrades,
        modelAssignments: isInitialScan ? [] : state.modelAssignments,
        replayDraftPhase,
        modelTileMatches,
        state: {
          initialPoolAbilitiesCache: state.initialPoolAbilitiesCache,
          identifiedHeroModelsCache: state.identifiedHeroModelsCache,
          mySelectedSpotDbId: state.mySelectedSpotDbId,
          mySelectedSpotHeroOrder: state.mySelectedSpotHeroOrder,
          mySelectedModelDbHeroId: state.mySelectedModelDbHeroId,
          mySelectedModelHeroOrder: state.mySelectedModelHeroOrder,
          selectedAbilitiesCache: state.selectedAbilitiesCache,
          rescanRejectionStreak: state.rescanRejectionStreak,
          pickedModelHeroOrders: state.pickedModelHeroOrders,
        },
        deps: {
          heroes: dbService.heroes,
          abilities: dbService.abilities,
          synergies: dbService.synergies,
          triplets: dbService.triplets,
          settings: dbService.metadata,
          playerStats: dbService.playerStats,
          tags: abilityTags,
          mechanicFacts,
          recommendationProfiles,
        },
        modelCoords: coords.models_coords ?? [],
        heroesCoords: coords.heroes_coords ?? [],
        heroesParams: coords.heroes_params ?? { width: 0, height: 0 },
        pickBoxCoords: coords.selected_abilities_coords ?? [],
        pickBoxParams: coords.selected_abilities_params ?? { width: 0, height: 0 },
        targetResolution: resolution,
        scaleFactor,
      })

      // Local shadow diagnostics inventory all canonical matcher kinds.
      // Never sent to renderer, streamer, score or rank.
      const shadow = output.mechanicShadowComparison
      if (
        shadow &&
        (shadow.summary.discrepancyCount > 0 ||
          shadow.matcherDiagnostics.summary.rawUniqueMatchCount > 0)
      ) {
        const fingerprint = JSON.stringify({
          state: shadow.state,
          coverageBlockers: shadow.coverageBlockers,
          summary: shadow.summary,
          discrepancies: shadow.discrepancies,
          matcherDiagnostics: shadow.matcherDiagnostics,
        })
        if (fingerprint !== lastShadowComparisonFingerprint) {
          logger.info('Mechanic shadow comparison snapshot', {
            state: shadow.state,
            interpretation: shadow.interpretation,
            coverageBlockers: shadow.coverageBlockers,
            summary: shadow.summary,
            matcherDiagnostics: shadow.matcherDiagnostics,
            discrepancies: shadow.discrepancies.slice(0, 20),
            truncated:
              shadow.summary.discrepancyCount > shadow.discrepancies.length ||
              shadow.matcherDiagnostics.summary.canonicalOnlyExamplesTruncated ||
              shadow.matcherDiagnostics.summary.matcherResultsTruncated,
          })
        }
        lastShadowComparisonFingerprint = fingerprint
      } else if (shadow) {
        if (lastShadowComparisonFingerprint !== null) {
          logger.info('Mechanic shadow comparison discrepancies cleared', {
            state: shadow.state,
            coverageBlockers: shadow.coverageBlockers,
            summary: shadow.summary,
          })
        }
        lastShadowComparisonFingerprint = null
      }

      // Recommendation evaluator is shadow-only: publish a bounded local
      // diagnostic snapshot when its comparison/coverage changes. Never send
      // this report to the overlay, DraftStore, or streamer.
      const recommendationShadow = output.recommendationShadow
      if (recommendationShadow) {
        const fingerprint = JSON.stringify(recommendationShadow)
        if (fingerprint !== lastRecommendationShadowFingerprint) {
          logger.info('Recommendation shadow evaluation snapshot', {
            status: recommendationShadow.status,
            disabledReason: recommendationShadow.disabledReason,
            coverage: recommendationShadow.coverage,
            legacyTopPickId: recommendationShadow.legacyTopPickId,
            shadowTopPickId: recommendationShadow.shadowTopPickId,
            topPickAgreement: recommendationShadow.topPickAgreement,
            legacyTopPickRank: recommendationShadow.legacyTopPickRank,
            shadowTopPickIds: recommendationShadow.shadowTopPickIds,
            shadowTopCandidates: recommendationShadow.shadowTopCandidates,
            blockedCandidateCount: recommendationShadow.blockedCandidateCount,
            blockedCandidates: recommendationShadow.blockedCandidates,
            topKOverlap: recommendationShadow.topKOverlap,
            teamNeeds: recommendationShadow.teamNeeds,
            diagnostics: recommendationShadow.diagnostics,
          })
          lastRecommendationShadowFingerprint = fingerprint
        }
        const replaySnapshot: RecommendationReplaySnapshotDraft | null =
          output.recommendationReplaySnapshot
        if (replaySnapshot !== null && currentDraftSessionId !== null) {
          recommendationReplayCapture?.capture(replaySnapshot, currentDraftSessionId)
        }
      }

      // Update store with new state
      store.setState({
        initialPoolAbilitiesCache: output.updatedState.initialPoolAbilitiesCache,
        identifiedHeroModelsCache: output.updatedState.identifiedHeroModelsCache,
        mySelectedSpotDbId: output.updatedState.mySelectedSpotDbId,
        mySelectedSpotHeroOrder: output.updatedState.mySelectedSpotHeroOrder,
        mySelectedModelDbHeroId: output.updatedState.mySelectedModelDbHeroId,
        mySelectedModelHeroOrder: output.updatedState.mySelectedModelHeroOrder,
        selectedAbilitiesCache: output.updatedState.selectedAbilitiesCache,
        ...(preserveGuardFlags
          ? {}
          : {
              rescanRejectionStreak: output.updatedState.rescanRejectionStreak,
              lastRescanRejected: output.rescanRejected === true,
              lastRescanHasty: output.rescanHasty === true,
            }),
        // Model assignments are owned by the playing OCR or spectate GSI
        // attribution services. The processor clears them only on a new draft;
        // writing them on every rescan could clobber a concurrent model pick.
        ...(isInitialScan
          ? {
              pickedModelHeroOrders: output.updatedState.pickedModelHeroOrders,
              modelAssignments: [],
            }
          : {}),
      })

      if (!preserveGuardFlags) {
        if (output.rescanRejected) {
          logger.warn(
            'Rescan discarded by contamination guard (pick slot obscured); state unchanged',
          )
        }
        if (output.rescanHasty) {
          logger.debug('Hasty rescan (no new picks) skipped; state unchanged')
        }
        if (output.rescanRebaselined) {
          logger.warn('Contamination-guard rejection cap reached — accepted scan as new baseline')
        }
      }

      // Broadcast enriched data to visible overlay (background capture hosts
      // skip the React UI) and always to the control panel.
      const overlay = windowManager.getOverlayWindow()
      if (overlay && !overlay.isDestroyed() && windowManager.isOverlayVisible?.() !== false) {
        overlay.webContents.send('overlay:data', output.overlayPayload)
        // A scan repaints the whole hotspot layer, and those hotspots are
        // hover-ONLY (they never toggle click-through themselves), so they
        // depend entirely on mouse-move forwarding still being armed. Window
        // operations around a scan can drop it silently — re-apply the
        // current state so tooltips work without the user first clicking
        // something. Idempotent and preserves an in-progress hover.
        windowManager.refreshOverlayMouseEvents()
      }

      const cp = windowManager.getControlPanelWindow()
      if (cp && !cp.isDestroyed()) {
        cp.webContents.send('overlay:data', output.overlayPayload)
      }

      // Third consumer: the streamer-view server (caches its own last payload)
      streamService?.onScanProcessed(output.overlayPayload, isInitialScan)

      // Initial scans reset the spot selection — re-arm auto spot/model
      // detection (row derived from GSI hero x card OCR; see spot-detection)
      if (isInitialScan) spotDetection?.onInitialScanProcessed()

      const durationMs = Math.round(performance.now() - start)
      if (preserveGuardFlags) {
        logger.debug('Recomputed scan payload from cache', { durationMs })
      } else {
        logger.info('Scan processing complete', { durationMs, isInitialScan })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      logger.error('Scan processing failed', { error: message })
      if (!preserveGuardFlags) {
        broadcastError(`Scan processing failed: ${message}`)
      }
    }
  }

  function recomputeFromCache(): void {
    if (!lastResolution) return
    const state = store.getState()
    // A fully drafted pool can still have selected abilities whose
    // model-dependent metadata must be refreshed (e.g. the user chooses or
    // corrects My Model late). Only skip when there is no scan payload to
    // rebuild at all.
    if (
      state.initialPoolAbilitiesCache.ultimates.length === 0 &&
      state.initialPoolAbilitiesCache.standard.length === 0 &&
      state.selectedAbilitiesCache.length === 0
    ) {
      return
    }
    runAndPublish({
      rawResults: [],
      isInitialScan: false,
      resolution: lastResolution,
      scaleFactor: lastScaleFactor,
      preserveGuardFlags: true,
      modelTileMatches: lastModelTileMatches,
    })
  }

  streamService?.onGsiSnapshot((snapshot, connected) => {
    const nextKey = upgradeStateKey(getLocalOwnedUpgrades(snapshot, connected))
    if (nextKey === lastUpgradeStateKey) return
    lastUpgradeStateKey = nextKey
    recomputeFromCache()
  })

  return {
    handleScanResults(
      results,
      isInitialScan,
      resolution,
      scaleFactor,
      playerCardTiles,
      modelTileMatches,
    ) {
      lastResolution = resolution
      lastScaleFactor = scaleFactor
      // An initial scan starts a new draft and must discard previous-draft
      // matches. Later scans retain the last available library result.
      lastModelTileMatches = isInitialScan
        ? modelTileMatches
        : (modelTileMatches ?? lastModelTileMatches)
      // Player-card change detection + GSI slot correlation runs on EVERY
      // capture — the cards are spatially separate from the ability rows, so
      // the contamination guard's verdict below is irrelevant to them.
      slotMapping?.onCardTiles(playerCardTiles, isInitialScan)
      runAndPublish({
        rawResults: results,
        isInitialScan,
        resolution,
        scaleFactor,
        preserveGuardFlags: false,
        modelTileMatches: lastModelTileMatches,
      })
    },

    recomputeFromCache,
  }
}
