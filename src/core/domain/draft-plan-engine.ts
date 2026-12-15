import type { AbilityStatusType } from './ability-effect-model'
import type {
  AbilityMechanicEffect,
  AbilityMechanicUnitType,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'
import type { InnateAbilityCandidate, InnateRule } from './innate-engine'

export type DraftPlanKind = 'controlledUnits' | 'attackCarry' | 'statusFollowup'
export type DraftPlanConfidence = 'verified' | 'possible' | 'inferred'

export interface DraftPlanMatch {
  matchId: string
  abilityName: string
  plan: DraftPlanKind
  sourceNames: string[]
  effects: AbilityMechanicEffect[]
  confidence: DraftPlanConfidence
  statusTypes?: AbilityStatusType[]
  statusRelationship?: 'requires' | 'benefits'
}

interface PlanSource {
  id: string
  name: string
  affectedUnitTypes: readonly AbilityMechanicUnitType[]
  effects: readonly AbilityMechanicEffect[]
}

const CONTROLLED_UNIT_TYPES: readonly AbilityMechanicUnitType[] = [
  'controlled_summon',
  'controlled_creep',
  'familiar',
  'hero_illusion',
  'strong_illusion',
  'hero_clone',
]

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function canUseMechanic(
  mechanic: InnateAbilityMechanic,
  drafted: ReadonlySet<string>,
  selectedModelName: string | null,
): boolean {
  if (mechanic.availableInAbilityDraft === false) return false
  if (mechanic.requiredHeroModel && mechanic.requiredHeroModel !== selectedModelName) return false
  if (mechanic.requiredAbilities?.some((name) => !drafted.has(name))) return false
  // Upgrade-only components are not assumed active because inventory is not scanned.
  if (mechanic.upgrade !== undefined) return false
  return true
}

function createdUnitTypes(mechanic: InnateAbilityMechanic): AbilityMechanicUnitType[] {
  if (mechanic.kind === 'summon') return mechanic.unitType ? [mechanic.unitType] : []
  if (mechanic.kind === 'illusion') {
    return [mechanic.strong ? 'strong_illusion' : 'hero_illusion']
  }
  if (mechanic.kind === 'clone') return ['hero_clone']
  return []
}

function abilitySources(
  candidates: readonly InnateAbilityCandidate[],
  drafted: ReadonlySet<string>,
  selectedModelName: string | null,
): PlanSource[] {
  const sources: PlanSource[] = []
  for (const abilityName of drafted) {
    const ability = candidates.find((candidate) => candidate.abilityName === abilityName)
    if (!ability) continue
    for (const mechanic of ability.mechanics ?? []) {
      if (!canUseMechanic(mechanic, drafted, selectedModelName)) continue
      if (mechanic.kind !== 'buff' && mechanic.kind !== 'aura') continue
      if (!mechanic.affectedUnitTypes?.length || !mechanic.effects?.length) continue
      sources.push({
        id: `ability:${abilityName}:${mechanic.trigger}`,
        name: ability.displayName,
        affectedUnitTypes: mechanic.affectedUnitTypes,
        effects: mechanic.effects,
      })
    }
  }
  return sources
}

function modelInnateSources(
  modelName: string | null,
  modelDisplayName: string | undefined,
  rules: readonly InnateRule[],
): PlanSource[] {
  if (!modelName) return []
  const sources: PlanSource[] = []
  for (const rule of rules) {
    if (rule.heroName !== modelName || rule.scope === 'ability_granted') continue
    const effects: AbilityMechanicEffect[] =
      rule.effect === 'summon_attack_speed' || rule.effect === 'attack_speed'
        ? ['attack_speed']
        : rule.effect === 'mobility'
          ? ['movement_speed']
          : rule.effect === 'survivability'
            ? ['survivability']
            : []
    if (effects.length === 0) continue

    for (const selector of rule.mechanicSelectors ?? []) {
      const baseRecipientTypes: readonly AbilityMechanicUnitType[] =
        selector.unitTypes ??
        (selector.kind === 'illusion' ? ['hero_illusion', 'strong_illusion'] : [])
      const recipientTypes: readonly AbilityMechanicUnitType[] =
        rule.effect === 'summon_attack_speed' && selector.kind === 'summon'
          ? unique([...baseRecipientTypes, 'hero'])
          : baseRecipientTypes
      if (recipientTypes.length === 0) continue
      sources.push({
        id: `model:${modelName}:${rule.id}:${selector.kind}`,
        name: `${rule.innateName} (${modelDisplayName ?? modelName})`,
        affectedUnitTypes: recipientTypes,
        effects,
      })
    }
  }
  return sources
}

/**
 * Compose draft plans from reusable ability facts. The engine does not store
 * named ability pairs: a buff that targets a unit class can match any eligible
 * ability that creates that class. Broad tags are surfaced as lower-confidence
 * leads only, never as verified mechanics.
 */
export function discoverDraftPlanMatches(args: {
  candidates: readonly InnateAbilityCandidate[]
  draftedAbilityNames: readonly string[]
  modelHeroName?: string | null
  modelDisplayName?: string
  modelRules: readonly InnateRule[]
}): DraftPlanMatch[] {
  const drafted = new Set(args.draftedAbilityNames)
  if (drafted.size === 0 && !args.modelHeroName) return []

  const sources = [
    ...abilitySources(args.candidates, drafted, args.modelHeroName ?? null),
    ...modelInnateSources(args.modelHeroName ?? null, args.modelDisplayName, args.modelRules),
  ]
  const output: DraftPlanMatch[] = []

  // Status facts form a graph edge between a picked ability that applies a
  // named debuff and a pool ability whose mechanic requires/benefits from it.
  // This is status-type agnostic: stun, root, sleep, slow, silence, etc. all
  // use the same matcher when their exact facts are documented.
  const statusSources = [...drafted].flatMap((abilityName) => {
    const ability = args.candidates.find((candidate) => candidate.abilityName === abilityName)
    if (!ability) return []
    return (ability.mechanics ?? []).flatMap((mechanic) => {
      if (
        !canUseMechanic(mechanic, drafted, args.modelHeroName ?? null) ||
        mechanic.targetTeam !== 'enemy'
      ) {
        return []
      }
      return (mechanic.statusEffects ?? [])
        .filter((status) => status.disposition === 'debuff')
        .map((status) => ({
          abilityName,
          displayName: ability.displayName,
          statusId: status.id,
          statusType: status.type,
        }))
    })
  })

  for (const candidate of args.candidates) {
    if (drafted.has(candidate.abilityName)) continue
    const grouped = new Map<
      string,
      {
        relationship: 'requires' | 'benefits'
        statusId: string
        statusTypes: AbilityStatusType[]
        sourceNames: string[]
      }
    >()
    for (const mechanic of candidate.mechanics ?? []) {
      if (
        !canUseMechanic(mechanic, drafted, args.modelHeroName ?? null) ||
        mechanic.targetTeam !== 'enemy'
      ) {
        continue
      }
      for (const interaction of mechanic.targetStatusInteractions ?? []) {
        const matchingSources = statusSources.filter(
          (source) => source.statusId === interaction.statusId,
        )
        if (matchingSources.length === 0) continue
        const key = `${interaction.relationship}:${interaction.statusId}`
        const value = grouped.get(key) ?? {
          relationship: interaction.relationship,
          statusId: interaction.statusId,
          statusTypes: [],
          sourceNames: [],
        }
        value.statusTypes.push(...matchingSources.map((source) => source.statusType))
        value.sourceNames.push(...matchingSources.map((source) => source.displayName))
        grouped.set(key, value)
      }
    }
    for (const [key, value] of grouped) {
      output.push({
        matchId: `${candidate.abilityName}:statusFollowup:${key}`,
        abilityName: candidate.abilityName,
        plan: 'statusFollowup',
        sourceNames: unique(value.sourceNames),
        effects: [],
        statusTypes: unique(value.statusTypes),
        statusRelationship: value.relationship,
        confidence: 'verified',
      })
    }
  }

  for (const candidate of args.candidates) {
    if (drafted.has(candidate.abilityName)) continue

    const unitMechanics = (candidate.mechanics ?? []).filter(
      (mechanic) =>
        canUseMechanic(mechanic, drafted, args.modelHeroName ?? null) &&
        (mechanic.kind === 'summon' || mechanic.kind === 'illusion' || mechanic.kind === 'clone'),
    )
    const unitTypes = unique(unitMechanics.flatMap(createdUnitTypes))
    const exactSources = sources.filter((source) =>
      unitTypes.some((unitType) => source.affectedUnitTypes.includes(unitType)),
    )
    const possibleSources =
      unitTypes.length === 0 && candidate.tags?.has('summon') === true
        ? sources.filter((source) =>
            source.affectedUnitTypes.some((unitType) => CONTROLLED_UNIT_TYPES.includes(unitType)),
          )
        : []

    if (exactSources.length > 0 || possibleSources.length > 0) {
      const matchedSources = exactSources.length > 0 ? exactSources : possibleSources
      output.push({
        matchId: [
          candidate.abilityName,
          'controlledUnits',
          matchedSources
            .map((source) => source.id)
            .sort()
            .join('|'),
        ].join(':'),
        abilityName: candidate.abilityName,
        plan: 'controlledUnits',
        sourceNames: unique(matchedSources.map((source) => source.name)),
        effects: unique(matchedSources.flatMap((source) => source.effects)),
        confidence: exactSources.length > 0 ? 'verified' : 'possible',
      })
    }

    const rightClickSources = sources.filter(
      (source) =>
        source.affectedUnitTypes.includes('hero') &&
        source.effects.some((effect) =>
          ['critical_strike', 'attack_speed', 'attack_damage', 'lifesteal'].includes(effect),
        ),
    )
    // A broad steroid tag can describe mixed spell + attack effects (e.g. Bloodrage).
    // Only the spell_steroid tag by itself is insufficient for a right-click hint.
    const hasAttackSteroid = candidate.tags?.has('steroid') === true
    const hasAttackModifier =
      candidate.mechanics?.some(
        (mechanic) =>
          mechanic.kind === 'attack_modifier' &&
          canUseMechanic(mechanic, drafted, args.modelHeroName ?? null),
      ) === true

    if (rightClickSources.length > 0 && (hasAttackSteroid || hasAttackModifier)) {
      const sourceNames = unique(rightClickSources.map((source) => source.name))
      output.push({
        matchId: `${candidate.abilityName}:attackCarry:${sourceNames.join('|')}`,
        abilityName: candidate.abilityName,
        plan: 'attackCarry',
        sourceNames,
        effects: unique(rightClickSources.flatMap((source) => source.effects)),
        confidence: 'inferred',
      })
    }
  }

  return output
}
