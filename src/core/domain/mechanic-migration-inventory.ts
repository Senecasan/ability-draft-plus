import { ABILITY_INTERACTION_RULES } from './ability-interaction-rules'
import type { AbilityInteractionRule } from './ability-interaction-engine'
import type { DraftPlanKind } from './draft-plan-engine'
import { DRAFT_PLAN_KINDS } from './draft-plan-engine'
import { INNATE_RULES } from './innate-rules'
import type { InnateRule } from './innate-engine'
import {
  INNATE_ABILITY_MECHANICS,
  type AbilityMechanicKind,
  type InnateAbilityMechanic,
} from './innate-ability-mechanics'

// Keep this closed list aligned with AbilityMechanicKind. Missing fact kinds
// are research gaps, not assertions that the game has no such mechanics.
const MECHANIC_KINDS: readonly AbilityMechanicKind[] = [
  'illusion',
  'summon',
  'clone',
  'damage',
  'attack_modifier',
  'aura',
  'buff',
  'debuff',
  'heal',
  'shield',
  'dispel',
  'reposition',
  'projectile',
  'channel',
  'transformation',
  'ability_grant',
  'ability_dependency',
  'resource_interaction',
  'cooldown_interaction',
]

const FACT_FIELDS = [
  'copySource',
  'targetTeam',
  'dispelStrength',
  'unitType',
  'affectedUnitTypes',
  'effects',
  'statusEffects',
  'targetStatusInteractions',
  'resourceName',
  'cooldownResetExclusions',
  'triggersOnCastEffect',
  'damageType',
  'damageMechanism',
  'damageAttribution',
  'damageEventProperties',
  'damageTickIntervalSeconds',
  'damageTickFirstIntervalSeconds',
  'damageTickCountByLevel',
  'strong',
  'upgrade',
  'variantAbilityName',
  'requiredHeroModel',
  'modelRestrictedBehavior',
  'requiredAbilities',
  'availableInAbilityDraft',
] as const satisfies readonly (keyof InnateAbilityMechanic)[]

export type MechanicFactField = (typeof FACT_FIELDS)[number]
export type InnateRuleScope = NonNullable<InnateRule['scope']> | 'hero_model'

export interface AbilityInteractionRuleInventoryItem {
  id: string
  reactorAbilityNames: readonly string[]
  sourceTrigger: AbilityInteractionRule['sourceTrigger']
  sourceDamageAttribution: AbilityInteractionRule['sourceDamageAttribution']
  sourceDamageMechanisms: AbilityInteractionRule['sourceDamageMechanisms']
  sourceTargetTeams: AbilityInteractionRule['sourceTargetTeams']
  targetStatusIdsRequired: readonly string[]
  requiredAbilities: readonly string[]
  requiredUpgrade: AbilityInteractionRule['requiredUpgrade'] | null
  excludedDamageProperties: NonNullable<AbilityInteractionRule['excludedDamageProperties']>
  verifiedPatch: string
}

export interface InnateRuleInventoryItem {
  id: string
  heroName: string
  innateName: string
  scope: InnateRuleScope
  selectionKinds: readonly ('exact_ability' | 'ability_tags' | 'mechanic_selector' | 'rule_level_only')[]
  mechanicSelectorKinds: readonly AbilityMechanicKind[]
  grantedByAbilityNames: readonly string[]
  verifiedPatch: string
  hasEvidence: boolean
}

