// @DEV-GUIDE: Opt-in, local-only storage for normalized recommendation replay snapshots.
// It is disabled by default, receives no raw screen/OCR data, never uploads, and bounds retention.
import { createHash } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RecommendationReplaySnapshotDraft } from '@core/domain/recommendation-replay'

const DEFAULT_MAX_CAPTURES_PER_RUN = 30
const DEFAULT_MAX_STORED_CAPTURES = 100

export interface RecommendationReplayCaptureService {
  readonly enabled: boolean
  capture(snapshot: RecommendationReplaySnapshotDraft, draftSessionId: string): void
  flush(): Promise<void>
}

export interface RecommendationReplayCaptureOptions {
  directory: string
  enabled: boolean
  maxCapturesPerRun?: number
  maxStoredCaptures?: number
  now?: () => Date
  onError?: (error: unknown) => void
}

interface StoredCaptureFile {
  path: string
  modifiedAt: number
}

/**
 * Writes opt-in, normalized recommendation replay records to a local directory.
 * The service never uploads data and is a no-op unless explicitly enabled by
 * the caller. Writes are serialized, atomic and bounded by count.
 */
export function createRecommendationReplayCaptureService(
  options: RecommendationReplayCaptureOptions,
): RecommendationReplayCaptureService {
  const maxCapturesPerRun = Math.max(
    0,
    Math.floor(options.maxCapturesPerRun ?? DEFAULT_MAX_CAPTURES_PER_RUN),
  )
  const maxStoredCaptures = Math.max(
    1,
    Math.floor(options.maxStoredCaptures ?? DEFAULT_MAX_STORED_CAPTURES),
  )
  const now = options.now ?? (() => new Date())
  let captureCount = 0
  let sequence = 0
  let lastQueuedFingerprint: string | null = null
  let lastWrittenFingerprint: string | null = null
  let queue: Promise<void> = Promise.resolve()

  async function trimStoredCaptures(): Promise<void> {
    const entries = await readdir(options.directory, { withFileTypes: true })
    const stored: StoredCaptureFile[] = []

    for (const entry of entries) {
      if (!entry.isFile() || !/^replay-[0-9T.Z-]+-[0-9]+\.json$/.test(entry.name)) continue
      const path = join(options.directory, entry.name)
      try {
        const fileStat = await stat(path)
        stored.push({ path, modifiedAt: fileStat.mtimeMs })
      } catch {
        // A file removed concurrently by the user is already outside the store.
      }
    }

    stored.sort((left, right) => left.modifiedAt - right.modifiedAt)
    while (stored.length >= maxStoredCaptures) {
      const oldest = stored.shift()
      if (oldest) await rm(oldest.path, { force: true })
    }
  }

  return {
    enabled: options.enabled,

    capture(snapshot, draftSessionId): void {
      if (!options.enabled || captureCount >= maxCapturesPerRun) return

      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify({
            draftSessionId,
            context: snapshot.context,
            profileIndex: snapshot.profileIndex,
            input: snapshot.input,
            baselineReport: snapshot.baselineReport,
          }),
        )
        .digest('hex')
      if (fingerprint === lastQueuedFingerprint || fingerprint === lastWrittenFingerprint) return
      lastQueuedFingerprint = fingerprint

      queue = queue
        .then(async () => {
          if (captureCount >= maxCapturesPerRun) return
          await mkdir(options.directory, { recursive: true })
          await trimStoredCaptures()

          const capturedAt = now().toISOString()
          const fileName = 'replay-' + capturedAt.replace(/[:.]/g, '-') + '-' + ++sequence + '.json'
          const targetPath = join(options.directory, fileName)
          const temporaryPath = join(options.directory, '.' + fileName + '.tmp')
          const record = {
            ...snapshot,
            draftSessionId,
            capturedAt,
            captureSource: 'accepted-runtime-scan' as const,
          }

          try {
            await writeFile(temporaryPath, JSON.stringify(record, null, 2) + '\n', {
              encoding: 'utf8',
              flag: 'wx',
            })
            await rename(temporaryPath, targetPath)
            captureCount += 1
            lastWrittenFingerprint = fingerprint
          } catch (error) {
            await rm(temporaryPath, { force: true }).catch(() => undefined)
            throw error
          }
        })
        .catch((error: unknown) => {
          if (lastQueuedFingerprint === fingerprint) {
            lastQueuedFingerprint = lastWrittenFingerprint
          }
          options.onError?.(error)
        })
    },

    async flush(): Promise<void> {
      await queue
    },
  }
}
