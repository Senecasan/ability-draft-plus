import type { AbilityStatusFact, AbilityTargetStatusInteraction } from './ability-effect-model'
import type {
  AbilityDamageAttribution,
  AbilityDamageMechanism,
  AbilityDamageEventProperties,
  AbilityDamageTargetTeam,
  AbilityDamageType,
  UpgradeKind,
} from './ability-tags'

// Mechanical facts about ability behavior: created/affected unit classes, triggers,
// damage delivery, upgrade variants, and model/ability gates. These are deliberately
// separate from broad role tags, which are discovery hints rather than full mechanics.

export type IllusionCopySource =
  | 'caster'
  | 'target'
  | 'enemy_heroes'
  | 'ally_heroes'
  | 'enemy_heroes_crossing_wall'

export type IllusionTargetTeam = AbilityDamageTargetTeam

export const ABILITY_MECHANIC_RESOURCE_OPERATIONS = [
  'generates',
  'grants',
  'restores',
  'shares',
  'uses',
  'consumes',
] as const

export type AbilityMechanicResourceOperation =
  (typeof ABILITY_MECHANIC_RESOURCE_OPERATIONS)[number]

/** Mechanical families used by innate rules and ability research records. */
export type AbilityMechanicKind =
  | 'illusion'
  | 'summon'
  | 'clone'
  | 'damage'
  | 'attack_modifier'
  | 'aura'
  | 'buff'
  | 'debuff'
  | 'heal'
  | 'shield'
  | 'dispel'
  | 'reposition'
  | 'projectile'
  | 'channel'
  | 'transformation'
  | 'ability_grant'
  | 'ability_dependency'
  | 'resource_interaction'
  | 'cooldown_interaction'

/** Unit classes explicitly distinguish clones, illusions, and controlled creeps. */
export type AbilityMechanicUnitType =
  | 'hero'
  | 'hero_illusion'
  | 'strong_illusion'
  | 'hero_clone'
  | 'controlled_summon'
  | 'controlled_creep'
  | 'familiar'
  | 'neutral_creep'
  | 'ward'
  | 'building'
  | 'projectile'
  | 'other'

export type AbilityMechanicEffect =
  | 'movement_speed'
  | 'attack_speed'
  | 'critical_strike'
  | 'attack_damage'
  | 'attack_range'
  | 'lifesteal'
  | 'spell_amplification'
  | 'damage_amplification'
  | 'survivability'
  | 'cooldown_reduction'
  | 'damage'
  | 'heal'
  | 'barrier'
  | 'cleanse'
  | 'purge'
  | 'immunity'
  | 'displacement'
  | 'disable'
  | 'silence'
  | 'root'
  | 'stun'
  | 'slow'
  | 'resource_gain'
  | 'resource_drain'
  | 'ability_unlock'
  | 'vision'

export type AbilityMechanicTrigger =
  | 'cast'
  | 'attack'
  | 'on_hit'
  | 'on_death'
  | 'damage_taken'
  | 'damage_dealt'
  | 'status_applied'
  | 'status_removed'
  | 'status_expired'
  | 'unit_created'
  | 'unit_killed'
  | 'attack_landed'
  | 'attack_missed'
  | 'incoming_attack_counted'
  | 'cast_interrupted'
  | 'channel_interrupted'
  | 'resource_gained'
  | 'resource_spent'
  | 'cooldown_reset'
  | 'aura_tick'
  | 'channel_tick'
  | 'channel_complete'
  | 'crossing_wall'

/** One event source that can advance a shared mechanic counter. */
export type AbilityMechanicEventAttribution =
  | 'ability_owner'
  | 'controlled_unit'
  | 'target'
  | 'environment'
  | 'unknown'

export interface AbilityMechanicCounterEvent {
  event: AbilityMechanicTrigger
  /** Relative event actor; target means the unit targeted by this ability. */
  sourceAttribution?: AbilityMechanicEventAttribution
  /** Exact miss causes that still advance an incoming-attack counter. */
  countedMissReasons?: readonly ('evasion' | 'blind' | 'uphill_disadvantage')[]
  /** Upgrade that adds this event source to the shared counter. */
  requiredUpgrade?: UpgradeKind
}

/** A threshold counter that gates when an ability's mechanic actually resolves. */
export interface AbilityMechanicEventCounter {
  events: readonly AbilityMechanicCounterEvent[]
  requiredCountByLevel?: readonly number[]
  resetsAfterTrigger?: boolean
}

/**
 * A researched mechanical fact about a draftable ability or one of its variants.
 * Optional fields are intentionally explicit: absence means unknown, not false.
 */
