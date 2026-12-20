import { createHash } from 'node:crypto'

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const finite = (value) => typeof value === 'number' && Number.isFinite(value)
const slug = /^[a-z0-9_]+$/

export function stableStringify(value) {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']'
  if (isRecord(value)) {
    return '{' + Object.keys(value).sort().map((key) =>
      JSON.stringify(key) + ':' + stableStringify(value[key]),
    ).join(',') + '}'
  }
  return JSON.stringify(value)
}

export function sha256(value) {
  const input = typeof value === 'string' ? value : stableStringify(value)
  return createHash('sha256').update(input).digest('hex')
}

function sourceHeroId(name, profileIds) {
  const suffix = String(name ?? '').replace(/^npc_dota_hero_/, '')
  // Valve's Zeus token is zuus; the application and migrated profile key is zeus.
  if (suffix === 'zuus' && profileIds.includes('zeus')) return 'zeus'
  const flat = suffix.replace(/_/g, '').toLowerCase()
  return profileIds.find((id) => id.replace(/_/g, '').toLowerCase() === flat) ?? suffix.toLowerCase()
}

function pickStats(source) {
  const fields = {
    base_health: 'baseHealth', base_mana: 'baseMana', base_armor: 'baseArmor',
    base_attack_min: 'baseAttackMin', base_attack_max: 'baseAttackMax',
    base_str: 'baseStr', base_agi: 'baseAgi', base_int: 'baseInt',
    str_gain: 'strGain', agi_gain: 'agiGain', int_gain: 'intGain',
    attack_range: 'attackRange', attack_rate: 'attackRate',
    projectile_speed: 'projectileSpeed', move_speed: 'moveSpeed',
  }
  return Object.fromEntries(Object.entries(fields)
    .filter(([key]) => finite(source[key]))
    .map(([key, target]) => [target, source[key]]))
}

function profileFields(profile) {
  const fields = ['tags', 'roleMust', 'roleAvoid', 'requires', 'combos', 'viaUpgrade', 'with']
  return Object.fromEntries(fields.filter((field) => profile[field] !== undefined)
    .map((field) => [field, profile[field]]))
}

