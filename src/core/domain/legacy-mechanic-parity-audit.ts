import { ABILITY_INTERACTION_RULES } from './ability-interaction-rules'
import type { AbilityDamageEventProperty } from './ability-tags'
import { adaptAbilityInteractionRule } from './ability-interaction-fact-adapter'
import { DRAFT_PLAN_KINDS, type DraftPlanKind } from './draft-plan-engine'
import { validateMechanicFactDataset } from './mechanic-fact-validator'
import { MECHANIC_FACT_SCHEMA_VERSION, type MechanicEffectKind } from './mechanic-fact-model'
import { adaptLegacyAbilityMechanics } from './legacy-mechanic-adapter'
import {
  adaptLegacyInnateRuleToMechanicalFacts,
  type LegacyInnateRuleMechanicalFactAdaptation,
} from './legacy-innate-rule-mechanical-fact-adapter'
import type { CanonicalInnateAbilityCandidate } from './canonical-innate-rule-matcher'
import { INNATE_ABILITY_MECHANICS } from './innate-ability-mechanics'
import { INNATE_RULES } from './innate-rules'
import {
  buildLegacyInnateRuleBridge,
  type LegacyInnateRuleBridgeSummary,
} from './legacy-innate-rule-bridge'
import { INNATE_HERO_CATALOG, PENDING_INNATE_HERO_PROFILES } from './innate-hero-catalog'

export type LegacyParityStatus = 'covered' | 'partial' | 'unsupported'

export type LegacyParitySourceFamily =
  | 'ability_interaction_rule'
  | 'innate_rule'
  | 'draft_plan_family'

export interface LegacyParityAuditEntry {
  family: LegacyParitySourceFamily
  id: string
  label: string
  parityStatus: LegacyParityStatus
  canonicalMatchKind: string | null
  heroName?: string
  scope?: 'hero_model' | 'ability_granted' | 'hero_model_adaptation'
  selectorKinds?: readonly string[]
  grantedByAbilityNames?: readonly string[]
  abilityNames?: readonly string[]
  legacyTestCoverage: readonly string[]
  canonicalParityTestCoverage: readonly string[]
  knownGaps: readonly string[]
}

export interface LegacyParityStatusCounts {
  total: number
  covered: number
  partial: number
  unsupported: number
}

export interface LegacyParityAudit {
  entries: readonly LegacyParityAuditEntry[]
  summary: {
    totalSourceEntries: number
    abilityInteractionRules: LegacyParityStatusCounts
    innateRules: LegacyParityStatusCounts
    innateRulesByScope: Readonly<
      Record<'hero_model' | 'ability_granted' | 'hero_model_adaptation', number>
    >
    draftPlanFamilies: LegacyParityStatusCounts
  }
  pairResultContractCoverage: {
    totalPairRules: number
    normalizedContractCovered: number
    coveredRuleIds: readonly string[]
    scope: 'targeted_cross_engine_fixtures_not_full_behavior_matrix'
  }
  pairDraftStateCoverage: {
    totalPairRules: number
    rulesWithAllDraftStates: number
    verifiedRuleIds: readonly string[]
    draftStates: readonly ['neither_drafted', 'source_only', 'listener_only', 'both_drafted']
    verifiedRuleStateCases: number
    scope: 'targeted_source_fixtures_not_exhaustive_sources_or_ownership'
  }
  pairSourceDraftStateCoverage: {
    reviewedDamageSourceFactCount: number
    verifiedRuleSourceStateCases: number
    sourceStateCoverageByRule: readonly {
      ruleId: string
      reviewedSourceFactCount: number
      verifiedStateCases: number
    }[]
    scope: 'reviewed_damage_facts_compared_across_feasible_draft_states'
  }
  pairUpgradeReadinessCoverage: {
    totalPairRules: number
    rulesWithUpgradeRequirement: number
    rulesWithoutUpgradeRequirement: number
    verifiedRuleIds: readonly string[]
    inventoryStates: readonly ['not_supplied', 'known_empty', 'scepter_only', 'shard_owned']
    verifiedRuleInventoryStateCases: number
    runtimeSource: 'playing_mode_local_hero_upgrade_flags'
    completeSnapshotRequires: readonly ['aghanims_shard', 'aghanims_scepter']
    unknownWhen: readonly ['disconnected', 'spectating', 'incomplete_upgrade_flags']
    scope: 'cross_engine_matrix_with_playing_mode_local_gsi_feed_not_spectator_row_attribution'
  }
  pairEventPropertyCoverage: {
    requiredProperties: readonly AbilityDamageEventProperty[]
    legacyDamageRecordCount: number
    fullyAnnotatedRecordCount: number
    incompleteRecordCount: number
  }
  abilityMechanicDataset: {
    registryAbilityCount: number
    abilityDraftAbilityCount: number
    legacyFactCount: number
    canonicalFactCount: number
    canonicalDatasetValid: boolean
    canonicalDatasetIssueCount: number
    behaviorParity: 'schema_adapter_validated_not_exhaustively_behavioral'
  }
  innateRuleBridge: LegacyInnateRuleBridgeSummary
  innateSelectorFixtureCoverage: {
    registryRuleCount: number
    selectorPositiveFixtureCount: number
    actorMatrixFixtureRuleIds: readonly string[]
    positiveFixtureSource: 'selector_derived_synthetic'
    registryAbilityCount: number
    noRegistryCandidateRuleIds: readonly string[]
    scope: 'selector_semantics_not_real_ability_evidence'
  }
  innateMechanicalFactAdapterCoverage: {
    totalRules: number
    rulesWithCandidateMatches: number
    rulesRequiringActorContext: number
    rulesWithMechanicalFactLinks: number
    rulesWithCandidateOnlyLinks: number
    rulesWithoutCandidateMatches: number
    candidateMatchCount: number
    matchedFactCount: number
    fullEffectMappings: 0
    rules: readonly {
      ruleId: string
      status: LegacyInnateRuleMechanicalFactAdaptation['status']
      candidateMatchCount: number
      matchedFactCount: number
      candidateAbilityNames: readonly string[]
      matchedFactIds: readonly string[]
      candidateOnlyAbilityNames: readonly string[]
    }[]
    scope: 'links_existing_mechanical_facts_without_inventing_innate_effects'
  }
  innateEffectMappingCoverage: {
    totalRules: number
    uniqueLegacyEffectCategories: number
    typedEffectMappedRules: 0
    categories: readonly {
      legacyEffect: (typeof INNATE_RULES)[number]['effect']
      ruleCount: number
      ruleIds: readonly string[]
      possibleCanonicalEffectKinds: readonly MechanicEffectKind[]
      mappingStatus: 'category_only_not_mapped'
      requiredEvidence: readonly string[]
    }[]
    scope: 'candidate_kinds_are_hints_not_typed_fact_mappings'
  }
  innateTypedSubeffectCoverage: {
    totalRules: number
    rulesWithTypedSubeffects: number
    fullRuleMappings: 0
    mappings: readonly {
      ruleId: string
      sourceAbilityName: string
      grantedAbilityName: string
      effectKind: 'ability_grant'
      factId: string
      evidenceUrl: string
      evidenceState: 'verified'
      requiredHeroModel?: string
      remainsPartial: true
      remainingGap: string
    }[]
    scope: 'verified_typed_subeffects_only_not_full_innate_effect_mapping'
  }
  innateTypedTransformationCoverage: {
    totalRules: number
    rulesWithTypedTransformations: number
    transformationFactCount: number
    fullRuleMappings: 0
    mappings: readonly {
      ruleId: string
      sourceAbilityName: string
      factId: string
      transformationId: string
      transformationState: 'enabled' | 'disabled'
      requiredHeroModel: string
      evidenceUrl: string
      evidenceState: 'verified'
      abilityDraftAvailability: 'available'
      remainsPartial: true
      remainingGap: string
    }[]
    scope: 'verified_directional_transformation_subeffects_only_not_full_innate_effect_mapping'
  }
  innateHeroCatalogue: {
    activeProfileCount: number
    pendingProfileCount: number
    pendingHeroNames: readonly string[]
    legacyRuleHeroNames: readonly string[]
    legacyRuleHeroesPendingInCatalogue: readonly string[]
  }
  attackCarryPolicyDecision: {
    family: 'attackCarry'
    disposition: 'legacy_only_explicitly_unsupported'
    legacyHeuristicPreserved: true
    canonicalMatcherEnabled: false
    outputConfidence: 'inferred'
    reason: string
    reopenCriteria: readonly string[]
  }
}

