import type {
  AbilityStatusFact,
  AbilityStatusFamily,
  AbilityStatusType,
} from './ability-effect-model'
import type {
  AbilityDamageAttribution,
  AbilityDamageMechanism,
  AbilityDamageTargetTeam,
  AbilityDamageType,
  AbilityDamageEventProperties,
  AbilityDamageEventProperty,
  UpgradeKind,
} from './ability-tags'
import type {
  AbilityMechanicKind,
  AbilityMechanicResourceOperation,
  AbilityMechanicTrigger,
  AbilityMechanicUnitType,
  IllusionCopySource,
  InnateAbilityMechanic,
} from './innate-ability-mechanics'

/**
 * Canonical, composable mechanic-fact schema.
 *
 * The existing ability/innate engines remain the runtime source of truth until
 * their incremental migration is complete. This contract provides one shared
 * shape for new reviewed facts and loss-aware adapters from legacy records.
 */
export const MECHANIC_FACT_SCHEMA_VERSION = 1 as const

export const MECHANIC_EVENT_TYPES = [
  'ability_cast',
  'ability_cast_started',
  'ability_cast_completed',
  'ability_cast_interrupted',
  'attack_started',
  'attack_landed',
  'attack_missed',
  'incoming_attack_counted',
  'attack_modifier_applied',
  'critical_strike',
  'on_hit_proc',
  'projectile_created',
  'projectile_launched',
  'projectile_hit',
  'projectile_missed',
  'projectile_destroyed',
  'damage_dealt',
  'damage_received',
  'damage_tick',
  'damage_instance',
  'unit_died',
  'status_applied',
  'status_refreshed',
  'status_stacked',
  'status_expired',
  'status_removed',
  'heal_applied',
  'heal_received',
  'shield_applied',
  'shield_broken',
  'lethal_damage_prevented',
  'channel_started',
  'channel_tick',
  'channel_completed',
  'channel_interrupted',
  'unit_created',
  'aura_tick',
  'unit_controlled',
  'unit_transformed',
  'unit_destroyed',
  'resource_gained',
  'resource_spent',
  'resource_transferred',
  'charge_restored',
  'cooldown_started',
  'cooldown_reduced',
  'cooldown_reset',
  'cooldown_completed',
  'unit_entered_area',
  'unit_left_area',
  'unit_crossed_terrain',
  'unit_became_visible',
  'unit_revealed',
] as const

export type MechanicEventType = (typeof MECHANIC_EVENT_TYPES)[number]

export const MECHANIC_EFFECT_KINDS = [
  'damage',
  'status',
  'heal',
  'shield',
  'movement_speed',
  'attack_speed',
  'attack_damage',
  'critical_strike',
  'attack_range',
  'cast_range',
  'armor',
  'magic_resistance',
  'status_resistance',
  'evasion',
  'miss_chance',
  'spell_amplification',
  'damage_amplification',
  'damage_reduction',
  'survivability',
  'lifesteal',
  'spell_lifesteal',
  'regeneration',
  'invisibility',
  'true_sight',
  'vision',
  'unit_creation',
  'unit_control',
  'aura',
  'attack_modifier',
  'dispel',
  'forced_movement',
  'reposition',
  'projectile',
  'channel',
  'resource_change',
  'cooldown_interaction',
  'ability_grant',
  'area_denial',
  'terrain_interaction',
  'transformation',
  'attack_type_change',
  'dependency',
  'other',
] as const

export type MechanicEffectKind = (typeof MECHANIC_EFFECT_KINDS)[number]

export const MECHANIC_SOURCE_KINDS = [
  'ability',
  'hero_innate',
  'hero_model_adaptation',
  'ability_grant',
  'ability_variant',
] as const

export type MechanicSourceKind = (typeof MECHANIC_SOURCE_KINDS)[number]

export const MECHANIC_SOURCE_ATTRIBUTIONS = [
  'ability_owner',
  'controlled_unit',
  'target',
  'environment',
  'unknown',
] as const

export type MechanicSourceAttribution = (typeof MECHANIC_SOURCE_ATTRIBUTIONS)[number]

export const MECHANIC_UNIT_OWNERSHIPS = [
  'caster',
  'caster_controlled',
  'caster_created',
  'target',
  'target_controlled',
  'neutral',
  'unknown',
] as const

