import { test, expect, _electron as electron } from '@playwright/test'
import { resolve } from 'path'
import { createServer } from 'net'


async function readSseMessage(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<unknown> {
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) throw new Error('SSE stream closed before the expected state message')

    buffer += decoder.decode(value, { stream: true })
    const separator = buffer.indexOf('\n\n')
    if (separator === -1) continue

    const event = buffer.slice(0, separator)
    buffer = buffer.slice(separator + 2)
    const dataLine = event.split('\n').find((line) => line.startsWith('data: '))
    if (!dataLine) continue

    return JSON.parse(dataLine.slice('data: '.length)) as unknown
  }
}


async function getAvailablePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolvePromise())
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Could not resolve the reserved loopback port')
  }

  await new Promise<void>((resolvePromise, reject) => {
    server.close((error) => (error ? reject(error) : resolvePromise()))
  })
  return address.port
}

interface GsiSseMessage {
  type: 'state'
  payload: {
    gsi: {
      connected: boolean
      gamePhase: string | null
      spectating: boolean
      playerNames: (string | null)[]
      playerModels: ({ npcName: string; displayName: string } | null)[]
    }
  }
}

async function launchReadyControlPanel() {
  const app = await electron.launch({
    args: [resolve(__dirname, '../../out/main/index.js')],
  })

  const window = await app.firstWindow()

  // app.firstWindow() can resolve while Electron is still navigating away from
  // its initial about:blank document. Waiting only for domcontentloaded can
  // race that navigation and destroy the execution context under the test.
  window.on('crash', () => {
    console.error('[E2E] Control panel renderer crashed')
  })
  window.on('pageerror', (error) => {
    console.error('[E2E] Control panel page error:', error.message)
  })
  window.on('console', (message) => {
    if (message.type() === 'error') {
      console.error('[E2E] Control panel console error:', message.text())
    }
  })

  await window.waitForFunction(
    () => {
      const api = (
        window as unknown as {
          electronApi?: { invoke?: unknown }
        }
      ).electronApi
      return document.title === 'Ability Draft Plus' && typeof api?.invoke === 'function'
    },
    null,
    { timeout: 30_000 },
  )

  return { app, window }
}

test('app launches and shows control panel', async () => {
  const { app, window } = await launchReadyControlPanel()
  try {
    await expect(window).toHaveTitle('Ability Draft Plus')
  } finally {
    await app.close()
  }
})

test('stream server serves the board and SSE endpoint', async () => {
  const { app, window } = await launchReadyControlPanel()
  try {
    // Start the stream server through the same IPC surface the Streaming page uses
    const startResult = await window.evaluate(async (port: number) => {
      const api = (
        window as unknown as {
          electronApi: {
            invoke: (channel: string, args?: unknown) => Promise<unknown>
          }
        }
      ).electronApi
      return api.invoke('stream:start', { port: 58873 })
    })
    expect(startResult).toMatchObject({ success: true })

    // The board SPA is served from out/renderer
    const pageResponse = await fetch('http://127.0.0.1:58873/stream')
    expect(pageResponse.status).toBe(200)
    const html = await pageResponse.text()
    expect(html).toContain('Stream Board')

    // SSE endpoint pushes a versioned state envelope on connect
    const sseResponse = await fetch('http://127.0.0.1:58873/events', {
      headers: { Accept: 'text/event-stream' },
    })
    expect(sseResponse.status).toBe(200)
    expect(sseResponse.headers.get('content-type')).toContain('text/event-stream')
    const reader = sseResponse.body?.getReader()
    expect(reader).toBeDefined()
    const { value } = await reader!.read()
    const firstChunk = new TextDecoder().decode(value)
    expect(firstChunk).toContain('"type":"state"')
    expect(firstChunk).toContain('"phase":"waiting"')
    await reader!.cancel()
  } finally {
    await app.close()
  }
})

test('GSI spectator snapshots update the stream SSE board', async () => {
  const { app, window } = await launchReadyControlPanel()
  const streamPort = await getAvailablePort()
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null

  try {
    const startResult = await window.evaluate(async () => {
      const api = (
        window as unknown as {
          electronApi: {
            invoke: (channel: string, args?: unknown) => Promise<unknown>
          }
        }
      ).electronApi
      return api.invoke('stream:start', { port })
    }, streamPort)
    expect(startResult).toMatchObject({ success: true })

    const sseResponse = await fetch(`http://127.0.0.1:${streamPort}/events`, {
      headers: { Accept: 'text/event-stream' },
    })
    expect(sseResponse.status).toBe(200)
    reader = sseResponse.body?.getReader() ?? null
    expect(reader).not.toBeNull()

    const initialMessage = (await readSseMessage(reader!)) as GsiSseMessage
    expect(initialMessage.type).toBe('state')
    expect(initialMessage.payload.gsi.connected).toBe(false)

    const gsiResponse = await fetch(`http://127.0.0.1:${streamPort}/gsi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        map: {
          matchid: '7000000099',
          clock_time: -48,
          game_state: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
        },
        player: {
          team2: {
            player0: { name: 'Radiant Scout', team_slot: 0 },
          },
          team3: {
            player0: { name: 'Dire Scout', team_slot: 0 },
          },
        },
        hero: {
          team2: {
            player0: { name: 'npc_dota_hero_luna' },
          },
          team3: {
            player0: { name: 'npc_dota_hero_axe' },
          },
        },
      }),
    })
    expect(gsiResponse.status).toBe(200)

    const updatedMessage = (await readSseMessage(reader!)) as GsiSseMessage
    expect(updatedMessage.type).toBe('state')
    expect(updatedMessage.payload.gsi).toMatchObject({
      connected: true,
      gamePhase: 'DOTA_GAMERULES_STATE_HERO_SELECTION',
      spectating: true,
    })
    expect(updatedMessage.payload.gsi.playerNames[0]).toBe('Radiant Scout')
    expect(updatedMessage.payload.gsi.playerNames[5]).toBe('Dire Scout')
    expect(updatedMessage.payload.gsi.playerModels[0]?.npcName).toBe('luna')
    expect(updatedMessage.payload.gsi.playerModels[5]?.npcName).toBe('axe')
  } finally {
    if (reader) await reader.cancel()
    await app.close()
  }
})