export function normalizeDotaconstants(input) {
  const { abilities: rawAbilities, heroes: rawHeroes, heroAbilities: rawHeroAbilities } = input
  const abilitySeed = input.abilityProfiles
  const heroSeed = input.heroProfiles
  const modelClassNames = input.modelClassNames ?? []
  if (!isRecord(rawAbilities) || !isRecord(rawHeroes) || !isRecord(rawHeroAbilities) ||
      !isRecord(abilitySeed?.abilities) || !isRecord(heroSeed) ||
      !Array.isArray(modelClassNames) || modelClassNames.some((id) => typeof id !== 'string' || !slug.test(id))) {
    throw new Error('Dotaconstants payload, classifier class list, or migrated profile seed is invalid')
  }
  if (new Set(modelClassNames).size !== modelClassNames.length) {
    throw new Error('Classifier class list contains duplicate ability IDs')
  }

  const profileHeroIds = Object.keys(heroSeed)
  const heroByNpcName = new Map()
  const heroes = []
  for (const [valveId, source] of Object.entries(rawHeroes)) {
    if (!isRecord(source)) continue
    const id = sourceHeroId(source.name, profileHeroIds)
    if (!slug.test(id) || !/^\d+$/.test(valveId)) continue
    heroByNpcName.set(source.name, id)
    heroes.push({
      id,
      valveId: Number(valveId),
      internalName: String(source.name).replace(/^npc_dota_hero_/, ''),
      displayName: source.localized_name || id,
      primaryAttr: ['str', 'agi', 'int', 'all'].includes(source.primary_attr) ? source.primary_attr : null,
      attackType: ['Melee', 'Ranged'].includes(source.attack_type) ? source.attack_type : null,
      roles: Array.isArray(source.roles) ? [...source.roles].filter((x) => typeof x === 'string').sort() : [],
      aliases: Array.isArray(source.aliases) ? [...source.aliases].filter((x) => typeof x === 'string').sort() : [],
      stats: pickStats(source),
      sourceFingerprint: sha256(source),
    })
  }
  heroes.sort((a, b) => a.id.localeCompare(b.id))

  const ownersByAbility = new Map()
  for (const [npcName, data] of Object.entries(rawHeroAbilities)) {
    const heroId = heroByNpcName.get(npcName)
    if (!heroId || !Array.isArray(data?.abilities)) continue
    for (const abilityId of data.abilities) {
      if (typeof abilityId !== 'string' || !slug.test(abilityId) || abilityId === 'generic_hidden') continue
      if (!ownersByAbility.has(abilityId)) ownersByAbility.set(abilityId, new Set())
      ownersByAbility.get(abilityId).add(heroId)
    }
  }

  const abilityNames = new Set([...ownersByAbility.keys(), ...Object.keys(abilitySeed.abilities), ...modelClassNames])
  abilityNames.delete('generic_hidden')
  // Use Valve's source hero token as well as the stable application ID. Several
  // model IDs retain underscores that the stable profile ID omits.
  const heroPrefixes = heroes.flatMap((hero) => [
    { id: hero.id, prefix: ownerIdPrefix(hero.internalName) },
    { id: hero.id, prefix: ownerIdPrefix(hero.id) },
  ]).sort((a, b) => b.prefix.length - a.prefix.length)
  const catalogAbilities = [...abilityNames].sort().map((id) => {
    const source = rawAbilities[id]
    const owners = [...(ownersByAbility.get(id) ?? [])]
    // Preserve AD-only Invoker/Kez variants whose exact hero prefix is absent from hero_abilities.
    if (owners.length === 0) {
      const owner = heroPrefixes.find(({ prefix }) => id.startsWith(prefix))
      if (owner) owners.push(owner.id)
    }
    owners.sort()
    const sourceRecord = isRecord(source) ? source : {}
    return {
      id,
      displayName: typeof sourceRecord.dname === 'string' && sourceRecord.dname.trim() ? sourceRecord.dname : id,
      imagePath: typeof sourceRecord.img === 'string' ? sourceRecord.img : null,
      ownerHeroes: owners,
      profileStatus: Object.hasOwn(abilitySeed.abilities, id) ? 'seeded_profile' : 'unreviewed',
      sourceStatus: isRecord(source) ? 'present' : 'missing_from_upstream',
      sourceFingerprint: sha256(sourceRecord),
    }
  })

  const abilityProfiles = Object.entries(abilitySeed.abilities).sort(([a], [b]) => a.localeCompare(b))
    .map(([abilityId, profile]) => ({
      abilityId,
      reviewStatus: 'migrated_seed',
      profile: profileFields(profile),
    }))

  const heroProfiles = heroes.map((hero) => {
    const seed = heroSeed[hero.id]
    const metadata = {
      ...(isRecord(seed) ? seed : {}),
      ...(hero.primaryAttr ? { primaryAttr: hero.primaryAttr } : {}),
      ...(hero.attackType ? { attackType: hero.attackType } : {}),
      ...hero.stats,
    }
    if (!Array.isArray(metadata.tags)) metadata.tags = []
    return {
      heroId: hero.id,
      reviewStatus: isRecord(seed) ? 'migrated_seed' : 'needs_review',
      metadata,
    }
  })

  return {
    catalog: { schemaVersion: 1, heroes, abilities: catalogAbilities },
    abilityProfiles: { schemaVersion: 1, profiles: abilityProfiles },
    heroProfiles: { schemaVersion: 1, profiles: heroProfiles },
    specialInteractions: { schemaVersion: 1, interactions: [] },
  }
}

function ownerIdPrefix(heroId) {
  return heroId + '_'
}

function validateRolePositions(value, label, issues) {
  if (!Array.isArray(value)) {
    issues.push(label + ' must be an array')
    return
  }
  const seen = new Set()
  for (const position of value) {
    if (!Number.isInteger(position) || position < 1 || position > 5 || seen.has(position)) {
      issues.push(label + ' contains an invalid or duplicate position')
    }
    seen.add(position)
  }
}