interface ParityDeclaration {
  parityStatus: LegacyParityStatus
  canonicalMatchKind: string | null
  legacyTestCoverage: readonly string[]
  canonicalParityTestCoverage: readonly string[]
  knownGaps: readonly string[]
}

const ABILITY_INTERACTION_PARITY: Readonly<Record<string, ParityDeclaration>> = {
  'batrider-sticky-napalm-owner-damage-events': {
    parityStatus: 'partial',
    canonicalMatchKind: 'event_reaction',
    legacyTestCoverage: [
      'ability-interaction-engine.test.ts: Sticky Napalm source attribution and draft candidate matching',
      'ability-interaction-fact-adapter.test.ts: eligible legacy Sticky Napalm candidate',
    ],
    canonicalParityTestCoverage: [
      'ability-interaction-fact-adapter.test.ts: normalized pair-result contract matches across legacy and canonical Sticky Napalm results, including the complete damage-event descriptor and display metadata',
      'ability-interaction-fact-adapter.test.ts: one shared result contract aggregates direct and periodic source events from separate canonical event_reaction matches',
      'ability-interaction-fact-adapter.test.ts: missing/true excluded event flags are rejected by both matchers; normalized result projection remains identical for eligible events',
      'ability-interaction-fact-adapter.test.ts: no-pick, source-only, listener-only and both-picked states match the legacy pair-result contract on targeted source fixtures',
      'ability-interaction-parity-matrix.test.ts: all 13 reviewed source damage facts are compared against every feasible draft-state orientation for this listener',
      'ability-interaction-parity-matrix.test.ts: legacy/canonical results agree across unknown, empty, Scepter-only and Shard-owned inventory snapshots for every draft orientation',
    ],
    knownGaps: [
      'Legacy and canonical candidate selection now both require every excluded source-event property to be explicitly false; missing or true values reject the event in both engines.',
      'A shared result-contract projector produces equal normalized pair results in targeted fixtures; this helper is not wired into the production UI or legacy runtime path.',
      'All currently reviewed source facts and accepted mechanisms are compared across feasible draft states; new abilities and patch changes still require evidence and matching regression coverage.',
      'Canonical ownership regressions now reject mismatched owner IDs/roles; exhaustive identity evidence for every production draft-seat attribution path remains open.',
      'All 13 current curated damage records explicitly annotate the three required properties; any newly introduced or unreviewed source must remain unknown until reviewed.',
    ],
  },
  'jakiro-liquid-frost-owner-damage-events': {
    parityStatus: 'partial',
    canonicalMatchKind: 'event_reaction',
    legacyTestCoverage: [
      'ability-interaction-engine.test.ts: Liquid Frost companion ability and Shard condition',
      'ability-interaction-fact-adapter.test.ts: legacy candidate requires the same-player Liquid Fire pick',
    ],
    canonicalParityTestCoverage: [
      'ability-interaction-fact-adapter.test.ts: normalized pair-result contract matches for Liquid Frost with same-player Liquid Fire, including Shard gate and display metadata',
      'ability-interaction-fact-adapter.test.ts: missing or teammate-owned Liquid Fire is rejected',
      'ability-interaction-fact-adapter.test.ts: the complete normalized result equals legacy output for Shard, same-player companion, target status, evidence, damage and recommendation metadata',
      'ability-interaction-fact-adapter.test.ts: no-pick, source-only, listener-only and both-picked states match legacy with the same-player Liquid Fire dependency preserved',
      'ability-interaction-parity-matrix.test.ts: all 12 reviewed source damage facts other than Macropyre itself are compared across every feasible draft-state orientation; Liquid Fire remains a same-player prerequisite',
      'ability-interaction-parity-matrix.test.ts: legacy/canonical results agree across unknown, empty, Scepter-only and Shard-owned inventory snapshots for every draft orientation',
    ],
    knownGaps: [
      'Legacy and canonical candidate selection both require every excluded source-event property to be explicitly false; missing or true values reject the event in both engines.',
      'The canonical event matcher retains the required Shard condition; an explicit owned-upgrade snapshot distinguishes missing from available while an omitted snapshot remains unknown.',
      'No production inventory provider currently supplies ownedUpgrades; the new readiness contract remains fixture-tested until runtime code can provide a complete player inventory snapshot.',
      'All currently reviewed source facts and accepted mechanisms are compared across feasible draft states; new abilities and patch changes still require evidence and matching regression coverage.',
      'Canonical ownership regressions now reject mismatched owner IDs/roles; exhaustive identity evidence for every production draft-seat attribution path remains open.',
      'All 13 current curated damage records explicitly annotate the three required properties; any newly introduced or unreviewed source must remain unknown until reviewed.',
    ],
  },
}

