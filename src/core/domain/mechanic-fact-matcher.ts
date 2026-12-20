import { getAbilityStatusFamilies, type AbilityStatusFact } from './ability-effect-model'
import type { AbilityDamageEventProperty } from './ability-tags'
import type { AbilityMechanicResourceOperation } from './innate-ability-mechanics'
import type {
  MechanicCondition,
  MechanicDamageDescriptor,
  MechanicDamageEventFilter,
  MechanicEffect,
  MechanicFactDataset,
  MechanicTargetSelector,
  MechanicUnitCopySource,
  MechanicUnitOwnership,
  MechanicUnitType,
  MechanicTargetTeam,
  MechanicalFact,
} from './mechanic-fact-model'

export type MechanicFactOwnerSide = 'friendly' | 'enemy' | 'unknown'

export type MechanicFactOwnerRole = 'self' | 'teammate' | 'opponent' | 'candidate' | 'unknown'

export interface MechanicFactBinding {
  fact: MechanicalFact
  /** Team that owns the ability/model which produced this fact. */
  ownerSide: MechanicFactOwnerSide
  /** Stable actor identity when the draft context can identify the owner. */
  ownerId?: string
  /** Owner's role relative to the player whose draft is being evaluated. */
  ownerRole?: MechanicFactOwnerRole
}

export type MechanicInteractionKind =
  | 'status_follow_up'
  | 'dispel_counter'
  | 'unit_recipient'
  | 'ability_dependency'
  | 'event_reaction'
  | 'resource_interaction'
  | 'ability_grant'
  | 'cooldown_interaction'

export type MechanicMatchConfidence = 'verified' | 'conditional' | 'possible'

export interface MechanicFactMatch {
  id: string
  kind: MechanicInteractionKind
  sourceFactId: string
  candidateFactId: string
  sourceAbilityName: string
  candidateAbilityName: string
  sourceOwnerId?: string
  candidateOwnerId?: string
  sourceOwnerRole?: MechanicFactOwnerRole
  candidateOwnerRole?: MechanicFactOwnerRole
  confidence: MechanicMatchConfidence
  reason: string
  evidenceUrls: readonly string[]
  conditions: readonly MechanicCondition[]
  statusId?: string
  statusType?: string
  dispelStrength?: 'basic' | 'strong'
  unitType?: MechanicUnitType
  recipientEffect?: string
  event?: 'damage_dealt'
  /** Full source descriptor, retained for loss-aware pair result projection. */
  damageEvent?: MechanicDamageDescriptor
  damageType?: string
  damageMechanism?: string
  requiredTargetStatusIds?: readonly string[]
  requiredAbilityName?: string
  resourceName?: string
  resourceProviderAbilityName?: string
  resourceConsumerAbilityName?: string
  resourceProviderOperation?: AbilityMechanicResourceOperation
  resourceConsumerOperation?: AbilityMechanicResourceOperation
  grantedAbilityName?: string
  cooldownResetterAbilityName?: string
  cooldownTargetAbilityName?: string
  /**
   * Explanatory-only matches must never be converted into numeric draft bonuses.
   * Absence means numeric eligibility has not been assessed, not that it is eligible.
   */
  numericBonusEligibility?: 'explanatory_only'
  excludedDamageProperties?: readonly AbilityDamageEventProperty[]
}

export interface MatchMechanicFactInteractionsInput {
  /** Facts already present in the draft/context (friendly picks or enemy picks). */
  sourceFacts: readonly MechanicFactBinding[]
  /** Facts supplied by abilities being considered as missing draft picks. */
  candidateFacts: readonly MechanicFactBinding[]
  /** Optional Dota patch. Unknown patch formats are kept as possible, not rejected. */
  patch?: string
  /** Known picks for the player whose plan is being composed. */
  draftedAbilityNames?: readonly string[]
}

type ResolvedTeam = 'friendly' | 'enemy' | 'neutral' | 'either' | null

const RECIPIENT_EFFECTS = new Set([
  'attack_speed',
  'attack_damage',
  'attack_range',
  'armor',
  'magic_resistance',
  'status_resistance',
  'evasion',
  'spell_amplification',
  'damage_amplification',
  'damage_reduction',
  'survivability',
  'lifesteal',
  'spell_lifesteal',
  'regeneration',
  'movement_speed',
  'critical_strike',
  'heal',
  'shield',
  'aura',
  'attack_modifier',
  'true_sight',
  'vision',
])

function resolveTeam(
  team: MechanicTargetTeam | undefined,
  ownerSide: MechanicFactOwnerSide,
): ResolvedTeam {
  if (!team || team === 'unknown') return null
  if (team === 'neutral') return 'neutral'
  if (team === 'ally' || team === 'self') {
    return ownerSide === 'unknown' ? null : ownerSide
  }
  if (team === 'enemy') {
    if (ownerSide === 'unknown') return null
    return ownerSide === 'friendly' ? 'enemy' : 'friendly'
  }
  return 'either'
}

