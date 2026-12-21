#!/usr/bin/env node
// @DEV-GUIDE: Generates ability_tags.json from the migrated ability seed and
// hero_meta.json from the migrated hero seed plus explicitly separate
// runtime-only hero additions and reviewable deltas. Runtime additions must not
// change the historical seed provenance used by the shadow game-data profiles.
import { readFile, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateAbilityTagData, readClosedVocabularies } from './lib/ability-tag-data-generator.mjs'

const args = process.argv.slice(2)
if (args.some((arg) => arg !== '--check') || args.filter((arg) => arg === '--check').length > 1) {
  throw new Error('Only the optional --check flag is supported.')
}
const checkOnly = args.includes('--check')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = resolve(root, 'resources/data/source')
const abilitySeedPath = resolve(sourceDir, 'ability_tags.seed.json')
const heroSeedPath = resolve(sourceDir, 'hero_meta.seed.json')
const heroMetaRuntimeAdditionsPath = resolve(sourceDir, 'hero_meta.runtime_additions.json')
const abilityOverridesPath = resolve(sourceDir, 'tag_overrides.json')
const heroOverridesPath = resolve(sourceDir, 'hero_tag_overrides.json')
const vocabSourcePath = resolve(root, 'src/core/domain/ability-tags.ts')
const abilityOutputPath = resolve(root, 'resources/data/ability_tags.json')
const heroOutputPath = resolve(root, 'resources/data/hero_meta.json')

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}
const [abilitySeed, heroMetaSeed, heroMetaRuntimeAdditions, abilityOverrides, heroTagOverrides, vocabSource] = await Promise.all([
  readJson(abilitySeedPath),
  readJson(heroSeedPath),
  readJson(heroMetaRuntimeAdditionsPath),
  readJson(abilityOverridesPath),
  readJson(heroOverridesPath),
  readFile(vocabSourcePath, 'utf8'),
])
const vocabularies = readClosedVocabularies(vocabSource)
const generated = generateAbilityTagData({
  abilitySeed,
  heroMetaSeed,
  heroMetaRuntimeAdditions,
  abilityOverrides,
  heroTagOverrides,
  vocabularies,
})
function withoutDamageProfiles(dataset) {
  const copy = JSON.parse(JSON.stringify(dataset))
  for (const entry of Object.values(copy.abilities)) {
    if (entry && typeof entry === 'object') delete entry.damage
  }
  return copy
}
async function writeOrCheck(path, value, label, ignoreDamage = false) {
  if (checkOnly) {
    let current
    try {
      current = await readJson(path)
    } catch {
      throw new Error('Missing generated file: ' + path)
    }
    const comparable = ignoreDamage ? withoutDamageProfiles(current) : current
    if (!isDeepStrictEqual(comparable, value)) {
      throw new Error('Generated data is stale: ' + label + '. Run npm run data:ability-tags.')
    }
    return
  }
  await writeFile(path, JSON.stringify(value, null, 1) + '\n', 'utf8')
}
await writeOrCheck(abilityOutputPath, generated.abilityTags, 'ability_tags.json', true)
await writeOrCheck(heroOutputPath, generated.heroMeta, 'hero_meta.json')
const abilityCount = Object.keys(generated.abilityTags.abilities).length
const heroCount = Object.keys(generated.heroMeta).length
process.stdout.write(
  'Ability tag data ' + (checkOnly ? 'verified' : 'generated') +
  ': ' + abilityCount + ' abilities, ' + heroCount + ' heroes; ' +
  Object.keys(abilityOverrides.entries).length + ' ability overrides, ' +
  Object.keys(heroTagOverrides.entries).length + ' hero overrides.\n',
)
