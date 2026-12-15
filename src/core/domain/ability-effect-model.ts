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
  'armor_reduction',
  'magic_resistance_reduction',
  'status_resistance_reduction',
  'healing_reduction',
  'damage_amplification',
  'damage_reduction',
  'attack_damage_reduction',
  'attack_range_reduction',
  'cast_range_reduction',
  'vision_reduction',
  'miss_chance',
  'invisibility',
  'invulnerability',
  'spell_immunity',
  'debuff_immunity',
] as const

export type AbilityStatusType = (typeof ABILITY_STATUS_TYPES)[number]
export type AbilityStatusDisposition = 'buff' | 'debuff' | 'neutral'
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
  dispel?: AbilityDispelClass
  debuffImmunity?: AbilityDebuffImmunityInteraction
  statusResistanceAffectsDuration?: boolean
  stacking?: AbilityStatusStacking
  durationSecondsByLevel?: readonly number[]
}

/** A target-state dependency or bonus that can be composed with a drafted status source. */
export interface AbilityTargetStatusInteraction {
  statusId: string
  relationship: 'requires' | 'benefits'
}