function teamsOverlap(left: ResolvedTeam, right: ResolvedTeam): boolean {
  if (left === null || right === null) return false
  if (left === 'either' || right === 'either') return true
  return left === right
}

function ownerMetadata(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
): Pick<
  MechanicFactMatch,
  'sourceOwnerId' | 'candidateOwnerId' | 'sourceOwnerRole' | 'candidateOwnerRole'
> {
  return {
    sourceOwnerId: source.ownerId,
    candidateOwnerId: candidate.ownerId,
    sourceOwnerRole: source.ownerRole,
    candidateOwnerRole: candidate.ownerRole,
  }
}

/**
 * Resource economy, ability grants, and cooldown resets are actor-local in
 * Ability Draft. Team-side equality alone is insufficient: two teammates
 * do not share a player's charge pool or cooldown state.
 */
function sameDraftActor(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
): boolean {
  if (
    source.ownerSide === 'unknown' ||
    candidate.ownerSide === 'unknown' ||
    source.ownerSide !== candidate.ownerSide
  ) {
    return false
  }
  if (source.ownerId && candidate.ownerId) {
    return source.ownerId === candidate.ownerId
  }
  const actorRole = (role: MechanicFactOwnerRole | undefined): 'self' | null =>
    role === 'self' || role === 'candidate' ? 'self' : null
  const sourceRole = actorRole(source.ownerRole)
  const candidateRole = actorRole(candidate.ownerRole)
  return sourceRole !== null && sourceRole === candidateRole
}

function getEffectTarget(
  effect: MechanicEffect,
  fact: MechanicalFact,
): MechanicTargetSelector | undefined {
  return effect.target ?? fact.target
}

function getStatusTargetTeam(
  status: AbilityStatusFact,
  effect: MechanicEffect,
  fact: MechanicalFact,
): MechanicTargetTeam | undefined {
  return status.targetTeam ?? getEffectTarget(effect, fact)?.team
}

function isFactUsable(binding: MechanicFactBinding): boolean {
  return (
    binding.fact.evidence.state !== 'stale' &&
    binding.fact.evidence.state !== 'rejected' &&
    binding.fact.abilityDraftAvailability !== 'unavailable'
  )
}

function comparePatch(left: string, right: string): number | null {
  const parse = (patch: string): [number, number, string] | null => {
    const match = patch.trim().match(/^(\d+)\.(\d+)([a-z]*)$/i)
    if (!match) return null
    return [Number(match[1]), Number(match[2]), match[3].toLowerCase()]
  }
  const a = parse(left)
  const b = parse(right)
  if (!a || !b) return null
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1
  if (a[2] === b[2]) return 0
  if (!a[2]) return -1
  if (!b[2]) return 1
  return a[2] < b[2] ? -1 : 1
}

function isFactInPatch(binding: MechanicFactBinding, patch?: string): boolean {
  if (!patch) return true
  const lower = comparePatch(binding.fact.patch.verifiedFrom, patch)
  if (lower !== null && lower > 0) return false
  if (binding.fact.patch.verifiedThrough) {
    const upper = comparePatch(binding.fact.patch.verifiedThrough, patch)
    if (upper !== null && upper < 0) return false
  }
  return true
}

function hasUnknownPatchBound(binding: MechanicFactBinding, patch?: string): boolean {
  if (!patch) return false
  return (
    comparePatch(binding.fact.patch.verifiedFrom, patch) === null ||
    (binding.fact.patch.verifiedThrough !== undefined &&
      comparePatch(binding.fact.patch.verifiedThrough, patch) === null)
  )
}

function confidenceFor(
  bindings: readonly MechanicFactBinding[],
  conditions: readonly MechanicCondition[],
  patchUnknown: boolean,
): MechanicMatchConfidence {
  const hasUnknownCondition = conditions.some(
    (condition) => 'state' in condition && condition.state === 'unknown',
  )
  if (
    patchUnknown ||
    hasUnknownCondition ||
    bindings.some(
      ({ fact }) =>
        fact.evidence.state !== 'verified' ||
        fact.evidence.confidence !== 'high' ||
        fact.abilityDraftAvailability === 'unknown',
    )
  ) {
    return 'possible'
  }
  if (
    bindings.some(
      ({ fact }) =>
        fact.abilityDraftAvailability === 'conditional' || (fact.conditions?.length ?? 0) > 0,
    ) ||
    conditions.length > 0
  ) {
    return 'conditional'
  }
  return 'verified'
}

