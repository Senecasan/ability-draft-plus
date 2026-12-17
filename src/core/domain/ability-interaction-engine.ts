import type {
  AbilityDamageAttribution,
  AbilityDamageEventProperties,
  AbilityDamageEventProperty,
  AbilityDamageMechanism,
  AbilityDamageTargetTeam,
  AbilityDamageType,
  UpgradeKind,
} from './ability-tags'
import type { MechanicCondition } from './mechanic-fact-model'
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

export interface AbilityInteractionDamageEvent {
  damageType?: AbilityDamageType
  damageMechanism: AbilityDamageMechanism
  attribution: AbilityDamageAttribution
  targetTeam: AbilityDamageTargetTeam
  properties?: AbilityDamageEventProperties
}

export type AbilityInteractionUpgradeReadiness = 'available' | 'missing'

export interface AbilityInteractionMatch {
  /** Canonical interaction family for cross-engine parity comparisons. */
  kind: 'event_reaction'
  event: 'damage_dealt'
  /** The damage source and reactive listener, independent of the tile being annotated. */
  sourceAbilityName: string
  candidateAbilityName: string
  /** Canonical conditions and evidence, aggregated across the source's matching damage facts. */
  conditions: readonly MechanicCondition[]
  evidenceUrls: readonly string[]
  damageEvents: readonly AbilityInteractionDamageEvent[]
  excludedDamageProperties: readonly AbilityDamageEventProperty[]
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
  /** All draft-pick and required-upgrade gates are met. */
  draftReady: boolean
  /** Present only when a complete inventory snapshot was supplied for an upgrade-gated rule. */
  upgradeReadiness?: AbilityInteractionUpgradeReadiness
  targetDebuffRequired?: boolean
  targetStatusIdsRequired?: readonly string[]
  requiredUpgrade?: UpgradeKind
  requiredAbilities?: readonly string[]
  procDamagePerEventByLevel?: readonly number[]
  procDamagePerStackByLevel?: readonly number[]
  maxStacks?: number
}

function getCompatibleDamageEvents(
  candidate: AbilityInteractionCandidate,
  rule: AbilityInteractionRule,
): InnateAbilityMechanic[] {
  if (rule.excludedSourceAbilityNames?.includes(candidate.abilityName)) return []
  return candidate.mechanics.filter(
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

function conditionsForRule(rule: AbilityInteractionRule): MechanicCondition[] {
  return [
    ...(rule.requiredAbilities ?? []).map((abilityName) => ({
      kind: 'ability' as const,
      abilityName,
      state: 'required' as const,
    })),
    ...(rule.requiredUpgrade
      ? [
          {
            kind: 'upgrade' as const,
            upgrade: rule.requiredUpgrade,
            state: 'required' as const,
          },
        ]
      : []),
    ...(rule.targetStatusIdsRequired ?? []).map((statusId) => ({
      kind: 'status' as const,
      statusId,
      state: 'present' as const,
      subject: 'target' as const,
    })),
  ]
}

function urlsFromEvidence(evidence: string): string[] {
  return evidence
    .split(' ')
    .filter((url) => url.startsWith('https://') || url.startsWith('http://'))
    .map((url) => url.replace(/[.,]+$/, ''))
}

function evidenceUrlsFor(
  rule: AbilityInteractionRule,
  mechanics: readonly InnateAbilityMechanic[],
): string[] {
  // The canonical legacy-fact adapter stores only the first URL per source fact.
  // Keep the pair result's evidence list on the same contract while retaining
  // all URLs declared directly by the interaction rule.
  return [
    ...new Set([
      ...urlsFromEvidence(rule.evidence),
      ...mechanics.flatMap((mechanic) => urlsFromEvidence(mechanic.evidence).slice(0, 1)),
    ]),
  ]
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
  /** Complete owned-upgrade snapshot; omission means the inventory state is unknown. */
  ownedUpgrades?: readonly UpgradeKind[]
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

    const upgradeReadiness =
      rule.requiredUpgrade !== undefined && args.ownedUpgrades !== undefined
        ? args.ownedUpgrades.includes(rule.requiredUpgrade)
          ? 'available'
          : 'missing'
        : undefined

    for (const reactorName of rule.reactorAbilityNames) {
      const reactor = candidateByName.get(reactorName)
      if (!reactor) continue

      for (const source of candidateByName.values()) {
        if (source.abilityName === reactor.abilityName) continue
        const compatibleDamageEvents = getCompatibleDamageEvents(source, rule)
        if (compatibleDamageEvents.length === 0) continue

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
            kind: 'event_reaction',
            event: 'damage_dealt',
            sourceAbilityName: source.abilityName,
            candidateAbilityName: reactor.abilityName,
            conditions: conditionsForRule(rule),
            evidenceUrls: evidenceUrlsFor(rule, compatibleDamageEvents),
            damageEvents: compatibleDamageEvents.map((mechanic) => ({
              ...(mechanic.damageType ? { damageType: mechanic.damageType } : {}),
              damageMechanism: mechanic.damageMechanism!,
              attribution: mechanic.damageAttribution!,
              targetTeam: mechanic.targetTeam!,
              ...(mechanic.damageEventProperties
                ? { properties: mechanic.damageEventProperties }
                : {}),
            })),
            excludedDamageProperties: [...(rule.excludedDamageProperties ?? [])],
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
            draftReady: rule.requiredUpgrade === undefined || upgradeReadiness === 'available',
            ...(upgradeReadiness ? { upgradeReadiness } : {}),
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