function validateAbilityReferences(abilityId, field, references, { abilityIds, heroIds, abilityTags }, issues) {
  if (!Array.isArray(references)) {
    issues.push(abilityId + '.' + field + ' must be an array')
    return
  }
  for (const reference of references) {
    if (typeof reference !== 'string' || !reference) {
      issues.push(abilityId + '.' + field + ' contains an invalid reference')
    } else if (reference.startsWith('model:')) {
      if (!heroIds.has(reference.slice('model:'.length))) issues.push(abilityId + '.' + field + ' references unknown model ' + reference)
    } else if (reference.startsWith('tag:')) {
      if (abilityTags && !abilityTags.has(reference.slice('tag:'.length))) {
        issues.push(abilityId + '.' + field + ' references unknown tag ' + reference)
      }
    } else if (!abilityIds.has(reference)) {
      issues.push(abilityId + '.' + field + ' references unknown ability ' + reference)
    }
  }
}

export function auditMlCompatibility(modelClassNames, artifacts) {
  const issues = []
  if (!Array.isArray(modelClassNames)) {
    return {
      valid: false,
      issues: ['ML class_names must be an array'],
      report: { modelClasses: 0, classNamesHash: sha256([]), matchedClasses: 0,
        classesMissingCatalog: [], classesMissingSource: [], classesMissingProfiles: [], profileIdsOutsideModel: [] },
    }
  }

  const catalogAbilities = new Map((artifacts?.catalog?.abilities ?? []).map((ability) => [ability.id, ability]))
  const profileIds = new Set((artifacts?.abilityProfiles?.profiles ?? []).map((profile) => profile.abilityId))
  const seen = new Set()
  const classesMissingCatalog = []
  const classesMissingSource = []
  const classesMissingProfiles = []

  for (const className of modelClassNames) {
    if (typeof className !== 'string' || !slug.test(className)) {
      issues.push('ML class_names contains an invalid ability ID')
      continue
    }
    if (seen.has(className)) issues.push('ML class_names contains duplicate class ' + className)
    seen.add(className)
    const ability = catalogAbilities.get(className)
    if (!ability) {
      classesMissingCatalog.push(className)
      continue
    }
    if (ability.sourceStatus !== 'present') classesMissingSource.push(className)
    if (!profileIds.has(className)) classesMissingProfiles.push(className)
  }

  const profileIdsOutsideModel = [...profileIds].filter((id) => !seen.has(id)).sort()
  if (classesMissingCatalog.length) {
    issues.push('ML classes missing from the normalized catalogue: ' + classesMissingCatalog.join(', '))
  }
  if (classesMissingSource.length) {
    issues.push('ML classes without an upstream Dotaconstants record: ' + classesMissingSource.join(', '))
  }

  const report = {
    modelClasses: modelClassNames.length,
    classNamesHash: sha256(modelClassNames),
    matchedClasses: modelClassNames.length - classesMissingCatalog.length - classesMissingSource.length,
    classesMissingCatalog: classesMissingCatalog.sort(),
    classesMissingSource: classesMissingSource.sort(),
    // These are review debt, not invented empty functional profiles.
    classesMissingProfiles: classesMissingProfiles.sort(),
    profileIdsOutsideModel,
  }
  return { valid: issues.length === 0, issues, report }
}