const INNATE_RULES_WITHOUT_REGISTRY_CANDIDATES = [
  'lone-druid-summon-spirit-bear-savage-roar',
  'lone-druid-summon-spirit-bear-spirit-link',
  'faceless-void-chronosphere-model-immunity',
] as const

const INNATE_RULE_PARITY: ParityDeclaration = {
  parityStatus: 'partial',
  canonicalMatchKind: 'innate_modifier',
  legacyTestCoverage: [
    'innate-engine.test.ts: legacy InnateRule evaluation and model-matrix behavior',
  ],
  canonicalParityTestCoverage: [
    'canonical-innate-rule-matcher.test.ts: selector-derived synthetic positive fixtures and cross-engine selector/result equality for all 18 owner-local InnateRule entries',
    'canonical-innate-rule-matcher.test.ts: teammate-only Phantom Lancer rule is withheld from single-actor matching until a target relationship is supplied',
    'innate-engine.test.ts: directed actor matrix covers Phantom Lancer Illusory Armaments on a teammate-owned Chaos Knight Phantasm Scepter illusion',
    'canonical-innate-rule-matcher.test.ts: actual 94-key owner-local registry comparison and explicit assertion of three InnateRule entries without a real registry candidate',
    'canonical-innate-rule-matcher.test.ts: model ownership, ability-granted activation, tag conjunction/disjunction, exact-name selectors, explicit exclusions, exact triggers, copy-source/target-team filters, ward unit type and deduplication negatives',
  ],
  knownGaps: [
    'The selector matcher preserves legacy explanation and conditional metadata, but InnateEffectKind remains a display category rather than a concrete typed MechanicalFact effect and magnitude.',
    'Single-actor matching deliberately withholds teammate-only and opponent-only rules; those scopes are evaluated only after the production actor matrix proves the target seat relationship.',
    'The canonical provider accepts getHeroModelFacts only as an injected lookup. No production provider currently supplies it, so runtime heroModelFacts coverage is unavailable and this matcher is not wired into live recommendations.',
    'Bex remains a pending generated hero-model profile; the Bex rule is testable with an explicit model context but is not a production model-selection path.',
    'Three rules have no matching candidate in the current 94-key mechanic registry (both Lone Druid Spirit Bear ability bindings and Faceless Void Chronosphere); their positive selector checks use synthetic fixtures and are not real-ability data evidence. Skywrath Shield of the Scion matches real damage candidates from the current registry when Mystic Flare is included as the activation gate.',
  ],
}

type InnateLegacyEffectKind = (typeof INNATE_RULES)[number]['effect']

const VERIFIED_INNATE_ABILITY_GRANT_SUBEFFECTS = [
  {
    ruleId: 'tinker-rearm-grants-keen-conveyance',
    sourceAbilityName: 'tinker_rearm',
    grantedAbilityName: 'tinker_keen_conveyance',
    remainingGap:
      'The ability-grant fact proves Keen Conveyance is unlocked by Rearm; its teleport target rules, channel timing and conditional self-conveyance behavior are not represented by this innate sub-effect.',
  },
  {
    ruleId: 'earth-spirit-stone-remnant-magnetize-unlock',
    sourceAbilityName: 'earth_spirit_magnetize',
    grantedAbilityName: 'earth_spirit_stone_caller',
    remainingGap:
      'The ability-grant fact proves Stone Remnant is unlocked by Magnetize; the complete shared-resource lifecycle, charge rules, recipient scope and every ability interaction remain separate facts.',
  },
  {
    ruleId: 'monkey-king-mischief-wukongs-command-unlock',
    sourceAbilityName: 'monkey_king_wukongs_command',
    grantedAbilityName: 'monkey_king_mischief',
    remainingGap:
      'The ability-grant fact and required Monkey King model condition are typed; the disguise behavior and model-specific tree restriction remain explanatory metadata rather than a complete typed transformation contract.',
  },
] as const

const VERIFIED_INNATE_TRANSFORMATION_SUBEFFECTS = [
  {
    ruleId: 'troll-warlord-battle-stance-whirling-axes',
    sourceAbilityName: 'troll_warlord_whirling_axes_melee',
    transformationId: 'battle_stance',
    transformationState: 'enabled',
    requiredHeroModel: 'trollwarlord',
    remainingGap:
      'This fact records the on transition only. Battle Stance armor scaling, melee base attack time/range, attack-form side effects and persistence are not yet represented by this innate sub-effect.',
  },
  {
    ruleId: 'troll-warlord-battle-stance-whirling-axes',
    sourceAbilityName: 'troll_warlord_whirling_axes_ranged',
    transformationId: 'battle_stance',
    transformationState: 'disabled',
    requiredHeroModel: 'trollwarlord',
    remainingGap:
      'This fact records the off transition only. Ranged-form attack behavior, the opposite melee transition and shared Battle Stance stat effects are not a complete typed transformation contract.',
  },
] as const

const INNATE_EFFECT_MAPPING_HINTS: Readonly<
  Record<
    InnateLegacyEffectKind,
    {
      possibleCanonicalEffectKinds: readonly MechanicEffectKind[]
      requiredEvidence: readonly string[]
    }
  >
