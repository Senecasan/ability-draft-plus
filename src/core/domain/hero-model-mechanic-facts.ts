// @DEV-GUIDE: Canonical, patch-reviewed facts owned by hero models.
// Keep this separate from ability-owned mechanics. Unknown magnitudes stay
// omitted; this catalog is a reviewed starter set, not complete hero coverage.
import type { MechanicalFact } from './mechanic-fact-model'

function reviewedEvidence(url: string, notes: string): MechanicalFact['evidence'] {
  return {
    state: 'verified',
    confidence: 'high',
    sources: [
      {
        sourceType: 'secondary_reference',
        url,
        reviewedAt: '2026-12-18',
        notes,
      },
    ],
  }
}

function reviewedChenZealotEvidence(): MechanicalFact['evidence'] {
  return {
    state: 'verified',
    confidence: 'high',
    sources: [
      {
        sourceType: 'official_game_data',
        url: 'https://www.dota2.com/hero/chen',
        reviewedAt: '2026-12-19',
        notes:
          "Valve's current Chen page identifies Zealot as Chen's innate ability and describes its passive bonuses and Anointed Zealot behavior.",
      },
      {
        sourceType: 'official_patch_note',
        url: 'https://www.dota2.com/patches/7.42',
        reviewedAt: '2026-12-19',
        notes:
          "Valve's 7.42 notes document Zealot's rework, the controlled-unit movement speed, base and spell damage amplification, minimum-health threshold, Anointed Zealot bonus base damage, and resurrection cooldown formula.",
      },
      {
        sourceType: 'secondary_reference',
        url: 'https://liquipedia.net/dota2/Chen',
        reviewedAt: '2026-12-19',
        notes:
          "The current Chen reference describes Zealot's global recipient set, including persuaded and dominated units, and the single Anointed Zealot lifecycle.",
      },
    ],
  }
}

function reviewedVisageSilentAsTheGraveEvidence(): MechanicalFact['evidence'] {
  return {
    state: 'verified',
    confidence: 'high',
    sources: [
      {
        sourceType: 'official_game_data',
        url: 'https://www.dota2.com/hero/Visage',
        reviewedAt: '2026-12-19',
        notes:
          "Valve's current Visage page identifies Silent as the Grave as the innate and describes flying movement, bonus movement speed, and the attack/cast transition to bonus attack damage.",
      },
      {
        sourceType: 'secondary_reference',
        url: 'https://liquipedia.net/dota2/Visage',
        reviewedAt: '2026-12-19',
        notes:
          'Current Silent as the Grave details list Visage and Familiars as recipients, 12% bonus movement speed, 20-second duration, the post-flight attack damage bonus, and level-scaled cooldown.',
      },
      {
        sourceType: 'secondary_reference',
        url: 'https://liquipedia.net/dota2/Visage/Changelogs',
        reviewedAt: '2026-12-19',
        notes:
          'The 7.41 entry records the change from Lurker to the Silent as the Grave innate and its flying-movement behavior; the 7.42a entry records the current cooldown formula.',
      },
    ],
  }
}

