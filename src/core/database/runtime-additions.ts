// @DEV-GUIDE: Strict source-manifest contract for runtime-only SQLite roster additions.
// Keep community-reported Ability Draft eligibility distinct from Valve catalogue identity.
// Only the four explicitly listed Bex Q/W/E/R abilities are accepted; no innate, child,
// Scepter-linked or helper abilities are synthesized as normal draft slots.
export type RuntimeAbilityDraftSlot = 'Q' | 'W' | 'E' | 'R'

export interface RuntimeHeroAddition {
  name: string
  displayName: string
}

export interface RuntimeAbilityAddition {
  name: string
  displayName: string
  heroName: string
  slot: RuntimeAbilityDraftSlot
  abilityOrder: 0 | 1 | 2 | 3
  isUltimate: boolean
}

export interface RuntimeDatabaseAdditions {
  schemaVersion: 1
  heroes: RuntimeHeroAddition[]
  abilities: RuntimeAbilityAddition[]
  evidence: {
    officialCatalogueUrl: string
    abilityDraftReportUrl: string
    abilityDraftReportedAt: string
    abilityDraftStatus: 'community_reported'
  }
}

const SLOT_ORDER: Readonly<Record<RuntimeAbilityDraftSlot, 0 | 1 | 2 | 3>> = {
  Q: 1,
  W: 2,
  E: 3,
  R: 0,
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(label + ' must be an object')
  }
  return value as Record<string, unknown>
}

function onlyKeys(value: Record<string, unknown>, keys: readonly string[], label: string): void {
  const allowed = new Set(keys)
  const unexpected = Object.keys(value).filter((key) => !allowed.has(key))
  if (unexpected.length > 0) {
    throw new Error(label + ' contains unsupported field(s): ' + unexpected.join(', '))
  }
}

function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(label + ' must be a non-empty string')
  }
  return value
}

/** Parse the source-controlled runtime-only hero/ability DB additions manifest. */
export function parseRuntimeDatabaseAdditions(value: unknown): RuntimeDatabaseAdditions {
  const root = record(value, 'runtime database additions')
  onlyKeys(
    root,
    ['schemaVersion', 'heroes', 'abilities', 'evidence'],
    'runtime database additions',
  )
  if (root.schemaVersion !== 1) {
    throw new Error('runtime database additions.schemaVersion must equal 1')
  }
  if (!Array.isArray(root.heroes) || root.heroes.length === 0) {
    throw new Error('runtime database additions.heroes must be a non-empty array')
  }
  if (!Array.isArray(root.abilities) || root.abilities.length === 0) {
    throw new Error('runtime database additions.abilities must be a non-empty array')
  }

  const heroes = root.heroes.map((entry, index): RuntimeHeroAddition => {
    const item = record(entry, 'heroes[' + index + ']')
    onlyKeys(item, ['name', 'displayName'], 'heroes[' + index + ']')
    return {
      name: nonEmptyString(item.name, 'heroes[' + index + '].name'),
      displayName: nonEmptyString(item.displayName, 'heroes[' + index + '].displayName'),
    }
  })
  const heroNames = heroes.map((hero) => hero.name)
  if (new Set(heroNames).size !== heroNames.length) {
    throw new Error('runtime database additions contains duplicate hero names')
  }

  const abilities = root.abilities.map((entry, index): RuntimeAbilityAddition => {
    const item = record(entry, 'abilities[' + index + ']')
    onlyKeys(
      item,
      ['name', 'displayName', 'heroName', 'slot', 'abilityOrder', 'isUltimate'],
      'abilities[' + index + ']',
    )
    const name = nonEmptyString(item.name, 'abilities[' + index + '].name')
    const displayName = nonEmptyString(item.displayName, 'abilities[' + index + '].displayName')
    const heroName = nonEmptyString(item.heroName, 'abilities[' + index + '].heroName')
    if (!heroNames.includes(heroName)) {
      throw new Error('ability ' + name + ' references an unknown runtime hero: ' + heroName)
    }
    if (item.slot !== 'Q' && item.slot !== 'W' && item.slot !== 'E' && item.slot !== 'R') {
      throw new Error('ability ' + name + ' has an unsupported Ability Draft slot')
    }
    const slot = item.slot
    if (
      typeof item.abilityOrder !== 'number' ||
      !Number.isInteger(item.abilityOrder) ||
      item.abilityOrder !== SLOT_ORDER[slot]
    ) {
      throw new Error('ability ' + name + ' has an Ability Draft slot/order mismatch')
    }
    if (typeof item.isUltimate !== 'boolean' || item.isUltimate !== (slot === 'R')) {
      throw new Error('ability ' + name + ' has an Ability Draft ultimate flag mismatch')
    }
    return {
      name,
      displayName,
      heroName,
      slot,
      abilityOrder: SLOT_ORDER[slot],
      isUltimate: item.isUltimate,
    }
  })
  const abilityNames = abilities.map((ability) => ability.name)
  if (new Set(abilityNames).size !== abilityNames.length) {
    throw new Error('runtime database additions contains duplicate ability names')
  }

  const evidence = record(root.evidence, 'runtime database additions.evidence')
  onlyKeys(
    evidence,
    [
      'officialCatalogueUrl',
      'abilityDraftReportUrl',
      'abilityDraftReportedAt',
      'abilityDraftStatus',
    ],
    'runtime database additions.evidence',
  )
  const officialCatalogueUrl = nonEmptyString(
    evidence.officialCatalogueUrl,
    'evidence.officialCatalogueUrl',
  )
  const abilityDraftReportUrl = nonEmptyString(
    evidence.abilityDraftReportUrl,
    'evidence.abilityDraftReportUrl',
  )
  const abilityDraftReportedAt = nonEmptyString(
    evidence.abilityDraftReportedAt,
    'evidence.abilityDraftReportedAt',
  )
  if (officialCatalogueUrl !== 'https://www.dota2.com/bex') {
    throw new Error('evidence.officialCatalogueUrl must reference Valve’s Bex catalogue')
  }
  if (
    !abilityDraftReportUrl.startsWith(
      'https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/',
    )
  ) {
    throw new Error('evidence.abilityDraftReportUrl must reference the dated Ability Draft report')
  }
  if (evidence.abilityDraftStatus !== 'community_reported') {
    throw new Error('evidence.abilityDraftStatus must remain community_reported')
  }

  const bexSlots = abilities.filter((ability) => ability.heroName === 'bex')
  const expectedBexSlots: Readonly<Record<RuntimeAbilityDraftSlot, string>> = {
    Q: 'bex_cosmic_horrors',
    W: 'bex_eldritch_grasp',
    E: 'bex_shriek',
    R: 'bex_howling_mass',
  }
  if (
    bexSlots.length !== 4 ||
    (Object.entries(expectedBexSlots) as [RuntimeAbilityDraftSlot, string][]).some(
      ([slot, name]) =>
        !bexSlots.some((ability) => ability.slot === slot && ability.name === name),
    )
  ) {
    throw new Error(
      'Bex runtime additions must contain exactly the four reported Q/W/E/R abilities',
    )
  }

  return {
    schemaVersion: 1,
    heroes,
    abilities,
    evidence: {
      officialCatalogueUrl,
      abilityDraftReportUrl,
      abilityDraftReportedAt,
      abilityDraftStatus: 'community_reported',
    },
  }
}
