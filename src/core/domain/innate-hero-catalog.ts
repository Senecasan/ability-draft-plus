// @DEV-GUIDE: Patch-reviewed catalogue of hero-model innate abilities.
// This is an inventory only: it does not imply that an innate modifies every
// drafted ability. Mechanical interactions belong in INNATE_RULES and require
// their own verified selectors. Keep heroName aligned with hero_meta.json.
// Innate names use the secondary catalogue below; 7.42a patch notes were reviewed.

export interface InnateHeroProfile {
  /** Hero internal name used by hero_meta.json. */
  heroName: string
  /** Display name of the hero's innate ability. */
  innateName: string
  /** Latest patch in which the full inventory was reviewed. */
  verifiedPatch: '7.42a'
  /** Provenance for the innate name and current patch review. */
  evidence: string
  /**
   * Community-reported Ability Draft ability IDs for a pending model; not verified
   * by in-client evidence.
   */
  draftableAbilityNames?: readonly string[]
  /** Generated/runtime assets that still prevent end-to-end support. */
  blockingArtifacts?: readonly (
    | 'hero_metadata'
    | 'hero_database'
    | 'ability_classifier'
    | 'ability_tags'
    | 'hero_model_templates'
  )[]
}

const SENSEOS_CATALOG_EVIDENCE =
  'https://senseos.gg/guides/dota-2/innates-and-talents/ — secondary consolidated catalogue; 7.42a patch notes reviewed 2026-12-13.'