export type MechanicUnitOwnership = (typeof MECHANIC_UNIT_OWNERSHIPS)[number]

export const MECHANIC_TARGET_SCOPES = [
  'self',
  'primary_target',
  'selected_ally',
  'selected_enemy',
  'allies_in_area',
  'enemies_in_area',
  'units_in_area',
  'controlled_units',
  'created_units',
  'units_in_path',
  'buildings',
  'team',
  'global',
  'unknown',
] as const

export type MechanicTargetScope = (typeof MECHANIC_TARGET_SCOPES)[number]

export const MECHANIC_TARGET_TEAMS = [
  'self',
  'ally',
  'enemy',
  'ally_or_enemy',
  'neutral',
  'unknown',
] as const

export type MechanicTargetTeam = (typeof MECHANIC_TARGET_TEAMS)[number]

export const MECHANIC_RELATIONSHIP_KINDS = [
  'requires',
  'benefits_from',
  'applies_to',
  'triggers_on',
  'amplifies',
  'mitigates',
  'counters',
  'cleanses',
  'purges',
  'prevents',
  'creates',
  'empowers',
  'controls',
  'consumes',
  'restores',
  'shares',
  'resets',
  'excludes_reset',
  'stacks_with',
  'overrides',
  'conflicts_with',
  'enables',
] as const

export type MechanicRelationshipKind = (typeof MECHANIC_RELATIONSHIP_KINDS)[number]

export const MECHANIC_EVIDENCE_STATES = [
  'discovered',
  'needs_reproduction',
  'reviewed',
  'verified',
  'stale',
  'rejected',
] as const

export type MechanicEvidenceState = (typeof MECHANIC_EVIDENCE_STATES)[number]

export const MECHANIC_EVIDENCE_CONFIDENCE = ['high', 'medium', 'low', 'unknown'] as const
export type MechanicEvidenceConfidence = (typeof MECHANIC_EVIDENCE_CONFIDENCE)[number]

export const MECHANIC_EVIDENCE_SOURCE_TYPES = [
  'official_game_data',
  'official_patch_note',
  'secondary_reference',
  'reproduced_test',
  'community_report',
  'statistical_observation',
  'internal_note',
] as const

export type MechanicEvidenceSourceType = (typeof MECHANIC_EVIDENCE_SOURCE_TYPES)[number]

export const MECHANIC_ABILITY_DRAFT_AVAILABILITY = [
  'available',
  'unavailable',
  'conditional',
  'unknown',
] as const
export type MechanicAbilityDraftAvailability = (typeof MECHANIC_ABILITY_DRAFT_AVAILABILITY)[number]

export const MECHANIC_UNIT_TYPES = [
  'hero',
  'illusion',
  'hero_illusion',
  'strong_illusion',
  'hero_clone',
  'controlled_summon',
  'controlled_creep',
  'familiar',
  'neutral_creep',
  'ward',
  'building',
  'projectile',
  'other',
] as const
export type MechanicUnitType = (typeof MECHANIC_UNIT_TYPES)[number]

export type MechanicMagnitudeUnit =
  | 'flat'
  | 'percent'
  | 'seconds'
  | 'units'
  | 'units_per_second'
  | 'damage'
  | 'damage_per_second'
  | 'attacks'
  | 'charges'
  | 'mana'
  | 'health'
  | 'stacks'
  | 'none'

export type MechanicMagnitudeOperation = 'add' | 'multiply' | 'set' | 'cap' | 'refresh' | 'reset'

export interface MechanicPatchRange {
  /** First patch for which the fact has been reviewed as valid. */
  verifiedFrom: string
  /** Last reviewed patch; omitted while the fact is considered current. */
  verifiedThrough?: string
}

export type MechanicUnitCopySource = IllusionCopySource | 'unknown'

export interface MechanicTargetSelector {
  team?: MechanicTargetTeam
  scope?: MechanicTargetScope
  unitTypes?: readonly MechanicUnitType[]
  ownership?: MechanicUnitOwnership
  /** Restrict created-illusion interactions to explicitly reviewed copy sources. */
  copySources?: readonly IllusionCopySource[]
  heroOnly?: boolean
  buildingOnly?: boolean
}

