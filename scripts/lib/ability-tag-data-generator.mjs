// @DEV-GUIDE: Deterministic, baseline-preserving replacement for the missing
// sibling build_ability_tags.py. Migrated seeds retain historical curation;
// explicit deltas and separately sourced runtime-only hero additions are
// validated before they affect generated runtime data. Keep new runtime models
// out of migrated seeds so shadow-profile provenance remains unreviewed.
// Raw dotaconstants, Liquipedia source lists, and the original LLM pass are not
// reconstructed here and must not be implied by this transitional generator.

const ABILITY_OVERRIDE_FIELDS = new Set([
  'tags', 'roleMust', 'roleAvoid', 'requires', 'combos', 'viaUpgrade', 'with',
])
const HERO_OVERRIDE_FIELDS = new Set(['tags', 'roleMust', 'roleAvoid'])
const ABILITY_ENTRY_FIELDS = new Set([
  'tags', 'roleMust', 'roleAvoid', 'requires', 'combos', 'viaUpgrade', 'with', 'damage',
])
const HERO_META_FIELDS = new Set([
  'attackType', 'primaryAttr', 'baseStr', 'baseAgi', 'baseInt',
  'strGain', 'agiGain', 'intGain', 'attackRange', 'attackRate',
  'projectileSpeed', 'moveSpeed', 'baseArmor', 'baseHealth', 'baseMana',
  'baseAttackMin', 'baseAttackMax', 'tags', 'roleMust', 'roleAvoid',
])
const UPGRADE_KINDS = new Set(['shard', 'scepter'])
const ATTACK_TYPES = new Set(['Melee', 'Ranged'])
const PRIMARY_ATTRIBUTES = new Set(['str', 'agi', 'int', 'all'])

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function fail(message) {
  throw new Error(message)
}
function assertRecord(value, label) {
  if (!isRecord(value)) fail(label + ' must be an object')
}
function assertOnlyKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(label + ' contains unsupported field: ' + key)
  }
}
function assertUniqueStrings(value, label, allowedValues) {
  if (!Array.isArray(value)) fail(label + ' must be an array')
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string' || item.length === 0) fail(label + ' must contain non-empty strings')
    if (seen.has(item)) fail(label + ' contains duplicate value: ' + item)
    if (allowedValues && !allowedValues.has(item)) fail(label + ' contains unknown value: ' + item)
    seen.add(item)
  }
}
function assertPositions(value, label) {
  if (!Array.isArray(value)) fail(label + ' must be an array or null')
  const seen = new Set()
  for (const position of value) {
    if (!Number.isInteger(position) || position < 1 || position > 5) {
      fail(label + ' contains invalid position: ' + String(position))
    }
    if (seen.has(position)) fail(label + ' contains duplicate position: ' + position)
    seen.add(position)
  }
}
function assertSameSet(actual, expected, label) {
  assertUniqueStrings(actual, label)
  const actualSet = new Set(actual)
  const expectedSet = new Set(expected)
  if (actualSet.size !== expectedSet.size || [...expectedSet].some((value) => !actualSet.has(value))) {
    fail(label + ' does not match src/core/domain/ability-tags.ts')
  }
}
function parseQuotedArray(source, declaration, expression) {
  const match = source.match(expression)
  if (!match) fail('Cannot locate ' + declaration + ' in src/core/domain/ability-tags.ts')
  return [...match[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1])
}