export function validateGameData(artifacts, {
  modelClassNames = [],
  abilityTags = null,
  heroTags = null,
} = {}) {
  const issues = []
  const catalog = artifacts?.catalog
  const abilityProfiles = artifacts?.abilityProfiles
  const heroProfiles = artifacts?.heroProfiles
  const interactions = artifacts?.specialInteractions
  const allowedAbilityTags = Array.isArray(abilityTags) ? new Set(abilityTags) : null
  const allowedHeroTags = Array.isArray(heroTags) ? new Set(heroTags) : null

  if (!isRecord(catalog) || catalog.schemaVersion !== 1 ||
      !Array.isArray(catalog.heroes) || !Array.isArray(catalog.abilities)) {
    return { valid: false, issues: ['catalog: invalid schema'], mlCompatibility: null }
  }
  if (!isRecord(abilityProfiles) || abilityProfiles.schemaVersion !== 1 || !Array.isArray(abilityProfiles.profiles)) {
    issues.push('abilityProfiles: invalid schema')
  }
  if (!isRecord(heroProfiles) || heroProfiles.schemaVersion !== 1 || !Array.isArray(heroProfiles.profiles)) {
    issues.push('heroProfiles: invalid schema')
  }
  if (!isRecord(interactions) || interactions.schemaVersion !== 1 || !Array.isArray(interactions.interactions)) {
    issues.push('specialInteractions: invalid schema')
  }
  if (issues.length) return { valid: false, issues, mlCompatibility: null }

  const heroIds = new Set()
  const valveIds = new Set()
  for (const [index, hero] of catalog.heroes.entries()) {
    if (!isRecord(hero) || typeof hero.id !== 'string' || !slug.test(hero.id)) {
      issues.push('catalog.heroes[' + index + ']: invalid id')
      continue
    }
    if (heroIds.has(hero.id)) issues.push('catalog.heroes[' + index + ']: duplicate id ' + hero.id)
    heroIds.add(hero.id)
    if (!Number.isInteger(hero.valveId) || hero.valveId <= 0 || valveIds.has(hero.valveId)) {
      issues.push('catalog.heroes[' + index + ']: invalid or duplicate Valve id')
    }
    valveIds.add(hero.valveId)
    if (typeof hero.displayName !== 'string' || !hero.displayName.trim()) issues.push('catalog.heroes[' + index + ']: missing displayName')
    if (!/^[a-f0-9]{64}$/.test(hero.sourceFingerprint ?? '')) issues.push('catalog.heroes[' + index + ']: invalid sourceFingerprint')
    if (!isRecord(hero.stats) || Object.values(hero.stats).some((value) => !finite(value))) {
      issues.push('catalog.heroes[' + index + ']: invalid stats')
    }
  }

  const abilityIds = new Set()
  for (const [index, ability] of catalog.abilities.entries()) {
    if (!isRecord(ability) || typeof ability.id !== 'string' || !slug.test(ability.id)) {
      issues.push('catalog.abilities[' + index + ']: invalid id')
      continue
    }
    if (abilityIds.has(ability.id)) issues.push('catalog.abilities[' + index + ']: duplicate id ' + ability.id)
    abilityIds.add(ability.id)
    if (typeof ability.displayName !== 'string' || !ability.displayName.trim()) issues.push('catalog.abilities[' + index + ']: missing displayName')
    if (!Array.isArray(ability.ownerHeroes) || ability.ownerHeroes.some((heroId) => !heroIds.has(heroId))) {
      issues.push('catalog.abilities[' + index + ']: references unknown hero')
    } else if (new Set(ability.ownerHeroes).size !== ability.ownerHeroes.length) {
      issues.push('catalog.abilities[' + index + ']: duplicate owner hero')
    }
    if (!['seeded_profile', 'unreviewed'].includes(ability.profileStatus)) issues.push('catalog.abilities[' + index + ']: invalid profileStatus')
    if (!['present', 'missing_from_upstream'].includes(ability.sourceStatus)) issues.push('catalog.abilities[' + index + ']: invalid sourceStatus')
    if (!/^[a-f0-9]{64}$/.test(ability.sourceFingerprint ?? '')) issues.push('catalog.abilities[' + index + ']: invalid sourceFingerprint')
  }

  const abilityProfileIds = new Set()
  for (const [index, entry] of abilityProfiles.profiles.entries()) {
    if (!isRecord(entry) || typeof entry.abilityId !== 'string') {
      issues.push('abilityProfiles.profiles[' + index + ']: invalid abilityId')
      continue
    }
    if (abilityProfileIds.has(entry.abilityId)) issues.push('abilityProfiles.profiles[' + index + ']: duplicate profile ' + entry.abilityId)
    abilityProfileIds.add(entry.abilityId)
    if (!abilityIds.has(entry.abilityId)) issues.push('abilityProfiles.profiles[' + index + ']: missing catalog ability ' + entry.abilityId)
    if (!isRecord(entry.profile) || !Array.isArray(entry.profile.tags)) {
      issues.push('abilityProfiles.profiles[' + index + ']: profile tags are required')
      continue
    }
    for (const tag of entry.profile.tags) {
      if (typeof tag !== 'string' || (allowedAbilityTags && !allowedAbilityTags.has(tag))) {
        issues.push('abilityProfiles.profiles[' + index + ']: unknown or invalid ability tag ' + String(tag))
      }
    }
    for (const field of ['requires', 'combos']) {
      if (entry.profile[field] !== undefined) {
        validateAbilityReferences(entry.abilityId, field, entry.profile[field], { abilityIds, heroIds, abilityTags: allowedAbilityTags }, issues)
      }
    }
    if (entry.profile.viaUpgrade !== undefined) {
      if (!isRecord(entry.profile.viaUpgrade)) issues.push('abilityProfiles.profiles[' + index + ']: viaUpgrade must be an object')
      else for (const [tag, kind] of Object.entries(entry.profile.viaUpgrade)) {
        if (allowedAbilityTags && !allowedAbilityTags.has(tag)) issues.push(entry.abilityId + ': viaUpgrade has unknown tag ' + tag)
        if (!['shard', 'scepter'].includes(kind)) issues.push(entry.abilityId + ': viaUpgrade has invalid upgrade kind for ' + tag)
        if (!entry.profile.tags.includes(tag)) issues.push(entry.abilityId + ': viaUpgrade tag is absent from tags: ' + tag)
      }
    }
    if (entry.profile.with !== undefined) {
      if (!isRecord(entry.profile.with)) issues.push('abilityProfiles.profiles[' + index + ']: with must be an object')
      else for (const [tag, names] of Object.entries(entry.profile.with)) {
        if (allowedAbilityTags && !allowedAbilityTags.has(tag)) issues.push(entry.abilityId + ': with has unknown tag ' + tag)
        if (!Array.isArray(names) || names.length === 0 || names.some((name) => typeof name !== 'string' || !abilityIds.has(name))) {
          issues.push(entry.abilityId + ': with.' + tag + ' contains an invalid ability reference')
        }
      }
    }
    for (const field of ['roleMust', 'roleAvoid']) {
      if (entry.profile[field] !== undefined) validateRolePositions(entry.profile[field], entry.abilityId + '.' + field, issues)
    }
    if (!['migrated_seed', 'verified'].includes(entry.reviewStatus)) {
      issues.push('abilityProfiles.profiles[' + index + ']: invalid reviewStatus')
    }
  }
  for (const ability of catalog.abilities) {
    if (ability.profileStatus === 'seeded_profile' && !abilityProfileIds.has(ability.id)) {
      issues.push('abilityProfiles: missing migrated profile for ' + ability.id)
    }
  }

  const heroProfileIds = new Set()
  for (const [index, entry] of heroProfiles.profiles.entries()) {
    if (!isRecord(entry) || typeof entry.heroId !== 'string') {
      issues.push('heroProfiles.profiles[' + index + ']: invalid heroId')
      continue
    }
    if (heroProfileIds.has(entry.heroId)) issues.push('heroProfiles.profiles[' + index + ']: duplicate profile ' + entry.heroId)
    heroProfileIds.add(entry.heroId)
    if (!heroIds.has(entry.heroId)) issues.push('heroProfiles.profiles[' + index + ']: missing catalog hero ' + entry.heroId)
    if (!isRecord(entry.metadata) || !Array.isArray(entry.metadata.tags)) {
      issues.push('heroProfiles.profiles[' + index + ']: metadata.tags are required')
    } else {
      for (const tag of entry.metadata.tags) {
        if (typeof tag !== 'string' || (allowedHeroTags && !allowedHeroTags.has(tag))) {
          issues.push('heroProfiles.profiles[' + index + ']: unknown or invalid hero tag ' + String(tag))
        }
      }
      for (const field of ['roleMust', 'roleAvoid']) {
        if (entry.metadata[field] !== undefined) validateRolePositions(entry.metadata[field], entry.heroId + '.' + field, issues)
      }
    }
    if (!['migrated_seed', 'needs_review', 'verified'].includes(entry.reviewStatus)) {
      issues.push('heroProfiles.profiles[' + index + ']: invalid reviewStatus')
    }
  }
  for (const heroId of heroIds) {
    if (!heroProfileIds.has(heroId)) issues.push('heroProfiles: missing profile for ' + heroId)
  }

  const interactionIds = new Set()
  for (const [index, interaction] of interactions.interactions.entries()) {
    if (!isRecord(interaction) || typeof interaction.id !== 'string' || !slug.test(interaction.id)) {
      issues.push('specialInteractions.interactions[' + index + ']: invalid id')
      continue
    }
    if (interactionIds.has(interaction.id)) issues.push('specialInteractions.interactions[' + index + ']: duplicate id ' + interaction.id)
    interactionIds.add(interaction.id)
  }

  const ml = auditMlCompatibility(modelClassNames, artifacts)
  issues.push(...ml.issues)
  return { valid: issues.length === 0, issues, mlCompatibility: ml.report }
}

