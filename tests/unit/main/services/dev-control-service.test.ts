import { get } from 'http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockApp = vi.hoisted(() => ({ isPackaged: false }))
const mockSharp = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({ app: mockApp }))
vi.mock('sharp', () => ({ default: mockSharp }))
vi.mock('electron-log/main', () => ({
  default: {
    scope: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    }),
  },
}))

import {
  DEV_CONTROL_PORT,
  startDevControlServer,
  type DevControlHooks,
} from '../../../../src/main/services/dev-control-service'
import type { AppStore } from '../../../../src/main/store/app-store'
import type { GameFrame } from '../../../../src/main/services/game-frame-capture'

interface HttpResponse {
  status: number
  headers: Record<string, string | string[] | undefined>
  body: Buffer
}

const PNG_BYTES = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

function request(path: string): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const req = get(
      {
        hostname: '127.0.0.1',
        port: DEV_CONTROL_PORT,
        path,
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        })
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          })
        })
      },
    )
    req.on('error', reject)
  })
}

async function startServer(hooks: DevControlHooks): Promise<ReturnType<typeof startDevControlServer>> {
  const appStore = {
    getState: () => ({
      overlayActive: false,
      activeResolution: '1920x1080',
      mlStatus: 'ready',
    }),
  } as unknown as AppStore
  const server = startDevControlServer(appStore, hooks)
  if (!server) throw new Error('Development control server did not start')
  if (!server.listening) {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
  }
  return server
}

async function closeServer(server: ReturnType<typeof startDevControlServer>): Promise<void> {
  if (!server) return
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error)
      else resolve()
    })
  })
}

function createHooks(overrides: Partial<DevControlHooks> = {}): DevControlHooks {
  const frame: GameFrame = {
    screenshot: {
      data: Buffer.from([1, 2, 3]),
      width: 1,
      height: 1,
    },
    capturedAtMs: 123456,
  }
  return {
    activateOverlay: () => ({ success: true }),
    performInitialScan: async () => {},
    getScanCount: () => 0,
    isAutoDraftTrackingEnabled: () => false,
    captureScreen: async () => PNG_BYTES,
    captureGameFrame: async () => frame,
    isGameWindowAvailable: () => true,
    getLayout: () => ({ resolution: '1920x1080' }) as never,
    setAutoDraftTracking: () => {},
    selectSpot: () => {},
    setDebugFrames: async () => {},
    ...overrides,
  }
}

describe('dev-control-service game capture routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockApp.isPackaged = false
    mockSharp.mockImplementation(() => ({
      png: () => ({
        toBuffer: async () => PNG_BYTES,
      }),
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the requested layout and rejects malformed resolution keys', async () => {
    const layout = {
      standard_slots_coords: [{ hero_order: 0, ability_order: 1, x: 10, y: 20, width: 30, height: 40 }],
    }
    const server = await startServer(createHooks({ getLayout: () => layout as never }))
    try {
      const valid = await request('/layout?resolution=1920x1080')
      expect(valid.status).toBe(200)
      expect(JSON.parse(valid.body.toString('utf8'))).toEqual({
        resolution: '1920x1080',
        layout,
      })

      const invalid = await request('/layout?resolution=1920%2F1080')
      expect(invalid.status).toBe(400)
      expect(JSON.parse(invalid.body.toString('utf8'))).toEqual({
        success: false,
        error: 'invalid-resolution',
      })
    } finally {
      await closeServer(server)
    }
  })

  it('fails closed when no Dota game window is available', async () => {
    const captureGameFrame = vi.fn()
    const server = await startServer(
      createHooks({
        isGameWindowAvailable: () => false,
        captureGameFrame,
      }),
    )
    try {
      const response = await request('/capture/game')
      expect(response.status).toBe(409)
      expect(JSON.parse(response.body.toString('utf8'))).toEqual({
        success: false,
        error: 'game-window-unavailable',
      })
      expect(captureGameFrame).not.toHaveBeenCalled()
    } finally {
      await closeServer(server)
    }
  })

  it('returns a game-relative PNG with dimensions and capture timestamp headers', async () => {
    const frame: GameFrame = {
      screenshot: {
        data: Buffer.from([1, 2, 3]),
        width: 1280,
        height: 720,
      },
      capturedAtMs: 987654,
    }
    const captureGameFrame = vi.fn(async () => frame)
    const server = await startServer(createHooks({ captureGameFrame }))
    try {
      const response = await request('/capture/game')
      expect(response.status).toBe(200)
      expect(response.headers['content-type']).toBe('image/png')
      expect(response.headers['x-game-frame-width']).toBe('1280')
      expect(response.headers['x-game-frame-height']).toBe('720')
      expect(response.headers['x-game-frame-captured-at']).toBe('987654')
      expect(response.body).toEqual(PNG_BYTES)
      expect(captureGameFrame).toHaveBeenCalledOnce()
      expect(mockSharp).toHaveBeenCalledWith(frame.screenshot.data, {
        raw: { width: 1280, height: 720, channels: 3 },
      })
    } finally {
      await closeServer(server)
    }
  })
})