function evidenceUrls(bindings: readonly MechanicFactBinding[]): string[] {
  return [
    ...new Set(
      bindings.flatMap(({ fact }) =>
        fact.evidence.sources.flatMap((source) => (source.url ? [source.url] : [])),
      ),
    ),
  ]
}

function collectConditions(
  bindings: readonly MechanicFactBinding[],
  extra: readonly MechanicCondition[] = [],
): MechanicCondition[] {
  return [...bindings.flatMap(({ fact }) => [...(fact.conditions ?? [])]), ...extra]
}

function statusMatchesRelationship(
  status: AbilityStatusFact,
  relationship: NonNullable<MechanicalFact['relationships']>[number],
  effect: MechanicEffect,
  sourceFact: MechanicalFact,
  sourceOwnerSide: MechanicFactOwnerSide,
  candidateOwnerSide: MechanicFactOwnerSide,
): boolean {
  if (relationship.targetStatusId && relationship.targetStatusId !== status.id) return false
  if (relationship.targetStatusType && relationship.targetStatusType !== status.type) return false
  if (
    relationship.targetStatusFamily &&
    !getAbilityStatusFamilies(status.type).includes(relationship.targetStatusFamily)
  ) {
    return false
  }
  if (
    relationship.targetStatusDisposition &&
    relationship.targetStatusDisposition !== status.disposition
  ) {
    return false
  }
  if (
    relationship.targetStatusTeam &&
    !teamsOverlap(
      resolveTeam(relationship.targetStatusTeam, candidateOwnerSide),
      resolveTeam(getStatusTargetTeam(status, effect, sourceFact), sourceOwnerSide),
    )
  ) {
    return false
  }

  const statusConditions =
    relationship.conditions?.filter(
      (condition): condition is Extract<MechanicCondition, { kind: 'status' }> =>
        condition.kind === 'status',
    ) ?? []
  if (
    statusConditions.length > 0 &&
    !statusConditions.every(
      (condition) => condition.statusId === status.id && condition.state === 'present',
    )
  ) {
    return false
  }

  return Boolean(
    relationship.targetStatusId ||
    relationship.targetStatusType ||
    relationship.targetStatusFamily ||
    statusConditions.length > 0,
  )
}

function matchAbilityDependencies(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  const sourceAbilityName = source.fact.source.name
  const candidateAbilityName = candidate.fact.source.name
  const conflictsWithAbility = (mechanicalFact: MechanicalFact, abilityName: string) =>
    (mechanicalFact.relationships ?? []).some(
      (relationship) =>
        relationship.kind === 'conflicts_with' && relationship.targetAbilityName === abilityName,
    )
  // Conflicts are pair-level constraints and may be authored on either fact.
  if (
    conflictsWithAbility(source.fact, candidateAbilityName) ||
    conflictsWithAbility(candidate.fact, sourceAbilityName)
  ) {
    return []
  }

  const requiredRelationships = (candidate.fact.relationships ?? []).filter(
    (relationship) =>
      relationship.kind === 'requires' && relationship.targetAbilityName === sourceAbilityName,
  )
  const requiredByCondition = (candidate.fact.conditions ?? []).some(
    (condition) =>
      condition.kind === 'ability' &&
      condition.state === 'required' &&
      condition.abilityName === sourceAbilityName,
  )
  if (requiredRelationships.length === 0 && !requiredByCondition) return []

  const relationshipConditions = requiredRelationships.flatMap(
    (relationship) => relationship.conditions ?? [],
  )
  const dependencyConditions = [
    ...(candidate.fact.conditions ?? []),
    ...(candidate.fact.exclusions ?? []),
    ...relationshipConditions,
  ]
  const excludesRequiredAbility = dependencyConditions.some(
    (condition) =>
      condition.kind === 'ability' &&
      condition.abilityName === sourceAbilityName &&
      condition.state === 'excluded',
  )
  if (excludesRequiredAbility) return []

  // Preserve relationship-specific qualifiers instead of flattening them away.
  // A condition-only dependency has one empty qualifier set.
  const qualifierSets =
    requiredRelationships.length > 0
      ? requiredRelationships.map((relationship) => relationship.conditions ?? [])
      : [[]]

  return qualifierSets.map((relationshipConditions, index) => {
    const conditions = collectConditions([source, candidate], relationshipConditions)
    return {
      id: `ability_dependency:${source.fact.id}:${candidate.fact.id}:${sourceAbilityName}:${index}`,
      kind: 'ability_dependency',
      sourceFactId: source.fact.id,
      candidateFactId: candidate.fact.id,
      sourceAbilityName,
      candidateAbilityName: candidate.fact.source.name,
      ...ownerMetadata(source, candidate),
      confidence: confidenceFor([source, candidate], conditions, patchUnknown),
      reason: `Candidate explicitly requires the drafted ability ${sourceAbilityName}.`,
      evidenceUrls: evidenceUrls([source, candidate]),
      conditions,
      requiredAbilityName: sourceAbilityName,
      numericBonusEligibility: 'explanatory_only' as const,
    }
  })
}

