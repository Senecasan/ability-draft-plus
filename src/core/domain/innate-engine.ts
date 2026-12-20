import type {
  AbilityDamageMechanism,
  AbilityDamageTargetTeam,
  AbilityDamageType,
  AbilityTag,
  UpgradeKind,
} from './ability-tags'
import type {
  AbilityMechanicKind,
  AbilityMechanicUnitType,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'

// @DEV-GUIDE: Pure, data-driven matching for model-bound hero innates and separate Ability Draft adaptations.
// Rules are deliberately supplied by the caller: this module contains no
// guessed patch mechanics and does not add a second statistical score layer.

export type InnateModelInteractionScope = 'owner' | 'team' | 'teammates' | 'opponents' | 'all'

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
  /** Hero model that owns this innate; for separate ability-granted AD adaptations this is provenance, not a model gate. */
  heroName: string
  /** Actual hero innates use hero_model. Other scopes represent separate AD adaptations, not exceptions to innate ownership. */
  scope?: 'hero_model' | 'ability_granted' | 'hero_model_adaptation'
  /** Ability Draft abilities that activate a separate ability-granted adaptation for the current drafter. */
  grantedByAbilityNames?: readonly string[]
  /** Explicitly false means the mechanic is unavailable in Ability Draft. */
  availableInAbilityDraft?: boolean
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
  /**
   * Which draft actors' abilities this model-owned rule may affect.
   * Omission is deliberately owner-only; cross-player scopes require reviewed evidence.
   */
  interactionScope?: InnateModelInteractionScope
  /** Human-readable explanation shown alongside a recommendation. */
  reason: string
  /** Patch in which the mechanic was verified, e.g. "7.40c". */
  verifiedPatch: string
  /** Evidence reference or concise provenance note for future review. */
  evidence: string
}

export interface InnateMechanicSelector {
  kind: AbilityMechanicKind
  /** Restrict this mechanic family to specific abilities when it is not unique. */
  abilityNames?: readonly string[]
  copySources?: readonly NonNullable<InnateAbilityMechanic['copySource']>[]
  targetTeams?: readonly NonNullable<InnateAbilityMechanic['targetTeam']>[]
  triggers?: readonly InnateAbilityMechanic['trigger'][]
  unitTypes?: readonly AbilityMechanicUnitType[]
  resourceNames?: readonly NonNullable<InnateAbilityMechanic['resourceName']>[]
  affectedTeams?: readonly AbilityDamageTargetTeam[]
  requiresOnCastEffect?: boolean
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
  /** Display label of the hero model when this match came from the model matrix. */
  modelDisplayName?: string
  /** Actor-scoped identity of the model owner; two players may use the same hero model. */
  modelContextId?: string
  /** Actor who owns the ability matched by this model-owned rule. */
  affectedContextId?: string
  affectedOwnerSide?: InnateModelOwnerSide
  affectedOwnerId?: string
  affectedOwnerRole?: InnateModelOwnerRole
  ownerSide?: InnateModelOwnerSide
  ownerId?: string
  ownerRole?: InnateModelOwnerRole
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
  damageTickIntervalSeconds?: number
  damageTickCountByLevel?: readonly number[]
  scope?: 'hero_model' | 'ability_granted' | 'hero_model_adaptation'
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
  damageTickIntervalSeconds?: number
  damageTickCountByLevel?: readonly number[]
}

/** Exact deduplication identity shared with the canonical innate selector matcher. */
export function getInnateAbilityMechanicMatchKey(mechanic: InnateAbilityMechanic): string {
  return [
    mechanic.kind,
    mechanic.copySource ?? '',
    mechanic.trigger,
    mechanic.unitType ?? '',
    [...(mechanic.affectedUnitTypes ?? [])].sort().join(','),
    [...(mechanic.effects ?? [])].sort().join(','),
    mechanic.damageType ?? '',
    mechanic.damageMechanism ?? '',
    mechanic.resourceName ?? '',
    mechanic.resourceOperation ?? '',
    mechanic.targetTeam ?? '',
    mechanic.triggersOnCastEffect ?? '',
    mechanic.upgrade ?? 'base',
    mechanic.variantAbilityName ?? '',
    [...(mechanic.requiredAbilities ?? [])].sort().join(','),
    mechanic.damageTickIntervalSeconds ?? '',
    [...(mechanic.damageTickCountByLevel ?? [])].join(','),
    JSON.stringify(mechanic.statusEffects ?? []),
    JSON.stringify(mechanic.targetStatusInteractions ?? []),
    mechanic.transformationId ?? '',
    mechanic.transformationState ?? '',
  ].join(':')
}

