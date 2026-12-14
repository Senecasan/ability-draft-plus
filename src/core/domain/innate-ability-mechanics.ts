import type {
  AbilityDamageMechanism,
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
  | 'resource_interaction'

/** Unit classes explicitly distinguish clones, illusions, and controlled creeps. */
export type AbilityMechanicUnitType =
  | 'hero'
  | 'hero_illusion'
  | 'strong_illusion'
  | 'hero_clone'
  | 'controlled_summon'
  | 'controlled_creep'
  | 'neutral_creep'
  | 'ward'
  | 'building'
  | 'projectile'
  | 'other'

export type AbilityMechanicTrigger =
  | 'cast'
  | 'attack'
  | 'on_hit'
  | 'on_death'
  | 'damage_taken'
  | 'damage_dealt'
  | 'aura_tick'
  | 'channel_tick'
  | 'crossing_wall'

/**
 * A researched mechanical fact about a draftable ability or one of its variants.
 * Optional fields are intentionally explicit: absence means unknown, not false.
 */
export interface InnateAbilityMechanic {
  kind: AbilityMechanicKind
  /** Which unit is copied; this is not the same as who controls the illusion. */
  copySource?: IllusionCopySource
  /** Team of the target for copy or damage mechanics. */
  targetTeam?: IllusionTargetTeam
  trigger: AbilityMechanicTrigger
  /** Exact unit class affected or created by this mechanic. */
  unitType?: AbilityMechanicUnitType
  /** Shared resource consumed, moved, or otherwise used by the ability. */
  resourceName?: 'stone_remnant' | 'essence' | 'soul' | 'charge' | 'other'
  /** Whether this ability source triggers effects that listen for on-cast events. */
  triggersOnCastEffect?: boolean
  /** Damage facts remain paired; do not infer missing type/mechanism values. */
  damageType?: AbilityDamageType
  damageMechanism?: AbilityDamageMechanism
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
        unitType: 'controlled_summon',
        trigger: 'cast',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Visage — Summon Familiars conjures controllable Familiars to fight for Visage.',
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
    bane_nightmare: [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        verifiedPatch: '7.42a',
        evidence:
          'https://liquipedia.net/dota2/Bane — Nightmare applies the sleep effect; Ability Draft notes let the drafting hero and their illusions attack Nightmare-affected units without waking them.',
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
    ],
    earth_spirit_boulder_smash: [
      {
        kind: 'resource_interaction',
        resourceName: 'stone_remnant',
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
          'https://liquipedia.net/dota2/Monkey_King — in Ability Draft, Wukong\'s Command unlocks Mischief; only the Monkey King model can disguise as trees.',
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
  }

/** Returns the reviewed mechanics for a candidate ability, if any. */
export function getInnateAbilityMechanics(abilityName: string): readonly InnateAbilityMechanic[] {
  return INNATE_ABILITY_MECHANICS[abilityName] ?? []
}

/** A stable key useful for audits and coverage tests. */
export const INNATE_ABILITY_MECHANIC_NAMES = Object.freeze(Object.keys(INNATE_ABILITY_MECHANICS))