function matchStatusFollowUps(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  const matches: MechanicFactMatch[] = []
  const sourceStatuses = source.fact.effects.flatMap((effect) =>
    effect.kind === 'status' && effect.status ? [{ effect, status: effect.status }] : [],
  )
  const relationships = (candidate.fact.relationships ?? []).filter(
    (relationship) => relationship.kind === 'requires' || relationship.kind === 'benefits_from',
  )

  for (const { effect, status } of sourceStatuses) {
    for (const relationship of relationships) {
      if (
        !statusMatchesRelationship(
          status,
          relationship,
          effect,
          source.fact,
          source.ownerSide,
          candidate.ownerSide,
        )
      ) {
        continue
      }
      const conditions = collectConditions([source, candidate], relationship.conditions)
      const selectorDescription = relationship.targetStatusId
        ? `exact status ID "${status.id}"`
        : relationship.targetStatusType
          ? `status type "${status.type}"`
          : `status family "${relationship.targetStatusFamily}"`
      matches.push({
        id: `status_follow_up:${source.fact.id}:${candidate.fact.id}:${status.id}`,
        kind: 'status_follow_up',
        sourceFactId: source.fact.id,
        candidateFactId: candidate.fact.id,
        sourceAbilityName: source.fact.source.name,
        candidateAbilityName: candidate.fact.source.name,
        ...ownerMetadata(source, candidate),
        confidence: confidenceFor([source, candidate], conditions, patchUnknown),
        reason:
          relationship.kind === 'requires'
            ? `Candidate requires ${selectorDescription}.`
            : `Candidate benefits from ${selectorDescription}.`,
        evidenceUrls: evidenceUrls([source, candidate]),
        conditions,
        statusId: status.id,
        statusType: status.type,
      })
    }
  }
  return matches
}

function dispelCoversStatus(
  statusDispel: AbilityStatusFact['dispel'],
  dispelStrength: 'basic' | 'strong' | 'unknown',
): statusDispel is 'basic' | 'strong' {
  if (statusDispel !== 'basic' && statusDispel !== 'strong') return false
  if (dispelStrength === 'strong') return true
  return dispelStrength === 'basic' && statusDispel === 'basic'
}

function matchDispelCounters(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  const matches: MechanicFactMatch[] = []
  const statuses = source.fact.effects.flatMap((effect) =>
    effect.kind === 'status' && effect.status ? [{ effect, status: effect.status }] : [],
  )
  const dispels = candidate.fact.effects.flatMap((effect) =>
    effect.kind === 'dispel' && effect.dispel ? [effect] : [],
  )

  for (const { effect: statusEffect, status } of statuses) {
    if (status.dispel !== 'basic' && status.dispel !== 'strong') continue
    for (const dispel of dispels) {
      const strength = dispel.dispel?.strength ?? 'unknown'
      if (strength !== 'basic' && strength !== 'strong') continue
      if (!dispelCoversStatus(status.dispel, strength)) continue

      const statusTeam = getStatusTargetTeam(status, statusEffect, source.fact)
      const dispelTarget = getEffectTarget(dispel, candidate.fact)?.team
      const absoluteStatusTeam = resolveTeam(statusTeam, source.ownerSide)
      const absoluteDispelTeam = resolveTeam(dispelTarget, candidate.ownerSide)
      if (!teamsOverlap(absoluteStatusTeam, absoluteDispelTeam)) continue

      const intent =
        status.disposition === 'debuff' && absoluteStatusTeam === 'friendly'
          ? 'cleanse'
          : status.disposition === 'buff' && absoluteStatusTeam === 'enemy'
            ? 'purge'
            : null
      if (!intent) continue

      const conditions = collectConditions([source, candidate])
      matches.push({
        id: `dispel_counter:${source.fact.id}:${candidate.fact.id}:${status.id}`,
        kind: 'dispel_counter',
        sourceFactId: source.fact.id,
        candidateFactId: candidate.fact.id,
        sourceAbilityName: source.fact.source.name,
        candidateAbilityName: candidate.fact.source.name,
        ...ownerMetadata(source, candidate),
        confidence: confidenceFor([source, candidate], conditions, patchUnknown),
        reason:
          intent === 'cleanse'
            ? `Candidate provides a ${strength} dispel for a friendly ${status.dispel}-dispellable debuff.`
            : `Candidate can purge an enemy buff with a ${strength} dispel.`,
        evidenceUrls: evidenceUrls([source, candidate]),
        conditions,
        statusId: status.id,
        statusType: status.type,
        dispelStrength: strength,
      })
    }
  }

  return matches
}