export interface InnateAbilityMechanic {
  kind: AbilityMechanicKind
  /** Which unit is copied; this is not the same as who controls the illusion. */
  copySource?: IllusionCopySource
  /** Explicit controller of a created unit; omitted remains unknown. */
  unitOwnership?:
    | 'caster'
    | 'caster_controlled'
    | 'caster_created'
    | 'target'
    | 'target_controlled'
    | 'neutral'
    | 'unknown'
  /** Team of the target for copy or damage mechanics. */
  targetTeam?: IllusionTargetTeam
  /** Strength of the dispel supplied by this ability mechanic. */
  dispelStrength?: 'basic' | 'strong'
  trigger: AbilityMechanicTrigger
  /** Exact unit class affected or created by this mechanic. */
  unitType?: AbilityMechanicUnitType
  /** Unit classes receiving a buff/aura; absence means the recipient is unknown. */
  affectedUnitTypes?: readonly AbilityMechanicUnitType[]
  /** Explicit combat effects supplied to affectedUnitTypes. */
  effects?: readonly AbilityMechanicEffect[]
  /** Named positive/negative statuses this mechanic applies; one mechanic may apply several. */
  statusEffects?: readonly AbilityStatusFact[]
  /** Target statuses this mechanic requires or benefits from. */
  targetStatusInteractions?: readonly AbilityTargetStatusInteraction[]
  /** Shared resource consumed, moved, or otherwise used by the ability. */
  resourceName?: 'stone_remnant' | 'essence' | 'soul' | 'charge' | 'mana' | 'health' | 'other'
  /** Explicit resource action; omission means the action is unknown, not inferred. */
  resourceOperation?: AbilityMechanicResourceOperation
  /** Abilities whose cooldown this ability explicitly cannot reset in Ability Draft. */
  cooldownResetExclusions?: readonly string[]
  /** Whether this ability source triggers effects that listen for on-cast events. */
  triggersOnCastEffect?: boolean
  /** Damage facts remain paired; do not infer missing type/mechanism values. */
  damageType?: AbilityDamageType
  damageMechanism?: AbilityDamageMechanism
  /** Explicit event owner; absence means damage attribution is unknown. */
  damageAttribution?: AbilityDamageAttribution
  /** Explicit flags for event exclusions; omitted values remain unknown. */
  damageEventProperties?: AbilityDamageEventProperties
  /** Interval between repeated damage events, when the source explicitly documents it. */
  damageTickIntervalSeconds?: number
  /** Delay to the first repeated event when it differs from the regular interval. */
  damageTickFirstIntervalSeconds?: number
  /** Tick-event count by ability level (level 1 at index 0); omitted when unknown. */
  damageTickCountByLevel?: readonly number[]
  /** Event sources and thresholds that gate a proc; sources may be upgrade-gated. */
  eventCounters?: readonly AbilityMechanicEventCounter[]
  strong?: boolean
  /** Item upgrade that unlocks this variant. */
  upgrade?: UpgradeKind
  /** Aghanim-granted sub-ability represented by the parent draftable ability. */
  variantAbilityName?: string
  /** Human-readable name for an Aghanim-granted sub-ability. */
  variantDisplayName?: string
  /** Model/ability gates that are required for this variant in Ability Draft. */
  requiredHeroModel?: string
  /** A behavior within an otherwise shared ability grant that is model-restricted. */
  modelRestrictedBehavior?: { requiredHeroModel: string; description: string }
  /** Named transformation controlled by this ability, with its explicit resulting state. */
  transformationId?: string
  transformationState?: 'enabled' | 'disabled'
  requiredAbilities?: readonly string[]
  /** Explicitly excludes mechanics which exist in normal Dota but not Ability Draft. */
  availableInAbilityDraft?: boolean
  verifiedPatch: string
  evidence: string
}

/**
 * Curated, patch-reviewed ability mechanic facts for Ability Draft.
 * The current subset focuses on illusion sources, shared-resource interactions,
 * and ability-granted innate adaptations; it is not a full dossier for every spell.
 */
