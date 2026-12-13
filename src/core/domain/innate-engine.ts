import type { AbilityTag } from './ability-tags'

// @DEV-GUIDE: Pure, data-driven matching for hero-model innate modifiers.
// Rules are deliberately supplied by the caller: this module contains no
// guessed patch mechanics and does not add a second statistical score layer.

export type InnateEffectKind =
  | 'spell_damage'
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
  /** Human-readable explanation shown alongside a recommendation. */
  reason: string
  /** Patch in which the mechanic was verified, e.g. "7.40c". */
  verifiedPatch: string
  /** Evidence reference or concise provenance note for future review. */
  evidence: string
}

export interface InnateAbilityCandidate {
  abilityName: string
  displayName: string
  tags?: ReadonlySet<AbilityTag>
}

export interface InnateMatch {
  heroName: string
  abilityName: string
  displayName: string
  ruleId: string
  innateName: string
  effect: InnateEffectKind
  reason: string
  verifiedPatch: string
  evidence: string
}

function ruleMatches(rule: InnateRule, ability: InnateAbilityCandidate): boolean {
  if (rule.excludedAbilityNames?.includes(ability.abilityName)) return false

  const abilityNames = rule.abilityNames ?? []
  const allTags = rule.allTags ?? []
  const anyTags = rule.anyTags ?? []
  const hasNameSelector = abilityNames.length > 0
  const hasAllTags = allTags.length > 0
  const hasAnyTags = anyTags.length > 0
  if (!hasNameSelector && !hasAllTags && !hasAnyTags) return false

  const nameMatches = hasNameSelector && abilityNames.includes(ability.abilityName)
  const tags = ability.tags ?? new Set<AbilityTag>()
  const allTagsMatch = hasAllTags && allTags.every((tag) => tags.has(tag))
  const anyTagsMatch = hasAnyTags && anyTags.some((tag) => tags.has(tag))

  // Name and tag selectors are alternatives; allTags/anyTags are combined
  // when both are supplied so broad rules cannot match on only one tag.
  const tagSelectorMatches =
    (hasAllTags || hasAnyTags) &&
    (!hasAllTags || allTagsMatch) &&
    (!hasAnyTags || anyTagsMatch)

  return nameMatches || tagSelectorMatches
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
  const matches: InnateMatch[] = []
  const seen = new Set<string>()

  for (const ability of candidates) {
    for (const rule of heroRules) {
      if (!ruleMatches(rule, ability)) continue
      const key = `${ability.abilityName}:${rule.id}`
      if (seen.has(key)) continue
      seen.add(key)
      matches.push({
        heroName,
        abilityName: ability.abilityName,
        displayName: ability.displayName,
        ruleId: rule.id,
        innateName: rule.innateName,
        effect: rule.effect,
        reason: rule.reason,
        verifiedPatch: rule.verifiedPatch,
        evidence: rule.evidence,
      })
    }
  }

  return matches
}