function ownershipMatches(
  required: MechanicUnitOwnership,
  actual: MechanicUnitOwnership | undefined,
): boolean {
  if (!actual || actual === 'unknown') return false
  return required === actual
}

function selectorAcceptsUnit(
  selector: MechanicTargetSelector,
  unitType: MechanicUnitType,
  ownership: MechanicUnitOwnership | undefined,
  copySource: MechanicUnitCopySource | undefined,
): boolean {
  if (
    (selector.copySources?.length ?? 0) > 0 &&
    (copySource === undefined ||
      copySource === 'unknown' ||
      !selector.copySources!.includes(copySource as Exclude<MechanicUnitCopySource, 'unknown'>))
  ) {
    return false
  }

  const hasExplicitUnitTypes = (selector.unitTypes?.length ?? 0) > 0
  let matchesUnit = hasExplicitUnitTypes ? selector.unitTypes!.includes(unitType) : false

  if (!hasExplicitUnitTypes && selector.scope === 'controlled_units') {
    matchesUnit = ownership === 'caster_controlled' || ownership === 'target_controlled'
  }
  if (!hasExplicitUnitTypes && selector.scope === 'created_units') {
    matchesUnit = ownership === 'caster_created' || ownership === 'caster'
  }
  if (!matchesUnit) return false

  if (selector.ownership && !ownershipMatches(selector.ownership, ownership)) return false
  return true
}

function matchUnitRecipients(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  const matches: MechanicFactMatch[] = []
  const createdUnits = source.fact.effects.flatMap((effect) =>
    effect.kind === 'unit_creation' && effect.unitCreation
      ? [{ effect, created: effect.unitCreation }]
      : [],
  )
  const recipientEffects = candidate.fact.effects.filter((effect) =>
    RECIPIENT_EFFECTS.has(effect.kind),
  )

  for (const { created } of createdUnits) {
    for (const effect of recipientEffects) {
      const selector = getEffectTarget(effect, candidate.fact)
      if (
        !selector ||
        !selectorAcceptsUnit(selector, created.unitType, created.ownership, created.copySource)
      ) {
        continue
      }

      if (selector.team === 'self') {
        const casterOwnsUnit =
          created.ownership === 'caster' ||
          created.ownership === 'caster_created' ||
          created.ownership === 'caster_controlled'
        if (
          !casterOwnsUnit ||
          !source.ownerId ||
          !candidate.ownerId ||
          source.ownerId !== candidate.ownerId
        ) {
          continue
        }
      }

      if (selector.team) {
        const recipientTeam = resolveTeam(selector.team, candidate.ownerSide)
        const unitTeam =
          created.ownership === 'neutral'
            ? 'neutral'
            : created.ownership === 'caster' ||
                created.ownership === 'caster_created' ||
                created.ownership === 'caster_controlled'
              ? source.ownerSide === 'unknown'
                ? null
                : source.ownerSide
              : created.ownership === 'target' || created.ownership === 'target_controlled'
                ? null
                : null
        if (!teamsOverlap(recipientTeam, unitTeam)) continue
      }

      const conditions = collectConditions([source, candidate])
      matches.push({
        id: `unit_recipient:${source.fact.id}:${candidate.fact.id}:${created.unitType}:${effect.kind}`,
        kind: 'unit_recipient',
        sourceFactId: source.fact.id,
        candidateFactId: candidate.fact.id,
        sourceAbilityName: source.fact.source.name,
        candidateAbilityName: candidate.fact.source.name,
        ...ownerMetadata(source, candidate),
        confidence: confidenceFor([source, candidate], conditions, patchUnknown),
        reason: `Candidate ${effect.kind} explicitly targets ${created.unitType} units created by the source ability.`,
        evidenceUrls: evidenceUrls([source, candidate]),
        conditions,
        unitType: created.unitType,
        recipientEffect: effect.kind,
      })
    }
  }
  return matches
}