> = {
  attack_speed: {
    possibleCanonicalEffectKinds: ['attack_speed'],
    requiredEvidence: [
      'Exact recipient, attack-speed magnitude, level scaling and duration/aura scope.',
      'Patch-reviewed stacking, caps and any summon/illusion recipient restrictions.',
    ],
  },
  custom: {
    possibleCanonicalEffectKinds: ['other'],
    requiredEvidence: [
      'A rule-specific mechanical description replacing the generic custom label.',
      'Concrete effect kind, trigger, target/recipient, conditions and magnitude where applicable.',
    ],
  },
  illusion_damage: {
    possibleCanonicalEffectKinds: ['damage'],
    requiredEvidence: [
      'Exact damage owner/source attribution and affected unit class (including illusion ownership).',
      'Damage type, mechanism, target scope, trigger and patch-reviewed magnitude.',
    ],
  },
  mobility: {
    possibleCanonicalEffectKinds: ['movement_speed', 'forced_movement', 'reposition'],
    requiredEvidence: [
      'Whether the effect changes speed, forcibly moves a unit or repositions/transports it.',
      'Affected unit/team, timing, distance or speed, duration and patch-reviewed values.',
    ],
  },
  spell_damage: {
    possibleCanonicalEffectKinds: ['damage'],
    requiredEvidence: [
      'Damage type, damage mechanism, source attribution and target scope.',
      'Exact trigger/conditions and patch-reviewed damage magnitude or scaling.',
    ],
  },
  summon_attack_speed: {
    possibleCanonicalEffectKinds: ['attack_speed'],
    requiredEvidence: [
      'Exact recipient unit classes and ownership rules for summons/illusions.',
      'Attack-speed magnitude, level scaling, duration/aura scope and patch validity.',
    ],
  },
  survivability: {
    possibleCanonicalEffectKinds: [
      'survivability',
      'shield',
      'armor',
      'magic_resistance',
      'status_resistance',
      'evasion',
      'damage_reduction',
      'heal',
    ],
    requiredEvidence: [
      'Which concrete defensive mechanism or combination is granted.',
      'Recipient, damage/status types affected, conditions, duration and exact magnitudes.',
    ],
  },
  utility: {
    possibleCanonicalEffectKinds: [
      'ability_grant',
      'resource_change',
      'cooldown_interaction',
      'unit_creation',
      'unit_control',
      'transformation',
      'other',
    ],
    requiredEvidence: [
      'Concrete effect class and event/trigger, rather than a broad utility label.',
      'Target/recipient, ownership, ability/resource identity, conditions and any magnitude.',
    ],
  },
}

const DRAFT_PLAN_PARITY: Readonly<Record<DraftPlanKind, ParityDeclaration>> = {
  controlledUnits: {
    parityStatus: 'partial',
    canonicalMatchKind: 'unit_recipient',
    legacyTestCoverage: [
      'draft-plan-engine.test.ts: controlled-unit creation and recipient suggestions',
    ],
    canonicalParityTestCoverage: [
      'legacy-mechanic-parity.test.ts: explicitly owned controlled_summon recipient parity',
      'mechanic-fact-matcher.test.ts: recipient matching for a typed created-unit class',
    ],
    knownGaps: [
      'Parity currently proves one typed controlled_summon path, not every controlled_summon, controlled_creep, familiar, illusion, strong_illusion, and clone selector combination.',
      'Legacy model-innate buff sources are not supplied as canonical heroModelFacts in production.',
      'Tag-only summon leads and unknown unit ownership must remain possible/unknown rather than verified; the complete exception matrix is not cross-engine tested.',
    ],
  },
  attackCarry: {
    parityStatus: 'unsupported',
    canonicalMatchKind: null,
    legacyTestCoverage: ['draft-plan-engine.test.ts: right-click source/steroid heuristic'],
    canonicalParityTestCoverage: [],
    knownGaps: [
      'The canonical matcher has no attack_carry match kind or equivalent plan policy.',
      'Legacy inference depends on right-click effect sets plus steroid tags or attack_modifier facts; the distinction from spell-only steroids is not represented as a reviewed canonical relationship.',
    ],
  },
  statusFollowup: {
    parityStatus: 'partial',
    canonicalMatchKind: 'status_follow_up',
    legacyTestCoverage: [
      'draft-plan-engine.test.ts: exact status, type and family selector semantics',
      'legacy-mechanic-parity.test.ts: exact status ID and wrong-ID rejection',
    ],
    canonicalParityTestCoverage: [
      'legacy-mechanic-parity.test.ts: synthetic exact status follow-up',
      'legacy-mechanic-parity.test.ts: Axe taunt and Troll blind exact-ID links with wrong-ID negatives',
      'status-mechanics-parity.test.ts: exact ID, status type and reviewed family selectors with wrong ID/type/family, polarity and target-side negatives in both engines',
      'status-mechanics-parity.test.ts: four draftable armor_reduction producers into active Bristleback Quill Spray plus explicit rejection of catalog-only Slardar, with target/polarity/type/status/relation/ownership/gate negatives in both engines',
      'mechanic-fact-matcher.test.ts: exact ID, status type and reviewed status-family matching',
    ],
    knownGaps: [
      'Stage 3.9 compares exact ID, type and reviewed family selectors plus polarity and target side across both engines; conditional-state combinations and equivalence for every active family selector remain incomplete.',
      'Three producer/consumer selectors are registered: two exact Counter Helix modifier IDs and one type-level armor_reduction link into active Quill Spray. The producer sample and timing/ownership dimensions remain incomplete, so status follow-up parity remains partial.',
    ],
  },
  statusCounter: {
    parityStatus: 'partial',
    canonicalMatchKind: 'dispel_counter',
    legacyTestCoverage: [
      'draft-plan-engine.test.ts: dispel strength against enemy-held statuses',
      'legacy-mechanic-parity.test.ts: strong-dispel counter and basic-dispel rejection',
    ],
    canonicalParityTestCoverage: [
      'legacy-mechanic-parity.test.ts: Lion Impale to allied Abaddon Aphotic Shield and Legion Commander Press the Attack',
      "status-mechanics-parity.test.ts: real Lion Hex and Shadow Shaman Hex strong-dispel fixtures; basic Fortune's End rejection",
      'status-mechanics-parity.test.ts: basic/strong coverage, wrong recipient side, purge direction, unknown/omitted/death-only/undispellable statuses in both engines',
      'mechanic-fact-matcher.test.ts: cleanse/purge, target side, dispel strength, unknown/death-only/undispellable status handling',
    ],
    knownGaps: [
      'Stage 3.9 compares real Hex cleanses and a synthetic positive/negative matrix, but immunity interactions, status resistance, timing and every recipient/ownership exception remain incomplete.',
      'Only three dispel-source facts are registered; unknown or omitted status dispel data must stay fail-closed and must never be inferred from status type.',
    ],
  },
}

