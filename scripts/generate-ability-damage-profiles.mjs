#!/usr/bin/env node
/**
 * Build the optional, reviewed damage metadata layer.
 *
 * This intentionally does NOT infer damage presence or mechanism from dmg_type.
 * Valve-derived dotaconstants data is used only to confirm ability identity;
 * every emitted profile must be explicitly curated in the overrides manifest.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { dirname, resolve } from 'node:path'

const args = process.argv.slice(2)
const options = new Map()
const allowedOptions = new Set(['check', 'tags', 'source', 'overrides'])
for (let i = 0; i < args.length; i += 1) {
  const key = args[i]
  if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`)
  const option = key.slice(2)
  if (!allowedOptions.has(option)) throw new Error(`Unknown option: ${key}`)
  if (options.has(option)) throw new Error(`Duplicate option: ${key}`)
  if (option === 'check') {
    options.set('check', true)
    continue
  }
  const value = args[i + 1]
  if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`)
  options.set(option, value)
  i += 1
}

const tagsPath = resolve(options.get('tags') ?? 'resources/data/ability_tags.json')
const sourcePath = resolve(options.get('source') ?? '../dotaconstants/build/abilities.json')
const overridesPath = resolve(options.get('overrides') ?? 'resources/data/ability_damage_overrides.json')
const checkOnly = options.get('check') === true
const allowedTypes = new Set(['physical', 'magical', 'pure'])
const allowedMechanisms = new Set(['direct', 'periodic', 'summon', 'attack_modifier', 'conditional'])
const allowedAttributions = new Set(['ability_owner', 'controlled_unit', 'environment'])
const allowedSources = new Set(['valve_kv', 'dotaconstants', 'manual_review'])

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'))
const tags = await readJson(tagsPath)
const overrides = await readJson(overridesPath)

if (!tags || typeof tags.abilities !== 'object' || Array.isArray(tags.abilities)) {
  throw new Error('ability_tags.json must contain an abilities object')
}
if (!overrides || typeof overrides.abilities !== 'object' || Array.isArray(overrides.abilities)) {
  throw new Error('Damage overrides must contain an abilities object')
}

const sourceRevision = overrides.sourceRevision
const entries = Object.entries(overrides.abilities)
let source = {}
if (entries.length > 0) {
  source = await readJson(sourcePath)
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error('dotaconstants abilities source must be a name-keyed object')
  }
}
if (entries.length > 0 && overrides.sourceRepository !== 'odota/dotaconstants') {
  throw new Error('Non-empty overrides require sourceRepository to be odota/dotaconstants')
}
if (entries.length > 0 && !/^[0-9a-f]{40}$/i.test(sourceRevision ?? '')) {
  throw new Error('Non-empty overrides require a pinned 40-character dotaconstants sourceRevision')
}

if (entries.length > 0) {
  const sourceRepoPath = resolve(dirname(sourcePath), '..')
  let actualRevision
  try {
    actualRevision = execFileSync('git', ['-C', sourceRepoPath, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch {
    throw new Error(`Cannot verify dotaconstants Git revision at ${sourceRepoPath}`)
  }
  if (actualRevision.toLowerCase() !== sourceRevision.toLowerCase()) {
    throw new Error(
      `dotaconstants revision mismatch: manifest pins ${sourceRevision}, local source is ${actualRevision}`,
    )
  }
  const dirtySource = execFileSync(
    'git', ['-C', sourceRepoPath, 'status', '--porcelain', '--', 'build/abilities.json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim()
  if (dirtySource) {
    throw new Error('dotaconstants build/abilities.json has local changes; restore the pinned source before generating')
  }
  let committedSourceBlob
  let workingSourceBlob
  try {
    committedSourceBlob = execFileSync(
      'git', ['-C', sourceRepoPath, 'rev-parse', 'HEAD:build/abilities.json'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim()
    workingSourceBlob = execFileSync(
      'git', ['-C', sourceRepoPath, 'hash-object', sourcePath],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim()
  } catch {
    throw new Error('Cannot verify build/abilities.json against the pinned dotaconstants commit')
  }
  if (committedSourceBlob !== workingSourceBlob) {
    throw new Error('dotaconstants build/abilities.json does not match the pinned commit content')
  }
}

let emitted = 0
for (const ability of Object.values(tags.abilities)) {
  if (ability && typeof ability === 'object') delete ability.damage
}

for (const [name, profile] of entries) {
  if (!Object.hasOwn(tags.abilities, name)) {
    throw new Error(`Override references ability absent from ability_tags.json: ${name}`)
  }
  const tagEntry = tags.abilities[name]
  if (typeof tagEntry !== 'object' || tagEntry === null || Array.isArray(tagEntry)) {
    throw new Error(`Ability tag entry must be an object before adding damage metadata: ${name}`)
  }
  if (!Object.hasOwn(source, name)) {
    throw new Error(`Ability absent from pinned dotaconstants source: ${name}`)
  }
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    throw new Error(`Invalid profile for ${name}`)
  }
  if (!Array.isArray(profile.components) || profile.components.length === 0) {
    throw new Error(`Invalid damage components for ${name}`)
  }
  const seenComponents = new Set()
  const components = []
  for (const component of profile.components) {
    if (
      !component ||
      typeof component !== 'object' ||
      Array.isArray(component) ||
      !allowedTypes.has(component.type) ||
      !allowedMechanisms.has(component.mechanism)
    ) {
      throw new Error(`Invalid damage component for ${name}`)
    }
    if (
      component.damageAttribution !== undefined &&
      !allowedAttributions.has(component.damageAttribution)
    ) {
      throw new Error(`Invalid damage attribution for ${name}`)
    }
    const key = `${component.type}:${component.mechanism}:${component.damageAttribution ?? ''}:${component.targetTeam ?? ''}:${component.triggersOnCastEffect ?? ''}`
    if (seenComponents.has(key)) {
      throw new Error(`Duplicate damage component for ${name}: ${key}`)
    }
    seenComponents.add(key)
    if (
      component.targetTeam !== undefined &&
      !['ally', 'enemy', 'ally_or_enemy'].includes(component.targetTeam)
    ) {
      throw new Error(`Invalid targetTeam for ${name}`)
    }
    if (
      component.triggersOnCastEffect !== undefined &&
      typeof component.triggersOnCastEffect !== 'boolean'
    ) {
      throw new Error(`Invalid triggersOnCastEffect for ${name}`)
    }
    components.push({
      type: component.type,
      mechanism: component.mechanism,
      ...(component.damageAttribution !== undefined
        ? { damageAttribution: component.damageAttribution }
        : {}),
      ...(component.targetTeam !== undefined ? { targetTeam: component.targetTeam } : {}),
      ...(component.triggersOnCastEffect !== undefined
        ? { triggersOnCastEffect: component.triggersOnCastEffect }
        : {}),
    })
  }
  if (profile.verified !== true) throw new Error(`Profile must be explicitly verified: ${name}`)
  if (!allowedSources.has(profile.source)) throw new Error(`Invalid provenance source for ${name}`)
  if (typeof profile.sourcePatch !== 'string' || !profile.sourcePatch.trim()) {
    throw new Error(`Missing sourcePatch for ${name}`)
  }
  if (typeof profile.evidence !== 'string' || !profile.evidence.trim()) {
    throw new Error(`Missing review evidence for ${name}`)
  }

  tagEntry.damage = {
    components,
    verified: true,
    source: profile.source,
    sourcePatch: profile.sourcePatch,
    evidence: `${profile.evidence.trim()}; ability identity checked against odota/dotaconstants@ ${sourceRevision}:build/abilities.json#${name}`,
  }
  emitted += 1
}

const output = JSON.stringify(tags, null, 2) + '\n'
if (checkOnly) {
  const current = await readJson(tagsPath)
  if (!isDeepStrictEqual(current, tags)) {
    console.error('Damage metadata is stale. Run npm run data:damage-profiles to regenerate it.')
    process.exitCode = 1
  } else {
    console.log(`Damage metadata is current (${emitted} verified profiles).`)
  }
} else {
  await writeFile(tagsPath, output, 'utf8')
  console.log(`Generated ${emitted} verified damage profiles in ${tagsPath}.`)
}