function sameDamageDescriptor(
  sourceDamage: MechanicDamageDescriptor,
  listenerDamage: MechanicDamageDescriptor | undefined,
  source: MechanicFactBinding,
  listener: MechanicFactBinding,
): boolean {
  if (sourceDamage.attribution === 'unknown') return false
  if (
    sourceDamage.attribution !== 'ability_owner' &&
    sourceDamage.attribution !== 'controlled_unit' &&
    sourceDamage.attribution !== 'environment'
  )
    return false

  if (sourceDamage.attribution !== 'environment') {
    // "candidate" is the prospective self-owned draft-pool ability. Treat it as
    // the same actor role as "self", but never merge a teammate's or opponent's
    // already-owned ability into the current hero's ability-owner proc chain.
    const sourceRole = source.ownerRole === 'candidate' ? 'self' : source.ownerRole
    const listenerRole = listener.ownerRole === 'candidate' ? 'self' : listener.ownerRole
    if (sourceRole && listenerRole && sourceRole !== listenerRole) return false
    if (source.ownerId && listener.ownerId && source.ownerId !== listener.ownerId) return false

    if (
      source.ownerSide === 'unknown' ||
      listener.ownerSide === 'unknown' ||
      source.ownerSide !== listener.ownerSide
    ) {
      return false
    }
  }

  if (!listenerDamage) return true
  if (
    sourceDamage.type !== listenerDamage.type ||
    sourceDamage.mechanism !== listenerDamage.mechanism ||
    sourceDamage.attribution !== listenerDamage.attribution
  ) {
    return false
  }

  if (listenerDamage.targetTeam) {
    const sourceTeam = resolveTeam(sourceDamage.targetTeam, source.ownerSide)
    const listenerTeam = resolveTeam(listenerDamage.targetTeam, listener.ownerSide)
    if (!teamsOverlap(sourceTeam, listenerTeam)) return false
  }
  return true
}

function matchesDamageEventFilter(
  damage: MechanicDamageDescriptor,
  source: MechanicFactBinding,
  listener: MechanicFactBinding,
  filter: MechanicDamageEventFilter,
): boolean {
  if (damage.attribution !== filter.sourceAttribution) return false
  if (!filter.damageMechanisms.includes(damage.mechanism)) return false
  if (!damage.targetTeam || !filter.targetTeams.includes(damage.targetTeam)) return false
  const sourceTeam = resolveTeam(damage.targetTeam, source.ownerSide)
  const allowedTeams = filter.targetTeams.map((team) => resolveTeam(team, listener.ownerSide))
  if (!allowedTeams.some((team) => teamsOverlap(sourceTeam, team))) return false
  if (filter.excludedSourceAbilityNames?.includes(source.fact.source.name)) return false
  // Exclusions are fail-closed: a missing property is unknown, not evidence that
  // the source is eligible for the reaction.
  if (
    filter.excludedDamageProperties?.some((property) => damage.properties?.[property] !== false)
  ) {
    return false
  }
  return sameDamageDescriptor(damage, undefined, source, listener)
}

const RESOURCE_PROVIDER_OPERATIONS = new Set<AbilityMechanicResourceOperation>([
  'generates',
  'grants',
  'restores',
  'shares',
])
const RESOURCE_CONSUMER_OPERATIONS = new Set<AbilityMechanicResourceOperation>([
  'uses',
  'consumes',
])

function matchResourceInteractions(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  if (!sameDraftActor(source, candidate)) return []
  const sourceEffects = source.fact.effects.filter(
    (effect) =>
      effect.kind === 'resource_change' && effect.resourceName && effect.resourceOperation,
  )
  const candidateEffects = candidate.fact.effects.filter(
    (effect) =>
      effect.kind === 'resource_change' && effect.resourceName && effect.resourceOperation,
  )
  const matches: MechanicFactMatch[] = []
  for (const sourceEffect of sourceEffects) {
    if (!sourceEffect.resourceName || !sourceEffect.resourceOperation) continue
    for (const candidateEffect of candidateEffects) {
      if (!candidateEffect.resourceName || !candidateEffect.resourceOperation) continue
      if (sourceEffect.resourceName !== candidateEffect.resourceName) continue
      const sourceProvides = RESOURCE_PROVIDER_OPERATIONS.has(sourceEffect.resourceOperation)
      const candidateProvides = RESOURCE_PROVIDER_OPERATIONS.has(candidateEffect.resourceOperation)
      const sourceConsumes = RESOURCE_CONSUMER_OPERATIONS.has(sourceEffect.resourceOperation)
      const candidateConsumes = RESOURCE_CONSUMER_OPERATIONS.has(candidateEffect.resourceOperation)
      if (!((sourceProvides && candidateConsumes) || (sourceConsumes && candidateProvides))) {
        continue
      }
      const provider = sourceProvides ? source : candidate
      const consumer = sourceConsumes ? source : candidate
      const providerOperation = (
        sourceProvides ? sourceEffect.resourceOperation : candidateEffect.resourceOperation
      ) as AbilityMechanicResourceOperation
      const consumerOperation = (
        sourceConsumes ? sourceEffect.resourceOperation : candidateEffect.resourceOperation
      ) as AbilityMechanicResourceOperation
      const conditions = collectConditions([source, candidate])
      matches.push({
        id: `resource_interaction:${source.fact.id}:${candidate.fact.id}:${sourceEffect.resourceName}:${sourceEffect.resourceOperation}:${candidateEffect.resourceOperation}`,
        kind: 'resource_interaction',
        sourceFactId: source.fact.id,
        candidateFactId: candidate.fact.id,
        sourceAbilityName: source.fact.source.name,
        candidateAbilityName: candidate.fact.source.name,
        ...ownerMetadata(source, candidate),
        confidence: confidenceFor([source, candidate], conditions, patchUnknown),
        reason: `${provider.fact.source.name} ${providerOperation} the shared ${sourceEffect.resourceName} resource used by ${consumer.fact.source.name}.`,
        evidenceUrls: evidenceUrls([source, candidate]),
        conditions,
        resourceName: sourceEffect.resourceName,
        resourceProviderAbilityName: provider.fact.source.name,
        resourceConsumerAbilityName: consumer.fact.source.name,
        resourceProviderOperation: providerOperation,
        resourceConsumerOperation: consumerOperation,
      })
    }
  }
  return matches
}

