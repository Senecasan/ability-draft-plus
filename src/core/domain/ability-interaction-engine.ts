import type {
  AbilityDamageAttribution,
  AbilityDamageEventProperty,
  AbilityDamageMechanism,
  AbilityDamageTargetTeam,
  UpgradeKind,
} from './ability-tags'
import type { InnateAbilityMechanic } from './innate-ability-mechanics'

/**
 * A pair-level rule: one drafted ability reacts to damage events emitted by
 * another drafted ability. This is deliberately separate from hero innates.
 */
export interface AbilityInteractionRule {
  id: string
  /** Ability or Ability-Draft unlock that supplies the reactive component. */
  reactorAbilityNames: readonly string[]
  interactionNameKey: string
  reason: string
  sourceTrigger: 'damage_dealt'
  sourceDamageAttribution: AbilityDamageAttribution
  sourceDamageMechanisms: readonly AbilityDamageMechanism[]
  /** Event flags that must be explicitly absent on a source damage component. */
  excludedDamageProperties?: readonly AbilityDamageEventProperty[]
  sourceTargetTeams: readonly AbilityDamageTargetTeam[]
  excludedSourceAbilityNames?: readonly string[]
  /** The target must already carry the reactor's debuff for the proc to happen. */
  targetDebuffRequired?: boolean
  /** Exact named target statuses required for the reactive component. */
  targetStatusIdsRequired?: readonly string[]
  /** Extra abilities required to activate the reactor in Ability Draft. */
  requiredAbilities?: readonly string[]
  /** Upgrade-gated unlocks are shown as conditional until inventory is known. */
  requiredUpgrade?: UpgradeKind
  /** Extra damage per event, when the current patch documents it. */
  procDamagePerEventByLevel?: readonly number[]
  /** Extra damage for each active stack, when the current patch documents it. */
  procDamagePerStackByLevel?: readonly number[]
  maxStacks?: number
  verifiedPatch: string
  evidence: string
}

export interface AbilityInteractionCandidate {
  abilityName: string
  displayName: string
  mechanics: readonly InnateAbilityMechanic[]
}

export interface AbilityInteractionMatch {
  /** The ability tile that should display this hint. */
  abilityName: string
  partnerAbilityName: string
  partnerDisplayName: string
  ruleId: string
  matchId: string
  interactionNameKey: string
  reason: string
  verifiedPatch: string
  /** A combat-state or upgrade condition must still be satisfied in the match. */
  conditional: boolean
  /** All draft-pick gates are met; upgrade gates are false until inventory is known. */
  draftReady: boolean
  targetDebuffRequired?: boolean
  targetStatusIdsRequired?: readonly string[]
  requiredUpgrade?: UpgradeKind
  requiredAbilities?: readonly string[]
  procDamagePerEventByLevel?: readonly number[]
  procDamagePerStackByLevel?: readonly number[]
  maxStacks?: number
}

function hasCompatibleDamageEvent(
  candidate: AbilityInteractionCandidate,
  rule: AbilityInteractionRule,
): boolean {
  if (rule.excludedSourceAbilityNames?.includes(candidate.abilityName)) return false
  return candidate.mechanics.some(
    (mechanic) =>
      mechanic.kind === 'damage' &&
      mechanic.trigger === rule.sourceTrigger &&
      mechanic.damageAttribution === rule.sourceDamageAttribution &&
      mechanic.damageMechanism !== undefined &&
      rule.sourceDamageMechanisms.includes(mechanic.damageMechanism) &&
      (rule.excludedDamageProperties?.every(
        (property) => mechanic.damageEventProperties?.[property] === false,
      ) ??
        true) &&
      mechanic.targetTeam !== undefined &&
      rule.sourceTargetTeams.includes(mechanic.targetTeam),
  )
}

/**
 * Matches an interaction only when at least one side is among the user's own
 * drafted abilities. It never treats a teammate's or enemy's pick as owned by
 * the user. Missing source attribution remains unknown and cannot match.
 *
 * When both abilities are already drafted, the pair is attached to both tiles.
 * Otherwise, the hint is attached to the remaining candidate that completes
 * the pair.
 */
export function evaluateAbilityInteractions(args: {
  candidates: readonly AbilityInteractionCandidate[]
  rules: readonly AbilityInteractionRule[]
  draftedAbilityNames?: readonly string[]
}): AbilityInteractionMatch[] {
  const candidateByName = new Map<string, AbilityInteractionCandidate>()
  for (const candidate of args.candidates) {
    if (!candidateByName.has(candidate.abilityName)) {
      candidateByName.set(candidate.abilityName, candidate)
    }
  }

  const drafted = new Set(args.draftedAbilityNames ?? [])
  const matches: AbilityInteractionMatch[] = []
  const seen = new Set<string>()

  for (const rule of args.rules) {
    if (rule.requiredAbilities?.some((name) => !drafted.has(name))) continue

    for (const reactorName of rule.reactorAbilityNames) {
      const reactor = candidateByName.get(reactorName)
      if (!reactor) continue

      for (const source of candidateByName.values()) {
        if (source.abilityName === reactor.abilityName) continue
        if (!hasCompatibleDamageEvent(source, rule)) continue

        const reactorDrafted = drafted.has(reactor.abilityName)
        const sourceDrafted = drafted.has(source.abilityName)
        if (!reactorDrafted && !sourceDrafted) continue

        const targets =
          reactorDrafted && sourceDrafted
            ? [reactor, source]
            : reactorDrafted
              ? [source]
              : [reactor]

        for (const target of targets) {
          const partner = target.abilityName === reactor.abilityName ? source : reactor
          const matchId = [rule.id, target.abilityName, partner.abilityName].join(':')
          if (seen.has(matchId)) continue
          seen.add(matchId)
          matches.push({
            abilityName: target.abilityName,
            partnerAbilityName: partner.abilityName,
            partnerDisplayName: partner.displayName,
            ruleId: rule.id,
            matchId,
            interactionNameKey: rule.interactionNameKey,
            reason: rule.reason,
            verifiedPatch: rule.verifiedPatch,
            conditional:
              rule.requiredUpgrade !== undefined ||
              rule.targetDebuffRequired === true ||
              (rule.targetStatusIdsRequired?.length ?? 0) > 0,
            draftReady: rule.requiredUpgrade === undefined,
            targetDebuffRequired: rule.targetDebuffRequired,
            targetStatusIdsRequired: rule.targetStatusIdsRequired,
            requiredUpgrade: rule.requiredUpgrade,
            requiredAbilities: rule.requiredAbilities,
            procDamagePerEventByLevel: rule.procDamagePerEventByLevel,
            procDamagePerStackByLevel: rule.procDamagePerStackByLevel,
            maxStacks: rule.maxStacks,
          })
        }
      }
    }
  }

  return matches
}
