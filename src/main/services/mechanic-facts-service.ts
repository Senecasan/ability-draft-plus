import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import log from 'electron-log/main'
import {
  createMechanicFactDatasetLookup,
  type MechanicFactDatasetLookup,
} from '@core/domain/mechanic-fact-dataset-provider'
import {
  fetchCurrentDotaPatch,
  type CurrentDotaPatchSnapshot,
  type SteamNewsFetcher,
} from '@core/domain/current-dota-patch'
import { isMechanicFactDataset } from '@core/domain/mechanic-fact-validator'
import type { MechanicFactDataset } from '@core/domain/mechanic-fact-model'
import type { MechanicFactsLookup } from '@core/domain/types'

export interface MechanicFactDatasetManifest {
  schemaVersion: 1
  datasetFile: 'mechanic_facts.json'
  generatedFrom: string
  abilityCount: number
  abilityDraftAbilityCount: number
  factCount: number
  verifiedPatches: readonly string[]
  patchValidityPolicy: 'single_verified_patch_snapshot'
  baselinePatchSource: {
    provider: string
    url: string
    title: string
    publishedAt: string
  }
  heroModelFactsIncluded: boolean
  heroModelFactCount?: number
  heroModelCount?: number
  notes: string
}

export interface MechanicFactsService {
  lookup: MechanicFactsLookup
  dataset: MechanicFactDatasetLookup
  getManifest(): MechanicFactDatasetManifest
  getCurrentPatchSnapshot(): CurrentDotaPatchSnapshot
  refreshCurrentPatch(): Promise<CurrentDotaPatchSnapshot>
}

export interface CreateMechanicFactsServiceOptions {
  dataDirectory: string
  fetcher?: SteamNewsFetcher
  fetchedAt?: () => string
}

const logger = log.scope('mechanic-facts')

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseManifest(value: unknown, dataset: MechanicFactDataset): MechanicFactDatasetManifest {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    value.datasetFile !== 'mechanic_facts.json' ||
    typeof value.generatedFrom !== 'string' ||
    !Number.isInteger(value.abilityCount) ||
    !Number.isInteger(value.abilityDraftAbilityCount) ||
    !Number.isInteger(value.factCount) ||
    !Array.isArray(value.verifiedPatches) ||
    value.patchValidityPolicy !== 'single_verified_patch_snapshot' ||
    !isRecord(value.baselinePatchSource) ||
    typeof value.baselinePatchSource.url !== 'string' ||
    typeof value.baselinePatchSource.provider !== 'string' ||
    typeof value.baselinePatchSource.title !== 'string' ||
    typeof value.baselinePatchSource.publishedAt !== 'string' ||
    typeof value.heroModelFactsIncluded !== 'boolean' ||
    typeof value.notes !== 'string'
  ) {
    throw new Error('Mechanic-fact manifest is malformed or has an unsupported schema.')
  }

  const actualAbilityNames = new Set(
    dataset.facts
      .filter(
        (fact) =>
          fact.source.kind === 'ability' ||
          fact.source.kind === 'ability_grant' ||
          fact.source.kind === 'ability_variant',
      )
      .map((fact) => fact.source.name),
  )
  const modelFacts = dataset.facts.filter(
    (fact) =>
      fact.source.kind === 'hero_innate' || fact.source.kind === 'hero_model_adaptation',
  )
  const actualHeroModelNames = new Set(
    modelFacts.flatMap((fact) => (fact.source.heroName ? [fact.source.heroName] : [])),
  )
  const actualPatches = [...new Set(dataset.facts.map((fact) => fact.patch.verifiedFrom))].sort()
  const declaredPatches = value.verifiedPatches
    .filter((patch): patch is string => typeof patch === 'string')
    .sort()

  const patchBoundedFacts = dataset.facts.every(
    (fact) => fact.patch.verifiedThrough === fact.patch.verifiedFrom,
  )
  if (!patchBoundedFacts) {
    throw new Error(
      'Mechanic-fact dataset contains facts outside its declared reviewed-patch snapshot.',
    )
  }

  if (
    value.factCount !== dataset.facts.length ||
    value.abilityCount !== actualAbilityNames.size ||
    value.heroModelFactsIncluded !== (modelFacts.length > 0) ||
    (value.heroModelFactCount !== undefined &&
      value.heroModelFactCount !== modelFacts.length) ||
    (value.heroModelCount !== undefined && value.heroModelCount !== actualHeroModelNames.size) ||
    declaredPatches.length !== value.verifiedPatches.length ||
    JSON.stringify(declaredPatches) !== JSON.stringify(actualPatches)
  ) {
    throw new Error('Mechanic-fact manifest does not match the shipped dataset contents.')
  }

  if (
    !Number.isInteger(value.abilityDraftAbilityCount) ||
    (value.abilityDraftAbilityCount as number) < 0 ||
    (value.abilityDraftAbilityCount as number) > (value.abilityCount as number)
  ) {
    throw new Error('Mechanic-fact manifest has an invalid Ability Draft ability count.')
  }

  return value as unknown as MechanicFactDatasetManifest
}