export function readClosedVocabularies(source) {
  const abilityTags = parseQuotedArray(
    source,
    'TAG_VOCABULARY',
    /export const TAG_VOCABULARY\s*=\s*\[([\s\S]*?)\]\s*as const/,
  )
  const heroTags = parseQuotedArray(
    source,
    'HERO_TAG_VOCABULARY',
    /export const HERO_TAG_VOCABULARY\s*=\s*\[([\s\S]*?)\]\s*as const/,
  )
  const mechanicalMatch = source.match(
    /export const MECHANICAL_TAGS[\s\S]*?new Set<AbilityTag>\(\[([\s\S]*?)\]\)/,
  )
  if (!mechanicalMatch) fail('Cannot locate MECHANICAL_TAGS in src/core/domain/ability-tags.ts')
  const mechanicalTags = [...mechanicalMatch[1].matchAll(/'([a-z0-9_]+)'/g)].map((item) => item[1])
  assertUniqueStrings(abilityTags, 'TAG_VOCABULARY')
  assertUniqueStrings(heroTags, 'HERO_TAG_VOCABULARY')
  assertUniqueStrings(mechanicalTags, 'MECHANICAL_TAGS')
  const abilitySet = new Set(abilityTags)
  for (const tag of mechanicalTags) {
    if (!abilitySet.has(tag)) fail('MECHANICAL_TAGS contains a tag outside TAG_VOCABULARY: ' + tag)
  }
  return {
    abilityTags,
    mechanicalTags,
    communityAbilityTags: abilityTags.filter((tag) => !mechanicalTags.includes(tag)),
    heroTags,
  }
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value))
}
function validateOverrideManifest(manifest, label) {
  assertRecord(manifest, label)
  assertOnlyKeys(manifest, new Set(['schemaVersion', 'entries']), label)
  if (manifest.schemaVersion !== 1) fail(label + '.schemaVersion must equal 1')
  assertRecord(manifest.entries, label + '.entries')
}
function applyTagDelta(current, delta, label, allowedTags) {
  assertRecord(delta, label)
  assertOnlyKeys(delta, new Set(['add', 'remove']), label)
  const add = delta.add ?? []
  const remove = delta.remove ?? []
  assertUniqueStrings(add, label + '.add', allowedTags)
  assertUniqueStrings(remove, label + '.remove', allowedTags)
  const removeSet = new Set(remove)
  for (const tag of add) {
    if (removeSet.has(tag)) fail(label + ' cannot add and remove the same tag: ' + tag)
  }
  const next = (current ?? []).filter((tag) => !removeSet.has(tag))
  for (const tag of add) {
    if (!next.includes(tag)) next.push(tag)
  }
  return next
}
function applyOptionalArray(target, field, value, label) {
  if (value === null) {
    delete target[field]
    return
  }
  assertUniqueStrings(value, label)
  if (value.length === 0) delete target[field]
  else target[field] = [...value]
}
function applyPositions(target, field, value, label) {
  if (value === null) {
    delete target[field]
    return
  }
  assertPositions(value, label)
  if (value.length === 0) delete target[field]
  else target[field] = [...value]
}
function applyViaUpgrade(target, value, label, allowedTags) {
  if (value === null) {
    delete target.viaUpgrade
    return
  }
  assertRecord(value, label)
  for (const [tag, kind] of Object.entries(value)) {
    if (!allowedTags.has(tag)) fail(label + ' contains unknown tag: ' + tag)
    if (!UPGRADE_KINDS.has(kind)) fail(label + ' has invalid upgrade kind for ' + tag)
  }
  if (Object.keys(value).length === 0) delete target.viaUpgrade
  else target.viaUpgrade = { ...value }
}
function applyWith(target, value, label, allowedTags, abilityNames) {
  if (value === null) {
    delete target.with
    return
  }
  assertRecord(value, label)
  const next = {}
  for (const [tag, names] of Object.entries(value)) {
    if (!allowedTags.has(tag)) fail(label + ' contains unknown tag: ' + tag)
    assertUniqueStrings(names, label + '.' + tag, abilityNames)
    if (names.length === 0) fail(label + '.' + tag + ' must not be empty')
    next[tag] = [...names]
  }
  if (Object.keys(next).length === 0) delete target.with
  else target.with = next
}
function validateAbilityReferences(abilities, heroNames, allowedTags) {
  const abilityNames = new Set(Object.keys(abilities))
  const validateReference = (reference, label) => {
    if (reference.startsWith('model:')) {
      const hero = reference.slice('model:'.length)
      if (!heroNames.has(hero)) fail(label + ' references unknown model: ' + hero)
      return
    }
    if (reference.startsWith('tag:')) {
      const tag = reference.slice('tag:'.length)
      if (!allowedTags.has(tag)) fail(label + ' references unknown tag: ' + tag)
      return
    }
    if (!abilityNames.has(reference)) fail(label + ' references unknown ability: ' + reference)
  }
  for (const [name, entry] of Object.entries(abilities)) {
    for (const field of ['requires', 'combos']) {
      for (const reference of entry[field] ?? []) validateReference(reference, name + '.' + field)
    }
    for (const [tag, names] of Object.entries(entry.with ?? {})) {
      if (!allowedTags.has(tag)) fail(name + '.with contains unknown tag: ' + tag)
      for (const ability of names) {
        if (!abilityNames.has(ability)) fail(name + '.with.' + tag + ' references unknown ability: ' + ability)
      }
    }
    for (const tag of Object.keys(entry.viaUpgrade ?? {})) {
      if (!allowedTags.has(tag)) fail(name + '.viaUpgrade contains unknown tag: ' + tag)
      if (!entry.tags.includes(tag)) fail(name + '.viaUpgrade tag is not present in tags: ' + tag)
    }
  }
}
function validateAbilitySeed(dataset, vocabularies) {
  assertRecord(dataset, 'ability_tags seed')
  if (dataset.version !== 1) fail('ability_tags seed.version must equal 1')
  assertRecord(dataset.abilities, 'ability_tags seed.abilities')
  assertSameSet(dataset.vocab, vocabularies.communityAbilityTags, 'ability_tags seed.vocab')
  assertSameSet(dataset.mechanicalVocab, vocabularies.mechanicalTags, 'ability_tags seed.mechanicalVocab')
  assertSameSet(dataset.heroVocab, vocabularies.heroTags, 'ability_tags seed.heroVocab')
  if (typeof dataset.attribution !== 'string' || dataset.attribution.length === 0) {
    fail('ability_tags seed.attribution must be a non-empty string')
  }
  const allowedTags = new Set(vocabularies.abilityTags)
  for (const [name, entry] of Object.entries(dataset.abilities)) {
    if (!/^[a-z0-9_]+$/.test(name)) fail('Invalid ability identifier: ' + name)
    assertRecord(entry, 'ability_tags seed.abilities.' + name)
    assertOnlyKeys(entry, ABILITY_ENTRY_FIELDS, 'ability_tags seed.abilities.' + name)
    assertUniqueStrings(entry.tags, name + '.tags', allowedTags)
    for (const field of ['roleMust', 'roleAvoid']) {
      if (entry[field] !== undefined) assertPositions(entry[field], name + '.' + field)
    }
    for (const field of ['requires', 'combos']) {
      if (entry[field] !== undefined) assertUniqueStrings(entry[field], name + '.' + field)
    }
    if (entry.viaUpgrade !== undefined) {
      assertRecord(entry.viaUpgrade, name + '.viaUpgrade')
      for (const [tag, kind] of Object.entries(entry.viaUpgrade)) {
        if (!allowedTags.has(tag) || !UPGRADE_KINDS.has(kind)) fail(name + '.viaUpgrade is invalid')
        if (!entry.tags.includes(tag)) fail(name + '.viaUpgrade tag is not present in tags: ' + tag)
      }
    }
    if (entry.with !== undefined) {
      assertRecord(entry.with, name + '.with')
      for (const [tag, names] of Object.entries(entry.with)) {
        if (!allowedTags.has(tag)) fail(name + '.with contains unknown tag: ' + tag)
        assertUniqueStrings(names, name + '.with.' + tag)
        if (names.length === 0) fail(name + '.with.' + tag + ' must not be empty')
      }
    }
  }
}
function validateHeroSeed(heroMeta, vocabularies) {
  assertRecord(heroMeta, 'hero_meta seed')
  const allowedTags = new Set(vocabularies.heroTags)
  for (const [name, entry] of Object.entries(heroMeta)) {
    if (!/^[a-z0-9_]+$/.test(name)) fail('Invalid hero identifier: ' + name)
    assertRecord(entry, 'hero_meta seed.' + name)
    assertOnlyKeys(entry, HERO_META_FIELDS, 'hero_meta seed.' + name)
    if (entry.attackType !== undefined && !ATTACK_TYPES.has(entry.attackType)) {
      fail(name + '.attackType must be Melee or Ranged')
    }
    if (entry.primaryAttr !== undefined && !PRIMARY_ATTRIBUTES.has(entry.primaryAttr)) {
      fail(name + '.primaryAttr is invalid')
    }
    for (const field of HERO_META_FIELDS) {
      if (
        field !== 'attackType' && field !== 'primaryAttr' && field !== 'tags' &&
        field !== 'roleMust' && field !== 'roleAvoid' && entry[field] !== undefined &&
        (typeof entry[field] !== 'number' || !Number.isFinite(entry[field]))
      ) {
        fail(name + '.' + field + ' must be a finite number')
      }
    }
    if (entry.tags !== undefined) assertUniqueStrings(entry.tags, name + '.tags', allowedTags)
    for (const field of ['roleMust', 'roleAvoid']) {
      if (entry[field] !== undefined) assertPositions(entry[field], name + '.' + field)
    }
  }
}
function applyHeroRuntimeAdditions(heroMeta, additions) {
  assertRecord(additions, 'hero_meta.runtime_additions.json')
  assertOnlyKeys(additions, new Set(['schemaVersion', 'entries']), 'hero_meta.runtime_additions.json')
  if (additions.schemaVersion !== 1) fail('hero_meta.runtime_additions.json.schemaVersion must equal 1')
  assertRecord(additions.entries, 'hero_meta.runtime_additions.json.entries')
  for (const [name, entry] of Object.entries(additions.entries)) {
    if (!/^[a-z0-9_]+$/.test(name)) fail('Invalid runtime hero identifier: ' + name)
    if (Object.hasOwn(heroMeta, name)) fail('Runtime hero addition already exists in migrated seed: ' + name)
    assertRecord(entry, 'hero_meta.runtime_additions.json.entries.' + name)
    heroMeta[name] = cloneJson(entry)
  }
}
function applyAbilityOverrides(dataset, manifest, vocabularies, heroNames) {
  validateOverrideManifest(manifest, 'tag_overrides.json')
  const allowedTags = new Set(vocabularies.abilityTags)
  const abilityNames = new Set(Object.keys(dataset.abilities))
  for (const [name, patch] of Object.entries(manifest.entries)) {
    if (!abilityNames.has(name)) fail('tag_overrides.json references unknown ability: ' + name)
    assertRecord(patch, 'tag_overrides.json.entries.' + name)
    assertOnlyKeys(patch, ABILITY_OVERRIDE_FIELDS, 'tag_overrides.json.entries.' + name)
    if (Object.keys(patch).length === 0) fail('Empty override for ability: ' + name)
    const target = dataset.abilities[name]
    if (patch.tags !== undefined) {
      target.tags = applyTagDelta(target.tags, patch.tags, 'tag_overrides.json.entries.' + name + '.tags', allowedTags)
    }
    if (patch.roleMust !== undefined) applyPositions(target, 'roleMust', patch.roleMust, name + '.roleMust')
    if (patch.roleAvoid !== undefined) applyPositions(target, 'roleAvoid', patch.roleAvoid, name + '.roleAvoid')
    if (patch.requires !== undefined) applyOptionalArray(target, 'requires', patch.requires, name + '.requires')
    if (patch.combos !== undefined) applyOptionalArray(target, 'combos', patch.combos, name + '.combos')
    if (patch.viaUpgrade !== undefined) applyViaUpgrade(target, patch.viaUpgrade, name + '.viaUpgrade', allowedTags)
    if (patch.with !== undefined) applyWith(target, patch.with, name + '.with', allowedTags, abilityNames)
  }
  validateAbilityReferences(dataset.abilities, heroNames, allowedTags)
}
function applyHeroOverrides(heroMeta, manifest, vocabularies) {
  validateOverrideManifest(manifest, 'hero_tag_overrides.json')
  const heroNames = new Set(Object.keys(heroMeta))
  const allowedTags = new Set(vocabularies.heroTags)
  for (const [name, patch] of Object.entries(manifest.entries)) {
    if (!heroNames.has(name)) fail('hero_tag_overrides.json references unknown hero: ' + name)
    assertRecord(patch, 'hero_tag_overrides.json.entries.' + name)
    assertOnlyKeys(patch, HERO_OVERRIDE_FIELDS, 'hero_tag_overrides.json.entries.' + name)
    if (Object.keys(patch).length === 0) fail('Empty override for hero: ' + name)
    const target = heroMeta[name]
    if (patch.tags !== undefined) {
      target.tags = applyTagDelta(target.tags, patch.tags, 'hero_tag_overrides.json.entries.' + name + '.tags', allowedTags)
    }
    if (patch.roleMust !== undefined) applyPositions(target, 'roleMust', patch.roleMust, name + '.roleMust')
    if (patch.roleAvoid !== undefined) applyPositions(target, 'roleAvoid', patch.roleAvoid, name + '.roleAvoid')
  }
}
export function generateAbilityTagData({
  abilitySeed,
  heroMetaSeed,
  heroMetaRuntimeAdditions = { schemaVersion: 1, entries: {} },
  abilityOverrides,
  heroTagOverrides,
  vocabularies,
}) {
  assertRecord(vocabularies, 'vocabularies')
  const abilityData = cloneJson(abilitySeed)
  const heroMeta = cloneJson(heroMetaSeed)
  applyHeroRuntimeAdditions(heroMeta, heroMetaRuntimeAdditions)
  validateAbilitySeed(abilityData, vocabularies)
  validateHeroSeed(heroMeta, vocabularies)
  applyHeroOverrides(heroMeta, heroTagOverrides, vocabularies)
  applyAbilityOverrides(abilityData, abilityOverrides, vocabularies, new Set(Object.keys(heroMeta)))
  return { abilityTags: abilityData, heroMeta }
}
