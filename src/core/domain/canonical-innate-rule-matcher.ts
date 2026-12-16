import type { AbilityTag, UpgradeKind } from './ability-tags'
import type { AbilityMechanicTrigger } from './innate-ability-mechanics'
import type { InnateEffectKind, InnateMechanicSelector } from './innate-engine'
import type {
  MechanicEventType,
  MechanicUnitType,
  MechanicalFact,
} from './mechanic-fact-model'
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

const TRIGGER_TO_EVENT: Readonly<Record<AbilityMechanicTrigger, MechanicEventType>> = {
  cast: 'ability_cast',
  attack: 'attack_landed',
  on_hit: 'on_hit_proc',
  on_death: 'unit_died',
  damage_taken: 'damage_received',
  damage_dealt: 'damage_dealt',
  status_applied: 'status_applied',
  status_removed: 'status_removed',
  status_expired: 'status_expired',
  unit_created: 'unit_created',
  unit_killed: 'unit_died',
  attack_landed: 'attack_landed',
  attack_missed: 'attack_missed',
  incoming_attack_counted: 'incoming_attack_counted',
  cast_interrupted: 'ability_cast_interrupted',
  channel_interrupted: 'channel_interrupted',
  resource_gained: 'resource_gained',
  resource_spent: 'resource_spent',
  cooldown_reset: 'cooldown_reset',
  aura_tick: 'aura_tick',
  channel_tick: 'channel_tick',
  channel_complete: 'channel_completed',
  crossing_wall: 'unit_crossed_terrain',
}

function requiredAbilitiesForFact(fact: MechanicalFact): string[] {
  return (fact.conditions ?? [])
    .filter((condition) => condition.kind === 'ability' && condition.state === 'required')
    .map((condition) => condition.abilityName)
}

function requiredHeroModelsForFact(fact: MechanicalFact): string[] {
  return (fact.conditions ?? [])
    .filter((condition) => condition.kind === 'hero_model' && condition.state === 'required')
    .map((condition) => condition.heroName)
}

function requiredUpgradeForFact(fact: MechanicalFact): UpgradeKind | undefined {
  return (fact.conditions ?? []).find(
    (condition): condition is Extract<typeof condition, { kind: 'upgrade' }> =>
      condition.kind === 'upgrade' && condition.state === 'required',
  )?.upgrade
}

function targetTeamsForFact(fact: MechanicalFact): ReadonlySet<string> {
  const teams = new Set<string>()
  if (fact.target?.team) teams.add(fact.target.team)
  if (fact.trigger.damage?.targetTeam) teams.add(fact.trigger.damage.targetTeam)

  for (const effect of fact.effects) {
    if (effect.target?.team) teams.add(effect.target.team)
    if (effect.damage?.targetTeam) teams.add(effect.damage.targetTeam)
    if (effect.status?.targetTeam) teams.add(effect.status.targetTeam)
  }

  return teams
}

function unitCreationsForFact(fact: MechanicalFact) {
  return fact.effects.flatMap((effect) => (effect.unitCreation ? [effect.unitCreation] : []))
}

function damageDescriptorsForFact(fact: MechanicalFact) {
  return [
    ...(fact.trigger.damage ? [fact.trigger.damage] : []),
    ...fact.effects.flatMap((effect) => (effect.damage ? [effect.damage] : [])),
  ]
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

  const unitCreations = unitCreationsForFact(fact)
  if (
    selector.copySources &&
    !unitCreations.some(
      (creation) =>
        creation.copySource !== undefined &&
        (selector.copySources as readonly string[]).includes(creation.copySource),
    )
  ) {
    return false
  }

  const targetTeams = targetTeamsForFact(fact)
  if (
    selector.targetTeams &&
    !selector.targetTeams.some((team) => targetTeams.has(team))
  ) {
    return false
  }
  if (
    selector.affectedTeams &&
    !selector.affectedTeams.some((team) => targetTeams.has(team))
  ) {
    return false
  }

  if (selector.triggers && !selector.triggers.some((trigger) => TRIGGER_TO_EVENT[trigger] === fact.trigger.event)) {
    return false
  }

  if (
    selector.unitTypes &&
    !unitCreations.some((creation) =>
      (selector.unitTypes as readonly string[]).includes(creation.unitType),
    )
  ) {
    return false
  }

  if (
    selector.resourceNames &&
    !fact.effects.some(
      (effect) =>
        effect.resourceName !== undefined &&
        selector.resourceNames?.includes(effect.resourceName as NonNullable<
          typeof selector.resourceNames
        >[number]),
    )
  ) {
    return false
  }

  if (selector.requiresOnCastEffect && fact.trigger.triggersOnCastEffect !== true) return false

  const damageDescriptors = damageDescriptorsForFact(fact)
  if (
    selector.damageTypes &&
    !damageDescriptors.some((damage) =>
      (selector.damageTypes as readonly string[]).includes(damage.type),
    )
  ) {
    return false
  }
  if (
    selector.damageMechanisms &&
    !damageDescriptors.some((damage) =>
      (selector.damageMechanisms as readonly string[]).includes(damage.mechanism),
    )
  ) {
    return false
  }

  const requiredModels = requiredHeroModelsForFact(fact)
  if (requiredModels.length > 0 && !requiredModels.includes(heroName)) return false
  if (requiredAbilitiesForFact(fact).some((abilityName) => !draftedAbilityNames.has(abilityName))) {
    return false
  }

  return true
}