export interface MechanicMigrationInventory {
  abilityInteractions: {
    count: number
    rules: readonly AbilityInteractionRuleInventoryItem[]
  }
  innateRules: {
    count: number
    byScope: Readonly<Record<InnateRuleScope, number>>
    rules: readonly InnateRuleInventoryItem[]
  }
  abilityMechanics: {
    registryAbilityCount: number
    abilityDraftAbilityCount: number
    unavailableAbilityNames: readonly string[]
    factCount: number
    countsByKind: Readonly<Record<string, number>>
    fieldsPresentByFactCount: Readonly<Record<MechanicFactField, number>>
    kindsWithoutFacts: readonly AbilityMechanicKind[]
  }
  draftPlanKinds: readonly DraftPlanKind[]
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function selectionKindsForRule(
  rule: InnateRule,
): InnateRuleInventoryItem['selectionKinds'] {
  const kinds: InnateRuleInventoryItem['selectionKinds'][number][] = []
  if (rule.abilityNames?.length) kinds.push('exact_ability')
  if (rule.allTags?.length || rule.anyTags?.length) kinds.push('ability_tags')
  if (rule.mechanicSelectors?.length) kinds.push('mechanic_selector')
  if (kinds.length === 0) kinds.push('rule_level_only')
  return kinds
}

function inventoryAbilityInteractionRule(
  rule: AbilityInteractionRule,
): AbilityInteractionRuleInventoryItem {
  return {
    id: rule.id,
    reactorAbilityNames: [...rule.reactorAbilityNames],
    sourceTrigger: rule.sourceTrigger,
    sourceDamageAttribution: rule.sourceDamageAttribution,
    sourceDamageMechanisms: [...rule.sourceDamageMechanisms],
    sourceTargetTeams: [...rule.sourceTargetTeams],
    targetStatusIdsRequired: [...(rule.targetStatusIdsRequired ?? [])],
    requiredAbilities: [...(rule.requiredAbilities ?? [])],
    requiredUpgrade: rule.requiredUpgrade ?? null,
    excludedDamageProperties: [...(rule.excludedDamageProperties ?? [])],
    verifiedPatch: rule.verifiedPatch,
  }
}

function inventoryInnateRule(rule: InnateRule): InnateRuleInventoryItem {
  return {
    id: rule.id,
    heroName: rule.heroName,
    innateName: rule.innateName,
    scope: rule.scope ?? 'hero_model',
    selectionKinds: selectionKindsForRule(rule),
    mechanicSelectorKinds: unique((rule.mechanicSelectors ?? []).map(({ kind }) => kind)),
    grantedByAbilityNames: [...(rule.grantedByAbilityNames ?? [])],
    verifiedPatch: rule.verifiedPatch,
    hasEvidence: rule.evidence.trim().length > 0,
  }
}

/**
 * Builds a source-of-truth inventory from the current legacy registries.
 * This reports what is encoded today; it does not claim that a rule family
 * or ability mechanic has been exhaustively researched.
 */
export function buildMechanicMigrationInventory(): MechanicMigrationInventory {
  const mechanics = Object.values(INNATE_ABILITY_MECHANICS).flat()
  const abilityNames = Object.keys(INNATE_ABILITY_MECHANICS).sort()
  const unavailableAbilityNames = abilityNames.filter((abilityName) =>
    (INNATE_ABILITY_MECHANICS[abilityName] ?? []).some(
      (mechanic) => mechanic.availableInAbilityDraft === false,
    ),
  )
  const countsByKind: Record<string, number> = {}
  for (const mechanic of mechanics) {
    countsByKind[mechanic.kind] = (countsByKind[mechanic.kind] ?? 0) + 1
  }

  const fieldsPresentByFactCount = Object.fromEntries(
    FACT_FIELDS.map((field) => [
      field,
      mechanics.filter((mechanic) => mechanic[field] !== undefined).length,
    ]),
  ) as Record<MechanicFactField, number>

  const rules = INNATE_RULES.map(inventoryInnateRule)
  const scopes: readonly InnateRuleScope[] = [
    'hero_model',
    'ability_granted',
    'hero_model_adaptation',
  ]
  const byScope = Object.fromEntries(
    scopes.map((scope) => [scope, rules.filter((rule) => rule.scope === scope).length]),
  ) as Record<InnateRuleScope, number>

  return {
    abilityInteractions: {
      count: ABILITY_INTERACTION_RULES.length,
      rules: ABILITY_INTERACTION_RULES.map(inventoryAbilityInteractionRule),
    },
    innateRules: {
      count: rules.length,
      byScope,
      rules,
    },
    abilityMechanics: {
      registryAbilityCount: abilityNames.length,
      abilityDraftAbilityCount: abilityNames.length - unavailableAbilityNames.length,
      unavailableAbilityNames,
      factCount: mechanics.length,
      countsByKind,
      fieldsPresentByFactCount,
      kindsWithoutFacts: MECHANIC_KINDS.filter((kind) => countsByKind[kind] === undefined),
    },
    draftPlanKinds: [...DRAFT_PLAN_KINDS],
  }
}
