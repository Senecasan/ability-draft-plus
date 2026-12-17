import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import log from 'electron-log/main'
import { createLocalMechanicFactsProvider } from '@core/domain/local-mechanic-fact-dataset'
import type { MechanicFactsLookup } from '@core/domain/types'

const logger = log.scope('mechanic-facts')

/**
 * Load the locally curated mechanical facts and the checked-in Valve patch
 * snapshot. No network request is made at application startup. If the
 * dataset is invalid it is not injected; if patch metadata is missing or
 * stale, ability facts remain available but patch-aware matches stay unknown.
 */
export function loadMechanicFacts(): MechanicFactsLookup | undefined {
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  let patchManifest: unknown

  try {
    patchManifest = JSON.parse(readFileSync(join(base, 'data', 'dota_patch.json'), 'utf8'))
  } catch (error) {
    logger.warn('Official Dota patch snapshot unavailable — patch-aware matching disabled', {
      error: error instanceof Error ? error.message : String(error),
    })
  }

  const result = createLocalMechanicFactsProvider({
    patchManifest,
    today: new Date().toISOString().slice(0, 10),
  })

  if (!result.validation.valid) {
    logger.warn('Local mechanic fact dataset invalid — canonical facts not injected', {
      issueCount: result.validation.issues.length,
      issues: result.validation.issues.slice(0, 10),
    })
    return undefined
  }

  logger.info('Local canonical mechanic facts loaded', {
    registryAbilities: result.coverage.registryAbilityCount,
    canonicalFacts: result.coverage.canonicalFactCount,
    patchState: result.patch.state,
    currentPatch: result.patch.currentPatch,
    heroModelFacts: result.coverage.heroModelFacts,
  })

  if (result.patch.state !== 'known') {
    logger.warn('Current Dota patch is unknown; patch-aware confidence will be conservative', {
      state: result.patch.state,
      reason: result.patch.reason,
      checkedAt: result.patch.checkedAt,
    })
  }

  return result.lookup
}