function factFingerprint(fact: MechanicalFact): string {
  return JSON.stringify({
    legacyKind: fact.legacyKind,
    trigger: fact.trigger,
    target: fact.target,
    effects: fact.effects,
    conditions: fact.conditions,
    relationships: fact.relationships,
  })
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
    matchId: [candidate.abilityName, rule.id, 'ability-selector'].join(':'),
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
  const variantAbilityName =
    fact.source.variantId ??
    fact.effects.find((effect) => effect.kind === 'ability_grant')?.abilityName
  const requiredAbilities = requiredAbilitiesForFact(fact)
    .filter((abilityName) => abilityName !== candidate.abilityName)
    .map((abilityName) => displayNameByAbilityName.get(abilityName) ?? abilityName.replace(/_/g, ' '))
  const unitCreation = unitCreationsForFact(fact).find((creation) => creation.strong !== undefined)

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
      fact.id,
    ].join(':'),
    innateName: rule.innate.name,
    effect: rule.innate.effect,
    reason: selector.reason ?? rule.explanation.reason,
    verifiedPatch: rule.patch.verifiedFrom,
    evidence: rule.evidence.description,
    conditional: selector.conditional,
    strong: unitCreation?.strong,
    upgrade,
    variantAbilityName,
    variantDisplayName: variantAbilityName
      ? displayNameByAbilityName.get(variantAbilityName)
      : undefined,
    requiredAbilities: requiredAbilities.length > 0 ? requiredAbilities : undefined,
    damageTickIntervalSeconds: fact.trigger.damageTickIntervalSeconds,
    damageTickCountByLevel: fact.trigger.damageTickCountByLevel,
    scope: rule.source.scope,
    selectorKind: 'mechanic',
    matchedFactIds: [fact.id],
  }
}

/**
 * Match preserved innate rules against canonical ability facts. This is a
 * selector/result matcher only: the legacy effect category remains explicitly
 * untyped and is not converted into a guessed MechanicalFact effect.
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
  const matches: CanonicalInnateModifierMatch[] = []

  for (const rule of args.rules) {
    if (rule.availability === 'unavailable') continue

    const applicable =
      rule.source.scope === 'ability_granted'
        ? rule.source.grantedByAbilityNames.some((abilityName) => drafted.has(abilityName))
        : args.heroName !== null && rule.source.heroName === args.heroName
    if (!applicable) continue

    const selectors = rule.selectors
    const abilityNames = selectors.abilityNames ?? []
    const allTags = selectors.allTags ?? []
    const anyTags = selectors.anyTags ?? []
    const hasNameSelector = abilityNames.length > 0
    const hasAllTags = allTags.length > 0
    const hasAnyTags = anyTags.length > 0

    for (const candidate of args.candidates) {
      if (selectors.excludedAbilityNames?.includes(candidate.abilityName)) continue

      const nameMatches = hasNameSelector && abilityNames.includes(candidate.abilityName)
      const tags = candidate.tags ?? new Set<AbilityTag>()
      const allTagsMatch = hasAllTags && allTags.every((tag) => tags.has(tag))
      const anyTagsMatch = hasAnyTags && anyTags.some((tag) => tags.has(tag))
      const tagSelectorMatches =
        (hasAllTags || hasAnyTags) && (!hasAllTags || allTagsMatch) && (!hasAnyTags || anyTagsMatch)

      // Legacy exact-name/tag selectors take precedence over mechanic selectors.
      if (nameMatches || tagSelectorMatches) {
        matches.push(matchForAbilitySelector(rule, candidate))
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
          matches.push(
            matchForMechanicSelector(
              rule,
              selector,
              fact,
              candidate,
              displayNameByAbilityName,
            ),
          )
        }
      }
    }
  }

  return matches
}
