import type { AbilityTag, UpgradeKind } from './ability-tags'
import type { InnateEffectKind, InnateMechanicSelector } from './innate-engine'
import type { MechanicalFact } from './mechanic-fact-model'
import type { LegacyInnateRuleBridgeRecord } from './legacy-innate-rule-bridge'

/** One candidate ability and its already-adapted canonical facts. */
export interface CanonicalInnateAbilityCandidate {
  abilityName: string
  displayName: string
  tags?: ReadonlySet<AbilityTag>
  facts: readonly MechanicalFact[]
}

export interface CanonicalInnateModifierMatch {
  kind: 'innate_modifier'
  heroName: string
  abilityName: string
  displayName: string
  ruleId: string
  matchId: string
  innateName: string
  /** A legacy display category, deliberately not promoted to a typed effect. */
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
  damageTickIntervalSeconds?: number
  damageTickCountByLevel?: readonly number[]
  scope: 'hero_model' | 'ability_granted' | 'hero_model_adaptation'
  selectorKind: 'ability' | 'mechanic'
  matchedFactIds: readonly string[]
}

function requiredAbilitiesForFact(fact: MechanicalFact): readonly string[] {
  return (
    fact.legacyRequiredAbilities ??
    (fact.conditions ?? []).flatMap((condition) =>
      condition.kind === 'ability' && condition.state === 'required' ? [condition.abilityName] : [],
    )
  )
}

function requiredUpgradeForFact(fact: MechanicalFact): UpgradeKind | undefined {
  return fact.legacyUpgrade
}

function matchesMechanicSelector(
  selector: InnateMechanicSelector,
  fact: MechanicalFact,
  heroName: string,
  draftedAbilityNames: ReadonlySet<string>,
): boolean {
  if (fact.legacyKind !== selector.kind || fact.abilityDraftAvailability === 'unavailable') {
    return false
  }
  if (selector.abilityNames && !selector.abilityNames.includes(fact.source.name)) return false

  if (
    selector.copySources &&
    (!fact.legacyCopySource || !selector.copySources.includes(fact.legacyCopySource))
  ) {
    return false
  }

  if (
    selector.targetTeams &&
    (!fact.legacyTargetTeam || !selector.targetTeams.includes(fact.legacyTargetTeam))
  ) {
    return false
  }
  if (
    selector.affectedTeams &&
    (!fact.legacyTargetTeam || !selector.affectedTeams.includes(fact.legacyTargetTeam))
  ) {
    return false
  }

  if (
    selector.triggers &&
    (!fact.legacyTrigger || !selector.triggers.includes(fact.legacyTrigger))
  ) {
    return false
  }

  if (
    selector.unitTypes &&
    (!fact.legacyUnitType || !selector.unitTypes.includes(fact.legacyUnitType))
  ) {
    return false
  }

  if (
    selector.resourceNames &&
    (!fact.legacyResourceName || !selector.resourceNames.includes(fact.legacyResourceName))
  ) {
    return false
  }

  if (selector.requiresOnCastEffect && fact.legacyTriggersOnCastEffect !== true) {
    return false
  }

  if (
    selector.damageTypes &&
    (!fact.legacyDamageType || !selector.damageTypes.includes(fact.legacyDamageType))
  ) {
    return false
  }
  if (
    selector.damageMechanisms &&
    (!fact.legacyDamageMechanism || !selector.damageMechanisms.includes(fact.legacyDamageMechanism))
  ) {
    return false
  }

  if (fact.legacyRequiredHeroModel && fact.legacyRequiredHeroModel !== heroName) return false
  if (requiredAbilitiesForFact(fact).some((abilityName) => !draftedAbilityNames.has(abilityName))) {
    return false
  }

  return true
}

function factFingerprint(fact: MechanicalFact): string {
  return (
    fact.legacySelectorIdentity ??
    JSON.stringify({
      legacyKind: fact.legacyKind,
      legacyTrigger: fact.legacyTrigger,
      legacyUnitType: fact.legacyUnitType,
      legacyRequiredHeroModel: fact.legacyRequiredHeroModel,
      legacyStrong: fact.legacyStrong,
      sourceVariantId: fact.source.variantId,
      trigger: fact.trigger,
      target: fact.target,
      effects: fact.effects,
      conditions: fact.conditions,
      relationships: fact.relationships,
    })
  )
}

function matchForAbilitySelector(
  rule: LegacyInnateRuleBridgeRecord,
  candidate: CanonicalInnateAbilityCandidate,
): CanonicalInnateModifierMatch {
  return {
    kind: 'innate_modifier',
    heroName: rule.source.heroName,
    abilityName: candidate.abilityName,
    displayName: candidate.displayName,
    ruleId: rule.id,
    matchId: [candidate.abilityName, rule.id, 'base', 'ability-selector'].join(':'),
    innateName: rule.innate.name,
    effect: rule.innate.effect,
    reason: rule.explanation.reason,
    verifiedPatch: rule.patch.verifiedFrom,
    evidence: rule.evidence.description,
    scope: rule.source.scope,
    selectorKind: 'ability',
    matchedFactIds: [],
  }
}

