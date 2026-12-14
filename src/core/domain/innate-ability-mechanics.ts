import type { AbilityUpgrade } from './ability-tags'

// Mechanical facts about what an ability actually creates. This is deliberately
// separate from broad role tags: "illusion" is not one interchangeable unit
// class, and hero-model innates can care about who is copied or who created it.

export type IllusionCopySource =
  | 'caster'
  | 'target'
  | 'enemy_heroes'
  | 'ally_heroes'
  | 'enemy_heroes_crossing_wall'

export type IllusionTargetTeam = 'ally' | 'enemy' | 'ally_or_enemy'
export type AbilityMechanicTrigger = 'cast' | 'attack' | 'on_hit' | 'on_death' | 'crossing_wall'

export interface InnateAbilityMechanic {
  kind: 'illusion'
  /** Which unit is copied; this is not the same as who controls the illusion. */
  copySource: IllusionCopySource
  targetTeam?: IllusionTargetTeam
  trigger: AbilityMechanicTrigger
  strong?: boolean
  /** Item upgrade that unlocks this variant. */
  upgrade?: AbilityUpgrade
  /** Aghanim-granted sub-ability represented by the parent draftable ability. */
  variantAbilityName?: string
  /** Model/ability gates that are required for this variant in Ability Draft. */
  requiredHeroModel?: string
  requiredAbilities?: readonly string[]
  /** Explicitly excludes mechanics which exist in normal Dota but not Ability Draft. */
  availableInAbilityDraft?: boolean
  verifiedPatch: string
  evidence: string
}

const LIQUIPEDIA_ILLUSIONS = 'https://liquipedia.net/dota2/Illusions'

/**
 * Patch-reviewed illusion sources for the current Ability Draft vocabulary.
 * Entries describe the mechanic, including upgrade-only variants; they do not
 * claim that every illusion receives every hero innate.
 */
export const INNATE_ABILITY_MECHANICS: Readonly<Record<string, readonly InnateAbilityMechanic[]>> = {
  naga_siren_mirror_image: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Naga_Siren — Mirror Image creates controlled images of the caster.',
    },
  ],
  chaos_knight_phantasm: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'cast',
      strong: true,
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Chaos_Knight — Phantasm creates strong illusions of the caster.',
    },
    {
      kind: 'illusion',
      copySource: 'ally_heroes',
      trigger: 'cast',
      upgrade: 'scepter',
      variantAbilityName: 'chaos_knight_phantasm',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Chaos_Knight — Scepter creates an illusion of each allied hero.',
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
      evidence: 'https://liquipedia.net/dota2/Chaos_Knight — Shard creates a Phantasm-based illusion on impact; Phantasm must also be drafted.',
    },
  ],
  phantom_lancer_spirit_lance: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'on_hit',
      verifiedPatch: '7.42a',
      evidence: 'https://www.dota2.com/hero/phantomlancer — Spirit Lance summons an illusory phantom of the caster.',
    },
  ],
  phantom_lancer_doppelwalk: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://www.dota2.com/hero/phantomlancer — Doppelganger creates additional doppelgangers of Phantom Lancer.',
    },
  ],
  phantom_lancer_juxtapose: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'attack',
      verifiedPatch: '7.42a',
      evidence: 'https://www.dota2.com/hero/phantomlancer — Juxtapose creates illusions of Phantom Lancer on attacks.',
    },
  ],
  shadow_demon_disruption: [
    {
      kind: 'illusion',
      copySource: 'target',
      targetTeam: 'ally_or_enemy',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Shadow_Demon — Disruption creates illusions of the banished target.',
    },
  ],
  spectre_shadow_step: [
    {
      kind: 'illusion',
      copySource: 'target',
      targetTeam: 'enemy',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Spectre — Shadow Step sends an illusion to the targeted enemy hero.',
    },
  ],
  spectre_haunt: [
    {
      kind: 'illusion',
      copySource: 'enemy_heroes',
      targetTeam: 'enemy',
      trigger: 'cast',
      upgrade: 'scepter',
      variantAbilityName: 'spectre_haunt',
      requiredAbilities: ['spectre_shadow_step'],
      verifiedPatch: '7.42a',
      evidence: 'https://dota2.fandom.com/wiki/Spectre — Ability Draft unlocks Haunt from Shadow Step with Aghanim’s Scepter.',
    },
  ],
  terrorblade_conjure_image: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://www.dota2.com/hero/terrorblade — Conjure Image creates an illusion of Terrorblade.',
    },
  ],
  terrorblade_reflection: [
    {
      kind: 'illusion',
      copySource: 'enemy_heroes',
      targetTeam: 'enemy',
      trigger: 'cast',
      verifiedPatch: '7.42a',
      evidence: 'https://www.dota2.com/hero/terrorblade — Reflection creates a copy of each enemy hero; these are affected by Dark Unity.',
    },
  ],
  dark_seer_wall_of_replica: [
    {
      kind: 'illusion',
      copySource: 'enemy_heroes_crossing_wall',
      targetTeam: 'enemy',
      trigger: 'crossing_wall',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Dark_Seer — Wall of Replica creates copies of enemy heroes who cross the wall.',
    },
    {
      kind: 'illusion',
      copySource: 'target',
      targetTeam: 'enemy',
      trigger: 'attack',
      upgrade: 'shard',
      variantAbilityName: 'dark_seer_normal_punch',
      requiredHeroModel: 'darkseer',
      requiredAbilities: ['dark_seer_wall_of_replica'],
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2gameru/Dark_Seer — Shard grants Normal Punch, which creates an illusion of the struck enemy hero.',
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
      requiredHeroModel: 'grimstroke',
      requiredAbilities: ['grimstroke_soul_chain'],
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Grimstroke — Ability Draft unlocks strong Dark Portrait from Soulbind with Grimstroke’s model and Aghanim’s Scepter.',
    },
  ],
  bane_fiends_grip: [
    {
      kind: 'illusion',
      copySource: 'caster',
      trigger: 'cast',
      upgrade: 'scepter',
      variantAbilityName: 'bane_fiends_grip',
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Bane — Scepter creates two caster illusions that channel Fiend’s Grip on the same target.',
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
      evidence: 'https://liquipedia.net/dota2/Vengeful_Spirit — Scepter creates a strong Vengeance illusion when the aura owner dies.',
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
      evidence: 'https://dota2.fandom.com/wiki/Morphling — Scepter alt-cast creates a strong target illusion; page explicitly says Morph is unavailable in Ability Draft.',
    },
  ],
}

/** Returns the reviewed mechanics for a candidate ability, if any. */
export function getInnateAbilityMechanics(abilityName: string): readonly InnateAbilityMechanic[] {
  return INNATE_ABILITY_MECHANICS[abilityName] ?? []
}

/** A stable key useful for audits and coverage tests. */
export const INNATE_ABILITY_MECHANIC_NAMES = Object.freeze(Object.keys(INNATE_ABILITY_MECHANICS))
