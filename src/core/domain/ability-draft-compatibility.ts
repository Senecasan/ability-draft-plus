/**
 * Officially documented Ability Draft compatibility rules.
 *
 * This registry is intentionally separate from hero-model innate synergies:
 * it records draft-pool additions, granted abilities, mutual exclusions and
 * historical fixes. It is informational until a consumer explicitly opts in.
 *
 * Evidence sources: Valve patch notes plus explicitly labeled community patch
 * reports.
 */

export type AbilityDraftCompatibilityKind =
  | 'draft_pool_addition'
  | 'granted_ability'
  | 'draft_dependency'
  | 'mutual_exclusion'
  | 'fixed_bug'

export type AbilityDraftCompatibilityConfidence =
  | 'official_patch_note'
  | 'community_patch_report'

export interface AbilityDraftCompatibilityRecord {
  id: string
  kind: AbilityDraftCompatibilityKind
  /** Ability selected or rule affected by the compatibility behavior. */
  sourceAbility: string
  /** Ability made available by the source ability, if applicable. */
  relatedAbility?: string
  /** Item or condition required for the related ability, if applicable. */
  requirement?: 'aghanims_shard' | 'aghanims_scepter'
  /** Other ability that cannot be drafted alongside the source, if applicable. */
  mutuallyExclusiveWith?: string
  mode: 'ability_draft'
  status: 'documented_rule' | 'historical_fix'
  /** Whether this behavior has been rechecked after its source patch. */
  verificationStatus: 'needs_retest' | 'historical_fix'
  confidence: AbilityDraftCompatibilityConfidence
  sourcePatch: 'Summer Scrub 2026' | '7.41d' | 'December 2026 Ability Draft update'
  sourceUrl: string
  note: string
}

const VALVE_SUMMER_SCRUB_SOURCE = 'https://www.dota2.com/summerscrub2026'
const VALVE_741D_SOURCE = 'https://www.dota2.com/news/updates/80190?l=english'
const REDDIT_DECEMBER_ABILITY_DRAFT_SOURCE =
  'https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/'

