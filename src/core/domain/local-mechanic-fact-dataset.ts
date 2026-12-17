import type { MechanicFactsLookup } from './types'
import type { MechanicalFact } from './mechanic-fact-model'
import {
  MECHANIC_FACT_SCHEMA_VERSION,
  type MechanicFactDataset,
  type MechanicFactValidationResult,
} from './mechanic-fact-model'
import { validateMechanicFactDataset } from './mechanic-fact-validator'
import { INNATE_ABILITY_MECHANICS } from './innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from './legacy-mechanic-adapter'

export const OFFICIAL_DOTA_PATCH_MANIFEST_SCHEMA_VERSION = 1 as const

export interface OfficialDotaGameplayPatchManifest {
  schemaVersion: typeof OFFICIAL_DOTA_PATCH_MANIFEST_SCHEMA_VERSION
  patch: string
  checkedAt: string
  staleAfterDays: number
  source: {
    provider: 'valve_official'
    url: string
    publishedAt: string
  }
}

export type OfficialDotaPatchState = 'known' | 'missing' | 'invalid' | 'stale'

export interface OfficialDotaPatchResolution {
  state: OfficialDotaPatchState
  currentPatch: string | null
  checkedAt?: string
  sourceUrl?: string
  ageDays?: number
  reason?: string
}

export interface LocalMechanicFactsProviderResult {
  dataset: MechanicFactDataset
  validation: MechanicFactValidationResult
  patch: OfficialDotaPatchResolution
  lookup: MechanicFactsLookup | undefined
  coverage: {
    source: 'curated_legacy_registry_adapter'
    registryAbilityCount: number
    canonicalFactCount: number
    heroModelFacts: 'unavailable'
    currentPatch: 'known' | 'unknown'
  }
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = Date.parse(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
}

function isOfficialDotaUpdateUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('https://www.dota2.com/news/updates/') &&
    value.length > 'https://www.dota2.com/news/updates/'.length
  )
}

export function buildLocalMechanicFactDataset(): MechanicFactDataset {
  const facts = Object.entries(INNATE_ABILITY_MECHANICS).flatMap(([abilityName, mechanics]) =>
    adaptLegacyAbilityMechanics(abilityName, mechanics),
  )
  return {
    schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
    facts,
  }
}

/**
 * Resolve the checked-in Valve gameplay-patch snapshot.
 * The application does not make network requests at startup. Expired metadata
 * becomes unknown rather than silently presenting a stale patch as current.
 */
export function resolveOfficialDotaPatch(
  value: unknown,
  today: string,
): OfficialDotaPatchResolution {
  if (value === undefined || value === null) {
    return {
      state: 'missing',
      currentPatch: null,
      reason: 'No official Dota gameplay-patch manifest was supplied.',
    }
  }

  if (
    typeof value !== 'object' ||
    !('schemaVersion' in value) ||
    !('patch' in value) ||
    !('checkedAt' in value) ||
    !('staleAfterDays' in value) ||
    !('source' in value)
  ) {
    return {
      state: 'invalid',
      currentPatch: null,
      reason: 'Patch manifest is missing required fields.',
    }
  }

  const manifest = value as Partial<OfficialDotaGameplayPatchManifest>
  if (
    manifest.schemaVersion !== OFFICIAL_DOTA_PATCH_MANIFEST_SCHEMA_VERSION ||
    typeof manifest.patch !== 'string' ||
    !/^\d+\.\d+[a-z]?$/i.test(manifest.patch) ||
    !isDateOnly(manifest.checkedAt) ||
    !isDateOnly(today) ||
    !Number.isInteger(manifest.staleAfterDays) ||
    (manifest.staleAfterDays as number) < 1 ||
    (manifest.staleAfterDays as number) > 30 ||
    !manifest.source ||
    manifest.source.provider !== 'valve_official' ||
    !isOfficialDotaUpdateUrl(manifest.source.url) ||
    !isDateOnly(manifest.source.publishedAt)
  ) {
    return {
      state: 'invalid',
      currentPatch: null,
      reason: 'Patch manifest contains invalid or unsupported metadata.',
    }
  }

  const staleAfterDays = manifest.staleAfterDays as number
  const checkedAtMs = Date.parse(`${manifest.checkedAt}T00:00:00.000Z`)
  const todayMs = Date.parse(`${today}T00:00:00.000Z`)
  const ageDays = Math.floor((todayMs - checkedAtMs) / 86_400_000)
  if (ageDays < 0) {
    return {
      state: 'invalid',
      currentPatch: null,
      checkedAt: manifest.checkedAt,
      sourceUrl: manifest.source.url,
      ageDays,
      reason: 'Patch manifest checkedAt date is in the future.',
    }
  }

  if (ageDays > staleAfterDays) {
    return {
      state: 'stale',
      currentPatch: null,
      checkedAt: manifest.checkedAt,
      sourceUrl: manifest.source.url,
      ageDays,
      reason: `Patch snapshot is ${ageDays} days old; the configured freshness limit is ${staleAfterDays} days.`,
    }
  }

  return {
    state: 'known',
    currentPatch: manifest.patch,
    checkedAt: manifest.checkedAt,
    sourceUrl: manifest.source.url,
    ageDays,
  }
}

export function createLocalMechanicFactsProvider(args: {
  patchManifest?: unknown
  today: string
  dataset?: unknown
}): LocalMechanicFactsProviderResult {
  const dataset = (args.dataset ?? buildLocalMechanicFactDataset()) as MechanicFactDataset
  const validation = validateMechanicFactDataset(dataset)
  const patch = resolveOfficialDotaPatch(args.patchManifest, args.today)
  const registryAbilityCount = Object.keys(INNATE_ABILITY_MECHANICS).length
  const factCount = Array.isArray(dataset?.facts) ? dataset.facts.length : 0

  if (!validation.valid) {
    return {
      dataset,
      validation,
      patch,
      lookup: undefined,
      coverage: {
        source: 'curated_legacy_registry_adapter',
        registryAbilityCount,
        canonicalFactCount: factCount,
        heroModelFacts: 'unavailable',
        currentPatch: 'unknown',
      },
    }
  }

  const factsByAbility = new Map<string, MechanicalFact[]>()
  for (const fact of dataset.facts) {
    if (fact.source.kind !== 'ability') continue
    const entries = factsByAbility.get(fact.source.name) ?? []
    entries.push(fact)
    factsByAbility.set(fact.source.name, entries)
  }

  const lookup: MechanicFactsLookup = {
    getAbilityFacts: (abilityName) => factsByAbility.get(abilityName),
    getCurrentPatch: () => patch.currentPatch,
  }

  return {
    dataset,
    validation,
    patch,
    lookup,
    coverage: {
      source: 'curated_legacy_registry_adapter',
      registryAbilityCount,
      canonicalFactCount: dataset.facts.length,
      heroModelFacts: 'unavailable',
      currentPatch: patch.currentPatch === null ? 'unknown' : 'known',
    },
  }
}