export const INNATE_HERO_CATALOG: readonly InnateHeroProfile[] = [
  {
    heroName: 'abaddon',
    innateName: 'Withering Mist',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'alchemist',
    innateName: "Greevil's Greed",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'ancientapparition',
    innateName: 'Bone Chill',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'antimage',
    innateName: 'Persecutor',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'arc_warden',
    innateName: 'Runic Infusion',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'axe',
    innateName: 'One Man Army',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'bane',
    innateName: 'Ichor of Nyctasha',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'batrider',
    innateName: 'Smoldering Resin',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'beastmaster',
    innateName: 'Inner Beast',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'bloodseeker',
    innateName: 'Sanguivore',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'bountyhunter',
    innateName: 'Big Game Hunter',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'brewmaster',
    innateName: 'Liquid Courage',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'bristleback',
    innateName: 'Prickly',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'broodmother',
    innateName: "Spider's Milk",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'centaur',
    innateName: 'Horsepower',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'chaosknight',
    innateName: 'Ahead, Armageddon',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'chen',
    innateName: 'Zealot',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'clinkz',
    innateName: 'Infernal Shred',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'rattletrap',
    innateName: 'Armor Power',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'crystalmaiden',
    innateName: 'Glacial Guard',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'darkseer',
    innateName: 'Quick Wit',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'darkwillow',
    innateName: 'Pixie Dust',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'dawnbreaker',
    innateName: 'Break of Dawn',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'dazzle',
    innateName: 'Weave',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'deathprophet',
    innateName: 'Witchcraft',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'disruptor',
    innateName: 'Electromagnetic Repulsion',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'doombringer',
    innateName: 'Lvl ? Pain',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'dragonknight',
    innateName: 'Dragon Blood',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'drowranger',
    innateName: 'Precision Aura',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'earthspirit',
    innateName: 'Stone Remnant',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'earthshaker',
    innateName: 'Slugger',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'eldertitan',
    innateName: 'Momentum',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'emberspirit',
    innateName: 'Immolation',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'enchantress',
    innateName: 'Rabble-Rouser',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'enigma',
    innateName: 'Event Horizon',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'facelessvoid',
    innateName: 'Distortion Field',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'grimstroke',
    innateName: 'Ink Trail',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'gyrocopter',
    innateName: 'Afterburner',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'hoodwink',
    innateName: 'Mistwoods Wayfarer',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'huskar',
    innateName: 'Blood Magic',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'invoker',
    innateName: 'Invoke',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'wisp',
    innateName: 'Equilibrium',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'jakiro',
    innateName: 'Double Trouble',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'juggernaut',
    innateName: 'Bladeform',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'keeperofthelight',
    innateName: 'Bright Speed',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'kez',
    innateName: 'Switch Discipline',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'kunkka',
    innateName: "Admiral's Rum",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'largo',
    innateName: 'Encore',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'legioncommander',
    innateName: 'Outfight Them!',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'leshrac',
    innateName: 'Defilement',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lich',
    innateName: 'Sacrifice',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lifestealer',
    innateName: 'Ghoul Frenzy',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lina',
    innateName: 'Slow Burn',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lion',
    innateName: 'To Hell and Back',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lonedruid',
    innateName: 'Summon Spirit Bear',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'luna',
    innateName: 'Lunar Blessing',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'lycan',
    innateName: 'Pack Hunter',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'magnataur',
    innateName: 'Solid Core',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'marci',
    innateName: 'Special Delivery',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'mars',
    innateName: 'Dauntless',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'medusa',
    innateName: 'Mana Shield',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'meepo',
    innateName: 'Geomancy',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'mirana',
    innateName: 'Celestial Quiver',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'monkey_king',
    innateName: 'Mischief',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'morphling',
    innateName: 'Ebb and Flow',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'muerta',
    innateName: 'Supernatural',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'nagasiren',
    innateName: 'Eelskin',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'furion',
    innateName: 'Spirit of the Forest',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'necrolyte',
    innateName: 'Sadist',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'nightstalker',
    innateName: 'Hunter in the Night',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'nyxassassin',
    innateName: 'Scarab Metabolism',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'ogremagi',
    innateName: 'Dumb Luck',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'omniknight',
    innateName: 'Degen Aura',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'oracle',
    innateName: 'Prognosticate',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'obsidiandestroyer',
    innateName: 'Essence Flux',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'pangolier',
    innateName: 'Fortune Favors the Bold',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'phantomassassin',
    innateName: 'Blur',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'phantomlancer',
    innateName: 'Illusory Armaments',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'phoenix',
    innateName: 'Dying Light',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'primal_beast',
    innateName: 'Colossal',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'puck',
    innateName: 'Puckish',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'pudge',
    innateName: 'Flesh Heap',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'pugna',
    innateName: 'Oblivion Savant',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'queenofpain',
    innateName: 'Succubus',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'razor',
    innateName: 'Unstable Current',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'riki',
    innateName: 'Backstab',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'ringmaster',
    innateName: 'Dark Carnival Barker',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'rubick',
    innateName: 'Curiosity',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'sandking',
    innateName: 'Caustic Finale',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'shadowdemon',
    innateName: 'Menace',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'nevermore',
    innateName: 'Necromastery',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'shadowshaman',
    innateName: 'Fowl Play',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'silencer',
    innateName: 'Suffer In Silence',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'skywrathmage',
    innateName: 'Shield of the Scion',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'slardar',
    innateName: 'Seaborn Sentinel',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'slark',
    innateName: 'Essence Shift',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'snapfire',
    innateName: 'Boomstick',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'sniper',
    innateName: 'Keen Scope',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'spectre',
    innateName: 'Desolate',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'spiritbreaker',
    innateName: 'Empowering Haste',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'stormspirit',
    innateName: 'Galvanized',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'sven',
    innateName: 'Wrath of God',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'techies',
    innateName: 'M.A.D.',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'templarassassin',
    innateName: 'Inner Peace',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'terrorblade',
    innateName: 'Dark Unity',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'tidehunter',
    innateName: "Leviathan's Catch",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'shredder',
    innateName: 'Exposure Therapy',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'tinker',
    innateName: 'Eureka!',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'tiny',
    innateName: 'Insurmountable',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'treant',
    innateName: "Nature's Guise",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'trollwarlord',
    innateName: 'Battle Stance',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'tusk',
    innateName: 'Bitter Chill',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'abyssalunderlord',
    innateName: 'Invading Force',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'undying',
    innateName: 'Ceaseless Dirge',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'ursa',
    innateName: 'Maul',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'vengefulspirit',
    innateName: 'Retribution',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'venomancer',
    innateName: 'Poison Sting',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'viper',
    innateName: 'Predator',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'visage',
    innateName: 'Silent as the Grave',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'voidspirit',
    innateName: 'Intrinsic Edge',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'warlock',
    innateName: 'Eldritch Summoning',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'weaver',
    innateName: 'Threads of Fate',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'windrunner',
    innateName: 'Tailwind',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'winterwyvern',
    innateName: "Eldwurm's Edda",
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'witchdoctor',
    innateName: 'Gris-Gris',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'skeletonking',
    innateName: 'Vampiric Spirit',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
  {
    heroName: 'zeus',
    innateName: 'Static Field',
    verifiedPatch: '7.42a',
    evidence: SENSEOS_CATALOG_EVIDENCE,
  },
]

/**
 * Innates whose model metadata or remaining downstream recognition artifacts
 * are not ready for end-to-end support. A model may exist in runtime hero
 * metadata and the database while classifier, tags, or templates still block recognition.
 */
export const PENDING_INNATE_HERO_PROFILES: readonly InnateHeroProfile[] = [
  {
    heroName: 'bex',
    innateName: 'Mouth of Madness',
    verifiedPatch: '7.42a',
    draftableAbilityNames: [
      'bex_cosmic_horrors',
      'bex_eldritch_grasp',
      'bex_shriek',
      'bex_howling_mass',
    ],
    blockingArtifacts: [
      'ability_classifier',
      'ability_tags',
      'hero_model_templates',
    ],
    evidence:
      'https://www.dota2.com/bex — Valve identifies Mouth of Madness as Bex & Bogg’s innate. ' +
      'https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/ — December 10 community report says Bex & Bogg and its draftable abilities entered Ability Draft. ' +
      'Runtime hero metadata and the four Q/W/E/R database rows are now present. ' +
      'The ability classifier, ability tags and hero-model templates still require real captures and refresh before end-to-end recognition; Ability Draft eligibility remains community-reported, not in-client verified.',
  },
]
