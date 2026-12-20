#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchDotaconstants, fetchLatestDotaconstantsRevision } from './game-data/sources/dotaconstants.mjs'
import { createManifest, diffCatalogs, normalizeDotaconstants, sha256, validateGameData } from './game-data/core.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CURRENT = resolve(ROOT, 'resources/data/current')
const SOURCE = resolve(ROOT, 'resources/data/source')
const PATHS = {
  catalog: 'catalog.json',
  abilityProfiles: 'ability_profiles.json',
  heroProfiles: 'hero_profiles.json',
  specialInteractions: 'special_interactions.json',
  patchChanges: 'patch_changes.json',
  manifest: 'manifest.json',
}

function parseArgs(args) {
  const options = { refresh: false, check: false }
  for (const arg of args) {
    if (arg === '--refresh') options.refresh = true
    else if (arg === '--check') options.check = true
    else throw new Error('Unsupported argument: ' + arg)
  }
  if (options.refresh && options.check) throw new Error('--refresh and --check cannot be combined')
  return options
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

function readVocabulary(source, exportName) {
  const match = source.match(new RegExp('export const ' + exportName + '\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const'))
  if (!match) throw new Error('Cannot read ' + exportName + ' from src/core/domain/ability-tags.ts')
  const values = [...match[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1])
  if (new Set(values).size !== values.length) throw new Error(exportName + ' contains duplicate tags')
  return values
}

async function readProfileVocabularies() {
  const source = await readFile(resolve(ROOT, 'src/core/domain/ability-tags.ts'), 'utf8')
  return {
    abilityTags: readVocabulary(source, 'TAG_VOCABULARY'),
    heroTags: readVocabulary(source, 'HERO_TAG_VOCABULARY'),
  }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = path + '.tmp'
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', 'utf8')
  const { rename } = await import('node:fs/promises')
  await rename(temporary, path)
}

function validateLock(lock) {
  if (lock?.schemaVersion !== 1 || !/^\d+\.\d+[a-z]?$/.test(lock.gamePatch ?? '') ||
      lock.patchNotes?.provider !== 'Valve Dota 2 official gameplay patch notes' ||
      typeof lock.patchNotes?.title !== 'string' || !lock.patchNotes.title.trim() ||
      typeof lock.patchNotes?.url !== 'string' || !lock.patchNotes.url.startsWith('https://') ||
      !/^\d{4}-\d{2}-\d{2}$/.test(lock.patchNotes?.publishedAt ?? '') ||
      lock.sources?.dotaconstants?.repository !== 'odota/dotaconstants' ||
      !/^[a-f0-9]{40}$/i.test(lock.sources?.dotaconstants?.ref ?? '')) {
    throw new Error('Invalid resources/data/source/game-data.lock.json')
  }
}

async function checkCurrent(lock) {
  const pairs = await Promise.all(Object.entries(PATHS).map(async ([key, filename]) => {
    try {
      return [key, await readJson(resolve(CURRENT, filename))]
    } catch {
      throw new Error('Missing game-data artifact: ' + filename + '. Run npm run data:game:build.')
    }
  }))
  const values = Object.fromEntries(pairs)
  const artifacts = {
    catalog: values.catalog,
    abilityProfiles: values.abilityProfiles,
    heroProfiles: values.heroProfiles,
    specialInteractions: values.specialInteractions,
  }
  const manifest = values.manifest
  const changes = values.patchChanges
  const [modelClassNames, vocabularies] = await Promise.all([
    readJson(resolve(ROOT, 'resources/model/class_names.json')),
    readProfileVocabularies(),
  ])
  const validation = validateGameData(artifacts, {
    modelClassNames,
    abilityTags: vocabularies.abilityTags,
    heroTags: vocabularies.heroTags,
  })
  if (!validation.valid) throw new Error('Invalid game-data artifacts:\n' + validation.issues.join('\n'))
  if (sha256(manifest.compatibility?.ml) !== sha256(validation.mlCompatibility)) {
    throw new Error('Manifest ML compatibility audit does not match the current ONNX class list.')
  }
  if (manifest?.schemaVersion !== 1 || manifest.gamePatch !== lock.gamePatch ||
      manifest.source?.dotaconstants?.revision !== lock.sources.dotaconstants.ref) {
    throw new Error('Manifest does not match the pinned game-data lock')
  }
  if (!manifest.source.dotaconstants.files || !manifest.artifacts) throw new Error('Manifest is missing source or artifact hashes')
  for (const [path, hash] of Object.entries(manifest.source.dotaconstants.files)) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid raw source hash for ' + path)
  }
  for (const [key, artifact] of Object.entries(artifacts)) {
    if (manifest.artifacts[key] !== sha256(artifact)) throw new Error('Artifact hash mismatch: ' + PATHS[key])
  }
  if (manifest.artifacts.patchChanges !== sha256(changes)) throw new Error('Artifact hash mismatch: ' + PATHS.patchChanges)
  if (changes?.gamePatch !== lock.gamePatch || changes?.sourceRevision !== lock.sources.dotaconstants.ref) {
    throw new Error('Patch comparison does not match the pinned game-data lock')
  }
  process.stdout.write('Game-data snapshot verified: ' + artifacts.catalog.abilities.length +
    ' abilities, ' + artifacts.catalog.heroes.length + ' heroes, patch ' + manifest.gamePatch + '.\n')
}

