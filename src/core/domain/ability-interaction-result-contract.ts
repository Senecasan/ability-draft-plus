import type {
  AbilityInteractionDamageEvent,
  AbilityInteractionMatch,
  AbilityInteractionRule,
  AbilityInteractionUpgradeReadiness,
} from './ability-interaction-engine'
import type { UpgradeKind } from './ability-tags'
import type { MechanicCondition } from './mechanic-fact-model'
import type { MechanicFactMatch } from './mechanic-fact-matcher'

/**
 * Stable pair-result contract used to compare the legacy pair evaluator with
 * canonical event-reaction matches. Engine-specific IDs and confidence fields
 * are intentionally normalized away; user-visible meaning is retained.
 */
export interface AbilityInteractionResultContract {
  kind: 'event_reaction'
  event: 'damage_dealt'
  ruleId: string
  matchId: string
  sourceAbilityName: string
  candidateAbilityName: string
  abilityName: string
  partnerAbilityName: string
  partnerDisplayName: string
  interactionNameKey: string
  reason: string
  verifiedPatch: string
  conditions: readonly MechanicCondition[]
  evidenceUrls: readonly string[]
  damageEvents: readonly AbilityInteractionDamageEvent[]
  excludedDamageProperties: readonly NonNullable<
    AbilityInteractionRule['excludedDamageProperties']
  >[number][]
  conditional: boolean
  draftReady: boolean
  upgradeReadiness?: AbilityInteractionUpgradeReadiness
  targetDebuffRequired?: boolean
  targetStatusIdsRequired?: readonly string[]
  requiredUpgrade?: NonNullable<AbilityInteractionRule['requiredUpgrade']>
  requiredAbilities?: readonly string[]
  procDamagePerEventByLevel?: readonly number[]
  procDamagePerStackByLevel?: readonly number[]
  maxStacks?: number
}