function matchForMechanicSelector(
  rule: LegacyInnateRuleBridgeRecord,
  selector: InnateMechanicSelector,
  fact: MechanicalFact,
  candidate: CanonicalInnateAbilityCandidate,
  displayNameByAbilityName: ReadonlyMap<string, string>,
): CanonicalInnateModifierMatch {
  const upgrade = requiredUpgradeForFact(fact)
  const variantAbilityName = fact.legacyVariantAbilityName
  const requiredAbilities = requiredAbilitiesForFact(fact)
    .filter((abilityName) => abilityName !== candidate.abilityName)
    .map(
      (abilityName) => displayNameByAbilityName.get(abilityName) ?? abilityName.replace(/_/g, ' '),
    )

  return {
    kind: 'innate_modifier',
    heroName: rule.source.heroName,
    abilityName: candidate.abilityName,
    displayName: candidate.displayName,
    ruleId: rule.id,
    matchId: [
      candidate.abilityName,
      rule.id,
      upgrade ?? 'base',
      fact.legacySelectorIdentity ?? fact.id,
    ].join(':'),
    innateName: rule.innate.name,
    effect: rule.innate.effect,
    reason: selector.reason ?? rule.explanation.reason,
    verifiedPatch: rule.patch.verifiedFrom,
    evidence: rule.evidence.description,
    conditional: selector.conditional,
    strong: fact.legacyStrong,
    upgrade,
    variantAbilityName,
    variantDisplayName: fact.legacyVariantDisplayName,
    requiredAbilities: requiredAbilities.length > 0 ? requiredAbilities : undefined,
    damageTickIntervalSeconds: fact.legacyDamageTickIntervalSeconds,
    damageTickCountByLevel: fact.legacyDamageTickCountByLevel,
    scope: rule.source.scope,
    selectorKind: 'mechanic',
    matchedFactIds: [fact.id],
  }
}

/**
 * Match preserved innate rules against one model owner's canonical ability facts.
 * Teammate-only and opponent-only scopes are withheld because this API has no
 * actor-seat relationship input; those edges belong to the directed model matrix.
 * This remains a selector/result matcher: legacy effect categories stay untyped.
 */
export function evaluateCanonicalInnateModifiers(args: {
  heroName: string | null
  candidates: readonly CanonicalInnateAbilityCandidate[]
  rules: readonly LegacyInnateRuleBridgeRecord[]
  draftedAbilityNames?: readonly string[]
}): CanonicalInnateModifierMatch[] {
  const drafted = new Set(args.draftedAbilityNames ?? [])
  const displayNameByAbilityName = new Map(
    args.candidates.map((candidate) => [candidate.abilityName, candidate.displayName]),
  )
  const applicableRules = args.rules.filter(
    (rule) =>
      rule.availability !== 'unavailable' &&
      (rule.source.scope === 'ability_granted'
        ? rule.source.grantedByAbilityNames.some((abilityName) => drafted.has(abilityName))
        : args.heroName !== null &&
          rule.source.heroName === args.heroName &&
          rule.legacyRule.interactionScope !== 'teammates' &&
          rule.legacyRule.interactionScope !== 'opponents'),
  )
  const matches: CanonicalInnateModifierMatch[] = []
  const seenMatchIds = new Set<string>()

  // Preserve legacy evaluateInnateModifiers order: candidate first, then rules
  // in source registry order. The global match-id set mirrors legacy deduping.
  for (const candidate of args.candidates) {
    for (const rule of applicableRules) {
      const selectors = rule.selectors
      if (selectors.excludedAbilityNames?.includes(candidate.abilityName)) continue

      const abilityNames = selectors.abilityNames ?? []
      const allTags = selectors.allTags ?? []
      const anyTags = selectors.anyTags ?? []
      const hasNameSelector = abilityNames.length > 0
      const hasAllTags = allTags.length > 0
      const hasAnyTags = anyTags.length > 0
      const nameMatches = hasNameSelector && abilityNames.includes(candidate.abilityName)
      const tags = candidate.tags ?? new Set<AbilityTag>()
      const allTagsMatch = hasAllTags && allTags.every((tag) => tags.has(tag))
      const anyTagsMatch = hasAnyTags && anyTags.some((tag) => tags.has(tag))
      const tagSelectorMatches =
        (hasAllTags || hasAnyTags) && (!hasAllTags || allTagsMatch) && (!hasAnyTags || anyTagsMatch)

      // Legacy exact-name/tag selectors take precedence over mechanic selectors.
      if (nameMatches || tagSelectorMatches) {
        const match = matchForAbilitySelector(rule, candidate)
        if (!seenMatchIds.has(match.matchId)) {
          seenMatchIds.add(match.matchId)
          matches.push(match)
        }
        continue
      }

      const seenMechanics = new Set<string>()
      for (const selector of selectors.mechanicSelectors ?? []) {
        for (const fact of candidate.facts) {
          if (fact.source.name !== candidate.abilityName) continue
          if (!matchesMechanicSelector(selector, fact, args.heroName ?? '', drafted)) continue
          const fingerprint = factFingerprint(fact)
          if (seenMechanics.has(fingerprint)) continue
          seenMechanics.add(fingerprint)

          const match = matchForMechanicSelector(
            rule,
            selector,
            fact,
            candidate,
            displayNameByAbilityName,
          )
          if (seenMatchIds.has(match.matchId)) continue
          seenMatchIds.add(match.matchId)
          matches.push(match)
        }
      }
    }
  }

  return matches
}
