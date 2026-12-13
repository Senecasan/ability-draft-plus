import type { InnateRule } from './innate-engine'

// @DEV-GUIDE: Curated, patch-reviewed model-innate interactions.
// Keep this registry conservative: an omitted rule is safer than a false
// positive. Windrun win-rate correlations must never be used as proof here.

export const INNATE_RULES: readonly InnateRule[] = [
  {
    heroName: 'beastmaster',
    id: 'beastmaster-inner-beast-controlled-summons',
    innateName: 'Inner Beast',
    effect: 'summon_attack_speed',
    allTags: ['summon'],
    reason:
      'Inner Beast grants bonus attack speed to Beastmaster and units under his control. Abilities that summon controlled units can benefit from this aura while those units are affected by it.',
    verifiedPatch: '7.42a',
    evidence:
      'https://liquipedia.net/dota2/Beastmaster — Innate: Inner Beast; current effect and affected units checked 2026-12-13.',
  },
]

// Lina's current innate is Slow Burn. It adds spell damage over time, but the
// current ability-tag vocabulary does not distinguish magical spell damage
// from physical/pure damage. Do not match every nuke until the data pipeline
// can express and validate the required damage-type mechanic.