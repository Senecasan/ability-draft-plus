import { getAbilityStatusFamilies } from './ability-effect-model'
import type { AbilityStatusFamily, AbilityStatusType } from './ability-effect-model'
import type {
  AbilityMechanicEffect,
  AbilityMechanicUnitType,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'
import type { InnateAbilityCandidate, InnateRule } from './innate-engine'

export const DRAFT_PLAN_KINDS = [
  'controlledUnits',
  'attackCarry',
  'statusFollowup',
  'statusCounter',
] as const

export type DraftPlanKind = (typeof DRAFT_PLAN_KINDS)[number]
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
  statusFamily?: AbilityStatusFamily
  statusMatchKind?: 'exact' | 'type' | 'family'
  statusCounterKind?: 'cleanse' | 'purge'
  statusDispelStrength?: 'basic' | 'strong'
  conditionNotes?: string[]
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

function effectiveTargetTeam(
  statusTargetTeam: 'ally' | 'enemy' | 'ally_or_enemy' | undefined,
  mechanicTargetTeam: 'ally' | 'enemy' | 'ally_or_enemy' | undefined,
): 'ally' | 'enemy' | 'ally_or_enemy' | undefined {
  return statusTargetTeam ?? mechanicTargetTeam
}

function statusSelectorKey(
  interaction: NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number],
): { key: string; kind: 'exact' | 'type' | 'family' } {
  if (interaction.statusId !== undefined) return { key: interaction.statusId, kind: 'exact' }
  if (interaction.statusType !== undefined) return { key: interaction.statusType, kind: 'type' }
  if (interaction.statusFamily !== undefined)
    return { key: interaction.statusFamily, kind: 'family' }
  throw new Error('A target-status interaction must define exactly one selector.')
}