export const ABILITY_DRAFT_COMPATIBILITY: readonly AbilityDraftCompatibilityRecord[] = [
  {
    id: 'oracle-false-promise-diviners-deck',
    kind: 'draft_dependency',
    sourceAbility: "Oracle's False Promise",
    relatedAbility: "Oracle's Diviner's Deck",
    requirement: 'aghanims_scepter',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: "Diviner's Deck is drafted alongside False Promise and unlocked through Aghanim's Scepter.",
  },
  {
    id: 'ogre-ignite-fire-shield',
    kind: 'granted_ability',
    sourceAbility: 'Ogre Magi Ignite',
    relatedAbility: 'Fire Shield',
    requirement: 'aghanims_shard',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: "Fire Shield is granted by Aghanim's Shard when Ignite is drafted.",
  },
  {
    id: 'disruptor-kinetic-field-kinetic-fence',
    kind: 'granted_ability',
    sourceAbility: 'Disruptor Kinetic Field',
    relatedAbility: 'Kinetic Fence',
    requirement: 'aghanims_shard',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: "Kinetic Fence is granted by Aghanim's Shard when Kinetic Field is drafted.",
  },
  {
    id: 'tusk-tag-team-drinking-buddies',
    kind: 'granted_ability',
    sourceAbility: 'Tusk Tag Team',
    relatedAbility: 'Drinking Buddies',
    requirement: 'aghanims_shard',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: "Drinking Buddies is granted by Aghanim's Shard when Tag Team is drafted.",
  },
  {
    id: 'muerta-pierce-the-veil-spectral-slug',
    kind: 'granted_ability',
    sourceAbility: 'Muerta Pierce the Veil',
    relatedAbility: 'Spectral Slug',
    requirement: 'aghanims_shard',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: "Spectral Slug is granted by Aghanim's Shard when Pierce the Veil is drafted.",
  },
  {
    id: 'troll-whirling-axes-mutual-exclusion',
    kind: 'mutual_exclusion',
    sourceAbility: 'Troll Warlord Whirling Axes (Melee)',
    mutuallyExclusiveWith: 'Troll Warlord Whirling Axes (Ranged)',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'official_patch_note',
    sourcePatch: 'Summer Scrub 2026',
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: 'Only one Whirling Axes variant is draftable per game.',
  },
  ...[
    'Wraith King Bone Guard',
    'Night Stalker Midnight Feast',
    'Outworld Destroyer Objurgation',
    "Troll Warlord Berserker's Rage",
  ].map((sourceAbility) => ({
    id: sourceAbility.toLowerCase().replace(/ /g, '-') + '-draftable',
    kind: 'draft_pool_addition' as const,
    sourceAbility,
    mode: 'ability_draft' as const,
    status: 'documented_rule' as const,
    verificationStatus: 'needs_retest' as const,
    confidence: 'official_patch_note' as const,
    sourcePatch: 'Summer Scrub 2026' as const,
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: 'Valve explicitly lists this ability as draftable in Ability Draft.',
  })),
  {
    id: 'forge-spirit-starting-level-fix',
    kind: 'fixed_bug',
    sourceAbility: 'Forge Spirit',
    mode: 'ability_draft',
    status: 'historical_fix',
    verificationStatus: 'historical_fix',
    confidence: 'official_patch_note',
    sourcePatch: '7.41d',
    sourceUrl: VALVE_741D_SOURCE,
    note: 'Valve fixed Forge Spirit starting at too high a level in Ability Draft.',
  },
  {
    id: 'brewmaster-old-scepter-draft-pool-fix',
    kind: 'fixed_bug',
    sourceAbility: "Brewmaster's old Aghanim's Scepter",
    mode: 'ability_draft',
    status: 'historical_fix',
    verificationStatus: 'historical_fix',
    confidence: 'official_patch_note',
    sourcePatch: '7.41d',
    sourceUrl: VALVE_741D_SOURCE,
    note: "Valve fixed the old Brewmaster Aghanim's Scepter version remaining available in the Ability Draft pool.",
  },
  ...[
    ['plague-ward-poison-sting', 'Plague Ward', 'Poison Sting'],
    ['ghostship-admirals-rum', 'Ghostship', "Admiral's Rum"],
    ['ravens-veil-shodo-sai', "Raven's Veil", 'Shodo Sai'],
    ['spirit-form-recall', 'Spirit Form', 'Recall'],
    ['mana-void-blink-fragment', 'Mana Void', 'Blink Fragment'],
  ].map(([id, sourceAbility, relatedAbility]) => ({
    id: 'fixed-side-grant-' + id,
    kind: 'fixed_bug' as const,
    sourceAbility,
    relatedAbility,
    mode: 'ability_draft' as const,
    status: 'historical_fix' as const,
    verificationStatus: 'historical_fix' as const,
    confidence: 'official_patch_note' as const,
    sourcePatch: 'Summer Scrub 2026' as const,
    sourceUrl: VALVE_SUMMER_SCRUB_SOURCE,
    note: 'Valve fixed an unintended side-grant or draft dependency involving this ability.',
  })),

  // December 10 Ability Draft changes reported by the community. These records
  // are intentionally marked for retest and are not represented as Valve patch
  // notes. Bex's innate, Engorge sub-ability and Scepter-only Tendril are not
  // independent draft-pool additions.
  ...[
    [
      'bex-cosmic-horrors-draft-pool-addition',
      'Bex & Bogg — Cosmic Horrors',
      'The Bex & Bogg Q ability is reported draftable in Ability Draft.',
    ],
    [
      'bex-eldritch-grasp-draft-pool-addition',
      'Bex & Bogg — Eldritch Grasp',
      'The Bex & Bogg W ability is reported draftable in Ability Draft.',
    ],
    [
      'bex-shriek-of-shuggoth-draft-pool-addition',
      'Bex & Bogg — Shriek of Shuggoth',
      'The Bex & Bogg E ability is reported draftable in Ability Draft.',
    ],
    [
      'bex-howling-mass-draft-pool-addition',
      'Bex & Bogg — The Howling Mass',
      'The Bex & Bogg R ability is reported draftable in Ability Draft.',
    ],
    [
      'ogre-magi-multicast-draft-pool-addition',
      'Ogre Magi — Multicast',
      'Multicast is reported newly draftable; the mode-specific parameters are a 600 radius and 0.6 second delay.',
    ],
  ].map(([id, sourceAbility, note]) => ({
    id,
    kind: 'draft_pool_addition' as const,
    sourceAbility,
    mode: 'ability_draft' as const,
    status: 'documented_rule' as const,
    verificationStatus: 'needs_retest' as const,
    confidence: 'community_patch_report' as const,
    sourcePatch: 'December 2026 Ability Draft update' as const,
    sourceUrl: REDDIT_DECEMBER_ABILITY_DRAFT_SOURCE,
    note,
  })),
  {
    id: 'undying-flesh-golem-zombie-bite-shard-grant',
    kind: 'granted_ability',
    sourceAbility: 'Undying — Flesh Golem',
    relatedAbility: 'Zombie Bite',
    requirement: 'aghanims_shard',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'community_patch_report',
    sourcePatch: 'December 2026 Ability Draft update',
    sourceUrl: REDDIT_DECEMBER_ABILITY_DRAFT_SOURCE,
    note: "Drafting Flesh Golem is reported to grant Zombie Bite with Aghanim's Shard.",
  },
  {
    id: 'techies-proximity-mines-minefield-sign-scepter-grant',
    kind: 'granted_ability',
    sourceAbility: 'Techies — Proximity Mines',
    relatedAbility: 'Minefield Sign',
    requirement: 'aghanims_scepter',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'community_patch_report',
    sourcePatch: 'December 2026 Ability Draft update',
    sourceUrl: REDDIT_DECEMBER_ABILITY_DRAFT_SOURCE,
    note: "Drafting Proximity Mines is reported to grant Minefield Sign with Aghanim's Scepter.",
  },
  {
    id: 'clinkz-skeleton-walk-burning-army-scepter-grant',
    kind: 'granted_ability',
    sourceAbility: 'Clinkz — Skeleton Walk',
    relatedAbility: 'Burning Army',
    requirement: 'aghanims_scepter',
    mode: 'ability_draft',
    status: 'documented_rule',
    verificationStatus: 'needs_retest',
    confidence: 'community_patch_report',
    sourcePatch: 'December 2026 Ability Draft update',
    sourceUrl: REDDIT_DECEMBER_ABILITY_DRAFT_SOURCE,
    note: "Drafting Skeleton Walk is reported to grant Burning Army with Aghanim's Scepter.",
  },
] as const