function uniqueConditions(conditions: readonly MechanicCondition[]): MechanicCondition[] {
  const seen = new Set<string>()
  return conditions.filter((condition) => {
    const key = JSON.stringify(condition)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Normalize the legacy evaluator's UI result into the shared pair contract. */
export function normalizeLegacyAbilityInteractionResult(
  match: AbilityInteractionMatch,
): AbilityInteractionResultContract {
  return {
    kind: match.kind,
    event: match.event,
    ruleId: match.ruleId,
    matchId: match.matchId,
    sourceAbilityName: match.sourceAbilityName,
    candidateAbilityName: match.candidateAbilityName,
    abilityName: match.abilityName,
    partnerAbilityName: match.partnerAbilityName,
    partnerDisplayName: match.partnerDisplayName,
    interactionNameKey: match.interactionNameKey,
    reason: match.reason,
    verifiedPatch: match.verifiedPatch,
    conditions: [...match.conditions],
    evidenceUrls: [...new Set(match.evidenceUrls)].sort(),
    damageEvents: match.damageEvents.map((event) => ({ ...event })),
    excludedDamageProperties: [...match.excludedDamageProperties],
    conditional: match.conditional,
    draftReady: match.draftReady,
    ...(match.upgradeReadiness ? { upgradeReadiness: match.upgradeReadiness } : {}),
    ...(match.targetDebuffRequired !== undefined
      ? { targetDebuffRequired: match.targetDebuffRequired }
      : {}),
    ...(match.targetStatusIdsRequired
      ? { targetStatusIdsRequired: [...match.targetStatusIdsRequired] }
      : {}),
    ...(match.requiredUpgrade ? { requiredUpgrade: match.requiredUpgrade } : {}),
    ...(match.requiredAbilities ? { requiredAbilities: [...match.requiredAbilities] } : {}),
    ...(match.procDamagePerEventByLevel
      ? { procDamagePerEventByLevel: [...match.procDamagePerEventByLevel] }
      : {}),
    ...(match.procDamagePerStackByLevel
      ? { procDamagePerStackByLevel: [...match.procDamagePerStackByLevel] }
      : {}),
    ...(match.maxStacks !== undefined ? { maxStacks: match.maxStacks } : {}),
  }
}

export interface ProjectCanonicalAbilityInteractionResultsInput {
  rule: AbilityInteractionRule
  matches: readonly MechanicFactMatch[]
  draftedAbilityNames: readonly string[]
  /** Complete owned-upgrade snapshot; omission keeps upgrade readiness unknown. */
  ownedUpgrades?: readonly UpgradeKind[]
  displayNameByAbilityName?: Readonly<Record<string, string>>
}

/**
 * Aggregate canonical per-fact event matches into the same pair/tile result
 * shape emitted by the legacy evaluator. This keeps the canonical matcher
 * generic while making its pair-level presentation contract directly testable.
 */
export function projectCanonicalAbilityInteractionResults(
  input: ProjectCanonicalAbilityInteractionResultsInput,
): AbilityInteractionResultContract[] {
  const drafted = new Set(input.draftedAbilityNames)
  if (input.rule.requiredAbilities?.some((name) => !drafted.has(name))) return []
  const upgradeReadiness =
    input.rule.requiredUpgrade !== undefined && input.ownedUpgrades !== undefined
      ? input.ownedUpgrades.includes(input.rule.requiredUpgrade)
        ? 'available'
        : 'missing'
      : undefined

  const groupedMatches = new Map<string, MechanicFactMatch[]>()
  for (const match of input.matches) {
    if (
      match.kind !== 'event_reaction' ||
      !input.rule.reactorAbilityNames.includes(match.candidateAbilityName) ||
      !match.candidateFactId.startsWith(`${input.rule.id}:`) ||
      match.sourceAbilityName === match.candidateAbilityName
    ) {
      continue
    }

    const key = `${match.sourceAbilityName}:${match.candidateAbilityName}`
    const group = groupedMatches.get(key) ?? []
    group.push(match)
    groupedMatches.set(key, group)
  }

  const results: AbilityInteractionResultContract[] = []
  for (const group of groupedMatches.values()) {
    const first = group[0]
    const sourceAbilityName = first.sourceAbilityName
    const candidateAbilityName = first.candidateAbilityName
    const sourceDrafted = drafted.has(sourceAbilityName)
    const candidateDrafted = drafted.has(candidateAbilityName)
    if (!sourceDrafted && !candidateDrafted) continue

    const targetAbilityNames =
      sourceDrafted && candidateDrafted
        ? [candidateAbilityName, sourceAbilityName]
        : candidateDrafted
          ? [sourceAbilityName]
          : [candidateAbilityName]

    const conditions = uniqueConditions(group.flatMap((match) => [...match.conditions]))
    const evidenceUrls = [...new Set(group.flatMap((match) => [...match.evidenceUrls]))].sort()
    const damageEvents = group.map((match) => {
      const damage = match.damageEvent
      if (!damage || !damage.targetTeam) {
        throw new RangeError(
          `Canonical event match "${match.id}" is missing its matched damage-event descriptor.`,
        )
      }
      return {
        damageType: damage.type,
        damageMechanism: damage.mechanism,
        attribution: input.rule.sourceDamageAttribution,
        targetTeam: damage.targetTeam,
        ...(damage.properties ? { properties: damage.properties } : {}),
      }
    })

    for (const abilityName of targetAbilityNames) {
      const partnerAbilityName =
        abilityName === candidateAbilityName ? sourceAbilityName : candidateAbilityName
      results.push({
        kind: 'event_reaction',
        event: 'damage_dealt',
        ruleId: input.rule.id,
        matchId: [input.rule.id, abilityName, partnerAbilityName].join(':'),
        sourceAbilityName,
        candidateAbilityName,
        abilityName,
        partnerAbilityName,
        partnerDisplayName:
          input.displayNameByAbilityName?.[partnerAbilityName] ?? partnerAbilityName,
        interactionNameKey: input.rule.interactionNameKey,
        reason: input.rule.reason,
        verifiedPatch: input.rule.verifiedPatch,
        conditions,
        evidenceUrls,
        damageEvents,
        excludedDamageProperties: [...(input.rule.excludedDamageProperties ?? [])],
        conditional:
          input.rule.requiredUpgrade !== undefined ||
          input.rule.targetDebuffRequired === true ||
          (input.rule.targetStatusIdsRequired?.length ?? 0) > 0,
        draftReady: input.rule.requiredUpgrade === undefined || upgradeReadiness === 'available',
        ...(upgradeReadiness ? { upgradeReadiness } : {}),
        ...(input.rule.targetDebuffRequired !== undefined
          ? { targetDebuffRequired: input.rule.targetDebuffRequired }
          : {}),
        ...(input.rule.targetStatusIdsRequired
          ? { targetStatusIdsRequired: [...input.rule.targetStatusIdsRequired] }
          : {}),
        ...(input.rule.requiredUpgrade ? { requiredUpgrade: input.rule.requiredUpgrade } : {}),
        ...(input.rule.requiredAbilities
          ? { requiredAbilities: [...input.rule.requiredAbilities] }
          : {}),
        ...(input.rule.procDamagePerEventByLevel
          ? { procDamagePerEventByLevel: [...input.rule.procDamagePerEventByLevel] }
          : {}),
        ...(input.rule.procDamagePerStackByLevel
          ? { procDamagePerStackByLevel: [...input.rule.procDamagePerStackByLevel] }
          : {}),
        ...(input.rule.maxStacks !== undefined ? { maxStacks: input.rule.maxStacks } : {}),
      })
    }
  }

  return results
}