export interface MechanicDamageDescriptor {
  type: AbilityDamageType
  mechanism: AbilityDamageMechanism
  attribution: AbilityDamageAttribution | 'target' | 'environment' | 'unknown'
  targetTeam?: AbilityDamageTargetTeam
  /** Explicit event flags; omitted means the damage event property is unknown. */
  properties?: AbilityDamageEventProperties
}

export interface MechanicDamageEventFilter {
  sourceAttribution: AbilityDamageAttribution
  damageMechanisms: readonly AbilityDamageMechanism[]
  targetTeams: readonly AbilityDamageTargetTeam[]
  /** Runtime combat state required on the same target receiving the damage. */
  requiredTargetStatusIds?: readonly string[]
  /** Draft picks that must already belong to this player. */
  requiredDraftedAbilityNames?: readonly string[]
  excludedSourceAbilityNames?: readonly string[]
  /** A source event must explicitly prove these flags are false. */
  excludedDamageProperties?: readonly AbilityDamageEventProperty[]
}

export interface MechanicMagnitude {
  valuesByLevel?: readonly number[]
  unit: MechanicMagnitudeUnit
  operation: MechanicMagnitudeOperation
  perStack?: boolean
  maximumStacks?: number
  minimum?: number
  maximum?: number
}

export type MechanicCondition =
  | {
      kind: 'ability'
      abilityName: string
      state: 'required' | 'excluded' | 'unknown'
    }
  | {
      kind: 'hero_model'
      heroName: string
      state: 'required' | 'excluded' | 'unknown'
    }
  | {
      kind: 'target_hero_model'
      heroName: string
      state: 'required' | 'excluded' | 'unknown'
    }
  | {
      kind: 'upgrade'
      upgrade: UpgradeKind
      state: 'required' | 'excluded' | 'unknown'
    }
  | {
      kind: 'talent'
      talentName: string
      state: 'required' | 'excluded' | 'unknown'
    }
  | {
      kind: 'status'
      statusId: string
      state: 'present' | 'absent' | 'unknown'
      subject: 'source' | 'target' | 'owner' | 'unknown'
    }
  | {
      kind: 'stack_threshold'
      subject: 'source' | 'target' | 'owner'
      comparator: 'gt' | 'gte' | 'lt' | 'lte'
      value: number
    }
  | {
      kind: 'health_threshold'
      subject: 'source' | 'target' | 'owner'
      comparator: 'gt' | 'gte' | 'lt' | 'lte'
      valuePercent: number
    }
  | {
      kind: 'target_property'
      property:
        | 'is_hero'
        | 'is_building'
        | 'is_illusion'
        | 'is_magic_immune'
        | 'is_invulnerable'
        | 'is_visible'
      expected: boolean
    }
  | {
      kind: 'timing'
      relation: 'before' | 'during' | 'after'
      event: MechanicEventType
      withinSeconds?: number
    }

export interface MechanicEffect {
  kind: MechanicEffectKind
  target?: MechanicTargetSelector
  status?: AbilityStatusFact
  damage?: MechanicDamageDescriptor
  dispel?: { strength: 'basic' | 'strong' | 'unknown' }
  magnitude?: MechanicMagnitude
  unitCreation?: {
    unitType: MechanicUnitType
    ownership?: MechanicUnitOwnership
    copySource?: MechanicUnitCopySource
    strong?: boolean
  }
  /** Explicit state transition for a named toggle/form transformation. */
  transformation?: {
    id: string
    state: 'enabled' | 'disabled'
  }
  abilityName?: string
  resourceName?: string
  /** Explicit resource action; missing action remains unknown. */
  resourceOperation?: AbilityMechanicResourceOperation
  cooldownTargetAbilityNames?: readonly string[]
  notes?: string
}

export interface MechanicCounterEvent {
  event: MechanicEventType
  /** Relative actor of the event that advances the counter. */
  sourceAttribution?: MechanicSourceAttribution
  countedMissReasons?: readonly ('evasion' | 'blind' | 'uphill_disadvantage')[]
  requiredUpgrade?: UpgradeKind
}

export interface MechanicEventCounter {
  events: readonly MechanicCounterEvent[]
  requiredCountByLevel?: readonly number[]
  resetsAfterTrigger?: boolean
}