export function diffCatalogs(previousCatalog, currentCatalog, aliases = { abilities: {}, heroes: {} }) {
  if (!isRecord(aliases) || !isRecord(aliases.abilities ?? {}) || !isRecord(aliases.heroes ?? {})) {
    throw new Error('Alias manifest must contain abilities and heroes objects')
  }
  const oldA = new Map((previousCatalog?.abilities ?? []).map((item) => [item.id, item]))
  const newA = new Map((currentCatalog?.abilities ?? []).map((item) => [item.id, item]))
  const oldH = new Map((previousCatalog?.heroes ?? []).map((item) => [item.id, item]))
  const newH = new Map((currentCatalog?.heroes ?? []).map((item) => [item.id, item]))
  const addedA = [...newA.keys()].filter((id) => !oldA.has(id)).sort()
  const removedA = [...oldA.keys()].filter((id) => !newA.has(id)).sort()
  const addedH = [...newH.keys()].filter((id) => !oldH.has(id)).sort()
  const removedH = [...oldH.keys()].filter((id) => !newH.has(id)).sort()
  const renamedA = []
  const renamedH = []

  for (const [newId, oldIds] of Object.entries(aliases.abilities ?? {})) {
    if (!Array.isArray(oldIds) || oldIds.some((id) => typeof id !== 'string' || !slug.test(id))) throw new Error('Invalid ability aliases for ' + newId)
    if (newA.has(newId)) for (const oldId of oldIds) {
      if (newId === oldId) throw new Error('Ability alias cannot point to itself: ' + newId)
      if (removedA.includes(oldId)) renamedA.push({ from: oldId, to: newId })
    }
  }
  for (const [newId, oldIds] of Object.entries(aliases.heroes ?? {})) {
    if (!Array.isArray(oldIds) || oldIds.some((id) => typeof id !== 'string' || !slug.test(id))) throw new Error('Invalid hero aliases for ' + newId)
    if (newH.has(newId)) for (const oldId of oldIds) {
      if (newId === oldId) throw new Error('Hero alias cannot point to itself: ' + newId)
      if (removedH.includes(oldId)) renamedH.push({ from: oldId, to: newId })
    }
  }

  const sourceChanges = []
  for (const [id, current] of newA) {
    const previous = oldA.get(id)
    if (previous && previous.sourceFingerprint !== current.sourceFingerprint) {
      sourceChanges.push({ id, previous: previous.sourceFingerprint, current: current.sourceFingerprint })
    }
  }
  const numericFields = ['baseHealth', 'baseMana', 'baseArmor', 'baseAttackMin', 'baseAttackMax',
    'baseStr', 'baseAgi', 'baseInt', 'strGain', 'agiGain', 'intGain', 'attackRange',
    'attackRate', 'projectileSpeed', 'moveSpeed']
  const numericChanges = []
  const semanticChanges = []
  for (const [id, current] of newH) {
    const previous = oldH.get(id)
    if (!previous) continue
    for (const field of numericFields) {
      if (previous.stats?.[field] !== current.stats?.[field]) {
        numericChanges.push({ heroId: id, field, previous: previous.stats?.[field] ?? null, current: current.stats?.[field] ?? null })
      }
    }
    for (const field of ['displayName', 'primaryAttr', 'attackType']) {
      if (previous[field] !== current[field]) semanticChanges.push({ heroId: id, field, previous: previous[field] ?? null, current: current[field] ?? null })
    }
    if (stableStringify(previous.roles ?? []) !== stableStringify(current.roles ?? [])) {
      semanticChanges.push({ heroId: id, field: 'roles', previous: previous.roles ?? [], current: current.roles ?? [] })
    }
  }

  return {
    schemaVersion: 1,
    summary: {
      abilitiesAdded: addedA.length - renamedA.length,
      abilitiesRemoved: removedA.length - renamedA.length,
      abilitiesRenamed: renamedA.length,
      abilitySourceChanges: sourceChanges.length,
      heroesAdded: addedH.length - renamedH.length,
      heroesRemoved: removedH.length - renamedH.length,
      heroesRenamed: renamedH.length,
      heroNumericChanges: numericChanges.length,
      heroSemanticChanges: semanticChanges.length,
    },
    abilities: {
      added: addedA.filter((id) => !Object.hasOwn(aliases.abilities ?? {}, id)),
      removed: removedA.filter((id) => !renamedA.some((rename) => rename.from === id)),
      renamed: renamedA,
      sourceChanges,
    },
    heroes: {
      added: addedH.filter((id) => !Object.hasOwn(aliases.heroes ?? {}, id)),
      removed: removedH.filter((id) => !renamedH.some((rename) => rename.from === id)),
      renamed: renamedH,
      numericChanges,
      semanticChanges,
    },
    baseline: previousCatalog == null,
  }
}