function assertExactIds(
  family: string,
  sourceIds: readonly string[],
  declarationIds: readonly string[],
): void {
  const missing = sourceIds.filter((id) => !declarationIds.includes(id))
  const stale = declarationIds.filter((id) => !sourceIds.includes(id))
  if (missing.length > 0 || stale.length > 0) {
    throw new Error(
      `Legacy parity audit declarations for ${family} are out of sync. Missing: ${missing.join(', ') || 'none'}. Stale: ${stale.join(', ') || 'none'}.`,
    )
  }
}

function summarize(entries: readonly LegacyParityAuditEntry[]): LegacyParityStatusCounts {
  return {
    total: entries.length,
    covered: entries.filter((entry) => entry.parityStatus === 'covered').length,
    partial: entries.filter((entry) => entry.parityStatus === 'partial').length,
    unsupported: entries.filter((entry) => entry.parityStatus === 'unsupported').length,
  }
}

/**
 * Exhaustive disposition of current production legacy sources. "Partial" means
 * a canonical vertical slice and focused parity fixtures exist, not that the
 * entire legacy output contract is equivalent. "Unsupported" is explicit and
 * fail-closed: it must not be presented as canonical parity.
 */
function buildInnateMechanicalFactAdapterCoverage(): LegacyParityAudit['innateMechanicalFactAdapterCoverage'] {
  const candidates: CanonicalInnateAbilityCandidate[] = Object.entries(
    INNATE_ABILITY_MECHANICS,
  ).map(([abilityName, mechanics]) => ({
    abilityName,
    displayName: abilityName,
    facts: adaptLegacyAbilityMechanics(abilityName, mechanics),
  }))
  const draftedAbilityNames = [
    ...Object.keys(INNATE_ABILITY_MECHANICS),
    ...INNATE_RULES.flatMap((rule) => rule.grantedByAbilityNames ?? []),
  ]
  const adaptations = INNATE_RULES.map((rule) =>
    adaptLegacyInnateRuleToMechanicalFacts({
      rule,
      candidates,
      heroName: rule.scope === 'ability_granted' ? null : rule.heroName,
      draftedAbilityNames,
    }),
  )
  const candidateOnly = (adaptation: LegacyInnateRuleMechanicalFactAdaptation) =>
    adaptation.matches.filter((match) => match.matchedFacts.length === 0)
  const factLinked = (adaptation: LegacyInnateRuleMechanicalFactAdaptation) =>
    adaptation.matches.filter((match) => match.matchedFacts.length > 0)

  return {
    totalRules: adaptations.length,
    rulesWithCandidateMatches: adaptations.filter((adaptation) => adaptation.matches.length > 0)
      .length,
    rulesRequiringActorContext: adaptations.filter(
      (adaptation) => adaptation.status === 'actor_context_required',
    ).length,
    rulesWithMechanicalFactLinks: adaptations.filter(
      (adaptation) => factLinked(adaptation).length > 0,
    ).length,
    rulesWithCandidateOnlyLinks: adaptations.filter(
      (adaptation) => candidateOnly(adaptation).length > 0,
    ).length,
    rulesWithoutCandidateMatches: adaptations.filter(
      (adaptation) => adaptation.status === 'no_candidate_match',
    ).length,
    candidateMatchCount: adaptations.reduce(
      (total, adaptation) => total + adaptation.candidateMatchCount,
      0,
    ),
    matchedFactCount: adaptations.reduce(
      (total, adaptation) => total + adaptation.matchedFactCount,
      0,
    ),
    fullEffectMappings: 0,
    rules: adaptations.map((adaptation) => ({
      ruleId: adaptation.ruleId,
      status: adaptation.status,
      candidateMatchCount: adaptation.candidateMatchCount,
      matchedFactCount: adaptation.matchedFactCount,
      candidateAbilityNames: adaptation.matches.map((match) => match.candidateAbilityName),
      matchedFactIds: adaptation.matches.flatMap((match) => match.matchedFactIds),
      candidateOnlyAbilityNames: candidateOnly(adaptation).map(
        (match) => match.candidateAbilityName,
      ),
    })),
    scope: 'links_existing_mechanical_facts_without_inventing_innate_effects',
  }
}

