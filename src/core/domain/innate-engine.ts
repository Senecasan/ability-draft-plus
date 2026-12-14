import type {
  AbilityDamageMechanism,
  AbilityDamageType,
  AbilityTag,
  UpgradeKind,
} from './ability-tags'
import type {
  AbilityMechanicKind,
  AbilityMechanicUnitType,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'

// @DEV-GUIDE: Pure, data-driven matching for hero-model innate modifiers.
// Rules are deliberately supplied by the caller: this module contains no
// guessed patch mechanics and does not add a second statistical score layer.

export type InnateEffectKind =
  | 'spell_damage'
  | 'illusion_damage'
  | 'summon_attack_speed'
  | 'attack_speed'
  | 'survivability'
  | 'mobility'
  | 'utility'
  | 'custom'

export interface InnateRule {
  /** Hero internal name used by hero_meta.json / the draft model lookup. */
  heroName: string
  /** Stable identifier, unique within a hero's rule set. */
  id: string
  innateName: string
  effect: InnateEffectKind
  /** Exact ability internal names covered by this mechanic. */
  abilityNames?: readonly string[]
  /** Every listed tag must be present for a match. */
  allTags?: readonly AbilityTag[]
  /** At least one listed tag must be present when this selector is supplied. */
  anyTags?: readonly AbilityTag[]
  /** Exact ability names explicitly excluded from the rule. */
  excludedAbilityNames?: readonly string[]
  /** Mechanics such as illusion creation retain copy source and upgrade scope, unlike broad role tags. */
  mechanicSelectors?: readonly InnateMechanicSelector[]
  /** Human-readable explanation shown alongside a recommendation. */
  reason: string
  /** Patch in which the mechanic was verified, e.g. "7.40c". */
  verifiedPatch: string
  /** Evidence reference or concise provenance note for future review. */
  evidence: string
}

export interface InnateMechanicSelector {
  kind: AbilityMechanicKind
  copySources?: readonly NonNullable<InnateAbilityMechanic['copySource']>[]
  targetTeams?: readonly NonNullable<InnateAbilityMechanic['targetTeam']>[]
  triggers?: readonly InnateAbilityMechanic['trigger'][]
  unitTypes?: readonly AbilityMechanicUnitType[]
  damageTypes?: readonly AbilityDamageType[]
  damageMechanisms?: readonly AbilityDamageMechanism[]
  /** Explanatory reason override for conditional cases such as copying an ally. */
  reason?: string
  conditional?: boolean
}

export interface InnateAbilityCandidate {
  abilityName: string
  displayName: string
  tags?: ReadonlySet<AbilityTag>
  mechanics?: readonly InnateAbilityMechanic[]
}

export interface InnateMatch {
  heroName: string
  abilityName: string
  displayName: string
  ruleId: string
  matchId: string
  innateName: string
  effect: InnateEffectKind
  reason: string
  verifiedPatch: string
  evidence: string
  conditional?: boolean
  strong?: boolean
  upgrade?: UpgradeKind
  variantAbilityName?: string
  variantDisplayName?: string
  requiredAbilities?: readonly string[]
}

interface InnateRuleMatch {
  reason: string
  matchKey?: string
  conditional?: boolean
  strong?: boolean
  upgrade?: UpgradeKind
  variantAbilityName?: string
  variantDisplayName?: string
  requiredAbilities?: readonly string[]
}

function ruleMatches(
  rule: InnateRule,
  ability: InnateAbilityCandidate,
  heroName: string,
  availableAbilityNames: ReadonlySet<string>,
): InnateRuleMatch[] {
  if (rule.excludedAbilityNames?.includes(ability.abilityName)) return []

  const abilityNames = rule.abilityNames ?? []
  const allTags = rule.allTags ?? []
  const anyTags = rule.anyTags ?? []
  const hasNameSelector = abilityNames.length > 0
  const hasAllTags = allTags.length > 0
  const hasAnyTags = anyTags.length > 0
  const nameMatches = hasNameSelector && abilityNames.includes(ability.abilityName)
  const tags = ability.tags ?? new Set<AbilityTag>()
  const allTagsMatch = hasAllTags && allTags.every((tag) => tags.has(tag))
  const anyTagsMatch = hasAnyTags && anyTags.some((tag) => tags.has(tag))

  // Name and tag selectors are alternatives; allTags/anyTags are combined
  // when both are supplied so broad rules cannot match on only one tag.
  const tagSelectorMatches =
    (hasAllTags || hasAnyTags) && (!hasAllTags || allTagsMatch) && (!hasAnyTags || anyTagsMatch)

  if (nameMatches || tagSelectorMatches) {
    return [{ reason: rule.reason, matchKey: 'ability-selector' }]
  }

  const matches: InnateRuleMatch[] = []
  const seenMechanics = new Set<string>()
  for (const selector of rule.mechanicSelectors ?? []) {
    for (const mechanic of ability.mechanics ?? []) {
      if (mechanic.kind !== selector.kind || mechanic.availableInAbilityDraft === false) continue
      if (
        selector.copySources &&
        (!mechanic.copySource || !selector.copySources.includes(mechanic.copySource))
      ) {
        continue
      }
      if (
        selector.targetTeams &&
        (!mechanic.targetTeam || !selector.targetTeams.includes(mechanic.targetTeam))
      ) {
        continue
      }
      if (selector.triggers && !selector.triggers.includes(mechanic.trigger)) continue
      if (
        selector.unitTypes &&
        (!mechanic.unitType || !selector.unitTypes.includes(mechanic.unitType))
      ) {
        continue
      }
      if (
        selector.damageTypes &&
        (!mechanic.damageType || !selector.damageTypes.includes(mechanic.damageType))
      ) {
        continue
      }
      if (
        selector.damageMechanisms &&
        (!mechanic.damageMechanism || !selector.damageMechanisms.includes(mechanic.damageMechanism))
      ) {
        continue
      }
      if (mechanic.requiredHeroModel && mechanic.requiredHeroModel !== heroName) continue
      if (
        mechanic.requiredAbilities?.some((required) => !availableAbilityNames.has(required))
      ) {
        continue
      }

      const mechanicKey = [
        mechanic.kind,
        mechanic.copySource ?? '',
        mechanic.trigger,
        mechanic.unitType ?? '',
        mechanic.damageType ?? '',
        mechanic.damageMechanism ?? '',
        mechanic.upgrade ?? 'base',
        mechanic.variantAbilityName ?? '',
        mechanic.targetTeam ?? '',
        [...(mechanic.requiredAbilities ?? [])].sort().join(','),
      ].join(':')
      if (seenMechanics.has(mechanicKey)) continue
      seenMechanics.add(mechanicKey)
      matches.push({
        reason: selector.reason ?? rule.reason,
        matchKey: mechanicKey,
        conditional: selector.conditional,
        strong: mechanic.strong,
        upgrade: mechanic.upgrade,
        variantAbilityName: mechanic.variantAbilityName,
        variantDisplayName: mechanic.variantDisplayName,
        requiredAbilities: mechanic.requiredAbilities,
      })
    }
  }

  return matches
}

/**
 * Re-evaluate the current candidate set whenever the model or pool changes.
 * No score is modified here: callers can display the mechanical explanation
 * separately from Windrun's observational synergy statistics.
 */
export function evaluateInnateModifiers(args: {
  heroName: string | null
  candidates: readonly InnateAbilityCandidate[]
  rules: readonly InnateRule[]
}): InnateMatch[] {
  const { heroName, candidates, rules } = args
  if (heroName === null) return []

  const heroRules = rules.filter((rule) => rule.heroName === heroName)
  const availableAbilityNames = new Set(candidates.map((candidate) => candidate.abilityName))
  const displayNameByAbilityName = new Map(
    candidates.map((candidate) => [candidate.abilityName, candidate.displayName]),
  )
  const matches: InnateMatch[] = []
  const seen = new Set<string>()

  for (const ability of candidates) {
    for (const rule of heroRules) {
      const ruleMatchesForAbility = ruleMatches(rule, ability, heroName, availableAbilityNames)
      for (const ruleMatch of ruleMatchesForAbility) {
        const matchId = [
          ability.abilityName,
          rule.id,
          ruleMatch.upgrade ?? 'base',
          ruleMatch.matchKey ?? '',
        ].join(':')
        if (seen.has(matchId)) continue
        seen.add(matchId)
        matches.push({
          heroName,
          abilityName: ability.abilityName,
          displayName: ability.displayName,
          ruleId: rule.id,
          matchId,
          innateName: rule.innateName,
          effect: rule.effect,
          reason: ruleMatch.reason,
          verifiedPatch: rule.verifiedPatch,
          evidence: rule.evidence,
          conditional: ruleMatch.conditional,
          strong: ruleMatch.strong,
          upgrade: ruleMatch.upgrade,
          variantAbilityName: ruleMatch.variantAbilityName,
          variantDisplayName: ruleMatch.variantDisplayName,
          requiredAbilities: ruleMatch.requiredAbilities
            ?.filter((required) => required !== ability.abilityName)
            .map(
              (required) =>
                displayNameByAbilityName.get(required) ?? required.replace(/_/g, ' '),
            ),
        })
      }
    }
  }

  return matches
}
