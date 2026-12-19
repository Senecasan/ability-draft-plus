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
  if (!isRecord(rawAbilities) || !isRecord(rawHeroes) || !isRecord(rawHeroAbilities) ||
      !isRecord(abilitySeed?.abilities) || !isRecord(heroSeed)) {
    throw new Error('Dotaconstants payload or migrated profile seed is invalid')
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

  const abilityNames = new Set([...ownersByAbility.keys(), ...Object.keys(abilitySeed.abilities)])
  abilityNames.delete('generic_hidden')
  const heroPrefixes = heroes.map((hero) => hero.id).sort((a, b) => b.length - a.length)
  const catalogAbilities = [...abilityNames].sort().map((id) => {
    const source = rawAbilities[id]
    const owners = [...(ownersByAbility.get(id) ?? [])]
    // Preserve AD-only Invoker/Kez variants whose exact hero prefix is absent from hero_abilities.
    if (owners.length === 0) {
      const owner = heroPrefixes.find((heroId) => id.startsWith(ownerIdPrefix(heroId)))
      if (owner) owners.push(owner)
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

  const abilityTagVocabulary = [...new Set([
    ...(Array.isArray(abilitySeed.vocab) ? abilitySeed.vocab : []),
    ...(Array.isArray(abilitySeed.mechanicalVocab) ? abilitySeed.mechanicalVocab : []),
  ])].sort()
  const heroTagVocabulary = [...new Set(Array.isArray(abilitySeed.heroVocab) ? abilitySeed.heroVocab : [])].sort()
  const abilitySeedAttribution = typeof abilitySeed.attribution === 'string' ? abilitySeed.attribution : null
  const abilitySeedById = abilitySeed.abilities
  const abilityProfiles = catalogAbilities.map((ability) => {
    const seed = abilitySeedById[ability.id]
    const isMigrated = isRecord(seed)
    return {
      abilityId: ability.id,
      catalog: {
        displayName: ability.displayName,
        imagePath: ability.imagePath,
        ownerHeroes: [...ability.ownerHeroes],
        sourceFingerprint: ability.sourceFingerprint,
        sourceStatus: ability.sourceStatus,
      },
      abilityDraftAvailability: 'unknown',
      review: {
        status: isMigrated ? 'migrated_unverified' : 'unreviewed',
        source: isMigrated ? 'migrated_seed' : 'catalog_default',
        sourceFile: isMigrated ? 'resources/data/source/ability_tags.seed.json' : null,
        attribution: isMigrated ? abilitySeedAttribution : null,
        reviewedPatch: null,
        confidence: 'unverified',
      },
      profile: isMigrated ? profileFields(seed) : { tags: [] },
    }
  })

  const heroProfiles = heroes.map((hero) => {
    const seed = heroSeed[hero.id]
    const isMigrated = isRecord(seed)
    const model = {
      ...(isMigrated ? seed : {}),
      ...(hero.primaryAttr ? { primaryAttr: hero.primaryAttr } : {}),
      ...(hero.attackType ? { attackType: hero.attackType } : {}),
      ...hero.stats,
    }
    if (!Array.isArray(model.tags)) model.tags = []
    return {
      heroId: hero.id,
      catalog: {
        valveId: hero.valveId,
        internalName: hero.internalName,
        displayName: hero.displayName,
        primaryAttr: hero.primaryAttr,
        attackType: hero.attackType,
        roles: [...hero.roles],
        aliases: [...hero.aliases],
        sourceFingerprint: hero.sourceFingerprint,
      },
      review: {
        status: isMigrated ? 'migrated_unverified' : 'unreviewed',
        source: isMigrated ? 'migrated_seed' : 'catalog_default',
        sourceFile: isMigrated ? 'resources/data/source/hero_meta.seed.json' : null,
        reviewedPatch: null,
        confidence: 'unverified',
      },
      model,
    }
  })

  return {
    catalog: { schemaVersion: 1, heroes, abilities: catalogAbilities },
    abilityProfiles: {
      schemaVersion: 2,
      vocabulary: abilityTagVocabulary,
      profiles: abilityProfiles,
    },
    heroProfiles: {
      schemaVersion: 2,
      vocabulary: heroTagVocabulary,
      profiles: heroProfiles,
    },
    specialInteractions: { schemaVersion: 1, interactions: [] },
  }
}

function ownerIdPrefix(heroId) {
  return heroId + '_'
}

export function validateGameData(artifacts) {
  const issues = []
  const catalog = artifacts?.catalog
  const abilityProfiles = artifacts?.abilityProfiles
  const heroProfiles = artifacts?.heroProfiles
  const interactions = artifacts?.specialInteractions

  if (!isRecord(catalog) || catalog.schemaVersion !== 1 ||
      !Array.isArray(catalog.heroes) || !Array.isArray(catalog.abilities)) {
    return { valid: false, issues: ['catalog: invalid schema'] }
  }
  if (!isRecord(abilityProfiles) || abilityProfiles.schemaVersion !== 2 ||
      !Array.isArray(abilityProfiles.vocabulary) || !Array.isArray(abilityProfiles.profiles)) {
    issues.push('abilityProfiles: invalid schema')
  }
  if (!isRecord(heroProfiles) || heroProfiles.schemaVersion !== 2 ||
      !Array.isArray(heroProfiles.vocabulary) || !Array.isArray(heroProfiles.profiles)) {
    issues.push('heroProfiles: invalid schema')
  }
  if (!isRecord(interactions) || interactions.schemaVersion !== 1 || !Array.isArray(interactions.interactions)) {
    issues.push('specialInteractions: invalid schema')
  }
  if (issues.length) return { valid: false, issues }

  const validateVocabulary = (vocabulary, label) => {
    if (vocabulary.some((tag) => typeof tag !== 'string' || tag.length === 0) ||
        new Set(vocabulary).size !== vocabulary.length) {
      issues.push(label + ': vocabulary must contain unique non-empty strings')
      return new Set()
    }
    return new Set(vocabulary)
  }
  const abilityVocabulary = validateVocabulary(abilityProfiles.vocabulary, 'abilityProfiles')
  const heroVocabulary = validateVocabulary(heroProfiles.vocabulary, 'heroProfiles')
  const heroIds = new Set()
  const valveIds = new Set()
  const heroById = new Map()
  for (const [index, hero] of catalog.heroes.entries()) {
    if (!isRecord(hero) || typeof hero.id !== 'string' || !slug.test(hero.id)) {
      issues.push('catalog.heroes[' + index + ']: invalid id')
      continue
    }
    if (heroIds.has(hero.id)) issues.push('catalog.heroes[' + index + ']: duplicate id ' + hero.id)
    heroIds.add(hero.id)
    heroById.set(hero.id, hero)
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
  const catalogAbilityById = new Map()
  for (const [index, ability] of catalog.abilities.entries()) {
    if (!isRecord(ability) || typeof ability.id !== 'string' || !slug.test(ability.id)) {
      issues.push('catalog.abilities[' + index + ']: invalid id')
      continue
    }
    if (abilityIds.has(ability.id)) issues.push('catalog.abilities[' + index + ']: duplicate id ' + ability.id)
    abilityIds.add(ability.id)
    catalogAbilityById.set(ability.id, ability)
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

  const validateReview = (review, label) => {
    if (!isRecord(review) ||
        !['migrated_unverified', 'unreviewed', 'reviewed'].includes(review.status) ||
        !['migrated_seed', 'catalog_default', 'manual_review'].includes(review.source) ||
        !['unverified', 'low', 'medium', 'high'].includes(review.confidence) ||
        (review.reviewedPatch !== null && (typeof review.reviewedPatch !== 'string' || !/^[0-9]+[.][0-9]+[a-z]?$/.test(review.reviewedPatch)))) {
      issues.push(label + ': invalid review provenance')
      return
    }
    if (review.status === 'reviewed' && (!review.reviewedPatch || review.confidence === 'unverified')) {
      issues.push(label + ': reviewed profiles require a patch and a confidence level')
    }
  }

  const abilityProfileIds = new Set()
  for (const [index, profile] of abilityProfiles.profiles.entries()) {
    const label = 'abilityProfiles.profiles[' + index + ']'
    if (!isRecord(profile) || typeof profile.abilityId !== 'string' || !slug.test(profile.abilityId)) {
      issues.push(label + ': invalid abilityId')
      continue
    }
    if (abilityProfileIds.has(profile.abilityId)) issues.push(label + ': duplicate profile ' + profile.abilityId)
    abilityProfileIds.add(profile.abilityId)
    const sourceAbility = catalogAbilityById.get(profile.abilityId)
    if (!sourceAbility) {
      issues.push(label + ': missing catalog ability ' + profile.abilityId)
      continue
    }
    if (!isRecord(profile.catalog) ||
        profile.catalog.displayName !== sourceAbility.displayName ||
        profile.catalog.imagePath !== sourceAbility.imagePath ||
        profile.catalog.sourceFingerprint !== sourceAbility.sourceFingerprint ||
        profile.catalog.sourceStatus !== sourceAbility.sourceStatus ||
        !Array.isArray(profile.catalog.ownerHeroes) ||
        stableStringify(profile.catalog.ownerHeroes) !== stableStringify(sourceAbility.ownerHeroes)) {
      issues.push(label + ': catalog identity does not match ' + profile.abilityId)
    }
    if (profile.abilityDraftAvailability !== 'unknown' &&
        profile.abilityDraftAvailability !== 'available' &&
        profile.abilityDraftAvailability !== 'unavailable') {
      issues.push(label + ': invalid Ability Draft availability')
    }
    validateReview(profile.review, label + '.review')
    if (!isRecord(profile.profile) || !Array.isArray(profile.profile.tags)) {
      issues.push(label + ': functional profile tags are required')
      continue
    }
    const tags = profile.profile.tags
    if (tags.some((tag) => typeof tag !== 'string' || !abilityVocabulary.has(tag))) {
      issues.push(label + ': contains a tag outside the closed vocabulary')
    }
    if (new Set(tags).size !== tags.length) issues.push(label + ': duplicate functional tag')
    for (const field of ['roleMust', 'roleAvoid']) {
      const positions = profile.profile[field]
      if (positions !== undefined &&
          (!Array.isArray(positions) || positions.some((position) =>
            !Number.isInteger(position) || position < 1 || position > 5) ||
            new Set(positions).size !== positions.length)) {
        issues.push(label + '.' + field + ': invalid position list')
      }
    }
    const validateReference = (reference, field) => {
      if (typeof reference !== 'string' || !reference) {
        issues.push(label + '.' + field + ': invalid reference')
      } else if (reference.startsWith('model:')) {
        if (!heroIds.has(reference.slice(6))) issues.push(label + '.' + field + ': unknown hero reference ' + reference)
      } else if (reference.startsWith('tag:')) {
        if (!abilityVocabulary.has(reference.slice(4))) issues.push(label + '.' + field + ': unknown tag reference ' + reference)
      } else if (!abilityIds.has(reference)) {
        issues.push(label + '.' + field + ': unknown ability reference ' + reference)
      }
    }
    for (const field of ['requires', 'combos']) {
      if (profile.profile[field] !== undefined) {
        if (!Array.isArray(profile.profile[field])) issues.push(label + '.' + field + ': must be an array')
        else for (const reference of profile.profile[field]) validateReference(reference, field)
      }
    }
    if (profile.profile.viaUpgrade !== undefined) {
      if (!isRecord(profile.profile.viaUpgrade)) issues.push(label + '.viaUpgrade: must be an object')
      else for (const [tag, kind] of Object.entries(profile.profile.viaUpgrade)) {
        if (!abilityVocabulary.has(tag) || !['shard', 'scepter'].includes(kind) || !tags.includes(tag)) {
          issues.push(label + '.viaUpgrade: invalid tag or upgrade for ' + tag)
        }
      }
    }
    if (profile.profile.with !== undefined) {
      if (!isRecord(profile.profile.with)) issues.push(label + '.with: must be an object')
      else for (const [tag, references] of Object.entries(profile.profile.with)) {
        if (!abilityVocabulary.has(tag) || !Array.isArray(references) || references.length === 0) {
          issues.push(label + '.with: invalid conditional tag ' + tag)
        } else for (const reference of references) {
          if (!abilityIds.has(reference)) issues.push(label + '.with.' + tag + ': unknown ability reference ' + reference)
        }
      }
    }
  }
  for (const abilityId of abilityIds) {
    if (!abilityProfileIds.has(abilityId)) issues.push('abilityProfiles: missing profile for ' + abilityId)
  }

  const heroProfileIds = new Set()
  for (const [index, profile] of heroProfiles.profiles.entries()) {
    const label = 'heroProfiles.profiles[' + index + ']'
    if (!isRecord(profile) || typeof profile.heroId !== 'string' || !slug.test(profile.heroId)) {
      issues.push(label + ': invalid heroId')
      continue
    }
    if (heroProfileIds.has(profile.heroId)) issues.push(label + ': duplicate profile ' + profile.heroId)
    heroProfileIds.add(profile.heroId)
    const sourceHero = heroById.get(profile.heroId)
    if (!sourceHero) {
      issues.push(label + ': missing catalog hero ' + profile.heroId)
      continue
    }
    if (!isRecord(profile.catalog) ||
        profile.catalog.valveId !== sourceHero.valveId ||
        profile.catalog.internalName !== sourceHero.internalName ||
        profile.catalog.displayName !== sourceHero.displayName ||
        profile.catalog.primaryAttr !== sourceHero.primaryAttr ||
        profile.catalog.attackType !== sourceHero.attackType ||
        stableStringify(profile.catalog.roles) !== stableStringify(sourceHero.roles) ||
        stableStringify(profile.catalog.aliases) !== stableStringify(sourceHero.aliases) ||
        profile.catalog.sourceFingerprint !== sourceHero.sourceFingerprint) {
      issues.push(label + ': catalog identity does not match ' + profile.heroId)
    }
    validateReview(profile.review, label + '.review')
    if (!isRecord(profile.model) || !Array.isArray(profile.model.tags)) {
      issues.push(label + ': model profile tags are required')
      continue
    }
    if (profile.model.tags.some((tag) => typeof tag !== 'string' || !heroVocabulary.has(tag))) {
      issues.push(label + ': contains a tag outside the hero vocabulary')
    }
    if (new Set(profile.model.tags).size !== profile.model.tags.length) issues.push(label + ': duplicate model tag')
    for (const field of ['roleMust', 'roleAvoid']) {
      const positions = profile.model[field]
      if (positions !== undefined &&
          (!Array.isArray(positions) || positions.some((position) =>
            !Number.isInteger(position) || position < 1 || position > 5) ||
            new Set(positions).size !== positions.length)) {
        issues.push(label + '.model.' + field + ': invalid position list')
      }
    }
    if (profile.model.primaryAttr !== undefined && !['str', 'agi', 'int', 'all'].includes(profile.model.primaryAttr)) {
      issues.push(label + ': invalid primary attribute')
    }
    if (profile.model.attackType !== undefined && !['Melee', 'Ranged'].includes(profile.model.attackType)) {
      issues.push(label + ': invalid attack type')
    }
    for (const [field, value] of Object.entries(profile.model)) {
      if (!['tags', 'roleMust', 'roleAvoid', 'primaryAttr', 'attackType'].includes(field) &&
          typeof value === 'number' && !finite(value)) {
        issues.push(label + ': non-finite numeric model field ' + field)
      }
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
  return { valid: issues.length === 0, issues }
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

export function createManifest({ lock, sourceHashes, artifacts, changes, generatedAt = new Date().toISOString() }) {
  const profileAbilityCount = artifacts.abilityProfiles.profiles.length
  const profileHeroCount = artifacts.heroProfiles.profiles.length
  const migratedAbilityCount = artifacts.abilityProfiles.profiles.filter((profile) => profile.review.status === 'migrated_unverified').length
  const abilitiesNeedingReview = artifacts.abilityProfiles.profiles.filter((profile) => profile.review.status === 'unreviewed').length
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
      migratedAbilityProfiles: migratedAbilityCount,
      abilitiesNeedingReview,
      abilitiesWithKnownDraftAvailability: artifacts.abilityProfiles.profiles.filter((profile) =>
        profile.abilityDraftAvailability !== 'unknown',
      ).length,
      heroProfiles: profileHeroCount,
      migratedHeroProfiles: artifacts.heroProfiles.profiles.filter((profile) => profile.review.status === 'migrated_unverified').length,
      heroesNeedingReview: artifacts.heroProfiles.profiles.filter((profile) => profile.review.status === 'unreviewed').length,
      specialInteractions: artifacts.specialInteractions.interactions.length,
    },
    compatibility: {
      runtimeActivated: false,
      note: 'Shadow snapshot only. Current runtime still loads ability_tags.json and hero_meta.json.',
    },
    artifacts: Object.fromEntries(Object.entries(artifacts).map(([key, value]) => [key, sha256(value)]).concat([['patchChanges', sha256(changes)]])),
    previousSnapshot: changes.baseline ? null : changes.previousSnapshot ?? undefined,
    notes: [
      'Catalogue membership does not prove Ability Draft eligibility.',
      'Missing profile or interaction data means unknown, not absent or incompatible.',
      'Special interactions require independent evidence and regression fixtures.',
    ],
  }
}