export function buildLegacyParityAudit(): LegacyParityAudit {
  assertExactIds(
    'ABILITY_INTERACTION_RULES',
    ABILITY_INTERACTION_RULES.map((rule) => rule.id),
    Object.keys(ABILITY_INTERACTION_PARITY),
  )
  assertExactIds('DRAFT_PLAN_KINDS', [...DRAFT_PLAN_KINDS], Object.keys(DRAFT_PLAN_PARITY))
  const normalizedPairResultRuleIds = [
    'batrider-sticky-napalm-owner-damage-events',
    'jakiro-liquid-frost-owner-damage-events',
  ]
  assertExactIds(
    'normalized pair-result contract fixtures',
    ABILITY_INTERACTION_RULES.map((rule) => rule.id),
    normalizedPairResultRuleIds,
  )

  const verifiedPairDraftStateRuleIds = [
    'batrider-sticky-napalm-owner-damage-events',
    'jakiro-liquid-frost-owner-damage-events',
  ] as const
  const pairDraftStates = [
    'neither_drafted',
    'source_only',
    'listener_only',
    'both_drafted',
  ] as const
  const verifiedPairUpgradeReadinessRuleIds = [
    'batrider-sticky-napalm-owner-damage-events',
    'jakiro-liquid-frost-owner-damage-events',
  ] as const
  const pairInventoryStates = [
    'not_supplied',
    'known_empty',
    'scepter_only',
    'shard_owned',
  ] as const
  assertExactIds(
    'pair upgrade-readiness parity fixtures',
    ABILITY_INTERACTION_RULES.map((rule) => rule.id),
    verifiedPairUpgradeReadinessRuleIds,
  )
  assertExactIds(
    'pair draft-state parity fixtures',
    ABILITY_INTERACTION_RULES.map((rule) => rule.id),
    verifiedPairDraftStateRuleIds,
  )

  const abilityInteractions: LegacyParityAuditEntry[] = ABILITY_INTERACTION_RULES.map((rule) => {
    const declaration = ABILITY_INTERACTION_PARITY[rule.id]
    const canonicalFacts = adaptAbilityInteractionRule(rule)
    return {
      family: 'ability_interaction_rule',
      id: rule.id,
      label: rule.reactorAbilityNames.join(', '),
      ...declaration,
      knownGaps: [...declaration.knownGaps],
      legacyTestCoverage: [...declaration.legacyTestCoverage],
      canonicalParityTestCoverage: [...declaration.canonicalParityTestCoverage],
      ...(canonicalFacts.length === 0 ? { parityStatus: 'unsupported' as const } : {}),
    }
  })

  const innateScopes = {
    hero_model: 0,
    ability_granted: 0,
    hero_model_adaptation: 0,
  }
  const innateRules: LegacyParityAuditEntry[] = INNATE_RULES.map((rule) => {
    const scope = rule.scope ?? 'hero_model'
    innateScopes[scope] += 1
    return {
      family: 'innate_rule',
      id: rule.id,
      label: rule.innateName,
      parityStatus: INNATE_RULE_PARITY.parityStatus,
      canonicalMatchKind: INNATE_RULE_PARITY.canonicalMatchKind,
      heroName: rule.heroName,
      scope,
      selectorKinds: [...new Set((rule.mechanicSelectors ?? []).map((selector) => selector.kind))],
      grantedByAbilityNames: [...(rule.grantedByAbilityNames ?? [])],
      abilityNames: [...(rule.abilityNames ?? [])],
      legacyTestCoverage: [...INNATE_RULE_PARITY.legacyTestCoverage],
      canonicalParityTestCoverage: [...INNATE_RULE_PARITY.canonicalParityTestCoverage],
      knownGaps: [...INNATE_RULE_PARITY.knownGaps],
    }
  })

  const draftPlanFamilies: LegacyParityAuditEntry[] = DRAFT_PLAN_KINDS.map((kind) => {
    const declaration = DRAFT_PLAN_PARITY[kind]
    return {
      family: 'draft_plan_family',
      id: kind,
      label: kind,
      ...declaration,
      legacyTestCoverage: [...declaration.legacyTestCoverage],
      canonicalParityTestCoverage: [...declaration.canonicalParityTestCoverage],
      knownGaps: [...declaration.knownGaps],
    }
  })

  const entries = [...abilityInteractions, ...innateRules, ...draftPlanFamilies]
  const innateRuleBridge = buildLegacyInnateRuleBridge()
  const abilityMechanics = Object.entries(INNATE_ABILITY_MECHANICS)
  const legacyFacts = abilityMechanics.flatMap(([abilityName, mechanics]) =>
    adaptLegacyAbilityMechanics(abilityName, mechanics),
  )
  const validation = validateMechanicFactDataset({
    schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
    facts: legacyFacts,
  })
  const requiredEventProperties = [
    ...new Set(ABILITY_INTERACTION_RULES.flatMap((rule) => rule.excludedDamageProperties ?? [])),
  ]
  const legacyDamageRecords = abilityMechanics.flatMap(([, mechanics]) =>
    mechanics.filter(
      (mechanic) => mechanic.kind === 'damage' && mechanic.trigger === 'damage_dealt',
    ),
  )
  const fullyAnnotatedDamageRecords = legacyDamageRecords.filter((mechanic) =>
    requiredEventProperties.every(
      (property) => mechanic.damageEventProperties?.[property] === false,
    ),
  )
  const unavailableAbilityNames = abilityMechanics
    .filter(([, mechanics]) =>
      mechanics.some((mechanic) => mechanic.availableInAbilityDraft === false),
    )
    .map(([abilityName]) => abilityName)

  const legacyRuleHeroNames = [...new Set(INNATE_RULES.map((rule) => rule.heroName))].sort()
  const pendingHeroNames = PENDING_INNATE_HERO_PROFILES.map((profile) => profile.heroName)
  const pendingSet = new Set(pendingHeroNames)

  return {
    entries,
    summary: {
      totalSourceEntries: entries.length,
      abilityInteractionRules: summarize(abilityInteractions),
      innateRules: summarize(innateRules),
      innateRulesByScope: innateScopes,
      draftPlanFamilies: summarize(draftPlanFamilies),
    },
    pairResultContractCoverage: {
      totalPairRules: abilityInteractions.length,
      normalizedContractCovered: normalizedPairResultRuleIds.length,
      coveredRuleIds: normalizedPairResultRuleIds,
      scope: 'targeted_cross_engine_fixtures_not_full_behavior_matrix',
    },
    pairDraftStateCoverage: {
      totalPairRules: abilityInteractions.length,
      rulesWithAllDraftStates: verifiedPairDraftStateRuleIds.length,
      verifiedRuleIds: verifiedPairDraftStateRuleIds,
      draftStates: pairDraftStates,
      verifiedRuleStateCases: verifiedPairDraftStateRuleIds.length * pairDraftStates.length,
      scope: 'targeted_source_fixtures_not_exhaustive_sources_or_ownership',
    },
    pairSourceDraftStateCoverage: (() => {
      const reviewedDamageFacts = abilityMechanics.flatMap(([abilityName, mechanics]) =>
        mechanics
          .filter(
            (mechanic) =>
              mechanic.kind === 'damage' &&
              mechanic.trigger === 'damage_dealt' &&
              mechanic.damageAttribution === 'ability_owner' &&
              mechanic.targetTeam === 'enemy' &&
              mechanic.damageType !== undefined &&
              mechanic.damageMechanism !== undefined &&
              requiredEventProperties.every(
                (property) => mechanic.damageEventProperties?.[property] === false,
              ),
          )
          .map((mechanic) => ({ abilityName, mechanic })),
      )
      const sourceStateCoverageByRule = ABILITY_INTERACTION_RULES.map((rule) => {
        const sourceFacts = reviewedDamageFacts.filter(
          ({ abilityName }) => !rule.reactorAbilityNames.includes(abilityName),
        )
        const verifiedStateCases = sourceFacts.reduce(
          (total, sourceFact) =>
            total +
            pairDraftStates.filter(
              (state) =>
                !(
                  state === 'listener_only' &&
                  rule.requiredAbilities?.includes(sourceFact.abilityName)
                ),
            ).length,
          0,
        )
        return {
          ruleId: rule.id,
          reviewedSourceFactCount: sourceFacts.length,
          verifiedStateCases,
        }
      })
      return {
        reviewedDamageSourceFactCount: reviewedDamageFacts.length,
        verifiedRuleSourceStateCases: sourceStateCoverageByRule.reduce(
          (total, coverage) => total + coverage.verifiedStateCases,
          0,
        ),
        sourceStateCoverageByRule,
        scope: 'reviewed_damage_facts_compared_across_feasible_draft_states' as const,
      }
    })(),
    pairUpgradeReadinessCoverage: {
      totalPairRules: abilityInteractions.length,
      rulesWithUpgradeRequirement: ABILITY_INTERACTION_RULES.filter(
        (rule) => rule.requiredUpgrade !== undefined,
      ).length,
      rulesWithoutUpgradeRequirement: ABILITY_INTERACTION_RULES.filter(
        (rule) => rule.requiredUpgrade === undefined,
      ).length,
      verifiedRuleIds: verifiedPairUpgradeReadinessRuleIds,
      inventoryStates: pairInventoryStates,
      verifiedRuleInventoryStateCases:
        verifiedPairUpgradeReadinessRuleIds.length *
        pairInventoryStates.length *
        pairDraftStates.length,
      runtimeSource: 'playing_mode_local_hero_upgrade_flags',
      completeSnapshotRequires: ['aghanims_shard', 'aghanims_scepter'],
      unknownWhen: ['disconnected', 'spectating', 'incomplete_upgrade_flags'],
      scope: 'cross_engine_matrix_with_playing_mode_local_gsi_feed_not_spectator_row_attribution',
    },
    pairEventPropertyCoverage: {
      requiredProperties: requiredEventProperties,
      legacyDamageRecordCount: legacyDamageRecords.length,
      fullyAnnotatedRecordCount: fullyAnnotatedDamageRecords.length,
      incompleteRecordCount: legacyDamageRecords.length - fullyAnnotatedDamageRecords.length,
    },
    abilityMechanicDataset: {
      registryAbilityCount: abilityMechanics.length,
      abilityDraftAbilityCount: abilityMechanics.length - unavailableAbilityNames.length,
      legacyFactCount: abilityMechanics.reduce(
        (total, [, mechanics]) => total + mechanics.length,
        0,
      ),
      canonicalFactCount: legacyFacts.length,
      canonicalDatasetValid: validation.valid,
      canonicalDatasetIssueCount: validation.issues.length,
      behaviorParity: 'schema_adapter_validated_not_exhaustively_behavioral',
    },
    innateRuleBridge: innateRuleBridge.summary,
    innateSelectorFixtureCoverage: {
      registryRuleCount: INNATE_RULES.length,
      selectorPositiveFixtureCount: INNATE_RULES.filter(
        (rule) => rule.interactionScope !== 'teammates' && rule.interactionScope !== 'opponents',
      ).length,
      actorMatrixFixtureRuleIds: INNATE_RULES.filter(
        (rule) => rule.interactionScope === 'teammates' || rule.interactionScope === 'opponents',
      ).map((rule) => rule.id),
      positiveFixtureSource: 'selector_derived_synthetic',
      registryAbilityCount: abilityMechanics.length,
      noRegistryCandidateRuleIds: INNATE_RULES_WITHOUT_REGISTRY_CANDIDATES,
      scope: 'selector_semantics_not_real_ability_evidence',
    },
    innateMechanicalFactAdapterCoverage: buildInnateMechanicalFactAdapterCoverage(),
    innateEffectMappingCoverage: {
      totalRules: INNATE_RULES.length,
      uniqueLegacyEffectCategories: new Set(INNATE_RULES.map((rule) => rule.effect)).size,
      typedEffectMappedRules: 0,
      categories: [...new Set(INNATE_RULES.map((rule) => rule.effect))]
        .sort()
        .map((legacyEffect) => {
          const matchingRules = INNATE_RULES.filter((rule) => rule.effect === legacyEffect)
          const hint = INNATE_EFFECT_MAPPING_HINTS[legacyEffect]
          return {
            legacyEffect,
            ruleCount: matchingRules.length,
            ruleIds: matchingRules.map((rule) => rule.id),
            possibleCanonicalEffectKinds: [...hint.possibleCanonicalEffectKinds],
            mappingStatus: 'category_only_not_mapped' as const,
            requiredEvidence: [...hint.requiredEvidence],
          }
        }),
      scope: 'candidate_kinds_are_hints_not_typed_fact_mappings',
    },
    innateTypedSubeffectCoverage: {
      totalRules: INNATE_RULES.length,
      rulesWithTypedSubeffects: VERIFIED_INNATE_ABILITY_GRANT_SUBEFFECTS.length,
      fullRuleMappings: 0,
      mappings: VERIFIED_INNATE_ABILITY_GRANT_SUBEFFECTS.map((mapping) => {
        const rule = INNATE_RULES.find((entry) => entry.id === mapping.ruleId)
        if (!rule || rule.scope !== 'ability_granted') {
          throw new Error(
            `Typed innate sub-effect ${mapping.ruleId} must reference an ability-granted rule.`,
          )
        }
        if (!rule.grantedByAbilityNames?.includes(mapping.sourceAbilityName)) {
          throw new Error(
            `Typed innate sub-effect ${mapping.ruleId} is not granted by ${mapping.sourceAbilityName}.`,
          )
        }
        const sourceMechanics = INNATE_ABILITY_MECHANICS[mapping.sourceAbilityName]
        if (!sourceMechanics) {
          throw new Error(`Missing source mechanics for ${mapping.sourceAbilityName}.`)
        }
        const facts = adaptLegacyAbilityMechanics(mapping.sourceAbilityName, sourceMechanics)
        const matchingFacts = facts.filter((fact) =>
          fact.effects.some(
            (effect) =>
              effect.kind === 'ability_grant' && effect.abilityName === mapping.grantedAbilityName,
          ),
        )
        if (matchingFacts.length !== 1) {
          throw new Error(
            `Expected exactly one typed ability_grant fact for ${mapping.ruleId}; found ${matchingFacts.length}.`,
          )
        }
        const fact = matchingFacts[0]
        if (fact.evidence.state !== 'verified') {
          throw new Error(`Evidence for typed sub-effect ${mapping.ruleId} is not verified.`)
        }
        const evidenceUrl = fact.evidence.sources.find((source) => source.url)?.url
        if (!evidenceUrl) {
          throw new Error(`Missing evidence URL for typed sub-effect ${mapping.ruleId}.`)
        }
        const requiredHeroModel = fact.conditions?.find(
          (condition): condition is Extract<typeof condition, { kind: 'hero_model' }> =>
            condition.kind === 'hero_model' && condition.state === 'required',
        )?.heroName
        return {
          ...mapping,
          effectKind: 'ability_grant' as const,
          factId: fact.id,
          evidenceUrl,
          evidenceState: 'verified' as const,
          ...(requiredHeroModel ? { requiredHeroModel } : {}),
          remainsPartial: true as const,
        }
      }),
      scope: 'verified_typed_subeffects_only_not_full_innate_effect_mapping',
    },
    innateTypedTransformationCoverage: {
      totalRules: INNATE_RULES.length,
      rulesWithTypedTransformations: new Set(
        VERIFIED_INNATE_TRANSFORMATION_SUBEFFECTS.map((mapping) => mapping.ruleId),
      ).size,
      transformationFactCount: VERIFIED_INNATE_TRANSFORMATION_SUBEFFECTS.length,
      fullRuleMappings: 0,
      mappings: VERIFIED_INNATE_TRANSFORMATION_SUBEFFECTS.map((mapping) => {
        const rule = INNATE_RULES.find((entry) => entry.id === mapping.ruleId)
        if (!rule || rule.scope === 'ability_granted') {
          throw new Error(
            `Typed transformation ${mapping.ruleId} must reference a hero-model rule.`,
          )
        }
        const abilityNameSelected =
          rule.abilityNames?.includes(mapping.sourceAbilityName) ||
          rule.mechanicSelectors?.some((selector) =>
            selector.abilityNames?.includes(mapping.sourceAbilityName),
          )
        if (!abilityNameSelected) {
          throw new Error(
            `Typed transformation ${mapping.sourceAbilityName} is not selected by ${mapping.ruleId}.`,
          )
        }
        const sourceMechanics = INNATE_ABILITY_MECHANICS[mapping.sourceAbilityName]
        if (!sourceMechanics) {
          throw new Error(`Missing source mechanics for ${mapping.sourceAbilityName}.`)
        }
        const facts = adaptLegacyAbilityMechanics(mapping.sourceAbilityName, sourceMechanics)
        const matchingFacts = facts.filter((fact) =>
          fact.effects.some(
            (effect) =>
              effect.kind === 'transformation' &&
              effect.transformation?.id === mapping.transformationId &&
              effect.transformation.state === mapping.transformationState,
          ),
        )
        if (matchingFacts.length !== 1) {
          throw new Error(
            `Expected exactly one ${mapping.transformationState} transformation for ${mapping.ruleId}; found ${matchingFacts.length}.`,
          )
        }
        const fact = matchingFacts[0]
        const requiredHeroModel = fact.conditions?.find(
          (condition): condition is Extract<typeof condition, { kind: 'hero_model' }> =>
            condition.kind === 'hero_model' && condition.state === 'required',
        )?.heroName
        if (requiredHeroModel !== mapping.requiredHeroModel) {
          throw new Error(
            `Transformation ${mapping.sourceAbilityName} must require model ${mapping.requiredHeroModel}.`,
          )
        }
        if (fact.abilityDraftAvailability !== 'available') {
          throw new Error(
            `Transformation source ${mapping.sourceAbilityName} must be confirmed draftable.`,
          )
        }
        if (fact.evidence.state !== 'verified') {
          throw new Error(
            `Evidence for transformation ${mapping.sourceAbilityName} is not verified.`,
          )
        }
        const evidenceUrl = fact.evidence.sources.find((source) => source.url)?.url
        if (!evidenceUrl) {
          throw new Error(`Missing evidence URL for transformation ${mapping.sourceAbilityName}.`)
        }
        return {
          ...mapping,
          factId: fact.id,
          evidenceUrl,
          evidenceState: 'verified' as const,
          abilityDraftAvailability: 'available' as const,
          remainsPartial: true as const,
        }
      }),
      scope: 'verified_directional_transformation_subeffects_only_not_full_innate_effect_mapping',
    },
    innateHeroCatalogue: {
      activeProfileCount: INNATE_HERO_CATALOG.length,
      pendingProfileCount: PENDING_INNATE_HERO_PROFILES.length,
      pendingHeroNames,
      legacyRuleHeroNames,
      legacyRuleHeroesPendingInCatalogue: legacyRuleHeroNames.filter((name) =>
        pendingSet.has(name),
      ),
    },
    attackCarryPolicyDecision: {
      family: 'attackCarry',
      disposition: 'legacy_only_explicitly_unsupported',
      legacyHeuristicPreserved: true,
      canonicalMatcherEnabled: false,
      outputConfidence: 'inferred',
      reason:
        'The legacy plan is a strategy heuristic that combines right-click-relevant source effects with a steroid tag or attack_modifier hint. It does not define a reviewed typed relationship, effect recipient, or reliable separation of mixed spell/attack steroids. Preserve the legacy suggestion without claiming canonical parity.',
      reopenCriteria: [
        'A typed attack-modifier contract identifies the affected unit, owner, attack event and concrete effect.',
        'Mixed steroid tags and spell-only steroids are distinguished by reviewed ability facts rather than broad tags alone.',
        'Positive and negative cross-engine fixtures cover source effects, candidate classes, model ownership and spell-only/mixed-steroid exclusions.',
      ],
    },
  }
}
