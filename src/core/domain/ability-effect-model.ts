/**
 * Shared vocabulary for effects that alter a unit's state. Role tags such as
 * hard_cc or steroid are search hints; these facts describe the actual
 * status applied to a target and the exact status another ability can use.
 */
export const ABILITY_STATUS_TYPES = [
  'stun',
  'mini_stun',
  'sleep',
  'root',
  'leash',
  'hex',
  'silence',
  'mute',
  'break',
  'disarm',
  'blind',
  'movement_slow',
  'movement_speed_set',
  'attack_speed_slow',
  'turn_rate_slow',
  'taunt',
  'fear',
  'forced_movement',
  'cyclone',
  'banish',
  'ethereal',
  'trap',
  'shackle',
  'armor_bonus',
  'armor_reduction',
  'magic_resistance_bonus',
  'magic_resistance_reduction',
  'status_resistance_bonus',
  'status_resistance_reduction',
  'healing_reduction',
  'healing_amplification',
  'damage_amplification',
  'damage_reduction',
  'attack_damage_reduction',
  'attack_range_reduction',
  'cast_range_reduction',
  'vision_reduction',
  'vision_bonus',
  'true_sight',
  'miss_chance',
  'evasion',
  'invisibility',
  'invulnerability',
  'spell_immunity',
  'debuff_immunity',
  'movement_speed_bonus',
  'attack_speed_bonus',
  'attack_damage_bonus',
  'attack_range_bonus',
  'critical_strike',
  'cleave',
  'health_regeneration',
  'mana_regeneration',
  'mana_restoration',
  'lifesteal',
  'spell_amplification',
  'damage_block',
  'barrier',
  'mana_burn',
  'cooldown_reduction',
  'mana_cost_reduction',
] as const

export type AbilityStatusType = (typeof ABILITY_STATUS_TYPES)[number]
export type AbilityStatusDisposition = 'buff' | 'debuff' | 'neutral'
export type AbilityStatusTargetTeam = 'ally' | 'enemy' | 'ally_or_enemy'
export type AbilityStatusTargetScope =
  | 'self'
  | 'primary_target'
  | 'allies_in_area'
  | 'enemies_in_area'
  | 'units_in_area'
  | 'controlled_units'
  | 'created_units'
  | 'units_in_path'
  | 'buildings'

/**
 * Families overlap by design. A family selector is an explicit statement that
 * a follow-up works against every member of that family; it is not guessed
 * from role tags and is broader than an exact status/type selector.
 */
export type AbilityStatusFamily =
  | 'crowd_control'
  | 'hard_disable'
  | 'movement_control'
  | 'attack_control'
  | 'cast_control'
  | 'passive_suppression'
  | 'damage_amplification'
  | 'defensive_buff'
  | 'offensive_buff'
  | 'mobility_buff'
  | 'sustain'
  | 'vision'
  | 'resource_control'

const STATUS_FAMILIES: Partial<Record<AbilityStatusType, readonly AbilityStatusFamily[]>> = {
  stun: ['crowd_control', 'hard_disable', 'cast_control', 'attack_control'],
  mini_stun: ['crowd_control', 'hard_disable', 'cast_control', 'attack_control'],
  sleep: ['crowd_control', 'hard_disable', 'cast_control'],
  root: ['crowd_control', 'movement_control'],
  leash: ['crowd_control', 'movement_control'],
  hex: ['crowd_control', 'hard_disable', 'cast_control', 'attack_control'],
  silence: ['crowd_control', 'cast_control'],
  mute: ['crowd_control', 'cast_control'],
  break: ['crowd_control', 'passive_suppression'],
  disarm: ['crowd_control', 'attack_control'],
  blind: ['crowd_control', 'attack_control'],
  movement_slow: ['crowd_control', 'movement_control'],
  movement_speed_set: ['crowd_control', 'movement_control'],
  attack_speed_slow: ['crowd_control', 'attack_control'],
  turn_rate_slow: ['crowd_control', 'movement_control'],
  taunt: ['crowd_control', 'attack_control'],
  fear: ['crowd_control', 'attack_control', 'movement_control'],
  forced_movement: ['crowd_control', 'movement_control'],
  cyclone: ['crowd_control', 'hard_disable', 'movement_control', 'cast_control'],
  banish: ['crowd_control', 'hard_disable', 'movement_control', 'cast_control'],
  trap: ['crowd_control', 'movement_control'],
  shackle: ['crowd_control', 'hard_disable', 'movement_control', 'attack_control'],
  armor_reduction: ['damage_amplification'],
  magic_resistance_reduction: ['damage_amplification'],
  status_resistance_reduction: ['damage_amplification'],
  healing_reduction: ['damage_amplification'],
  damage_amplification: ['damage_amplification'],
  attack_damage_reduction: ['damage_amplification'],
  armor_bonus: ['defensive_buff'],
  magic_resistance_bonus: ['defensive_buff'],
  status_resistance_bonus: ['defensive_buff'],
  damage_reduction: ['defensive_buff'],
  invulnerability: ['defensive_buff'],
  spell_immunity: ['defensive_buff'],
  debuff_immunity: ['defensive_buff'],
  evasion: ['defensive_buff'],
  miss_chance: ['defensive_buff', 'attack_control'],
  damage_block: ['defensive_buff'],
  barrier: ['defensive_buff', 'sustain'],
  movement_speed_bonus: ['mobility_buff'],
  attack_speed_bonus: ['offensive_buff'],
  attack_damage_bonus: ['offensive_buff'],
  attack_range_bonus: ['offensive_buff'],
  critical_strike: ['offensive_buff'],
  cleave: ['offensive_buff'],
  spell_amplification: ['offensive_buff', 'damage_amplification'],
  lifesteal: ['offensive_buff', 'sustain'],
  health_regeneration: ['sustain'],
  mana_regeneration: ['sustain', 'resource_control'],
  mana_restoration: ['sustain', 'resource_control'],
  healing_amplification: ['sustain'],
  true_sight: ['vision'],
  vision_reduction: ['vision'],
  vision_bonus: ['vision'],
  invisibility: ['vision', 'defensive_buff'],
  mana_burn: ['resource_control'],
  cooldown_reduction: ['resource_control'],
  mana_cost_reduction: ['resource_control'],
}