function matchAbilityGrants(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  if (!sameDraftActor(source, candidate)) return []
  const grants = source.fact.effects.filter(
    (effect) =>
      effect.kind === 'ability_grant' && effect.abilityName === candidate.fact.source.name,
  )
  return grants.map((effect, index) => {
    const conditions = collectConditions([source, candidate])
    return {
      id: `ability_grant:${source.fact.id}:${candidate.fact.id}:${effect.abilityName}:${index}`,
      kind: 'ability_grant',
      sourceFactId: source.fact.id,
      candidateFactId: candidate.fact.id,
      sourceAbilityName: source.fact.source.name,
      candidateAbilityName: candidate.fact.source.name,
      ...ownerMetadata(source, candidate),
      confidence: confidenceFor([source, candidate], conditions, patchUnknown),
      reason: `${source.fact.source.name} explicitly grants ${candidate.fact.source.name} to the same drafter.`,
      evidenceUrls: evidenceUrls([source, candidate]),
      conditions,
      grantedAbilityName: candidate.fact.source.name,
    }
  })
}

function matchCooldownInteractions(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
): MechanicFactMatch[] {
  if (!sameDraftActor(source, candidate)) return []
  if (!source.fact.effects.some((effect) => effect.kind === 'cooldown_interaction')) return []
  const resetRelationships = (source.fact.relationships ?? []).filter(
    (relationship) =>
      relationship.kind === 'resets' &&
      relationship.targetAbilityName === candidate.fact.source.name,
  )
  if (resetRelationships.length === 0) return []
  const explicitlyExcluded = (candidate.fact.relationships ?? []).some(
    (relationship) =>
      relationship.kind === 'excludes_reset' &&
      relationship.targetAbilityName === source.fact.source.name,
  )
  if (explicitlyExcluded) return []
  return resetRelationships.map((relationship, index) => {
    const conditions = collectConditions([source, candidate], relationship.conditions ?? [])
    return {
      id: `cooldown_interaction:${source.fact.id}:${candidate.fact.id}:${index}`,
      kind: 'cooldown_interaction',
      sourceFactId: source.fact.id,
      candidateFactId: candidate.fact.id,
      sourceAbilityName: source.fact.source.name,
      candidateAbilityName: candidate.fact.source.name,
      ...ownerMetadata(source, candidate),
      confidence: confidenceFor([source, candidate], conditions, patchUnknown),
      reason: `${source.fact.source.name} explicitly resets the cooldown of ${candidate.fact.source.name}.`,
      evidenceUrls: evidenceUrls([source, candidate]),
      conditions,
      cooldownResetterAbilityName: source.fact.source.name,
      cooldownTargetAbilityName: candidate.fact.source.name,
    }
  })
}

