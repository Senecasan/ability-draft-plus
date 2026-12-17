import log from 'electron-log/main'
import type { StoreApi } from 'zustand/vanilla'
import type { DraftStore } from '../store/draft-store'
import type { DatabaseService } from './database-service'
import type { LayoutService } from './layout-service'
import type { WindowManager } from './window-manager'
import type { ScanResult } from '@shared/types'
import type { InitialScanResults } from '@shared/types/ml'
import { processScanResults } from '@core/domain/scan-processor'
import { createMechanicShadowMetricsCollector } from '@core/domain/mechanic-shadow-comparison'
import type { MechanicShadowMetricsSnapshot } from '@core/domain/mechanic-shadow-comparison'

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
const mechanicShadowMetrics = createMechanicShadowMetricsCollector()

export interface ScanProcessingService {
  handleScanResults(
    results: InitialScanResults | ScanResult[],
    isInitialScan: boolean,
    resolution: string,
    scaleFactor: number,
    playerCardTiles?: import('@core/domain/slot-row-correlation').PlayerCardCapture[],
  ): void
  recomputeFromCache(): void
  /** In-memory shadow totals for main-process diagnostics; never sent to renderer. */
  getMechanicShadowMetrics(): MechanicShadowMetricsSnapshot
}

export function createScanProcessingService(
  store: StoreApi<DraftStore>,
  dbService: DatabaseService,
  layoutService: LayoutService,
  windowManager: WindowManager,
  streamService?: Pick<
    import('./stream-server-service').StreamServerService,
    'onScanProcessed' | 'getGsiState'
  >,
  spotDetection?: Pick<
    import('./spot-detection-service').SpotDetectionService,
    'onInitialScanProcessed'
  >,
  slotMapping?: Pick<import('./slot-mapping-service').SlotMappingService, 'onCardTiles'>,
  abilityTags?: import('@core/domain/ability-tags').AbilityTagsLookup,
  mechanicFacts?: import('@core/domain/types').MechanicFactsLookup,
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

  function runAndPublish(params: {
    rawResults: InitialScanResults | ScanResult[]
    isInitialScan: boolean
    resolution: string
    scaleFactor: number
    preserveGuardFlags: boolean
  }): void {
    const { rawResults, isInitialScan, resolution, scaleFactor, preserveGuardFlags } = params
    const start = performance.now()

    try {
      const state = store.getState()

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
        modelAssignments: isInitialScan ? [] : state.modelAssignments,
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
        },
        modelCoords: coords.models_coords ?? [],
        heroesCoords: coords.heroes_coords ?? [],
        heroesParams: coords.heroes_params ?? { width: 0, height: 0 },
        pickBoxCoords: coords.selected_abilities_coords ?? [],
        pickBoxParams: coords.selected_abilities_params ?? { width: 0, height: 0 },
        targetResolution: resolution,
        scaleFactor,
      })

      // Record only accepted, fresh scans. Recompute-from-cache, rejected,
      // hasty and forced-rebaseline scans are not independent shadow samples.
      if (
        !preserveGuardFlags &&
        !output.rescanRejected &&
        !output.rescanHasty &&
        !output.rescanRebaselined
      ) {
        mechanicShadowMetrics.record(output.mechanicShadowComparison)
        const shadowTotals = mechanicShadowMetrics.snapshot()
        logger.debug('Mechanic shadow comparison updated', {
          scansRecorded: shadowTotals.scansRecorded,
          categories: Object.fromEntries(
            Object.entries(shadowTotals.categories).map(([category, totals]) => [
              category,
              {
                evaluatedSamples: totals.evaluatedSamples,
                skippedSamples: totals.skippedSamples,
                truePositives: totals.truePositives,
                falsePositives: totals.falsePositives,
                falseNegatives: totals.falseNegatives,
              },
            ]),
          ),
        })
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

  return {
    handleScanResults(results, isInitialScan, resolution, scaleFactor, playerCardTiles) {
      lastResolution = resolution
      lastScaleFactor = scaleFactor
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
      })
    },

    recomputeFromCache() {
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
      })
    },

    getMechanicShadowMetrics() {
      return mechanicShadowMetrics.snapshot()
    },
  }
}
