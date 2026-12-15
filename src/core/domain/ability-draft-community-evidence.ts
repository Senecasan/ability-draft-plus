/**
 * Player-discovered Ability Draft interactions, kept separate from executable rules.
 * Reddit is a discovery source: reports may be patch-specific, incomplete, or mode-dependent.
 * Promote findings to active rules only after exact Ability Draft reproduction and regression tests.
 */

export type AbilityDraftCommunityEvidenceKind =
  | 'native_ability_gate'
  | 'required_ability_gate'
  | 'any_spell_with_enabler'
  | 'ultimate_scaling'
  | 'facet_ability_combo'
  | 'model_ability_combo'
  | 'mode_specific_behavior'
  | 'reported_bug'

export type AbilityDraftCommunityEvidenceStatus =
  | 'community_lead'
  | 'needs_retest'
  | 'reproduced'
  | 'fixed'
  | 'unknown'

export type AbilityDraftCommunityConfidence =
  | 'single_report'
  | 'multiple_reports'
  | 'firsthand_report'
  | 'direct_reproduction'
  | 'official_patch_note'

export interface AbilityDraftCommunityEvidence {
  id: string
  kind: AbilityDraftCommunityEvidenceKind
  heroNames?: readonly string[]
  innateName?: string
  facetName?: string
  abilityNames?: readonly string[]
  requiredAbilityNames?: readonly string[]
  abilityOwnerScope?: 'native_hero_only' | 'any_hero' | 'specific_abilities' | 'unknown'
  mode: 'ability_draft' | 'demo' | 'unknown'
  status: AbilityDraftCommunityEvidenceStatus
  confidence: AbilityDraftCommunityConfidence
  /** Publication date of the source, not a guessed game patch. */
  publishedAt: string
  observedPatch?: string
  sourceUrl: string
  summary: string
  validationTask: string
}

const REDDIT_DEPENDENCIES = 'https://www.reddit.com/r/Abilitydraft/comments/1lhio6i/'
const REDDIT_MODEL_FACET = 'https://www.reddit.com/r/Abilitydraft/comments/1pyhx8r/'
const REDDIT_DEMO_TESTING = 'https://www.reddit.com/r/Abilitydraft/comments/1s9rv2p/'