function matchEventReactions(
  source: MechanicFactBinding,
  candidate: MechanicFactBinding,
  patchUnknown: boolean,
  draftedAbilityNames?: ReadonlySet<string>,
): MechanicFactMatch[] {
  if (candidate.fact.trigger.event !== 'damage_dealt') return []
  const filter = candidate.fact.trigger.damageEventFilter
  if (filter) {
    // Pair-rule filters describe the legacy damage_dealt source contract.
    // Generic event listeners may still react to damage produced by an ability
    // whose primary trigger is ability_cast.
    if (source.fact.trigger.event !== 'damage_dealt') return []
    if (
      filter.requiredDraftedAbilityNames?.length &&
      (!draftedAbilityNames ||
        filter.requiredDraftedAbilityNames.some((name) => !draftedAbilityNames.has(name)))
    ) {
      return []
    }
  } else if (
    !candidate.fact.trigger.sourceAttribution ||
    candidate.fact.trigger.sourceAttribution === 'unknown' ||
    // Legacy ability damage facts describe events they emit; they are not also
    // event listeners merely because their trigger carries a damage descriptor.
    candidate.fact.effects.some((effect) => effect.kind === 'damage')
  ) {
    return []
  }

  const sourceDamageDescriptors = source.fact.effects.flatMap((effect) =>
    effect.kind === 'damage' && effect.damage ? [effect.damage] : [],
  )
  if (sourceDamageDescriptors.length === 0 && source.fact.trigger.damage) {
    sourceDamageDescriptors.push(source.fact.trigger.damage)
  }

  const matches: MechanicFactMatch[] = []
  for (const damage of sourceDamageDescriptors) {
    if (filter) {
      if (!matchesDamageEventFilter(damage, source, candidate, filter)) continue
    } else {
      if (damage.attribution !== candidate.fact.trigger.sourceAttribution) continue
      if (!sameDamageDescriptor(damage, candidate.fact.trigger.damage, source, candidate)) {
        continue
      }
    }

    const requiredTargetStatusIds = filter?.requiredTargetStatusIds ?? []
    const statusConditions: MechanicCondition[] = requiredTargetStatusIds.map((statusId) => ({
      kind: 'status',
      statusId,
      state: 'present',
      subject: 'target',
    }))
    const conditions = collectConditions([source, candidate], statusConditions)
    matches.push({
      id: `event_reaction:${source.fact.id}:${candidate.fact.id}:${damage.type}:${damage.mechanism}`,
      kind: 'event_reaction',
      sourceFactId: source.fact.id,
      candidateFactId: candidate.fact.id,
      sourceAbilityName: source.fact.source.name,
      candidateAbilityName: candidate.fact.source.name,
      ...ownerMetadata(source, candidate),
      confidence: confidenceFor([source, candidate], conditions, patchUnknown),
      reason: filter
        ? `Candidate reacts to ${damage.attribution}-attributed ${damage.mechanism} damage on the required target state.`
        : `Candidate listens for damage_dealt events with matching ${damage.attribution} attribution and ${damage.mechanism} delivery.`,
      evidenceUrls: evidenceUrls([source, candidate]),
      conditions,
      event: 'damage_dealt',
      damageEvent: damage,
      damageType: damage.type,
      damageMechanism: damage.mechanism,
      ...(requiredTargetStatusIds.length > 0 ? { requiredTargetStatusIds } : {}),
      ...(filter?.excludedDamageProperties
        ? { excludedDamageProperties: filter.excludedDamageProperties }
        : {}),
    })
  }
  return matches
}

/**
 * Matches reusable mechanical facts without ability-pair allowlists.
 *
 * The function is pure and deterministic. It only emits a match when the
 * relationship is backed by typed facts; missing attribution, status identity,
 * dispel behavior, or recipient selectors never become wildcard matches.
 */
export function matchMechanicFactInteractions(
  input: MatchMechanicFactInteractionsInput,
): MechanicFactMatch[] {
  const draftedAbilityNames = input.draftedAbilityNames
    ? new Set(input.draftedAbilityNames)
    : undefined
  const sourceFacts = input.sourceFacts.filter(
    (binding) => isFactUsable(binding) && isFactInPatch(binding, input.patch),
  )
  const candidateFacts = input.candidateFacts.filter(
    (binding) => isFactUsable(binding) && isFactInPatch(binding, input.patch),
  )
  const output: MechanicFactMatch[] = []

  for (const source of sourceFacts) {
    for (const candidate of candidateFacts) {
      if (source.fact.id === candidate.fact.id) continue
      const patchUnknown =
        hasUnknownPatchBound(source, input.patch) || hasUnknownPatchBound(candidate, input.patch)
      output.push(
        ...matchAbilityDependencies(source, candidate, patchUnknown),
        ...matchResourceInteractions(source, candidate, patchUnknown),
        ...matchAbilityGrants(source, candidate, patchUnknown),
        ...matchCooldownInteractions(source, candidate, patchUnknown),
        ...matchStatusFollowUps(source, candidate, patchUnknown),
        ...matchDispelCounters(source, candidate, patchUnknown),
        ...matchUnitRecipients(source, candidate, patchUnknown),
        ...matchEventReactions(source, candidate, patchUnknown, draftedAbilityNames),
      )
    }
  }

  const unique = new Map<string, MechanicFactMatch>()
  for (const match of output) unique.set(match.id, match)
  return [...unique.values()]
}

/** Convenience adapter for a fully canonical dataset without caller-side metadata. */
export function matchMechanicFactDataset(
  sourceDataset: MechanicFactDataset,
  candidateDataset: MechanicFactDataset,
  ownerSide: MechanicFactOwnerSide = 'friendly',
  patch?: string,
): MechanicFactMatch[] {
  return matchMechanicFactInteractions({
    sourceFacts: sourceDataset.facts.map((fact) => ({ fact, ownerSide })),
    candidateFacts: candidateDataset.facts.map((fact) => ({ fact, ownerSide })),
    patch,
  })
}
