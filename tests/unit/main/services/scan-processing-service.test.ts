import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron-log/main', () => ({
  default: {
    scope: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
  },
}))

vi.mock('../../../../src/core/domain/scan-processor', () => ({
  processScanResults: vi.fn(),
}))

import { processScanResults } from '../../../../src/core/domain/scan-processor'
import { createScanProcessingService } from '../../../../src/main/services/scan-processing-service'

const processMock = vi.mocked(processScanResults)

function makeOutput() {
  return {
    overlayPayload: { scanData: { ultimates: [], standard: [], selectedAbilities: [] } },
    updatedState: {
      initialPoolAbilitiesCache: { ultimates: [], standard: [] },
      identifiedHeroModelsCache: [],
      mySelectedSpotDbId: null,
      mySelectedSpotHeroOrder: null,
      mySelectedModelDbHeroId: null,
      mySelectedModelHeroOrder: null,
      selectedAbilitiesCache: [],
      rescanRejectionStreak: 0,
      pickedModelHeroOrders: [],
    },
  } as never
}

describe('ScanProcessingService.recomputeFromCache', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    processMock.mockReturnValue(makeOutput())
  })

  function createService(state: Record<string, unknown>) {
    const store = {
      getState: vi.fn(() => state),
      setState: vi.fn(),
    }
    const layoutService = {
      getLayout: vi.fn(() => ({
        models_coords: [],
        heroes_coords: [],
        heroes_params: { width: 0, height: 0 },
        selected_abilities_coords: [],
        selected_abilities_params: { width: 0, height: 0 },
      })),
    }
    const windowManager = {
      getOverlayWindow: () => null,
      getControlPanelWindow: () => null,
    }
    const service = createScanProcessingService(
      store as never,
      {} as never,
      layoutService as never,
      windowManager as never,
    )
    return { service, store }
  }

  it('recomputes when the pool is exhausted but drafted abilities remain', () => {
    const { service } = createService({
      initialPoolAbilitiesCache: { ultimates: [], standard: [] },
      selectedAbilitiesCache: [{ name: 'fireball' }],
    })

    service.handleScanResults(
      { ultimates: [], standard: [], selectedAbilities: [], heroDefiningAbilities: [] },
      true,
      '1920x1080',
      1,
    )
    processMock.mockClear()

    service.recomputeFromCache()

    expect(processMock).toHaveBeenCalledOnce()
    expect(processMock).toHaveBeenCalledWith(
      expect.objectContaining({ isInitialScan: false, rawResults: [] }),
    )
  })

  it('skips recomputation when both the pool and drafted picks are empty', () => {
    const { service } = createService({
      initialPoolAbilitiesCache: { ultimates: [], standard: [] },
      selectedAbilitiesCache: [],
    })

    service.handleScanResults(
      { ultimates: [], standard: [], selectedAbilities: [], heroDefiningAbilities: [] },
      true,
      '1920x1080',
      1,
    )
    processMock.mockClear()

    service.recomputeFromCache()

    expect(processMock).not.toHaveBeenCalled()
  })
})