function ruleMatches(
  rule: InnateRule,
  ability: InnateAbilityCandidate,
  heroName: string | null,
  draftedAbilityNames: ReadonlySet<string>,
): InnateRuleMatch[] {
  if (rule.availableInAbilityDraft === false) return []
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
      if (selector.abilityNames && !selector.abilityNames.includes(ability.abilityName)) continue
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
        selector.resourceNames &&
        (!mechanic.resourceName || !selector.resourceNames.includes(mechanic.resourceName))
      ) {
        continue
      }
      if (
        selector.affectedTeams &&
        (!mechanic.targetTeam || !selector.affectedTeams.includes(mechanic.targetTeam))
      ) {
        continue
      }
      if (selector.requiresOnCastEffect && mechanic.triggersOnCastEffect !== true) continue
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
      if (mechanic.requiredAbilities?.some((required) => !draftedAbilityNames.has(required))) {
        continue
      }

      const mechanicKey = getInnateAbilityMechanicMatchKey(mechanic)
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
        damageTickIntervalSeconds: mechanic.damageTickIntervalSeconds,
        damageTickCountByLevel: mechanic.damageTickCountByLevel,
      })
    }
  }

  return matches
}

/**
 * Evaluate a single model owner's candidate abilities. This function has no
 * player-seat relationship data, so teammate-only and opponent-only rules
 * are intentionally withheld here and are evaluated only by the actor matrix.
 */
function evaluateInnateModifiersForActor(
  args: {
    heroName: string | null
    candidates: readonly InnateAbilityCandidate[]
    rules: readonly InnateRule[]
    draftedAbilityNames?: readonly string[]
  },
  actorRelationValidated: boolean,
): InnateMatch[] {
  const { heroName, candidates, rules } = args
  const draftedAbilityNames = new Set(args.draftedAbilityNames ?? [])
  const applicableRules = rules.filter((rule) =>
    rule.scope === 'ability_granted'
      ? rule.grantedByAbilityNames?.some((name) => draftedAbilityNames.has(name)) === true
      : heroName !== null &&
        rule.heroName === heroName &&
        (actorRelationValidated ||
          (rule.interactionScope !== 'teammates' && rule.interactionScope !== 'opponents')),
  )
  if (applicableRules.length === 0) return []

  const displayNameByAbilityName = new Map(
    candidates.map((candidate) => [candidate.abilityName, candidate.displayName]),
  )
  const matches: InnateMatch[] = []
  const seen = new Set<string>()

  for (const ability of candidates) {
    for (const rule of applicableRules) {
      const ruleMatchesForAbility = ruleMatches(rule, ability, heroName, draftedAbilityNames)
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
          heroName: rule.heroName,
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
              (required) => displayNameByAbilityName.get(required) ?? required.replace(/_/g, ' '),
            ),
          scope: rule.scope ?? 'hero_model',
          damageTickIntervalSeconds: ruleMatch.damageTickIntervalSeconds,
          damageTickCountByLevel: ruleMatch.damageTickCountByLevel,
        })
      }
    }
  }

  return matches
}

/**
 * Evaluate only the supplied model owner's own candidate context. Cross-seat
 * scopes require evaluateInnateModelMatrix, which has validated the actor relationship.
 */
export function evaluateInnateModifiers(args: {
  heroName: string | null
  candidates: readonly InnateAbilityCandidate[]
  rules: readonly InnateRule[]
  draftedAbilityNames?: readonly string[]
}): InnateMatch[] {
  return evaluateInnateModifiersForActor(args, false)
}

/** One concrete hero model evaluated against the current draft-pool candidates. */
export type InnateModelOwnerSide = 'friendly' | 'enemy' | 'unknown'
export type InnateModelOwnerRole = 'self' | 'teammate' | 'opponent' | 'unknown'

export interface InnateModelContext {
  /** Stable identity of this actor/model context; use distinct IDs for different draft seats. */
  contextId?: string
  /** Null when this actor is known but its hero model is not. Such actors may still be targets. */
  heroName: string | null
  heroDisplayName?: string
  ownerSide?: InnateModelOwnerSide
  ownerId?: string
  ownerRole?: InnateModelOwnerRole
  /** Restrict evaluation to this actor's known picks or candidate abilities. */
  candidateAbilityNames?: readonly string[]
  /** Actor-specific prerequisites; omission falls back to the matrix-wide set. */
  draftedAbilityNames?: readonly string[]
}

