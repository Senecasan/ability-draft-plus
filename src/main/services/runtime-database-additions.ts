import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'
import {
  parseRuntimeDatabaseAdditions,
  type RuntimeDatabaseAdditions,
} from '@core/database/runtime-additions'

// @DEV-GUIDE: Main-process adapter for the pure runtime DB additions manifest parser.
// The same resources path is used in development and packaged builds so legacy user DBs
// are upgraded idempotently on startup without replacing their existing database file.
/** Load source-controlled DB additions from the same resources root used by packaged builds. */
export function loadRuntimeDatabaseAdditions(): RuntimeDatabaseAdditions | undefined {
  const resourcesBase = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const sourcePath = join(
    resourcesBase,
    'data',
    'source',
    'hero_database.runtime_additions.json',
  )
  if (!existsSync(sourcePath)) return undefined
  const raw: unknown = JSON.parse(readFileSync(sourcePath, 'utf8'))
  return parseRuntimeDatabaseAdditions(raw)
}