/** Returns all reviewed semantic families that include a concrete status type. */
export function getAbilityStatusFamilies(type: AbilityStatusType): readonly AbilityStatusFamily[] {
  return STATUS_FAMILIES[type] ?? []
}

export type AbilityStatusMagnitudeUnit =
  | 'percent'
  | 'flat'
  | 'seconds'
  | 'units'
  | 'units_per_second'
  | 'damage_per_second'
  | 'health_per_second'
  | 'mana_per_second'
  | 'damage_absorbed'
  | 'mana'
  | 'health'
  | 'stacks'
export type AbilityStatusMagnitudeOperation =
  | 'add'
  | 'multiply'
  | 'set_base'
  | 'set_absolute'
  | 'subtract'

export interface AbilityStatusMagnitude {
  valuesByLevel?: readonly number[]
  unit: AbilityStatusMagnitudeUnit
  operation: AbilityStatusMagnitudeOperation
  perStack?: boolean
  maximumStacks?: number
}

export type AbilityStatusCondition =
  | { kind: 'alt_cast'; state: 'enabled' | 'disabled'; descriptionKey: string }
  | { kind: 'talent'; talentName: string; descriptionKey: string }

/** Basic/strong/death-only are distinct; unknown is never silently upgraded to strong. */
export type AbilityDispelClass = 'basic' | 'strong' | 'death_only' | 'undispellable' | 'unknown'
export type AbilityDebuffImmunityInteraction =
  | 'blocked'
  | 'pierces'
  | 'partially_pierces'
  | 'not_applicable'
  | 'unknown'
export type AbilityStatusStacking =
  | 'additive'
  | 'refresh'
  | 'strongest'
  | 'independent'
  | 'unique_source'
  | 'unknown'

/**
 * One named status applied by an ability mechanic. A single spell can apply
 * several simultaneous statuses, including effects beneficial to its target.
 * Unknown dispel/immunity behavior must stay unknown rather than be guessed.
 */
export interface AbilityStatusFact {
  /** Stable modifier/status identity, e.g. sticky_napalm or nightmare_sleep. */
  id: string
  type: AbilityStatusType
  /** Polarity is from the affected unit's point of view, not the caster's. */
  disposition: AbilityStatusDisposition
  /** Team affected, relative to the ability owner; override for mixed-target spells. */
  targetTeam?: AbilityStatusTargetTeam
  targetScope?: AbilityStatusTargetScope
  dispel?: AbilityDispelClass
  debuffImmunity?: AbilityDebuffImmunityInteraction
  statusResistanceAffectsDuration?: boolean
  stacking?: AbilityStatusStacking
  durationSecondsByLevel?: readonly number[]
  magnitude?: AbilityStatusMagnitude
  conditions?: readonly AbilityStatusCondition[]
}

/**
 * A target-state dependency or bonus. Exactly one selector is used:
 * modifier ID for exact matching, status type for a precise semantic match,
 * or a reviewed family when the interaction genuinely works across that family.
 */
export type AbilityTargetStatusInteraction = {
  relationship: 'requires' | 'benefits'
  /** Optional affected side, relative to the player who drafted the status source. */
  targetTeam?: AbilityStatusTargetTeam
  /** Use when the interaction only works for positive or negative states. */
  disposition?: AbilityStatusDisposition
} & (
  | { statusId: string; statusType?: never; statusFamily?: never }
  | { statusType: AbilityStatusType; statusId?: never; statusFamily?: never }
  | {
      statusFamily: AbilityStatusFamily
      disposition: AbilityStatusDisposition
      statusId?: never
      statusType?: never
    }
)