export function createManifest({ lock, sourceHashes, artifacts, changes, modelClassNames = [], generatedAt = new Date().toISOString() }) {
  const profileAbilityCount = artifacts.abilityProfiles.profiles.length
  const profileHeroCount = artifacts.heroProfiles.profiles.length
  return {
    schemaVersion: 1,
    gamePatch: lock.gamePatch,
    generatedAt,
    source: {
      dotaconstants: { repository: lock.sources.dotaconstants.repository, revision: lock.sources.dotaconstants.ref, files: sourceHashes },
      patchNotes: lock.patchNotes,
      migratedProfiles: {
        abilitySeed: 'resources/data/source/ability_tags.seed.json',
        heroSeed: 'resources/data/source/hero_meta.seed.json',
        semantics: 'migrated curation; not reverified for current patch',
      },
      windrun: { role: 'statistics only; not catalogue or mechanics authority', api: 'https://api.windrun.io/api/v2/', included: false },
    },
    counts: {
      abilities: artifacts.catalog.abilities.length,
      heroes: artifacts.catalog.heroes.length,
      abilityProfiles: profileAbilityCount,
      matchedAbilityProfiles: artifacts.abilityProfiles.profiles.filter((profile) =>
        artifacts.catalog.abilities.some((ability) => ability.id === profile.abilityId),
      ).length,
      heroProfiles: profileHeroCount,
      migratedHeroProfiles: artifacts.heroProfiles.profiles.filter((profile) => profile.reviewStatus === 'migrated_seed').length,
      heroesNeedingReview: artifacts.heroProfiles.profiles.filter((profile) => profile.reviewStatus === 'needs_review').length,
      specialInteractions: artifacts.specialInteractions.interactions.length,
    },
    compatibility: {
      runtimeActivated: false,
      note: 'Shadow snapshot only. Current runtime still loads ability_tags.json and hero_meta.json.',
      ml: auditMlCompatibility(modelClassNames, artifacts).report,
    },
    artifacts: Object.fromEntries(Object.entries(artifacts).map(([key, value]) => [key, sha256(value)]).concat([['patchChanges', sha256(changes)]])),
    previousSnapshot: changes.baseline ? null : changes.previousSnapshot ?? undefined,
    notes: [
      'Catalogue membership does not prove Ability Draft eligibility.',
      'Missing profile or interaction data means unknown, not absent or incompatible.',
      'Every ONNX class is checked against the exact normalized catalogue ID; unprofiled model classes remain explicitly pending review.',
      'Special interactions require independent evidence and regression fixtures.',
    ],
  }
}