/**
 * Create the runtime lookup from the exact packaged data directory.
 * The current-patch snapshot starts unknown and becomes known only after the
 * public Valve/Steam news endpoint yields a validated gameplay-patch headline.
 */
export function createMechanicFactsService(
  options: CreateMechanicFactsServiceOptions,
): MechanicFactsService | undefined {
  let datasetValue: unknown
  let manifestValue: unknown
  try {
    datasetValue = JSON.parse(
      readFileSync(join(options.dataDirectory, 'mechanic_facts.json'), 'utf8'),
    )
    manifestValue = JSON.parse(
      readFileSync(join(options.dataDirectory, 'mechanic_facts.manifest.json'), 'utf8'),
    )
  } catch (error) {
    logger.info('Canonical mechanic dataset unavailable — legacy subset fallback remains active', {
      error: error instanceof Error ? error.message : String(error),
    })
    return undefined
  }

  if (!isMechanicFactDataset(datasetValue)) {
    logger.warn('Canonical mechanic dataset failed schema validation — provider disabled')
    return undefined
  }

  let manifest: MechanicFactDatasetManifest
  try {
    manifest = parseManifest(manifestValue, datasetValue)
  } catch (error) {
    logger.warn('Canonical mechanic dataset manifest failed validation — provider disabled', {
      error: error instanceof Error ? error.message : String(error),
    })
    return undefined
  }

  let currentPatch: CurrentDotaPatchSnapshot = {
    state: 'unknown',
    reason: 'Current patch lookup has not completed yet.',
    fetchedAt: (options.fetchedAt ?? (() => new Date().toISOString()))(),
    source: 'steam-news',
  }
  const dataset = createMechanicFactDatasetLookup(datasetValue, () => currentPatch)

  logger.info('Canonical mechanic dataset loaded', {
    abilities: dataset.abilityCount,
    facts: dataset.factCount,
    heroModelFacts: dataset.heroModelFactCount,
    heroModels: dataset.heroModelCount,
    verifiedPatches: manifest.verifiedPatches,
    heroModelFactsIncluded: manifest.heroModelFactsIncluded,
  })

  return {
    lookup: dataset.lookup,
    dataset,
    getManifest: () => manifest,
    getCurrentPatchSnapshot: () => currentPatch,
    refreshCurrentPatch: async () => {
      currentPatch = await fetchCurrentDotaPatch(
        options.fetcher,
        (options.fetchedAt ?? (() => new Date().toISOString()))(),
      )
      if (currentPatch.state === 'known') {
        logger.info('Current Dota gameplay patch resolved', {
          version: currentPatch.version,
          title: currentPatch.title,
          publishedAt: currentPatch.publishedAt,
          sourceUrl: currentPatch.sourceUrl,
        })
      } else {
        logger.warn('Current Dota gameplay patch remains unknown', {
          reason: currentPatch.reason,
        })
      }
      return currentPatch
    },
  }
}

/** Load the shipped dataset from the Electron resources directory. */
export function loadMechanicFactsService(): MechanicFactsService | undefined {
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  return createMechanicFactsService({ dataDirectory: join(base, 'data') })
}