function statusInteractionMatches(
  interaction: NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number],
  mechanicTargetTeam: 'ally' | 'enemy' | 'ally_or_enemy' | undefined,
  source: {
    statusId: string
    statusType: AbilityStatusType
    disposition: 'buff' | 'debuff' | 'neutral'
    targetTeam: 'ally' | 'enemy' | 'ally_or_enemy'
  },
): boolean {
  const expectedTargetTeam = interaction.targetTeam ?? mechanicTargetTeam
  if (
    expectedTargetTeam !== undefined &&
    expectedTargetTeam !== 'ally_or_enemy' &&
    source.targetTeam !== 'ally_or_enemy' &&
    expectedTargetTeam !== source.targetTeam
  ) {
    return false
  }
  if (interaction.disposition && interaction.disposition !== source.disposition) return false
  if (interaction.statusId !== undefined) return interaction.statusId === source.statusId
  if (interaction.statusType !== undefined) return interaction.statusType === source.statusType
  return (
    interaction.statusFamily !== undefined &&
    getAbilityStatusFamilies(source.statusType).includes(interaction.statusFamily)
  )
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
  /** Opponent-held abilities are read only as sources for counter recommendations. */
  enemyAbilityNames?: readonly string[]
  modelHeroName?: string | null
  modelDisplayName?: string
  modelRules: readonly InnateRule[]
}): DraftPlanMatch[] {
  const drafted = new Set(args.draftedAbilityNames)
  const enemyDrafted = new Set(args.enemyAbilityNames ?? [])
  if (drafted.size === 0 && !args.modelHeroName && enemyDrafted.size === 0) return []

  const sources = [
    ...abilitySources(args.candidates, drafted, args.modelHeroName ?? null),
    ...modelInnateSources(args.modelHeroName ?? null, args.modelDisplayName, args.modelRules),
  ]
  const output: DraftPlanMatch[] = []

  // Own status facts can connect to follow-up abilities. Buffs and debuffs are
  // both retained; target side and polarity are explicit, not inferred from tags.
  const statusSources = [...drafted].flatMap((abilityName) => {
    const ability = args.candidates.find((candidate) => candidate.abilityName === abilityName)
    if (!ability) return []
    return (ability.mechanics ?? []).flatMap((mechanic) => {
      if (!canUseMechanic(mechanic, drafted, args.modelHeroName ?? null)) return []
      return (mechanic.statusEffects ?? [])
        .map((status) => ({
          status,
          targetTeam: effectiveTargetTeam(status.targetTeam, mechanic.targetTeam),
        }))
        .filter(
          ({ status, targetTeam }) => status.disposition !== 'neutral' && targetTeam !== undefined,
        )
        .map(({ status, targetTeam }) => ({
          displayName: ability.displayName,
          statusId: status.id,
          statusType: status.type,
          disposition: status.disposition,
          targetTeam: targetTeam as 'ally' | 'enemy' | 'ally_or_enemy',
          conditionNotes: (status.conditions ?? []).map((condition) => condition.descriptionKey),
        }))
    })
  })

  for (const candidate of args.candidates) {
    if (drafted.has(candidate.abilityName) || enemyDrafted.has(candidate.abilityName)) continue
    const grouped = new Map<
      string,
      {
        relationship: 'requires' | 'benefits'
        statusTypes: AbilityStatusType[]
        statusFamily?: AbilityStatusFamily
        statusMatchKind: 'exact' | 'type' | 'family'
        sourceNames: string[]
        conditionNotes: string[]
      }
    >()
    for (const mechanic of candidate.mechanics ?? []) {
      if (!canUseMechanic(mechanic, drafted, args.modelHeroName ?? null)) continue
      for (const interaction of mechanic.targetStatusInteractions ?? []) {
        const selector = statusSelectorKey(interaction)
        const matchingSources = statusSources.filter((source) =>
          statusInteractionMatches(interaction, mechanic.targetTeam, source),
        )
        if (matchingSources.length === 0) continue
        const key = `${interaction.relationship}:${selector.kind}:${selector.key}`
        const value = grouped.get(key) ?? {
          relationship: interaction.relationship,
          statusTypes: [],
          ...(selector.kind === 'family' ? { statusFamily: interaction.statusFamily } : {}),
          statusMatchKind: selector.kind,
          sourceNames: [],
          conditionNotes: [],
        }
        value.statusTypes.push(...matchingSources.map((source) => source.statusType))
        value.sourceNames.push(...matchingSources.map((source) => source.displayName))
        value.conditionNotes.push(...matchingSources.flatMap((source) => source.conditionNotes))
        grouped.set(key, value)
      }
    }
    for (const [key, value] of grouped) {
      const conditionNotes = unique(value.conditionNotes)
      output.push({
        matchId: `${candidate.abilityName}:statusFollowup:${key}`,
        abilityName: candidate.abilityName,
        plan: 'statusFollowup',
        sourceNames: unique(value.sourceNames),
        effects: [],
        statusTypes: unique(value.statusTypes),
        statusRelationship: value.relationship,
        ...(value.statusFamily ? { statusFamily: value.statusFamily } : {}),
        statusMatchKind: value.statusMatchKind,
        confidence:
          conditionNotes.length > 0
            ? 'possible'
            : value.statusMatchKind === 'family'
              ? 'inferred'
              : 'verified',
        ...(conditionNotes.length > 0 ? { conditionNotes } : {}),
      })
    }
  }

  // Counterplay uses only explicit dispel facts. Unknown/death-only/
  // undispellable statuses never produce an automatic recommendation.
  const enemyStatusSources = [...enemyDrafted].flatMap((abilityName) => {
    const ability = args.candidates.find((candidate) => candidate.abilityName === abilityName)
    if (!ability) return []
    return (ability.mechanics ?? []).flatMap((mechanic) => {
      // The opponent's model is not reliably known here. Model-gated enemy facts
      // remain unknown, and companion dependencies are checked against enemy picks.
      if (!canUseMechanic(mechanic, enemyDrafted, null)) return []
      return (mechanic.statusEffects ?? [])
        .map((status) => ({
          status,
          targetTeam: effectiveTargetTeam(status.targetTeam, mechanic.targetTeam),
        }))
        .filter(
          ({ status, targetTeam }) =>
            ((targetTeam === 'enemy' && status.disposition === 'debuff') ||
              (targetTeam === 'ally' && status.disposition === 'buff')) &&
            (status.dispel === 'basic' || status.dispel === 'strong'),
        )
        .map(({ status, targetTeam }) => ({
          displayName: ability.displayName,
          statusId: status.id,
          statusType: status.type,
          dispel: status.dispel as 'basic' | 'strong',
          counterKind: targetTeam === 'enemy' ? ('cleanse' as const) : ('purge' as const),
          conditionNotes: (status.conditions ?? []).map((condition) => condition.descriptionKey),
        }))
    })
  })

  const counters = new Map<
    string,
    {
      abilityName: string
      sourceName: string
      statusType: AbilityStatusType
      counterKind: 'cleanse' | 'purge'
      dispelStrength: 'basic' | 'strong'
      conditionNotes: string[]
    }
  >()
  for (const candidate of args.candidates) {
    if (drafted.has(candidate.abilityName) || enemyDrafted.has(candidate.abilityName)) continue
    for (const mechanic of candidate.mechanics ?? []) {
      if (
        mechanic.kind !== 'dispel' ||
        !mechanic.dispelStrength ||
        !canUseMechanic(mechanic, drafted, args.modelHeroName ?? null)
      ) {
        continue
      }
      for (const source of enemyStatusSources) {
        const canTargetTeam =
          source.counterKind === 'cleanse'
            ? mechanic.targetTeam === 'ally' || mechanic.targetTeam === 'ally_or_enemy'
            : mechanic.targetTeam === 'enemy' || mechanic.targetTeam === 'ally_or_enemy'
        const removesStatus =
          mechanic.dispelStrength === 'strong' ||
          (mechanic.dispelStrength === 'basic' && source.dispel === 'basic')
        if (!canTargetTeam || !removesStatus) continue
        const key = [
          candidate.abilityName,
          source.statusId,
          source.statusType,
          source.counterKind,
          mechanic.dispelStrength,
        ].join(':')
        const previous = counters.get(key)
        counters.set(key, {
          abilityName: candidate.abilityName,
          sourceName: source.displayName,
          statusType: source.statusType,
          counterKind: source.counterKind,
          dispelStrength: mechanic.dispelStrength,
          conditionNotes: unique([...(previous?.conditionNotes ?? []), ...source.conditionNotes]),
        })
      }
    }
  }
  for (const [key, value] of counters) {
    output.push({
      matchId: `${key}:statusCounter`,
      abilityName: value.abilityName,
      plan: 'statusCounter',
      sourceNames: [value.sourceName],
      effects: [],
      statusTypes: [value.statusType],
      statusCounterKind: value.counterKind,
      statusDispelStrength: value.dispelStrength,
      confidence: value.conditionNotes.length > 0 ? 'possible' : 'verified',
      ...(value.conditionNotes.length > 0 ? { conditionNotes: value.conditionNotes } : {}),
    })
  }

  for (const candidate of args.candidates) {
    if (drafted.has(candidate.abilityName) || enemyDrafted.has(candidate.abilityName)) {
      continue
    }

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