export const INNATE_ABILITY_MECHANICS: Readonly<Record<string, readonly InnateAbilityMechanic[]>> =
  {
    naga_siren_mirror_image: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Naga_Siren — Mirror Image creates controlled images of the caster.',
      },
    ],
    chaos_knight_phantasm: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        strong: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Chaos_Knight — Phantasm creates strong illusions of the caster.',
      },
      {
        kind: 'illusion',
        copySource: 'ally_heroes',
        trigger: 'cast',
        upgrade: 'scepter',
        variantAbilityName: 'chaos_knight_phantasm',
        variantDisplayName: 'Allied hero illusions',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Chaos_Knight — Scepter creates an illusion of each allied hero.',
      },
    ],
    chaos_knight_chaos_bolt: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'on_hit',
        strong: true,
        upgrade: 'shard',
        requiredAbilities: ['chaos_knight_phantasm'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Chaos_Knight — Shard creates a Phantasm-based illusion on impact; Phantasm must also be drafted.',
      },
    ],
    phantom_lancer_spirit_lance: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'on_hit',
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/phantomlancer — Spirit Lance summons an illusory phantom of the caster.',
      },
    ],
    phantom_lancer_doppelwalk: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/phantomlancer — Doppelganger creates additional doppelgangers of Phantom Lancer.',
      },
    ],
    phantom_lancer_juxtapose: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'attack',
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/phantomlancer — Juxtapose creates illusions of Phantom Lancer on attacks.',
      },
    ],
    shadow_demon_disruption: [
      {
        kind: 'illusion',
        copySource: 'target',
        unitOwnership: 'caster_created',
        targetTeam: 'ally_or_enemy',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Shadow_Demon — Disruption creates illusions of the banished target.',
      },
    ],
    spectre_shadow_step: [
      {
        kind: 'illusion',
        copySource: 'target',
        targetTeam: 'enemy',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Spectre — Shadow Step sends an illusion to the targeted enemy hero.',
      },
      {
        kind: 'illusion',
        copySource: 'enemy_heroes',
        targetTeam: 'enemy',
        trigger: 'cast',
        upgrade: 'scepter',
        variantAbilityName: 'spectre_haunt',
        variantDisplayName: 'Haunt',
        verifiedPatch: '7.42a',
        evidence:
          'https://dota2.fandom.com/wiki/Spectre — Ability Draft unlocks Haunt from Shadow Step with Aghanim’s Scepter.',
      },
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['spectre_spectral_dagger'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — Shadow Step requires Spectral Dagger for its dependent component.',
      },
    ],
    terrorblade_conjure_image: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/terrorblade — Conjure Image creates an illusion of Terrorblade.',
      },
    ],
    terrorblade_reflection: [
      {
        kind: 'illusion',
        copySource: 'enemy_heroes',
        unitOwnership: 'caster_created',
        targetTeam: 'enemy',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/terrorblade — Reflection creates a copy of each enemy hero; these are affected by Dark Unity.',
      },
    ],
    dark_seer_wall_of_replica: [
      {
        kind: 'illusion',
        copySource: 'enemy_heroes_crossing_wall',
        targetTeam: 'enemy',
        trigger: 'crossing_wall',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Dark_Seer — Wall of Replica creates copies of enemy heroes who cross the wall.',
      },
      {
        kind: 'illusion',
        copySource: 'target',
        targetTeam: 'enemy',
        trigger: 'attack',
        upgrade: 'shard',
        variantAbilityName: 'dark_seer_normal_punch',
        variantDisplayName: 'Normal Punch',
        requiredHeroModel: 'darkseer',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2gameru/Dark_Seer — Shard grants Normal Punch, which creates an illusion of the struck enemy hero.',
      },
    ],
    grimstroke_soul_chain: [
      {
        kind: 'illusion',
        copySource: 'target',
        targetTeam: 'enemy',
        trigger: 'cast',
        strong: true,
        upgrade: 'scepter',
        variantAbilityName: 'grimstroke_dark_portrait',
        variantDisplayName: 'Dark Portrait',
        requiredHeroModel: 'grimstroke',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Grimstroke — Ability Draft unlocks strong Dark Portrait from Soulbind with Grimstroke’s model and Aghanim’s Scepter.',
      },
    ],
    bane_fiends_grip: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        upgrade: 'scepter',
        variantAbilityName: 'bane_fiends_grip',
        variantDisplayName: "Fiend's Grip illusions",
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bane — Scepter creates two caster illusions that channel Fiend’s Grip on the same target.',
      },
    ],
    antimage_counterspell: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'on_hit',
        upgrade: 'shard',
        variantAbilityName: 'antimage_counterspell_ally',
        variantDisplayName: 'Counterspell Ally',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Anti-Mage — Counterspell creates an illusion when reflecting a unit-targeted spell; Shard also grants Counterspell Ally, which creates the same caster illusion.',
      },
    ],
    hoodwink_sharpshooter: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        upgrade: 'scepter',
        variantAbilityName: 'hoodwink_decoy',
        variantDisplayName: 'Decoy',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Hoodwink — Ability Draft requires Sharpshooter; Aghanim’s Scepter unlocks Decoy, which creates an illusion of the casting hero.',
      },
    ],
    ringmaster_funhouse_mirror: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'cast',
        availableInAbilityDraft: false,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ringmaster — Funhouse Mirror is a Ringmaster innate souvenir, not a draft-pool ability.',
      },
    ],
    vengefulspirit_command_aura: [
      {
        kind: 'illusion',
        copySource: 'caster',
        trigger: 'on_death',
        strong: true,
        upgrade: 'scepter',
        variantAbilityName: 'vengefulspirit_command_aura',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Vengeful_Spirit — Scepter creates a strong Vengeance illusion when the aura owner dies.',
      },
    ],
    batrider_firefly: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.5,
        damageTickFirstIntervalSeconds: 0.4,
        damageTickCountByLevel: [31, 31, 31, 31],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Batrider — Firefly deals magical spell damage in repeated intervals; the first interval is 0.4 seconds and subsequent intervals are 0.5 seconds, for 31 events over the full duration.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    batrider_flamebreak: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Batrider — Flamebreak applies an initial magical spell damage event to enemies.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 1,
        damageTickCountByLevel: [2, 3, 4, 5],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Batrider — Flamebreak deals magical spell damage in 1-second intervals, starting 1 second after the debuff is applied; duration is 2/3/4/5 seconds by ability level.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['batrider_sticky_napalm'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — Flamebreak requires Sticky Napalm to apply its dependent component in Ability Draft.',
      },
    ],
    beastmaster_summon_razorback: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Beastmaster — Summon Razorback creates a player-controlled summoned creep that attacks for Beastmaster.',
      },
    ],
    brewmaster_primal_split: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Brewmaster — Primal Split creates player-controlled elemental spirits that fight for Brewmaster.',
      },
    ],
    broodmother_spawn_spiderlings: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'on_death',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Broodmother — Spawn Spiderlings creates player-owned Spiderlings when the debuffed target dies.',
      },
    ],
    chen_holy_persuasion: [
      {
        kind: 'summon',
        unitType: 'controlled_creep',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Chen — Holy Persuasion converts a neutral or enemy creep into a unit under Chen’s control.',
      },
    ],
    enchantress_enchant: [
      {
        kind: 'summon',
        unitType: 'controlled_creep',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Enchantress — Enchant converts a neutral creep into an allied controlled unit.',
      },
    ],
    enigma_demonic_conversion: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Enigma — Demonic Conversion summons Eidolons that are under Enigma’s control.',
      },
    ],
    furion_force_of_nature: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Nature%27s_Prophet — Nature’s Call creates Treants under the Prophet’s command.',
      },
    ],
    invoker_forge_spirit_ad: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Invoker — Forge Spirits are player-controlled summoned units.',
      },
    ],
    lycan_shapeshift: [
      {
        kind: 'buff',
        trigger: 'cast',
        affectedUnitTypes: [
          'hero',
          'hero_illusion',
          'hero_clone',
          'controlled_summon',
          'controlled_creep',
          'familiar',
        ],
        effects: ['movement_speed', 'critical_strike'],
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/hero/lycan — Shapeshift grants Lycan and all player-controlled units movement-speed and critical-strike bonuses. The separate slow-immunity wording is not generalized to every controlled unit.',
      },
    ],
    lycan_summon_wolves: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lycan — Summon Wolves creates allied wolf summons that fight for Lycan.',
      },
    ],
    skeleton_king_bone_guard: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Wraith_King — Bone Guard creates skeleton warriors that fight for Wraith King.',
      },
    ],
    undying_tombstone: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'on_death',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Undying — Tombstone creates allied Zombies from enemy deaths within its effect.',
      },
    ],
    visage_summon_familiars: [
      {
        kind: 'summon',
        unitType: 'familiar',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Visage — Summon Familiars creates controllable Familiar units; the Ability Draft notes distinguish their special interactions from ordinary player-controlled units.',
      },
    ],
    warlock_rain_of_chaos: [
      {
        kind: 'summon',
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Warlock — Rain of Chaos summons a controllable Golem that fights for Warlock.',
      },
    ],
    crystal_maiden_crystal_nova: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'crystal_maiden_crystal_nova',
            type: 'movement_slow',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'enemies_in_area',
            stacking: 'refresh',
            durationSecondsByLevel: [4, 4, 4, 4],
            magnitude: { valuesByLevel: [20, 30, 40, 50], unit: 'percent', operation: 'add' },
          },
          {
            id: 'crystal_maiden_crystal_nova',
            type: 'attack_speed_slow',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'enemies_in_area',
            stacking: 'refresh',
            durationSecondsByLevel: [4, 4, 4, 4],
            magnitude: { valuesByLevel: [30, 45, 60, 75], unit: 'flat', operation: 'add' },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Crystal_Maiden — Crystal Nova applies separate movement-speed and attack-speed slow modifiers for 4 seconds; values are 20/30/40/50% and 30/45/60/75 respectively.',
      },
    ],
    crystal_maiden_frostbite: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'crystal_maiden_frostbite',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [1.5, 2, 2.5, 3],
          },
          {
            id: 'crystal_maiden_frostbite',
            type: 'disarm',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [1.5, 2, 2.5, 3],
          },
          {
            id: 'crystal_maiden_frostbite',
            type: 'true_sight',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            debuffImmunity: 'pierces',
            durationSecondsByLevel: [1.5, 2, 2.5, 3],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Crystal_Maiden — Frostbite applies Root and Disarm to the target and grants True Sight over it; the True Sight component affects debuff-immune units. The source labels it dispellable but does not state the exact dispel class, so that remains unknown.',
      },
    ],
    lion_impale: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'lion_impale',
            type: 'stun',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'units_in_path',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [1.3, 1.6, 1.9, 2.2],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lion — Earth Spike (Ability Draft ability name: Lion Impale) stuns enemy units hit by the spike for 1.3/1.6/1.9/2.2 seconds.',
      },
    ],
    lion_voodoo: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'lion_voodoo',
            type: 'hex',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.4, 2.8, 3.2],
          },
          {
            id: 'lion_voodoo',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.4, 2.8, 3.2],
          },
          {
            id: 'lion_voodoo',
            type: 'mute',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.4, 2.8, 3.2],
          },
          {
            id: 'lion_voodoo',
            type: 'disarm',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.4, 2.8, 3.2],
          },
          {
            id: 'lion_voodoo',
            type: 'movement_speed_set',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.4, 2.8, 3.2],
            magnitude: {
              valuesByLevel: [120, 120, 120, 120],
              unit: 'units',
              operation: 'set_base',
            },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lion — Hex applies Hex, Silence, Mute and Disarm, sets base movement speed to 120, and is a strong-dispellable debuff.',
      },
    ],
    lion_mana_drain: [
      {
        kind: 'debuff',
        trigger: 'channel_tick',
        targetTeam: 'enemy',
        resourceName: 'mana',
        statusEffects: [
          {
            id: 'lion_mana_drain_enemy',
            type: 'movement_slow',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            durationSecondsByLevel: [5, 5, 5, 5],
            magnitude: { valuesByLevel: [15, 20, 25, 30], unit: 'percent', operation: 'add' },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lion — Mana Drain slows enemy targets by 15/20/25/30% while channeling; slow increases by 15% when the target has no mana. Exact dispel class is not stated in the source.',
      },
      {
        kind: 'buff',
        trigger: 'channel_tick',
        targetTeam: 'ally',
        resourceName: 'mana',
        statusEffects: [
          {
            id: 'lion_mana_drain_ally',
            type: 'movement_speed_bonus',
            disposition: 'buff',
            targetTeam: 'ally',
            targetScope: 'primary_target',
            durationSecondsByLevel: [5, 5, 5, 5],
            magnitude: { valuesByLevel: [7.5, 10, 12.5, 15], unit: 'percent', operation: 'add' },
          },
          {
            id: 'lion_mana_drain_ally',
            type: 'mana_restoration',
            disposition: 'buff',
            targetTeam: 'ally',
            targetScope: 'primary_target',
            durationSecondsByLevel: [5, 5, 5, 5],
            magnitude: {
              valuesByLevel: [10, 20, 30, 60],
              unit: 'mana_per_second',
              operation: 'add',
            },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lion — Mana Drain can target an allied unit, restoring mana and granting movement-speed bonus at half of the enemy-target values.',
      },
    ],
    shadow_shaman_voodoo: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'shadow_shaman_voodoo',
            type: 'hex',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.3, 2.6, 2.9],
            magnitude: {
              valuesByLevel: [100, 100, 100, 100],
              unit: 'units',
              operation: 'set_base',
            },
          },
          {
            id: 'shadow_shaman_voodoo',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.3, 2.6, 2.9],
          },
          {
            id: 'shadow_shaman_voodoo',
            type: 'mute',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.3, 2.6, 2.9],
          },
          {
            id: 'shadow_shaman_voodoo',
            type: 'disarm',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.3, 2.6, 2.9],
          },
          {
            id: 'shadow_shaman_voodoo',
            type: 'break',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'strong',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2, 2.3, 2.6, 2.9],
            conditions: [
              {
                kind: 'talent',
                talentName: 'Hex Breaks',
                descriptionKey: 'tooltip.innateConditional',
              },
            ],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Shadow_Shaman — Hex applies Silence, Mute, Disarm and a base movement-speed set of 100; it is strong-dispellable. The Break component is conditional on the level-15 Hex Breaks talent.',
      },
    ],
    abaddon_aphotic_shield: [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        dispelStrength: 'strong',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Abaddon — Aphotic Shield applies a strong dispel to its allied target before placing the damage barrier.',
      },
      {
        kind: 'shield',
        trigger: 'cast',
        targetTeam: 'ally',
        statusEffects: [
          {
            id: 'abaddon_aphotic_shield',
            type: 'barrier',
            disposition: 'buff',
            targetTeam: 'ally',
            targetScope: 'primary_target',
            durationSecondsByLevel: [12, 12, 12, 12],
            magnitude: {
              valuesByLevel: [120, 150, 180, 210],
              unit: 'damage_absorbed',
              operation: 'add',
            },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Abaddon — Aphotic Shield places an allied damage barrier absorbing 120/150/180/210 damage for 12 seconds.',
      },
    ],
    oracle_fortunes_end: [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally_or_enemy',
        dispelStrength: 'basic',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Oracle — Fortune’s End applies a basic dispel to the allied target and a basic purge to the enemy target.',
      },
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'oracle_fortunes_end',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            durationSecondsByLevel: [0.5, 1, 1.5, 2],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Oracle — Fortune’s End roots enemy units in its area for 0.5/1/1.5/2 seconds; this is separate from the dispel applied by the ability.',
      },
    ],
    batrider_sticky_napalm: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'sticky_napalm',
            type: 'movement_slow',
            disposition: 'debuff',
            targetScope: 'enemies_in_area',
            stacking: 'additive',
            durationSecondsByLevel: [7, 7, 7, 7],
            magnitude: {
              valuesByLevel: [2, 4, 6, 8],
              unit: 'percent',
              operation: 'add',
              perStack: true,
              maximumStacks: 10,
            },
          },
          {
            id: 'sticky_napalm',
            type: 'turn_rate_slow',
            disposition: 'debuff',
            targetScope: 'enemies_in_area',
            stacking: 'refresh',
            durationSecondsByLevel: [7, 7, 7, 7],
            magnitude: {
              valuesByLevel: [10, 25, 40, 55],
              unit: 'percent',
              operation: 'add',
            },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://www.dota2.com/patches/7.42 and https://www.dota2.com/hero/batrider — 7.42 sets Sticky Napalm to a 7-second duration and 10 maximum stacks; movement slow is 2/4/6/8% per stack and turn-rate slow is a separate 10/25/40/55% component. The official hero page says only Dispellable: Yes, so the exact dispel class is left unknown.',
      },
    ],
    bane_nightmare: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'nightmare_sleep',
            type: 'sleep',
            disposition: 'debuff',
            durationSecondsByLevel: [3, 4, 5, 6],
          },
          {
            id: 'nightmare_forced_movement',
            type: 'forced_movement',
            disposition: 'debuff',
            durationSecondsByLevel: [3, 4, 5, 6],
            conditions: [
              {
                kind: 'alt_cast',
                state: 'disabled',
                descriptionKey: 'tooltip.statusConditions.nightmareAltCast',
              },
            ],
          },
          {
            id: 'nightmare_vision',
            type: 'vision_reduction',
            disposition: 'debuff',
            durationSecondsByLevel: [3, 4, 5, 6],
          },
          {
            id: 'nightmare_invulnerability',
            type: 'invulnerability',
            disposition: 'buff',
            durationSecondsByLevel: [1, 1, 1, 1],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bane — Nightmare applies sleep, a forced-movement component (unless alt-cast disables it), and a brief invulnerability moment to the affected unit.',
      },
    ],
    tinker_rearm: [
      {
        kind: 'ability_grant',
        trigger: 'cast',
        variantAbilityName: 'tinker_keen_conveyance',
        variantDisplayName: 'Keen Conveyance',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Tinker — Keen Conveyance is granted in Ability Draft when Rearm is drafted.',
      },
      {
        kind: 'resource_interaction',
        resourceName: 'charge',
        resourceOperation: 'restores',
        trigger: 'channel_complete',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Tinker — Rearm replenishes one charge to charge-based abilities when its channel completes in Ability Draft.',
      },
    ],
    earth_spirit_boulder_smash: [
      {
        kind: 'resource_interaction',
        resourceName: 'stone_remnant',
        resourceOperation: 'uses',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Earth_Spirit — Boulder Smash can target a Stone Remnant and launch it in the chosen direction.',
      },
    ],
    earth_spirit_geomagnetic_grip: [
      {
        kind: 'resource_interaction',
        resourceName: 'stone_remnant',
        resourceOperation: 'uses',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Earth_Spirit — Geomagnetic Grip can target and pull a Stone Remnant toward Earth Spirit.',
      },
    ],
    earth_spirit_rolling_boulder: [
      {
        kind: 'resource_interaction',
        resourceName: 'stone_remnant',
        resourceOperation: 'consumes',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Earth_Spirit — Rolling Boulder consumes a Stone Remnant to extend the roll and improve its effect.',
      },
    ],
    earth_spirit_magnetize: [
      {
        kind: 'ability_grant',
        trigger: 'cast',
        resourceName: 'stone_remnant',
        resourceOperation: 'grants',
        variantAbilityName: 'earth_spirit_stone_caller',
        variantDisplayName: 'Stone Remnant',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — Stone Remnant is bound to Magnetize in Ability Draft; it is granted to the drafter, and Earth Spirit abilities can use the shared remnant.',
      },
    ],
    monkey_king_wukongs_command: [
      {
        kind: 'ability_grant',
        trigger: 'cast',
        variantAbilityName: 'monkey_king_mischief',
        variantDisplayName: 'Mischief',
        modelRestrictedBehavior: {
          requiredHeroModel: 'monkey_king',
          description: 'Only the Monkey King model can disguise as trees in Ability Draft.',
        },
        verifiedPatch: '7.42a',
        evidence:
          "https://liquipedia.net/dota2/Monkey_King — in Ability Draft, Wukong's Command unlocks Mischief; only the Monkey King model can disguise as trees.",
      },
    ],
    sandking_burrowstrike: [
      {
        kind: 'debuff',
        trigger: 'cast',
        requiredHeroModel: 'sandking',
        targetTeam: 'enemy',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Sand_King — Burrowstrike applies a Caustic Finale debuff to affected enemy units; Caustic Finale is Sand King’s innate in this patch.',
      },
    ],
    venomancer_plague_ward: [
      {
        kind: 'attack_modifier',
        unitType: 'ward',
        trigger: 'attack',
        requiredHeroModel: 'venomancer',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Venomancer — Plague Ward attacks apply Venomancer’s Poison Sting; in Ability Draft this effect requires drafting Venomancer.',
      },
    ],
    skeleton_king_reincarnation: [
      {
        kind: 'summon',
        trigger: 'on_death',
        requiredHeroModel: 'skeletonking',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Wraith_King — Reincarnation summons Wraith King Skeletons on proc; the Ability Draft interaction depends on Wraith King’s Vampiric Spirit innate.',
      },
    ],
    morphling_morph: [
      {
        kind: 'illusion',
        copySource: 'target',
        targetTeam: 'ally_or_enemy',
        trigger: 'cast',
        strong: true,
        upgrade: 'scepter',
        availableInAbilityDraft: false,
        verifiedPatch: '7.42a',
        evidence:
          'https://dota2.fandom.com/wiki/Morphling — Scepter alt-cast creates a strong target illusion; page explicitly says Morph is unavailable in Ability Draft.',
      },
    ],
    troll_warlord_whirling_axes_melee: [
      {
        kind: 'transformation',
        trigger: 'cast',
        requiredHeroModel: 'trollwarlord',
        transformationId: 'battle_stance',
        transformationState: 'enabled',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Troll_Warlord — Whirling Axes (Melee) switches Battle Stance on and changes the Troll Warlord model to melee form; the effect is model-specific.',
      },
      {
        kind: 'debuff',
        trigger: 'status_applied',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'troll_warlord_whirling_axes_blind',
            type: 'blind',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'enemies_in_area',
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Troll_Warlord — Whirling Axes (Melee) applies the exact troll_warlord_whirling_axes_blind status to enemies and causes attacks against blinded units to miss.',
      },
    ],
    troll_warlord_whirling_axes_ranged: [
      {
        kind: 'transformation',
        trigger: 'cast',
        requiredHeroModel: 'trollwarlord',
        transformationId: 'battle_stance',
        transformationState: 'disabled',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Troll_Warlord — Whirling Axes (Ranged) switches Battle Stance off and changes the Troll Warlord model to ranged form; the effect is model-specific.',
      },
    ],
    bounty_hunter_shuriken_toss: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['bounty_hunter_jinada'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — bounty hunter shuriken toss requires bounty hunter jinada to apply its dependent component in Ability Draft.',
      },
    ],
    faceless_void_time_walk: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        upgrade: 'scepter',
        requiredAbilities: ['faceless_void_time_lock'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — faceless void time walk requires faceless void time lock to apply its dependent component in Ability Draft.',
      },
    ],
    gyrocopter_homing_missile: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['gyrocopter_rocket_barrage'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — gyrocopter homing missile requires gyrocopter rocket barrage to apply its dependent component in Ability Draft.',
      },
    ],
    legion_commander_press_the_attack: [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        dispelStrength: 'strong',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Legion_Commander — Press the Attack applies a strong dispel to its unit-targeted allied target. https://dotapractice.com/abilities/legion-commander-press-the-attack — current ability snapshot confirms strong dispel.',
      },
    ],
    legion_commander_duel: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['legion_commander_press_the_attack'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — legion commander duel requires legion commander press the attack to apply its dependent component in Ability Draft.',
      },
    ],
    medusa_mystic_snake: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['medusa_stone_gaze'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — medusa mystic snake requires medusa stone gaze to apply its dependent component in Ability Draft.',
      },
    ],
    mirana_arrow: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['mirana_starfall'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — mirana arrow requires mirana starfall to apply its dependent component in Ability Draft.',
      },
    ],
    pangolier_shield_crash: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['pangolier_swashbuckle'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — pangolier shield crash requires pangolier swashbuckle to apply its dependent component in Ability Draft.',
      },
    ],
    slardar_slithereen_crush: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['slardar_amplify_damage'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — slardar slithereen crush requires slardar amplify damage to apply its dependent component in Ability Draft.',
      },
    ],
    spectre_dispersion: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['spectre_spectral_dagger'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — spectre dispersion requires spectre spectral dagger to apply its dependent component in Ability Draft.',
      },
    ],
    ursa_earthshock: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['ursa_enrage'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — ursa earthshock requires ursa enrage to apply its dependent component in Ability Draft.',
      },
    ],
    venomancer_venomous_gale: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['venomancer_plague_ward'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — venomancer venomous gale requires venomancer plague ward to apply its dependent component in Ability Draft.',
      },
    ],
    winter_wyvern_cold_embrace: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['winter_wyvern_splinter_blast'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — winter wyvern cold embrace requires winter wyvern splinter blast to apply its dependent component in Ability Draft.',
      },
    ],
    abaddon_borrowed_time: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['abaddon_death_coil'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — abaddon borrowed time requires abaddon death coil to apply its dependent component in Ability Draft.',
      },
    ],
    axe_berserkers_call: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['axe_battle_hunger'],
        verifiedPatch: '7.42a',
        evidence:
          "https://liquipedia.net/dota2/Ability_Draft — Axe Berserker's Call requires Battle Hunger to apply its dependent component in Ability Draft.",
      },
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'berserkers_call_taunt',
            type: 'taunt',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'enemies_in_area',
            durationSecondsByLevel: [2.1, 2.4, 2.7, 3],
          },
          {
            id: 'berserkers_call_armor',
            type: 'armor_bonus',
            disposition: 'buff',
            targetTeam: 'ally',
            targetScope: 'self',
            durationSecondsByLevel: [2.1, 2.4, 2.7, 3],
            magnitude: {
              valuesByLevel: [12, 13, 14, 15],
              unit: 'flat',
              operation: 'add',
            },
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          "https://liquipedia.net/dota2/Axe — Berserker's Call taunts nearby enemy units and grants bonus armor to Axe for the same duration.",
      },
    ],
    axe_counter_helix: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'pure',
        damageMechanism: 'conditional',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        targetStatusInteractions: [
          {
            statusId: 'berserkers_call_taunt',
            relationship: 'benefits',
            targetTeam: 'enemy',
            disposition: 'debuff',
          },
          {
            statusId: 'troll_warlord_whirling_axes_blind',
            relationship: 'benefits',
            targetTeam: 'enemy',
            disposition: 'debuff',
          },
        ],
        eventCounters: [
          {
            events: [
              {
                event: 'incoming_attack_counted',
                sourceAttribution: 'target',
                countedMissReasons: ['evasion', 'blind', 'uphill_disadvantage'],
              },
              {
                event: 'attack_landed',
                sourceAttribution: 'ability_owner',
                requiredUpgrade: 'scepter',
              },
            ],
            requiredCountByLevel: [7, 6, 5, 4],
            resetsAfterTrigger: true,
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Axe — Counter Helix deals pure area damage after a level-dependent count of incoming attacks; the Aghanim Scepter attack counter advances simultaneously with incoming attacks. The 7.42 changelog states that incoming attacks which miss Axe due to evasion, blind, or uphill disadvantage still count. https://liquipedia.net/dota2/Taunt — taunted units are forced to attack the taunt source. Therefore the exact Berserker’s Call taunt status is a same-owner enabler for Counter Helix. https://dotapractice.com/abilities/axe-counter-helix — pure damage description and ability values.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    bristleback_bristleback: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['bristleback_quill_spray'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — bristleback bristleback requires bristleback quill spray to apply its dependent component in Ability Draft.',
      },
    ],
    crystal_maiden_freezing_field: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['crystal_maiden_frostbite'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — crystal maiden freezing field requires crystal maiden frostbite to apply its dependent component in Ability Draft.',
      },
    ],
    dark_willow_cursed_crown: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['dark_willow_bramble_maze'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — dark willow cursed crown requires dark willow bramble maze to apply its dependent component in Ability Draft.',
      },
    ],
    drow_ranger_multishot: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['drow_ranger_frost_arrows'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — drow ranger multishot requires drow ranger frost arrows to apply its dependent component in Ability Draft.',
      },
    ],
    earthshaker_fissure: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['earthshaker_aftershock'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — earthshaker fissure requires earthshaker aftershock to apply its dependent component in Ability Draft.',
      },
    ],
    elder_titan_natural_order: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['elder_titan_ancestral_spirit'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — elder titan natural order requires elder titan ancestral spirit to apply its dependent component in Ability Draft.',
      },
    ],
    luna_eclipse: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['luna_lucent_beam'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — luna eclipse requires luna lucent beam to apply its dependent component in Ability Draft.',
      },
    ],
    furion_sprout: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['furion_force_of_nature'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — furion sprout requires furion force of nature to apply its dependent component in Ability Draft.',
      },
    ],
    shadow_shaman_shackles: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['shadow_shaman_mass_serpent_ward'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — shadow shaman shackles requires shadow shaman mass serpent ward to apply its dependent component in Ability Draft.',
      },
      {
        kind: 'channel',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'shadow_shaman_shackles',
            type: 'shackle',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'unknown',
            debuffImmunity: 'blocked',
            durationSecondsByLevel: [2.4, 3, 3.6, 4.2],
          },
        ],
        verifiedPatch: '7.42a',
        evidence:
          'https://dotapractice.com/abilities/shadow-shaman-shackles — Shackles is a channeled bind that prevents the enemy target from moving or attacking for 2.4/3/3.6/4.2 seconds. Exact dispel class is not stated.',
      },
    ],
    spirit_breaker_charge_of_darkness: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['spirit_breaker_greater_bash'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — spirit breaker charge of darkness requires spirit breaker greater bash to apply its dependent component in Ability Draft.',
      },
    ],
    spirit_breaker_nether_strike: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['spirit_breaker_greater_bash'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — spirit breaker nether strike requires spirit breaker greater bash to apply its dependent component in Ability Draft.',
      },
    ],
    undying_flesh_golem: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        requiredAbilities: ['undying_tombstone'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — undying flesh golem requires undying tombstone to apply its dependent component in Ability Draft.',
      },
    ],
    jakiro_dual_breath: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.5,
        damageTickCountByLevel: [10, 10, 10, 10],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Jakiro — Dual Breath deals magical spell damage in 0.5-second intervals, for 10 repeated damage instances.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    jakiro_liquid_fire: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.5,
        damageTickCountByLevel: [10, 10, 10, 10],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Jakiro — Liquid Fire burn deals magical spell damage in 0.5-second intervals, for 10 events over a full debuff duration.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    jakiro_macropyre: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.5,
        damageTickCountByLevel: [21, 21, 21],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Jakiro — Macropyre deals magical spell damage in 0.5-second intervals, starting immediately upon debuff application, over 21 instances.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    kunkka_torrent: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.2,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Kunkka — Torrent deals magical spell damage in repeated 0.2-second intervals; Liquipedia documents 7 (8 with talent) damage instances.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    sandking_sand_storm: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'periodic',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        damageTickIntervalSeconds: 0.2,
        damageTickCountByLevel: [80, 100, 120, 140],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Sand_King and https://liquipedia.net/dota2/Sand_King/Changelogs — Sand Storm deals magical spell damage every 0.2 seconds; the 7.37e duration change set durations to 16/20/24/28 seconds, producing 80/100/120/140 events by ability level.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    zuus_arc_lightning: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        triggersOnCastEffect: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Zeus — Arc Lightning deals direct magical spell damage to enemy units; Static Field applies its additional damage after each bounce. Arc Lightning is listed as Ability Draft-compatible.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    zuus_heavenly_jump: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        triggersOnCastEffect: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Zeus — Heavenly Jump deals direct magical spell damage to its enemy target, then applies Static Field. The Zeus page explicitly lists Heavenly Jump as Ability Draft-compatible.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    zuus_lightning_bolt: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        triggersOnCastEffect: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Zeus — Lightning Bolt deals direct magical spell damage to enemy units; Static Field applies after the hit. Nimbus uses Lightning Bolt values.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    zuus_thundergods_wrath: [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        damageType: 'magical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        damageEventProperties: {
          hp_removal: false,
          no_reflection: false,
          item_source: false,
        },
        targetTeam: 'enemy',
        triggersOnCastEffect: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Zeus — Thundergod’s Wrath deals direct magical spell damage to enemy heroes and triggers Static Field. Nimbus is its Scepter-granted Lightning Bolt component.' +
          ' https://liquipedia.net/dota2/Damage_types — reviewed against the current positive HP Removal and No-reflection source lists; this named ability is not listed as either flagged source. The event is damage from the named ability, not an item proc.',
      },
    ],
    doom_bringer_devour: [
      {
        kind: 'cooldown_interaction',
        trigger: 'cast',
        cooldownResetExclusions: ['tinker_rearm'],
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Ability_Draft — Devour cooldown explicitly cannot be reset with Rearm in Ability Draft. https://liquipedia.net/dota2/Doom.',
      },
    ],
    bristleback_quill_spray: [
      {
        kind: 'ability_dependency',
        trigger: 'cast',
        upgrade: 'shard',
        variantAbilityName: 'bristleback_hairball',
        variantDisplayName: 'Hairball',
        requiredAbilities: ['bristleback_viscous_nasal_goo'],
        triggersOnCastEffect: false,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bristleback — Hairball is the Shard-granted variant unlocked from Quill Spray; Ability Draft also requires Viscous Nasal Goo for the Goo component. Hairball does not trigger on-cast effects.',
      },
      {
        kind: 'damage',
        trigger: 'cast',
        damageType: 'physical',
        damageMechanism: 'direct',
        damageAttribution: 'ability_owner',
        targetTeam: 'enemy',
        targetStatusInteractions: [
          {
            statusType: 'armor_reduction',
            relationship: 'benefits',
            targetTeam: 'enemy',
            disposition: 'debuff',
          },
        ],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bristleback — A normal Quill Spray cast deals physical spell damage to nearby enemy units. https://liquipedia.net/dota2/Damage_types — Physical damage is mitigated by the target’s armor. This fact is scoped to the active cast; Quill Sprays released by Bristleback’s passive are a separate reflected-damage source. Hairball releases Quill Spray before applying Goo, so this relationship concerns a later Quill Spray cast against an already armor-reduced enemy, not the same Hairball sequence.',
      },
    ],
    bristleback_viscous_nasal_goo: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'bristleback_viscous_nasal_goo',
            type: 'armor_reduction',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            debuffImmunity: 'blocked',
            stacking: 'additive',
            durationSecondsByLevel: [5, 5, 5, 5],
            magnitude: {
              valuesByLevel: [1, 2, 3, 4],
              unit: 'flat',
              operation: 'subtract',
              perStack: true,
              maximumStacks: 6,
            },
          },
        ],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bristleback — Viscous Nasal Goo applies an enemy armor-reduction debuff for 5 seconds; its armor reduction increases per stack up to 6 stacks, and the debuff does not pierce debuff immunity. The recorded per-stack values are 1/2/3/4 armor by ability level; dispel strength is omitted because the source only labels it dispellable.',
      },
    ],
    tidehunter_gush: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'tidehunter_gush',
            type: 'armor_reduction',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            stacking: 'refresh',
            durationSecondsByLevel: [4, 4, 4, 4],
            magnitude: {
              valuesByLevel: [3, 4, 5, 6],
              unit: 'flat',
              operation: 'subtract',
            },
          },
        ],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Tidehunter — Gush reduces the primary enemy target’s armor by 3/4/5/6 for 4 seconds; reapplication refreshes duration. Dispel and debuff-immunity behavior are not asserted in this fact.',
      },
    ],
    templar_assassin_meld: [
      {
        kind: 'debuff',
        trigger: 'attack_landed',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'templar_assassin_meld_armor',
            type: 'armor_reduction',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            stacking: 'independent',
            durationSecondsByLevel: [6, 6, 6, 6],
            magnitude: {
              valuesByLevel: [2, 4, 6, 8],
              unit: 'flat',
              operation: 'subtract',
            },
          },
        ],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Lanaya — Meld applies its armor-reduction modifier when the Meld attack lands; base reduction is 2/4/6/8 for 6 seconds, with separate modifier instances having independent durations. Talent bonuses are not folded into the base values.',
      },
    ],
    slardar_corrosive_haze: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'slardar_amplify_damage',
            type: 'armor_reduction',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'primary_target',
            dispel: 'death_only',
            debuffImmunity: 'pierces',
            stacking: 'refresh',
            durationSecondsByLevel: [18, 18, 18],
            magnitude: {
              valuesByLevel: [8, 14, 20],
              unit: 'flat',
              operation: 'subtract',
            },
          },
        ],
        availableInAbilityDraft: false,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Slardar — Corrosive Haze reduces the primary enemy target’s armor by 8/14/20 for 18 seconds, pierces debuff immunity, and is only removed by death.',
      },
    ],
    vengefulspirit_wave_of_terror: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        statusEffects: [
          {
            id: 'vengefulspirit_wave_of_terror',
            type: 'armor_reduction',
            disposition: 'debuff',
            targetTeam: 'enemy',
            targetScope: 'enemies_in_area',
            stacking: 'refresh',
            durationSecondsByLevel: [8, 8, 8, 8],
            magnitude: {
              valuesByLevel: [3, 4, 5, 6],
              unit: 'flat',
              operation: 'subtract',
            },
          },
        ],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Vengeful_Spirit — Wave of Terror applies an 8-second enemy-area armor-reduction debuff of 3/4/5/6; reapplication refreshes duration and updates the reduction. Talent values are not folded into the base values.',
      },
    ],
  }

/** Returns the reviewed mechanics for a candidate ability, if any. */
export function getInnateAbilityMechanics(abilityName: string): readonly InnateAbilityMechanic[] {
  return INNATE_ABILITY_MECHANICS[abilityName] ?? []
}

/** A stable key useful for audits and coverage tests. */
export const INNATE_ABILITY_MECHANIC_NAMES = Object.freeze(Object.keys(INNATE_ABILITY_MECHANICS))