async function build(options, lock) {
  const nextLock = structuredClone(lock)
  if (options.refresh) nextLock.sources.dotaconstants.ref = await fetchLatestDotaconstantsRevision()
  const [upstream, abilitySeed, heroSeed, aliases, interactionSeed, modelClassNames, vocabularies] = await Promise.all([
    fetchDotaconstants(nextLock.sources.dotaconstants.ref),
    readJson(resolve(SOURCE, 'ability_tags.seed.json')),
    readJson(resolve(SOURCE, 'hero_meta.seed.json')),
    readJson(resolve(SOURCE, 'game-data.aliases.json')),
    readJson(resolve(SOURCE, 'special_interactions.seed.json')),
    readJson(resolve(ROOT, 'resources/model/class_names.json')),
    readProfileVocabularies(),
  ])
  const artifacts = normalizeDotaconstants({
    abilities: upstream.abilities,
    heroes: upstream.heroes,
    heroAbilities: upstream.heroAbilities,
    abilityProfiles: abilitySeed,
    heroProfiles: heroSeed,
    modelClassNames,
  })
  artifacts.specialInteractions = interactionSeed
  const validation = validateGameData(artifacts, {
    modelClassNames,
    abilityTags: vocabularies.abilityTags,
    heroTags: vocabularies.heroTags,
  })
  if (!validation.valid) throw new Error('Generated data failed validation:\n' + validation.issues.join('\n'))

  let previousCatalog = null
  try {
    previousCatalog = await readJson(resolve(CURRENT, PATHS.catalog))
  } catch {
    // The first generated snapshot establishes the baseline.
  }
  const comparison = diffCatalogs(previousCatalog, artifacts.catalog, aliases)
  const patchChanges = {
    ...comparison,
    gamePatch: nextLock.gamePatch,
    sourceRevision: upstream.revision,
  }
  if (!comparison.baseline) {
    try {
      const previousManifest = await readJson(resolve(CURRENT, PATHS.manifest))
      patchChanges.previousSnapshot = {
        gamePatch: previousManifest.gamePatch,
        generatedAt: previousManifest.generatedAt,
        dotaconstantsRevision: previousManifest.source?.dotaconstants?.revision ?? null,
      }
    } catch {
      // The previous catalog can still be compared without its manifest.
    }
  }

  const sourceHashes = Object.fromEntries(Object.entries(upstream.sourceContents)
    .map(([path, content]) => [path, sha256(content)]))
  const manifest = createManifest({
    lock: nextLock,
    sourceHashes,
    artifacts,
    changes: patchChanges,
    modelClassNames,
  })
  const output = {
    catalog: artifacts.catalog,
    abilityProfiles: artifacts.abilityProfiles,
    heroProfiles: artifacts.heroProfiles,
    specialInteractions: artifacts.specialInteractions,
    patchChanges,
  }
  manifest.artifacts = Object.fromEntries(Object.entries(output).map(([key, value]) => [key, sha256(value)]))
  for (const [key, filename] of Object.entries(PATHS)) {
    await writeJson(resolve(CURRENT, filename), key === 'manifest' ? manifest : output[key])
  }
  if (options.refresh) await writeJson(resolve(SOURCE, 'game-data.lock.json'), nextLock)
  if (comparison.baseline) {
    process.stdout.write('Initial snapshot created; no before/after patch comparison is available yet.\n')
  } else {
    process.stdout.write('Patch comparison: ' + JSON.stringify(comparison.summary) + '\n')
  }
  process.stdout.write('Generated ' + artifacts.catalog.abilities.length + ' abilities and ' +
    artifacts.catalog.heroes.length + ' heroes for Dota ' + nextLock.gamePatch + '.\n')
  if (options.refresh) process.stdout.write('Pinned Dotaconstants revision ' + nextLock.sources.dotaconstants.ref + '.\n')
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const lock = await readJson(resolve(SOURCE, 'game-data.lock.json'))
  validateLock(lock)
  if (options.check) return checkCurrent(lock)
  await build(options, lock)
}

main().catch((error) => {
  process.stderr.write((error instanceof Error ? (error.stack ?? error.message) : String(error)) + '\n')
  process.exitCode = 1
})