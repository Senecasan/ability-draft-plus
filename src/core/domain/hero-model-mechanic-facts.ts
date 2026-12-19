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
    "id": "deathprophet:witchcraft:attack-ghost",
    "source": {
      "kind": "hero_innate",
      "name": "death_prophet_witchcraft",
      "heroName": "deathprophet"
    },
    "patch": {
      "verifiedFrom": "7.42a",
      "verifiedThrough": "7.42a"
    },
    "abilityDraftAvailability": "unknown",
    "trigger": {
      "event": "attack_landed",
      "sourceAttribution": "ability_owner"
    },
    "target": {
      "team": "enemy",
      "scope": "primary_target"
    },
    "effects": [
      {
        "kind": "damage",
        "target": {
          "team": "enemy",
          "scope": "primary_target"
        },
        "damage": {
          "type": "physical",
          "mechanism": "summon",
          "attribution": "ability_owner",
          "targetTeam": "enemy"
        },
        "notes": "Witchcraft creates a ghost on attacks against enemies. The ghost deals 15% + 1% per Death Prophet level of her attack damage; damage against buildings is halved."
      },
      {
        "kind": "heal",
        "target": {
          "team": "self",
          "scope": "self",
          "unitTypes": [
            "hero"
          ]
        },
        "notes": "When the ghost returns to Death Prophet, it heals her for 50% of the damage it dealt."
      }
    ],
    "conditions": [
      {
        "kind": "hero_model",
        "heroName": "deathprophet",
        "state": "required"
      }
    ],
    "notes": "Death Prophet illusions also summon Witchcraft ghosts on attack. Ability Draft availability of Witchcraft itself is unknown; this fact documents the hero-owned baseline mechanic, not the community-reported interactions with drafted attack abilities.",
    "evidence": {
      "state": "verified",
      "confidence": "high",
      "sources": [
        {
          "sourceType": "official_patch_note",
          "url": "https://www.dota2.com/patches/7.42",
          "reviewedAt": "2026-12-19",
          "notes": "Valve's 7.42 notes state that Witchcraft creates a ghost whenever Death Prophet attacks an enemy, give ghost damage as 15% + 1% per level, halve damage against buildings, and state that Death Prophet illusions also summon ghosts on attack."
        },
        {
          "sourceType": "secondary_reference",
          "url": "https://liquipedia.net/dota2/Death_Prophet",
          "reviewedAt": "2026-12-19",
          "notes": "The current Death Prophet page documents the attack-landed event trigger and the ghost's damage/return-heal behavior."
        }
      ]
    }
  },
] satisfies readonly MechanicalFact[]
