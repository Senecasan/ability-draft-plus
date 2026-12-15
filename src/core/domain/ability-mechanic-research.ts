import type { InnateRule } from './innate-engine'
import type { InnateHeroProfile } from './innate-hero-catalog'
import { INNATE_ABILITY_MECHANICS, type InnateAbilityMechanic } from './innate-ability-mechanics'

/**
 * Research coverage is deliberately separate from ability role tags.
 * A tag such as "summon" or "nuke" is a search hint, not a verified mechanic dossier.
 */
export type AbilityMechanicResearchDomain =
  | 'unit_creation'
  | 'illusion_creation'
  | 'damage_type_and_delivery'
  | 'upgrade_variant'
  | 'hero_model_gate'
  | 'ability_dependency'
  | 'ability_grant'
  | 'resource_interaction'
  | 'ability_draft_exclusion'
  | 'status_effect_and_targeting'
  | 'status_effects'
  | 'status_interactions'
  | 'dispel_and_immunity'
  | 'ability_interaction_exception'

export type AbilityMechanicResearchStatus = 'not_documented' | 'partial'

export interface AbilityMechanicResearchRecord {
  abilityName: string
  status: AbilityMechanicResearchStatus
  /** Domains for which this registry currently contains explicit facts. */
  documentedDomains: readonly AbilityMechanicResearchDomain[]
  mechanicFactCount: number
  sourceCount: number
}

export interface AbilityMechanicResearchCoverage {
  totalAbilities: number
  partiallyDocumentedAbilities: number
  undocumentedAbilities: number
  /** This registry only tracks selected mechanic facts, not full ability dossiers. */
  completeDossiers: 0
  coverageRatio: number
  records: readonly AbilityMechanicResearchRecord[]
}

export interface InnateInteractionResearchRecord {
  heroName: string
  innateName: string
  interactionStatus: 'rule_registered' | 'catalogue_only'
  ruleIds: readonly string[]
}

export interface InnateInteractionCoverage {
  totalInnates: number
  innatesWithRegisteredRules: number
  innatesWithoutRegisteredRules: number
  /** No registered rule does not mean the innate was tested and found to have no interactions. */
  heroesWithoutRegisteredRules: readonly string[]
  records: readonly InnateInteractionResearchRecord[]
}

function domainsForMechanics(
  mechanics: readonly InnateAbilityMechanic[],
): AbilityMechanicResearchDomain[] {
  const domains = new Set<AbilityMechanicResearchDomain>()
  for (const mechanic of mechanics) {
    if (mechanic.statusEffects?.length) {
      domains.add('status_effects')
      if (
        mechanic.statusEffects.some(
          (status) => status.dispel !== undefined && status.dispel !== 'unknown',
        )
      ) {
        domains.add('dispel_and_immunity')
      }
    }
    if (mechanic.dispelStrength !== undefined) domains.add('dispel_and_immunity')
    if (mechanic.dispelStrength !== undefined) domains.add('dispel_and_immunity')
    if (mechanic.targetStatusInteractions?.length) domains.add('status_interactions')
    if (
      [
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
      ].includes(mechanic.kind)
    ) {
      domains.add('status_effect_and_targeting')
    }
    if (mechanic.kind === 'illusion' || mechanic.kind === 'summon' || mechanic.kind === 'clone') {
      domains.add('unit_creation')
    }
    if (mechanic.kind === 'illusion') domains.add('illusion_creation')
    if (mechanic.damageType || mechanic.damageMechanism) domains.add('damage_type_and_delivery')
    if (mechanic.upgrade) domains.add('upgrade_variant')
    if (mechanic.kind === 'ability_grant') domains.add('ability_grant')
    if (mechanic.kind === 'resource_interaction') domains.add('resource_interaction')
    if (mechanic.cooldownResetExclusions?.length) {
      domains.add('ability_interaction_exception')
    }
    if (mechanic.requiredHeroModel) domains.add('hero_model_gate')
    if (mechanic.requiredAbilities?.length) domains.add('ability_dependency')
    if (mechanic.availableInAbilityDraft === false) domains.add('ability_draft_exclusion')
  }
  return [...domains].sort()
}