export interface MechanicTrigger {
  event: MechanicEventType
  /** Counter gates are separate from the event that actually resolves the effect. */
  eventCounters?: readonly MechanicEventCounter[]
  sourceAttribution?: MechanicSourceAttribution
  damage?: MechanicDamageDescriptor
  /** Typed listener contract for reusable damage-event reactions. */
  damageEventFilter?: MechanicDamageEventFilter
  triggersOnCastEffect?: boolean
  damageTickIntervalSeconds?: number
  damageTickFirstIntervalSeconds?: number
  damageTickCountByLevel?: readonly number[]
}

export interface MechanicFactSource {
  url?: string
  sourceType: MechanicEvidenceSourceType
  reviewedAt?: string
  notes?: string
}

export interface MechanicEvidence {
  state: MechanicEvidenceState
  confidence: MechanicEvidenceConfidence
  sources: readonly MechanicFactSource[]
  reviewer?: string
  reproductionId?: string
}

export interface MechanicRelationship {
  kind: MechanicRelationshipKind
  targetFactId?: string
  targetAbilityName?: string
  targetStatusId?: string
  targetStatusType?: AbilityStatusType
  targetStatusFamily?: AbilityStatusFamily
  targetStatusDisposition?: 'buff' | 'debuff' | 'neutral'
  targetStatusTeam?: 'ally' | 'enemy' | 'ally_or_enemy'
  conditions?: readonly MechanicCondition[]
  evidenceSourceUrls?: readonly string[]
}

export interface MechanicalFact {
  id: string
  source: {
    kind: MechanicSourceKind
    name: string
    heroName?: string
    variantId?: string
  }
  /** Legacy classification is retained as a traceable migration field. */
  legacyKind?: AbilityMechanicKind
  /** Original trigger label retained because canonical events can be many-to-one. */
  legacyTrigger?: AbilityMechanicTrigger
  /** Original unit selector retained for loss-aware innate-rule matching. */
  legacyUnitType?: AbilityMechanicUnitType
  /** Original Aghanim sub-ability label retained for legacy innate explanations. */
  legacyVariantDisplayName?: string
  /** Original requiredHeroModel check used by the legacy innate selector. */
  legacyRequiredHeroModel?: string
  /** Original strong flag, retained independently of the typed effect projection. */
  legacyStrong?: boolean
  /** Exact source mechanic metadata used by legacy innate selectors. */
  legacyCopySource?: IllusionCopySource
  legacyTargetTeam?: AbilityDamageTargetTeam
  legacyResourceName?: NonNullable<InnateAbilityMechanic['resourceName']>
  legacyResourceOperation?: NonNullable<InnateAbilityMechanic['resourceOperation']>
  legacyTriggersOnCastEffect?: boolean
  legacyDamageType?: AbilityDamageType
  legacyDamageMechanism?: AbilityDamageMechanism
  legacyUpgrade?: UpgradeKind
  legacyVariantAbilityName?: string
  legacyRequiredAbilities?: readonly string[]
  legacyDamageTickIntervalSeconds?: number
  legacyDamageTickCountByLevel?: readonly number[]
  /** Exact legacy InnateRule deduplication identity for cross-engine result parity. */
  legacySelectorIdentity?: string
  patch: MechanicPatchRange
  abilityDraftAvailability: MechanicAbilityDraftAvailability
  trigger: MechanicTrigger
  target?: MechanicTargetSelector
  effects: readonly MechanicEffect[]
  conditions?: readonly MechanicCondition[]
  exclusions?: readonly MechanicCondition[]
  relationships?: readonly MechanicRelationship[]
  /** Human-readable legacy detail that has no lossless typed equivalent yet. */
  notes?: string
  evidence: MechanicEvidence
}

export interface MechanicFactDataset {
  schemaVersion: typeof MECHANIC_FACT_SCHEMA_VERSION
  facts: readonly MechanicalFact[]
  generatedAt?: string
}

export interface MechanicFactValidationIssue {
  path: string
  message: string
  severity: 'error' | 'warning'
}

export interface MechanicFactValidationResult {
  valid: boolean
  issues: readonly MechanicFactValidationIssue[]
}