export interface InnateModelMatrixMatch extends InnateMatch {
  /** Stable actor/model key for the source innate owner. */
  modelContextId: string
  /** Stable actor key for the owner of the affected ability. */
  affectedContextId: string
  affectedOwnerSide?: InnateModelOwnerSide
  affectedOwnerId?: string
  affectedOwnerRole?: InnateModelOwnerRole
  ownerSide?: InnateModelOwnerSide
  ownerId?: string
  ownerRole?: InnateModelOwnerRole
}

function getInnateModelContextId(context: InnateModelContext): string {
  if (context.contextId?.trim()) return context.contextId.trim()
  const modelKey = context.heroName ?? 'unknown-model'
  if (context.ownerId?.trim()) {
    return [context.ownerSide ?? 'unknown', context.ownerId.trim(), modelKey].join(':')
  }
  if (context.ownerSide || context.ownerRole) {
    return [context.ownerSide ?? 'unknown', context.ownerRole ?? 'unknown', modelKey].join(':')
  }
  return modelKey
}

function canModelInteractWithTarget(
  source: InnateModelContext,
  target: InnateModelContext,
  scope: InnateModelInteractionScope,
): boolean {
  const sourceId = getInnateModelContextId(source)
  const targetId = getInnateModelContextId(target)
  const sameActor = sourceId === targetId
  if (scope === 'owner') return sameActor

  const sourceSide = source.ownerSide
  const targetSide = target.ownerSide
  const sidesKnown =
    (sourceSide === 'friendly' || sourceSide === 'enemy') &&
    (targetSide === 'friendly' || targetSide === 'enemy')
  if (!sidesKnown) return false
  if (sameActor) return scope === 'team' || scope === 'all'
  if (scope === 'team' || scope === 'teammates') return sourceSide === targetSide
  if (scope === 'opponents') return sourceSide !== targetSide
  return scope === 'all'
}

/**
 * Evaluate directed model-owner -> ability-owner interactions.
 *
 * A context with no recognized model can still receive an explicitly scoped
 * team/opponent effect when its seat and side are known. Only a recognized
 * model can be a source. Each rule defaults to owner-only; cross-player edges
 * require an explicit, reviewed interactionScope.
 */
export function evaluateInnateModelMatrix(args: {
  modelContexts: readonly InnateModelContext[]
  candidates: readonly InnateAbilityCandidate[]
  rules: readonly InnateRule[]
  draftedAbilityNames?: readonly string[]
}): InnateModelMatrixMatch[] {
  const modelRules = args.rules.filter((rule) => rule.scope !== 'ability_granted')
  const contextsById = new Map<string, InnateModelContext>()
  for (const context of args.modelContexts) {
    const contextId = getInnateModelContextId(context)
    if (!contextsById.has(contextId)) contextsById.set(contextId, context)
  }
  const contexts = [...contextsById.values()]
  const results: InnateModelMatrixMatch[] = []

  for (const source of contexts) {
    if (source.heroName === null) continue
    const modelContextId = getInnateModelContextId(source)
    const sourceRules = modelRules.filter((rule) => rule.heroName === source.heroName)
    for (const rule of sourceRules) {
      const interactionScope = rule.interactionScope ?? 'owner'
      for (const target of contexts) {
        if (!canModelInteractWithTarget(source, target, interactionScope)) continue
        const affectedContextId = getInnateModelContextId(target)
        const allowedAbilityNames =
          target.candidateAbilityNames === undefined
            ? undefined
            : new Set(target.candidateAbilityNames)
        const targetCandidates =
          allowedAbilityNames === undefined
            ? args.candidates
            : args.candidates.filter((candidate) => allowedAbilityNames.has(candidate.abilityName))
        const matches = evaluateInnateModifiersForActor(
          {
            heroName: source.heroName,
            candidates: targetCandidates,
            rules: [rule],
            draftedAbilityNames: source.draftedAbilityNames ?? args.draftedAbilityNames,
          },
          true,
        )
        for (const match of matches) {
          results.push({
            ...match,
            modelContextId,
            affectedContextId,
            matchId: `${modelContextId}->${affectedContextId}:${match.matchId}`,
            ...(source.heroDisplayName ? { modelDisplayName: source.heroDisplayName } : {}),
            ...(source.ownerSide ? { ownerSide: source.ownerSide } : {}),
            ...(source.ownerId ? { ownerId: source.ownerId } : {}),
            ...(source.ownerRole ? { ownerRole: source.ownerRole } : {}),
            ...(target.ownerSide ? { affectedOwnerSide: target.ownerSide } : {}),
            ...(target.ownerId ? { affectedOwnerId: target.ownerId } : {}),
            ...(target.ownerRole ? { affectedOwnerRole: target.ownerRole } : {}),
          })
        }
      }
    }
  }
  return results
}
