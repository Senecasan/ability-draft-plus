import { test, expect, _electron as electron } from '@playwright/test'
import { resolve } from 'path'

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
    const startResult = await window.evaluate(async () => {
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
