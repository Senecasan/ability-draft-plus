import type { InnateRule } from './innate-engine'

// @DEV-GUIDE: Curated, patch-reviewed model-innate interactions.
// Keep this registry conservative: an omitted rule is safer than a false
// positive. Windrun win-rate correlations must never be used as proof here.

export const INNATE_RULES: readonly InnateRule[] = [
  {
    heroName: 'phantomlancer',
    id: 'phantom-lancer-illusory-armaments-illusion-creators',
    innateName: 'Illusory Armaments',
    effect: 'illusion_damage',
    mechanicSelectors: [
      {
        kind: 'illusion',
        copySources: ['caster'],
        reason: 'tooltip.innateReasons.phantomLancerIllusions',
      },
      {
        kind: 'illusion',
        copySources: ['target'],
        targetTeams: ['ally', 'enemy', 'ally_or_enemy'],
        reason: 'tooltip.innateReasons.phantomLancerTargetIllusions',
        conditional: true,
      },
    ],
    reason: 'tooltip.innateReasons.phantomLancerIllusions',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Phantom_Lancer — Illusory Armaments applies to Azwraith illusions when created; this owner-scoped selector covers caster-created illusions.',
  },
  {
    heroName: 'phantomlancer',
    id: 'phantom-lancer-illusory-armaments-allied-hero-illusions',
    innateName: 'Illusory Armaments',
    effect: 'illusion_damage',
    interactionScope: 'teammates',
    mechanicSelectors: [
      {
        kind: 'illusion',
        copySources: ['ally_heroes'],
        reason: 'tooltip.innateReasons.phantomLancerIllusions',
      },
    ],
    reason: 'tooltip.innateReasons.phantomLancerIllusions',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Phantom_Lancer — Illusory Armaments applies to illusions of Azwraith when created; https://liquipedia.net/dota2/Chaos_Knight — Phantasm with Aghanim\'s Scepter creates an illusion of each allied hero, including an allied Phantom Lancer.',
  },
  {
    heroName: 'terrorblade',
    id: 'terrorblade-dark-unity-all-created-illusions',
    innateName: 'Dark Unity',
    effect: 'illusion_damage',
    mechanicSelectors: [{ kind: 'illusion' }],
    reason: 'tooltip.innateReasons.terrorbladeIllusions',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Terrorblade — Dark Unity grants bonus damage to Terrorblade-created illusions, including Reflection illusions.',
  },
  {
    heroName: 'skywrathmage',
    scope: 'ability_granted',
    grantedByAbilityNames: ['skywrath_mage_mystic_flare'],
    id: 'skywrath-shield-of-the-scion-magical-spell-damage',
    innateName: 'Shield of the Scion',
    effect: 'survivability',
    mechanicSelectors: [
      {
        kind: 'damage',
        triggers: ['damage_dealt'],
        damageTypes: ['magical'],
        affectedTeams: ['enemy'],
        requiresOnCastEffect: true,
        reason: 'tooltip.innateReasons.skywrathSpellDamage',
      },
    ],
    reason: 'tooltip.innateReasons.skywrathSpellDamage',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Shield of the Scion is bound to Mystic Flare in Ability Draft and works with the drafter’s abilities that trigger on-cast effects; the Skywrath Mage mechanics page restricts stacks to magical damage instances applied to enemy heroes and excludes sources without on-cast effects.',
  },
  {
    heroName: 'bex',
    id: 'bex-mouth-of-madness-spell-damage-events',
    innateName: 'Mouth of Madness',
    effect: 'spell_damage',
    mechanicSelectors: [
      {
        kind: 'damage',
        triggers: ['damage_dealt'],
        damageMechanisms: ['direct', 'periodic'],
        affectedTeams: ['enemy'],
        reason: 'tooltip.innateReasons.bexSpellDamage',
      },
    ],
    reason: 'tooltip.innateReasons.bexSpellDamage',
    verifiedPatch: '7.42a',
    evidence:
      'https://www.dota2.com/bex — Mouth of Madness is Bex & Bogg’s innate; https://dotafury.gg/en/heroes/bex-bogg — the Ability Draft parameter ABILITY DRAFT SPELL DAMAGE MADNESS is 3. The user directly reproduced Madness from non-native Kunkka Torrent on the Bex model. The exact live stack count per event remains unverified because community reports conflict.',
  },
  {
    heroName: 'bane',
    scope: 'ability_granted',
    grantedByAbilityNames: ['bane_nightmare'],
    id: 'bane-nightmare-attacks-on-sleeping-units',
    innateName: 'Nightmare',
    effect: 'utility',
    abilityNames: ['bane_nightmare'],
    reason: 'tooltip.innateReasons.baneNightmareAttacks',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — drafting Nightmare allows the drafting hero and their illusions to attack Nightmare-affected units without waking them.',
  },
  {
    heroName: 'tinker',
    scope: 'ability_granted',
    grantedByAbilityNames: ['tinker_rearm'],
    id: 'tinker-rearm-grants-keen-conveyance',
    innateName: 'Keen Conveyance',
    effect: 'utility',
    mechanicSelectors: [{ kind: 'ability_grant', abilityNames: ['tinker_rearm'] }],
    reason: 'tooltip.innateReasons.tinkerKeenConveyance',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Keen Conveyance is bound to Rearm and is granted to the player who drafts Rearm.',
  },
  {
    heroName: 'earthspirit',
    scope: 'ability_granted',
    grantedByAbilityNames: ['earth_spirit_magnetize'],
    id: 'earth-spirit-stone-remnant-magnetize-unlock',
    innateName: 'Stone Remnant',
    effect: 'utility',
    mechanicSelectors: [
      { kind: 'ability_grant', abilityNames: ['earth_spirit_magnetize'] },
      { kind: 'resource_interaction', resourceNames: ['stone_remnant'] },
    ],
    reason: 'tooltip.innateReasons.earthSpiritStoneRemnant',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Stone Remnant is bound to Magnetize in Ability Draft; Earth Spirit abilities can utilize the shared Stone Remnant. The Earth Spirit page documents Boulder Smash, Geomagnetic Grip, and Rolling Boulder as remnant interactions.',
  },
  {
    heroName: 'monkey_king',
    scope: 'ability_granted',
    grantedByAbilityNames: ['monkey_king_wukongs_command'],
    id: 'monkey-king-mischief-wukongs-command-unlock',
    innateName: 'Mischief',
    effect: 'utility',
    mechanicSelectors: [{ kind: 'ability_grant', abilityNames: ['monkey_king_wukongs_command'] }],
    reason: 'tooltip.innateReasons.monkeyKingMischief',
    verifiedPatch: '7.42a',
    evidence:
      "https://liquipedia.net/dota2/Ability_Draft — drafting Wukong's Command grants Mischief to the drafter; only the Monkey King model can disguise as trees.",
  },
  {
    heroName: 'beastmaster',
    id: 'beastmaster-inner-beast-player-controlled-units',
    innateName: 'Inner Beast',
    effect: 'summon_attack_speed',
    mechanicSelectors: [
      {
        kind: 'summon',
        unitTypes: ['controlled_summon', 'controlled_creep'],
        reason: 'tooltip.innateReasons.beastmasterSummons',
      },
      {
        kind: 'illusion',
        reason: 'tooltip.innateReasons.beastmasterSummons',
      },
    ],
    reason: 'tooltip.innateReasons.beastmasterSummons',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Beastmaster — Inner Beast grants attack speed to Beastmaster and units under his control; the aura also affects his illusions. The selectors distinguish controlled summons/creeps from unrelated summon-tagged abilities.',
  },
  {
    heroName: 'trollwarlord',
    id: 'troll-warlord-battle-stance-whirling-axes',
    innateName: 'Battle Stance',
    effect: 'utility',
    mechanicSelectors: [
      {
        kind: 'transformation',
        abilityNames: ['troll_warlord_whirling_axes_melee', 'troll_warlord_whirling_axes_ranged'],
        reason: 'tooltip.innateReasons.trollBattleStanceAxes',
      },
    ],
    reason: 'tooltip.innateReasons.trollBattleStanceAxes',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Troll_Warlord — Battle Stance is Troll Warlord’s innate; Whirling Axes (Ranged) switches it off and Whirling Axes (Melee) switches it on. Both Whirling Axes are independently draftable.',
  },
  {
    heroName: 'visage',
    scope: 'ability_granted',
    grantedByAbilityNames: ['visage_summon_familiars'],
    id: 'visage-silent-as-the-grave-familiars',
    innateName: 'Silent as the Grave',
    effect: 'mobility',
    mechanicSelectors: [
      {
        kind: 'summon',
        unitTypes: ['familiar'],
        reason: 'tooltip.innateReasons.visageFamiliars',
      },
    ],
    reason: 'tooltip.innateReasons.visageFamiliars',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Visage — Silent as the Grave’s movement/flying buff affects Familiars only in Ability Draft; all drafted hero models gain flying vision, while other controlled units do not receive the Familiar buff.',
  },
  {
    heroName: 'sandking',
    id: 'sand-king-caustic-finale-burrowstrike',
    innateName: 'Caustic Finale',
    effect: 'spell_damage',
    mechanicSelectors: [
      {
        kind: 'debuff',
        abilityNames: ['sandking_burrowstrike'],
        triggers: ['cast'],
        reason: 'tooltip.innateReasons.sandKingCausticFinale',
      },
    ],
    reason: 'tooltip.innateReasons.sandKingCausticFinale',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Sand_King — Burrowstrike applies Caustic Finale to affected enemies; Caustic Finale is the Sand King model’s innate.',
  },
  {
    heroName: 'venomancer',
    id: 'venomancer-poison-sting-plague-ward',
    innateName: 'Poison Sting',
    effect: 'spell_damage',
    mechanicSelectors: [
      {
        kind: 'attack_modifier',
        unitTypes: ['ward'],
        triggers: ['attack'],
        reason: 'tooltip.innateReasons.venomancerPoisonSting',
      },
    ],
    reason: 'tooltip.innateReasons.venomancerPoisonSting',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Venomancer — Plague Ward attacks apply Poison Sting; this Ability Draft interaction requires the Venomancer model.',
  },
  {
    heroName: 'skeletonking',
    id: 'wraith-king-vampiric-spirit-reincarnation',
    innateName: 'Vampiric Spirit',
    effect: 'utility',
    mechanicSelectors: [
      {
        kind: 'summon',
        abilityNames: ['skeleton_king_reincarnation'],
        triggers: ['on_death'],
        reason: 'tooltip.innateReasons.wraithKingVampiricSpirit',
      },
    ],
    reason: 'tooltip.innateReasons.wraithKingVampiricSpirit',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Wraith_King — Reincarnation summons Wraith King Skeletons on proc; the Ability Draft interaction relies on Wraith King’s Vampiric Spirit innate.',
  },
  {
    heroName: 'zeus',
    id: 'zeus-static-field-ability-draft-lightning-spells',
    innateName: 'Static Field',
    effect: 'spell_damage',
    abilityNames: [
      'zuus_arc_lightning',
      'zuus_lightning_bolt',
      'zuus_heavenly_jump',
      'zuus_thundergods_wrath',
    ],
    reason: 'tooltip.innateReasons.zeusStaticField',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Zeus — Static Field applies to Arc Lightning, Lightning Bolt, Heavenly Jump, Nimbus, and Thundergod’s Wrath; the Zeus page explicitly lists Heavenly Jump in Ability Draft. Nimbus is granted by Thundergod’s Wrath with Aghanim’s Scepter; its Lightning Bolt component requires Lightning Bolt to be drafted. https://liquipedia.net/dota2/Ability_Draft.',
  },
  {
    heroName: 'lonedruid',
    id: 'lone-druid-summon-spirit-bear-savage-roar',
    innateName: 'Summon Spirit Bear',
    effect: 'utility',
    abilityNames: ['lone_druid_savage_roar'],
    reason: 'tooltip.innateReasons.loneDruidSavageRoar',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Savage Roar must also be drafted for the Spirit Bear to gain the ability when the Lone Druid model is selected.',
  },
  {
    heroName: 'lonedruid',
    id: 'lone-druid-summon-spirit-bear-spirit-link',
    innateName: 'Summon Spirit Bear',
    effect: 'survivability',
    abilityNames: ['lone_druid_spirit_link'],
    reason: 'tooltip.innateReasons.loneDruidSpiritLink',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Spirit Link affects only the drafted hero and the innate Spirit Bear, not other player-controlled units.',
  },

  {
    heroName: 'facelessvoid',
    scope: 'hero_model_adaptation',
    id: 'faceless-void-chronosphere-model-immunity',
    innateName: 'Chronosphere model protection',
    effect: 'utility',
    abilityNames: ['faceless_void_chronosphere'],
    reason: 'tooltip.innateReasons.facelessVoidChronosphere',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Ability_Draft — Faceless Void can move inside any Chronosphere; its haste effect is limited to the drafting hero and their units. https://liquipedia.net/dota2/Faceless_Void — Faceless Void and its illusions are immune to the Chronosphere disable component.',
  },
]

// Lina's current innate is Slow Burn. It adds spell damage over time, but the
// current ability-tag vocabulary does not distinguish magical spell damage
// from physical/pure damage. Do not match every nuke until the data pipeline
// can express and validate the required damage-type mechanic.