/** Returns the research state for one ability; missing facts stay explicitly unknown. */
export function getAbilityMechanicResearchRecord(
  abilityName: string,
): AbilityMechanicResearchRecord {
  const mechanics = INNATE_ABILITY_MECHANICS[abilityName] ?? []
  const documentedDomains = domainsForMechanics(mechanics)
  return {
    abilityName,
    status: documentedDomains.length > 0 ? 'partial' : 'not_documented',
    documentedDomains,
    mechanicFactCount: mechanics.length,
    sourceCount: new Set(mechanics.map((mechanic) => mechanic.evidence)).size,
  }
}

/**
 * Produces an honest coverage snapshot for the supplied shipped ability list.
 * The current catalog is a focused mechanic index (initially illusion sources),
 * so records are never reported as fully reviewed from a single mechanic fact.
 */
export function auditAbilityMechanicResearchCoverage(
  abilityNames: readonly string[],
): AbilityMechanicResearchCoverage {
  const uniqueNames = [...new Set(abilityNames)].sort()
  const records = uniqueNames.map(getAbilityMechanicResearchRecord)
  const partiallyDocumentedAbilities = records.filter(
    (record) => record.status === 'partial',
  ).length
  const undocumentedAbilities = records.length - partiallyDocumentedAbilities
  return {
    totalAbilities: records.length,
    partiallyDocumentedAbilities,
    undocumentedAbilities,
    completeDossiers: 0,
    coverageRatio: records.length === 0 ? 0 : partiallyDocumentedAbilities / records.length,
    records,
  }
}

/**
 * Counts innates with at least one curated interaction rule.
 * A missing rule is a research gap, not evidence that no synergy exists.
 */
export function auditInnateInteractionCoverage(
  profiles: readonly InnateHeroProfile[],
  rules: readonly InnateRule[],
): InnateInteractionCoverage {
  const heroNames = [...new Set(profiles.map((profile) => profile.heroName))].sort()
  const rulesByHeroInnate = new Map<string, string[]>()
  for (const rule of rules) {
    if (rule.scope === 'hero_model_adaptation') continue
    const key = rule.heroName + '::' + rule.innateName
    const ruleIds = rulesByHeroInnate.get(key) ?? []
    ruleIds.push(rule.id)
    rulesByHeroInnate.set(key, ruleIds)
  }
  const records = profiles
    .slice()
    .sort((left, right) => left.heroName.localeCompare(right.heroName))
    .map((profile) => {
      const key = profile.heroName + '::' + profile.innateName
      const ruleIds = rulesByHeroInnate.get(key) ?? []
      return {
        heroName: profile.heroName,
        innateName: profile.innateName,
        interactionStatus:
          ruleIds.length > 0 ? ('rule_registered' as const) : ('catalogue_only' as const),
        ruleIds,
      }
    })
  const heroesWithRules = new Set(
    records
      .filter((record) => record.interactionStatus === 'rule_registered')
      .map((record) => record.heroName),
  )
  const heroesWithoutRegisteredRules = heroNames.filter(
    (heroName) => !heroesWithRules.has(heroName),
  )
  const innatesWithRegisteredRules = records.filter(
    (record) => record.interactionStatus === 'rule_registered',
  ).length
  return {
    totalInnates: heroNames.length,
    innatesWithRegisteredRules,
    innatesWithoutRegisteredRules: heroesWithoutRegisteredRules.length,
    heroesWithoutRegisteredRules,
    records,
  }
}

/** Current curated fact registry, exposed for audits and tooling. */
export const ABILITY_MECHANIC_RESEARCH_REGISTRY = INNATE_ABILITY_MECHANICS
