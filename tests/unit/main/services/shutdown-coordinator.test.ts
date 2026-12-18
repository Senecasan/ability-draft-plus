import { describe, expect, it, vi } from 'vitest'
import { createShutdownCoordinator } from '../../../../src/main/services/shutdown-coordinator'

describe('createShutdownCoordinator', () => {
  it('prevents repeated quit requests and drains cleanup only once', async () => {
    let finishCleanup!: () => void
    const cleanup = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishCleanup = resolve
        }),
    )
    const onCleanupError = vi.fn()
    const onComplete = vi.fn()
    const coordinator = createShutdownCoordinator(cleanup, onCleanupError, onComplete)
    const firstEvent = { preventDefault: vi.fn() }
    const secondEvent = { preventDefault: vi.fn() }

    const firstCompletion = coordinator.handleBeforeQuit(firstEvent)
    const secondCompletion = coordinator.handleBeforeQuit(secondEvent)

    expect(firstEvent.preventDefault).toHaveBeenCalledOnce()
    expect(secondEvent.preventDefault).toHaveBeenCalledOnce()
    expect(cleanup).toHaveBeenCalledOnce()
    expect(onComplete).not.toHaveBeenCalled()

    finishCleanup()
    await Promise.all([firstCompletion, secondCompletion])

    expect(onCleanupError).not.toHaveBeenCalled()
    expect(onComplete).toHaveBeenCalledOnce()
    expect(coordinator.handleBeforeQuit({ preventDefault: vi.fn() })).toBeUndefined()
  })

  it('reports cleanup errors and still allows the application to exit', async () => {
    const error = new Error('worker shutdown failed')
    const onCleanupError = vi.fn()
    const onComplete = vi.fn()
    const coordinator = createShutdownCoordinator(
      () => Promise.reject(error),
      onCleanupError,
      onComplete,
    )
    const event = { preventDefault: vi.fn() }

    await coordinator.handleBeforeQuit(event)

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(onCleanupError).toHaveBeenCalledWith(error)
    expect(onComplete).toHaveBeenCalledOnce()
  })
})
