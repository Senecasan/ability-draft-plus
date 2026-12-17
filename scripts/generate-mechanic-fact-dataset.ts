#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { INNATE_ABILITY_MECHANICS } from '../src/core/domain/innate-ability-mechanics.ts'
import { adaptLegacyAbilityMechanics } from '../src/core/domain/legacy-mechanic-adapter.ts'
import { MECHANIC_FACT_SCHEMA_VERSION } from '../src/core/domain/mechanic-fact-model.ts'
import { validateMechanicFactDataset } from '../src/core/domain/mechanic-fact-validator.ts'

async function main(): Promise<void> {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const DATASET_PATH = resolve(ROOT, 'resources/data/mechanic_facts.json')
  const MANIFEST_PATH = resolve(ROOT, 'resources/data/mechanic_facts.manifest.json')
  const CHECK_ONLY = process.argv.includes('--check')
  const BASELINE_PATCH_SOURCE = {
    provider: 'Valve Dota 2 official gameplay patch notes',
    url: 'https://www.dota2.com/newsentry/689774670193362169',
    title: '7.42a Gameplay Patch',
    publishedAt: '2026-11-24',
  } as const

  if (process.argv.slice(2).some((arg) => arg !== '--check')) {
    throw new Error('Only the optional --check flag is supported.')
  }

  const abilityEntries = Object.entries(INNATE_ABILITY_MECHANICS)
  const facts = abilityEntries
    .flatMap(([abilityName, mechanics]) => adaptLegacyAbilityMechanics(abilityName, mechanics))
    .map((fact) => ({
      ...fact,
      // These records are reviewed as a patch snapshot, not an open-ended
      // promise that the behavior remains unchanged in future gameplay patches.
      patch: {
        ...fact.patch,
        verifiedThrough: fact.patch.verifiedThrough ?? fact.patch.verifiedFrom,
      },
    }))
  const dataset = {
    schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
    facts,
  }
  const validation = validateMechanicFactDataset(dataset)
  if (!validation.valid) {
    throw new Error(
      `Generated mechanic-fact dataset is invalid:\n${validation.issues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join('\n')}`,
    )
  }

  const patches = [...new Set(facts.map((fact) => fact.patch.verifiedFrom))].sort()
  const abilityDraftAbilityCount = abilityEntries.filter(([, mechanics]) =>
    mechanics.every((mechanic) => mechanic.availableInAbilityDraft !== false),
  ).length
  const manifest = {
    schemaVersion: 1,
    datasetFile: 'mechanic_facts.json',
    generatedFrom: 'src/core/domain/innate-ability-mechanics.ts',
    abilityCount: abilityEntries.length,
    abilityDraftAbilityCount,
    factCount: facts.length,
    verifiedPatches: patches,
    patchValidityPolicy: 'single_verified_patch_snapshot',
    baselinePatchSource: BASELINE_PATCH_SOURCE,
    heroModelFactsIncluded: false,
    notes:
      'This dataset contains only adapted ability mechanics. It does not contain hero-model innate effect facts. Legacy InnateRule links are a separate loss-aware adapter layer.',
  }

  async function writeOrCheck(path: string, value: unknown): Promise<void> {
    const expected = `${JSON.stringify(value, null, 2)}\n`
    if (CHECK_ONLY) {
      let actual: string
      try {
        actual = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      } catch {
        throw new Error(`Missing generated file: ${path}`)
      }
      if (actual !== expected) {
        throw new Error(`Generated file is stale: ${path}. Run npm run data:mechanic-facts.`)
      }
      return
    }
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, expected, 'utf8')
  }

  await writeOrCheck(DATASET_PATH, dataset)
  await writeOrCheck(MANIFEST_PATH, manifest)
  process.stdout.write(
    `Mechanic facts ${CHECK_ONLY ? 'verified' : 'generated'}: ${abilityEntries.length} abilities, ${abilityDraftAbilityCount} Ability Draft abilities, ${facts.length} facts; patches: ${patches.join(', ')}\n`,
  )
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\\n`,
  )
  process.exitCode = 1
})
