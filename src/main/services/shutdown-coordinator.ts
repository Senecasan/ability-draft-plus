// @DEV-GUIDE: Makes Electron's async shutdown deterministic. Electron ignores the
// Promise returned by an async before-quit listener, so the first event must be
// prevented while cleanup runs. Repeated quit requests share the same operation.

export interface BeforeQuitEvent {
  preventDefault(): void
}

export interface ShutdownCoordinator {
  handleBeforeQuit(event: BeforeQuitEvent): Promise<void> | undefined
}

export function createShutdownCoordinator(
  cleanup: () => Promise<void>,
  onCleanupError: (error: unknown) => void,
  onComplete: () => void,
): ShutdownCoordinator {
  let completion: Promise<void> | null = null
  let completed = false

  return {
    handleBeforeQuit(event): Promise<void> | undefined {
      if (completed) return undefined

      event.preventDefault()
      if (completion !== null) return completion

      completion = (async () => {
        try {
          await cleanup()
        } catch (error) {
          onCleanupError(error)
        } finally {
          completed = true
          onComplete()
        }
      })()

      return completion
    },
  }
}