export const HERO_MODEL_MECHANIC_FACTS = [
  {
    id: 'phantomlancer:illusory-armaments:caster-or-ally-created',
    source: {
      kind: 'hero_innate',
      name: 'phantomlancer_illusory_armaments',
      heroName: 'phantomlancer',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'unit_created', sourceAttribution: 'ability_owner' },
    target: {
      team: 'ally',
      scope: 'created_units',
      ownership: 'caster_created',
      unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
      copySources: ['caster', 'ally_heroes'],
    },
    effects: [
      {
        kind: 'attack_damage',
        target: {
          team: 'ally',
          scope: 'created_units',
          ownership: 'caster_created',
          unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
          copySources: ['caster', 'ally_heroes'],
        },
        notes:
          'Illusory Armaments applies its damage-floor behavior to eligible Phantom Lancer illusions. The numeric floor is intentionally omitted because this fact records the interaction, not a separately validated magnitude.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'phantomlancer', state: 'required' }],
    notes:
      'Caster-copy and allied-hero-copy abilities qualify only for generated copies of Phantom Lancer.',
    evidence: reviewedEvidence(
      'https://liquipedia.net/dota2/Phantom_Lancer',
      'Illusory Armaments applies to Azwraith illusions when created. The existing selector distinguishes caster/ally copies from target-copy abilities, where the copied target must be Phantom Lancer.',
    ),
  },
  {
    id: 'phantomlancer:illusory-armaments:target-copy',
    source: {
      kind: 'hero_innate',
      name: 'phantomlancer_illusory_armaments',
      heroName: 'phantomlancer',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'unit_created', sourceAttribution: 'ability_owner' },
    target: {
      team: 'ally',
      scope: 'created_units',
      ownership: 'caster_created',
      unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
      copySources: ['target'],
    },
    effects: [
      {
        kind: 'attack_damage',
        target: {
          team: 'ally',
          scope: 'created_units',
          ownership: 'caster_created',
          unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
          copySources: ['target'],
        },
        notes:
          'Illusory Armaments applies its damage-floor behavior to eligible Phantom Lancer illusions. The numeric floor is intentionally omitted because this fact records the interaction, not a separately validated magnitude.',
      },
    ],
    conditions: [
      { kind: 'hero_model', heroName: 'phantomlancer', state: 'required' },
      { kind: 'target_hero_model', heroName: 'phantomlancer', state: 'required' },
    ],
    notes:
      'This fact applies only to target-copy abilities when the copied target is Phantom Lancer. Copying another hero does not satisfy the target condition.',
    evidence: reviewedEvidence(
      'https://liquipedia.net/dota2/Phantom_Lancer',
      'Illusory Armaments applies to Azwraith illusions when created. Target-copy interactions are conditional on the copied target being Phantom Lancer.',
    ),
  },
  {
    id: 'terrorblade:dark-unity:created-illusions',
    source: {
      kind: 'hero_innate',
      name: 'terrorblade_dark_unity',
      heroName: 'terrorblade',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'unit_created', sourceAttribution: 'ability_owner' },
    target: {
      team: 'ally',
      scope: 'created_units',
      ownership: 'caster_created',
      unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
      copySources: ['caster', 'enemy_heroes', 'enemy_heroes_crossing_wall'],
    },
    effects: [
      {
        kind: 'attack_damage',
        target: {
          team: 'ally',
          scope: 'created_units',
          ownership: 'caster_created',
          unitTypes: ['illusion', 'hero_illusion', 'strong_illusion'],
          copySources: ['caster', 'enemy_heroes', 'enemy_heroes_crossing_wall'],
        },
        notes:
          'Dark Unity increases damage for Terrorblade-created illusions, including enemy-hero copies produced by Reflection. The numeric bonus is intentionally omitted.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'terrorblade', state: 'required' }],
    notes:
      'The creator is the selected Terrorblade model. The copied hero does not need to be Terrorblade; Reflection copies of enemy heroes remain Terrorblade-created illusions.',
    evidence: reviewedEvidence(
      'https://liquipedia.net/dota2/Terrorblade',
      'Dark Unity grants bonus damage to Terrorblade-created illusions, including Reflection illusions.',
    ),
  },
  {
    id: 'beastmaster:inner-beast:attack-speed-aura',
    source: {
      kind: 'hero_innate',
      name: 'beastmaster_inner_beast',
      heroName: 'beastmaster',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: { event: 'aura_tick', sourceAttribution: 'ability_owner' },
    effects: [
      {
        kind: 'attack_speed',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        notes: "Inner Beast's attack-speed aura affects Beastmaster himself.",
      },
      {
        kind: 'attack_speed',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: [
            'illusion',
            'hero_illusion',
            'strong_illusion',
            'controlled_summon',
            'controlled_creep',
          ],
        },
        notes:
          "Inner Beast's attack-speed aura affects units under Beastmaster's control, including his illusions.",
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'beastmaster', state: 'required' }],
    notes:
      'The aura recipient set is represented, but its numeric attack-speed magnitude is deliberately not included in this first fact set.',
    evidence: reviewedEvidence(
      'https://liquipedia.net/dota2/Beastmaster',
      'Inner Beast grants attack speed to Beastmaster and units under his control; the aura also affects his illusions.',
    ),
  },
  {
    id: 'deathprophet:witchcraft:attack-ghost',
    source: {
      kind: 'hero_innate',
      name: 'death_prophet_witchcraft',
      heroName: 'deathprophet',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'attack_landed', sourceAttribution: 'ability_owner' },
    target: { team: 'enemy', scope: 'primary_target' },
    effects: [
      {
        kind: 'damage',
        target: { team: 'enemy', scope: 'primary_target' },
        damage: {
          type: 'physical',
          mechanism: 'summon',
          attribution: 'ability_owner',
          targetTeam: 'enemy',
        },
        notes:
          'Witchcraft creates a ghost on attacks against enemies. The ghost deals 15% + 1% per Death Prophet level of her attack damage; damage against buildings is halved.',
      },
      {
        kind: 'heal',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        notes:
          'When the ghost returns to Death Prophet, it heals her for 50% of the damage it dealt.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'deathprophet', state: 'required' }],
    notes:
      'Death Prophet illusions also summon Witchcraft ghosts on attack. Ability Draft availability of Witchcraft itself is unknown; this fact documents the hero-owned baseline mechanic, not the community-reported interactions with drafted attack abilities.',
    evidence: {
      state: 'verified',
      confidence: 'high',
      sources: [
        {
          sourceType: 'official_patch_note',
          url: 'https://www.dota2.com/patches/7.42',
          reviewedAt: '2026-12-19',
          notes:
            "Valve's 7.42 notes state that Witchcraft creates a ghost whenever Death Prophet attacks an enemy, give ghost damage as 15% + 1% per level, halve damage against buildings, and state that Death Prophet illusions also summon ghosts on attack.",
        },
        {
          sourceType: 'secondary_reference',
          url: 'https://liquipedia.net/dota2/Death_Prophet',
          reviewedAt: '2026-12-19',
          notes:
            "The current Death Prophet page documents the attack-landed event trigger and the ghost's damage/return-heal behavior.",
        },
      ],
    },
  },
  {
    id: 'earthshaker:slugger:death-projectile',
    source: {
      kind: 'hero_innate',
      name: 'earthshaker_slugger',
      heroName: 'earthshaker',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'unit_died', sourceAttribution: 'ability_owner' },
    target: { team: 'enemy', scope: 'units_in_path' },
    effects: [
      {
        kind: 'projectile',
        target: { team: 'enemy', scope: 'units_in_path' },
        notes:
          "When a kill is credited to Earthshaker's abilities, the killed unit is sent flying as a projectile along a straight path from its death position.",
      },
      {
        kind: 'damage',
        target: { team: 'enemy', scope: 'units_in_path' },
        damage: {
          type: 'magical',
          mechanism: 'summon',
          attribution: 'ability_owner',
          targetTeam: 'enemy',
        },
        notes:
          "The Slugger projectile deals magical spell damage to enemy units it collides with. Hero-kill and creep-kill damage scale differently with Earthshaker's level; numeric values are intentionally omitted from this interaction fact.",
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'earthshaker', state: 'required' }],
    notes:
      'Current hero-owned Slugger behavior is catalogued separately from the community report about Earthshaker innate availability. Whether it remains active or is disabled in Ability Draft is unknown and requires reproduction.',
    evidence: {
      state: 'verified',
      confidence: 'high',
      sources: [
        {
          sourceType: 'official_game_data',
          url: 'https://www.dota2.com/hero/earthshaker',
          reviewedAt: '2026-12-19',
          notes:
            "Valve's current Earthshaker hero page lists Slugger and describes enemies killed by Enchant Totem or Earthshaker's other abilities being sent flying and damaging enemies they hit.",
        },
        {
          sourceType: 'secondary_reference',
          url: 'https://liquipedia.net/dota2/Earthshaker',
          reviewedAt: '2026-12-19',
          notes:
            'Current Slugger details describe an on-death projectile effect, a straight-line projectile, magical spell damage to enemy units it collides with, and distinct hero/creep damage scaling.',
        },
      ],
    },
  },
  {
    id: 'skywrathmage:shield-of-the-scion:damage-stack',
    source: {
      kind: 'hero_innate',
      name: 'skywrath_mage_shield_of_the_scion',
      heroName: 'skywrathmage',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: {
      event: 'damage_dealt',
      sourceAttribution: 'ability_owner',
      damageEventFilter: {
        sourceAttribution: 'ability_owner',
        damageMechanisms: ['direct', 'periodic', 'summon', 'attack_modifier', 'conditional'],
        targetTeams: ['enemy'],
        excludedDamageProperties: ['hp_removal', 'item_source'],
      },
    },
    target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
    effects: [
      {
        kind: 'shield',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        notes:
          "Each qualifying magical damage instance dealt by one of Skywrath Mage's abilities to an enemy hero grants a separate magic-damage barrier stack. Each stack has an independent 10-second duration in patch 7.42; base barrier value is 13.5 + 1.5 per hero level.",
      },
      {
        kind: 'other',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        notes:
          "In patch 7.42, each Shield of the Scion stack also grants +1 Intelligence. The barrier's level-scaled magnitude is documented in notes rather than encoded as a flat number.",
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'skywrathmage', state: 'required' }],
    notes:
      "The trigger is based on qualifying damage instances rather than casts alone. The innate's availability in Ability Draft is unknown; community claims that drafting Mystic Flare grants it remain unverified.",
    evidence: {
      state: 'verified',
      confidence: 'high',
      sources: [
        {
          sourceType: 'official_game_data',
          url: 'https://www.dota2.com/hero/skywrathmage',
          reviewedAt: '2026-12-19',
          notes:
            "Valve's current Skywrath Mage page describes the passive barrier gained whenever the hero deals magical damage to an enemy hero with abilities, with independent stacking.",
        },
        {
          sourceType: 'official_patch_note',
          url: 'https://www.dota2.com/patches/7.42',
          reviewedAt: '2026-12-19',
          notes:
            "Valve's 7.42 patch notes state that Shield of the Scion now also provides +1 Intelligence per stack and that its duration is reduced from 12 to 10 seconds.",
        },
        {
          sourceType: 'secondary_reference',
          url: 'https://liquipedia.net/dota2/Skywrath_Mage',
          reviewedAt: '2026-12-19',
          notes:
            'Current details describe the per-damage-instance trigger, independently timed stacks, and Ability Draft interaction notes; exclusions include item abilities, HP removal and sources that do not proc on-cast effects.',
        },
      ],
    },
  },
  {
    id: 'chen:zealot:controlled-unit-bonuses',
    source: {
      kind: 'hero_innate',
      name: 'chen_zealot',
      heroName: 'chen',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'aura_tick', sourceAttribution: 'ability_owner' },
    target: {
      team: 'ally',
      scope: 'controlled_units',
      ownership: 'caster_controlled',
      unitTypes: ['controlled_creep'],
    },
    effects: [
      {
        kind: 'movement_speed',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          "Zealot grants Chen's persuaded and dominated creeps bonus movement speed of 5 + 2 per Chen hero level.",
      },
      {
        kind: 'attack_damage',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          'Zealot increases the base damage of Chen-controlled creeps by 5% + 2% per Chen hero level.',
      },
      {
        kind: 'spell_amplification',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          'Zealot increases the spell damage of Chen-controlled creeps by 5% + 2% per Chen hero level.',
      },
      {
        kind: 'survivability',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          'Zealot sets a minimum-health threshold of 400 + 50 per Chen hero level for affected controlled creeps.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'chen', state: 'required' }],
    notes:
      "This is Zealot's passive component and cannot be Broken. It affects persuaded and dominated creeps under Chen's control. Each controlled creep also receives the ability to be anointed as the single Anointed Zealot; the separate anointing and resurrection behavior is recorded in the companion fact. Ability Draft availability is unknown.",
    evidence: reviewedChenZealotEvidence(),
  },
  {
    id: 'chen:zealot:anointed-zealot',
    source: {
      kind: 'hero_innate',
      name: 'chen_zealot',
      heroName: 'chen',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'unit_transformed', sourceAttribution: 'ability_owner' },
    target: {
      team: 'ally',
      scope: 'selected_ally',
      ownership: 'caster_controlled',
      unitTypes: ['controlled_creep'],
    },
    effects: [
      {
        kind: 'attack_damage',
        target: {
          team: 'ally',
          scope: 'selected_ally',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          'Anointing adds 2 base attack damage per Chen hero level to the selected Anointed Zealot.',
      },
      {
        kind: 'other',
        target: {
          team: 'ally',
          scope: 'selected_ally',
          ownership: 'caster_controlled',
          unitTypes: ['controlled_creep'],
        },
        notes:
          'The Anointed Zealot is treated as a creep-hero and gains Martyrdom. Chen can have only one Anointed Zealot at a time.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'chen', state: 'required' }],
    notes:
      "Chen starts with a melee lane creep as his Anointed Zealot. Zealot's active no-target component costs no mana and resurrects the current Anointed Zealot; its 7.42 cooldown is 60 seconds minus 1 second per Chen hero level. The exact active-resurrection event is retained descriptively rather than conflated with the anointing transition. Ability Draft availability is unknown.",
    evidence: reviewedChenZealotEvidence(),
  },
  {
    id: 'visage:silent-as-the-grave:flying-movement',
    source: {
      kind: 'hero_innate',
      name: 'visage_silent_as_the_grave',
      heroName: 'visage',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'ability_cast', sourceAttribution: 'ability_owner' },
    target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
    effects: [
      {
        kind: 'movement_speed',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        magnitude: { valuesByLevel: [12], unit: 'percent', operation: 'add' },
        notes:
          'Silent as the Grave grants Visage 12% bonus movement speed for its duration (20 seconds at base).',
      },
      {
        kind: 'other',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        notes:
          'The innate grants flying movement to Visage. This is a movement mode, not a grant of flying vision.',
      },
      {
        kind: 'movement_speed',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['familiar'],
        },
        magnitude: { valuesByLevel: [12], unit: 'percent', operation: 'add' },
        notes:
          'Silent as the Grave grants Visage Familiars 12% bonus movement speed for its duration (20 seconds at base).',
      },
      {
        kind: 'other',
        target: {
          team: 'ally',
          scope: 'controlled_units',
          ownership: 'caster_controlled',
          unitTypes: ['familiar'],
        },
        notes:
          'The innate grants flying movement to Visage Familiars. This is a movement mode, not a grant of flying vision.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'visage', state: 'required' }],
    notes:
      "Silent as the Grave affects Visage and his Familiars. On attacking or casting, the movement-speed and flying-movement buff is lost and Visage and his Familiars gain 10% bonus attack damage for 2 seconds; talent-modified values differ. Patch 7.42a cooldown is 45.5 - 0.5 per Visage hero level. Aghanim's Scepter adds invisibility. The post-flight attack-damage transition is documented here but is not modeled as an independently matched trigger because the current fact schema does not identify this specific status-removal event. Ability Draft availability is unknown.",
    evidence: reviewedVisageSilentAsTheGraveEvidence(),
  },

  {
    id: 'bex:mouth-of-madness:enemy-spell-damage',
    source: {
      kind: 'hero_innate',
      name: 'bex_madness',
      heroName: 'bex',
    },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'available',
    trigger: {
      event: 'damage_dealt',
      sourceAttribution: 'ability_owner',
      damageEventFilter: {
        sourceAttribution: 'ability_owner',
        damageMechanisms: ['direct', 'periodic'],
        targetTeams: ['enemy'],
      },
    },
    target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
    effects: [
      {
        kind: 'resource_change',
        target: { team: 'self', scope: 'self', unitTypes: ['hero'] },
        resourceName: 'madness',
        resourceOperation: 'generates',
        notes:
          'Qualifying enemy spell-damage events generate Madness for the Bex model. The numeric gain per event and any stack cap are intentionally omitted because the available reports conflict and the direct reproduction lacks a retained match/build trace.',
      },
    ],
    conditions: [{ kind: 'hero_model', heroName: 'bex', state: 'required' }],
    notes:
      'Model-owned Mouth of Madness behavior. The fact records the observed owner-attributed direct/periodic enemy spell-damage event family only; it does not claim that every spell, damage-over-time source, aura, channel, item proc, or controlled-unit event qualifies. Sand Storm remains a community lead pending independent reproduction.',
    evidence: {
      state: 'needs_reproduction',
      confidence: 'medium',
      sources: [
        {
          sourceType: 'official_game_data',
          url: 'https://www.dota2.com/bex',
          reviewedAt: '2026-12-21',
          notes:
            "Valve identifies Mouth of Madness as Bex & Bogg's innate. This source establishes innate identity, not the detailed Ability Draft damage-event trigger.",
        },
        {
          sourceType: 'secondary_reference',
          url: 'https://dotafury.gg/en/heroes/bex-bogg',
          reviewedAt: '2026-12-21',
          notes:
            'The reference exposes an Ability Draft SPELL DAMAGE MADNESS parameter. Its numeric value is deliberately not copied into this fact because community reports and the reference do not agree on the live stack gain.',
        },
        {
          sourceType: 'internal_note',
          reviewedAt: '2026-12-21',
          notes:
            'User-supplied first-hand Ability Draft observation: selecting the Bex model and using non-native Kunkka Torrent applied Madness. The exact client build and match ID were not retained, so this is not promoted to a verified reproduced_test evidence state.',
        },
      ],
    },
  },
] satisfies readonly MechanicalFact[]