export const ABILITY_DRAFT_COMMUNITY_EVIDENCE: readonly AbilityDraftCommunityEvidence[] = [
  {
    id: 'undying-rotting-mitts-tombstone-gate',
    kind: 'required_ability_gate',
    heroNames: ['undying'],
    innateName: 'Rotting Mitts',
    requiredAbilityNames: ['undying_tombstone'],
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-22',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary: 'A player reports that Rotting Mitts does not work without Tombstone being drafted.',
    validationTask:
      'Test Undying model with and without Tombstone; record target/unit class and patch.',
  },
  {
    id: 'ancient-apparition-ice-rind-native-spells',
    kind: 'native_ability_gate',
    heroNames: ['ancientapparition'],
    innateName: 'Ice Rind',
    abilityOwnerScope: 'native_hero_only',
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-22',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary:
      'A player reports Ice Rind works with Ancient Apparition spells but not arbitrary drafted spells.',
    validationTask:
      'Compare native spells with at least two non-native drafted spells on the AA model.',
  },
  {
    id: 'phoenix-innate-native-spells',
    kind: 'native_ability_gate',
    heroNames: ['phoenix'],
    abilityOwnerScope: 'native_hero_only',
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-22',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary:
      'A player reports Phoenix miss-chance innate behavior only with Phoenix abilities; exact innate not named.',
    validationTask: 'Resolve current innate and compare native versus non-native spell triggers.',
  },
  {
    id: 'warlock-eldritch-summoning-upheaval-enabler',
    kind: 'any_spell_with_enabler',
    heroNames: ['warlock'],
    innateName: 'Eldritch Summoning',
    requiredAbilityNames: ['warlock_upheaval'],
    abilityOwnerScope: 'any_hero',
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-22',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary:
      'A player reports non-Warlock spells can create imps on Warlock model when Upheaval is drafted.',
    validationTask:
      'Test native/non-native spells with and without Upheaval; record exact trigger.',
  },
  {
    id: 'pudge-innate-scales-with-drafted-ultimate',
    kind: 'ultimate_scaling',
    heroNames: ['pudge'],
    abilityOwnerScope: 'unknown',
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-23',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary:
      'A player reports Pudge innate scales with a drafted ultimate even when it is not Dismember.',
    validationTask:
      'Compare different drafted ultimates and levels; resolve the exact scaling input.',
  },
  {
    id: 'slardar-innate-selective-ultimate-scaling',
    kind: 'ultimate_scaling',
    heroNames: ['slardar'],
    abilityOwnerScope: 'specific_abilities',
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-23',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary: 'A player reports Slardar innate scales with some drafted ultimates but not others.',
    validationTask:
      'Build positive and negative ultimates matrix; do not infer a generic ultimate tag.',
  },
  {
    id: 'lone-druid-item-facet-true-form-gate',
    kind: 'required_ability_gate',
    heroNames: ['lonedruid'],
    facetName: 'Item-related facet (exact current name unconfirmed)',
    requiredAbilityNames: ['lone_druid_true_form'],
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-06-23',
    sourceUrl: REDDIT_DEPENDENCIES,
    summary: 'A player reports an item-related Lone Druid facet requires True Form.',
    validationTask: 'Resolve current facet id and test scaling with and without True Form.',
  },
  {
    id: 'phoenix-ember-models-with-lucky-shot',
    kind: 'model_ability_combo',
    heroNames: ['phoenix', 'ember_spirit'],
    abilityNames: ['pangolier_lucky_shot'],
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-12-29',
    sourceUrl: REDDIT_MODEL_FACET,
    summary:
      'A player lists Phoenix or Ember Spirit models with Lucky Shot as a deliberate model/ability pairing.',
    validationTask: 'Identify the exact model effect and whether it is innate- or facet-gated.',
  },
  {
    id: 'batrider-scorched-facet-with-zeus-ultimate',
    kind: 'facet_ability_combo',
    heroNames: ['batrider'],
    facetName: 'Scorched (player-reported label; resolve current facet identifier)',
    abilityNames: ['zuus_thundergods_wrath'],
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-12-29',
    sourceUrl: REDDIT_MODEL_FACET,
    summary:
      'A player reports a Batrider Firefly-related Scorched facet paired with Zeus ultimate for magic damage.',
    validationTask: 'Resolve facet id and test with/without Thundergod’s Wrath on Batrider model.',
  },
  {
    id: 'primal-beast-ultimate-with-broodmother-web-facet',
    kind: 'facet_ability_combo',
    heroNames: ['primal_beast'],
    abilityNames: ['primal_beast_pulverize', 'broodmother_spin_web'],
    mode: 'ability_draft',
    status: 'community_lead',
    confidence: 'single_report',
    publishedAt: '2025-12-29',
    sourceUrl: REDDIT_MODEL_FACET,
    summary:
      'A player reports a Primal Beast ultimate-related facet changes Broodmother web range globally.',
    validationTask:
      'Resolve facet/trigger and test web range before and after the ultimate on same model.',
  },
  {
    id: 'huskar-ball-lightning-demo-mode-mismatch',
    kind: 'mode_specific_behavior',
    heroNames: ['huskar'],
    abilityNames: ['storm_spirit_ball_lightning'],
    mode: 'demo',
    status: 'needs_retest',
    confidence: 'single_report',
    publishedAt: '2026-04-01',
    sourceUrl: REDDIT_DEMO_TESTING,
    summary:
      'A player reports Ball Lightning on Huskar behaves differently in demo than in Ability Draft.',
    validationTask:
      'Repeat the same setup in demo and actual Ability Draft and store both results separately.',
  },
]
