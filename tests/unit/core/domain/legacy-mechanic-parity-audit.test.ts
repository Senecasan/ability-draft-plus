import { describe, expect, it } from 'vitest'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'
import { DRAFT_PLAN_KINDS } from '@core/domain/draft-plan-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { buildLegacyParityAudit } from '@core/domain/legacy-mechanic-parity-audit'

describe('full legacy mechanic parity audit', () => {
  it('classifies every current pair rule, innate rule and draft-plan family', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.entries).toHaveLength(
      ABILITY_INTERACTION_RULES.length + INNATE_RULES.length + DRAFT_PLAN_KINDS.length,
    )
    expect(audit.summary).toMatchObject({
      totalSourceEntries: 25,
      abilityInteractionRules: { total: 2, covered: 0, partial: 2, unsupported: 0 },
      innateRules: { total: 19, covered: 0, partial: 19, unsupported: 0 },
      innateRulesByScope: {
        hero_model: 12,
        ability_granted: 6,
        hero_model_adaptation: 1,
      },
      draftPlanFamilies: { total: 4, covered: 0, partial: 3, unsupported: 1 },
    })
  })

  it('records scoped result-contract parity without overstating full pair-rule parity', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.pairResultContractCoverage).toEqual({
      totalPairRules: 2,
      normalizedContractCovered: 2,
      coveredRuleIds: [
        'batrider-sticky-napalm-owner-damage-events',
        'jakiro-liquid-frost-owner-damage-events',
      ],
      scope: 'targeted_cross_engine_fixtures_not_full_behavior_matrix',
    })
    expect(audit.summary.abilityInteractionRules).toEqual({
      total: 2,
      covered: 0,
      partial: 2,
      unsupported: 0,
    })
  })

  it('records all four targeted draft-state orientations for both pair rules', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.pairDraftStateCoverage).toEqual({
      totalPairRules: 2,
      rulesWithAllDraftStates: 2,
      verifiedRuleIds: [
        'batrider-sticky-napalm-owner-damage-events',
        'jakiro-liquid-frost-owner-damage-events',
      ],
      draftStates: ['neither_drafted', 'source_only', 'listener_only', 'both_drafted'],
      verifiedRuleStateCases: 8,
      scope: 'targeted_source_fixtures_not_exhaustive_sources_or_ownership',
    })
    expect(audit.summary.abilityInteractionRules).toEqual({
      total: 2,
      covered: 0,
      partial: 2,
      unsupported: 0,
    })
  })

  it('records source-fact draft-state parity separately from the targeted eight-case smoke matrix', () => {
    const coverage = buildLegacyParityAudit().pairSourceDraftStateCoverage

    expect(coverage).toEqual({
      reviewedDamageSourceFactCount: 13,
      verifiedRuleSourceStateCases: 99,
      sourceStateCoverageByRule: [
        {
          ruleId: 'batrider-sticky-napalm-owner-damage-events',
          reviewedSourceFactCount: 13,
          verifiedStateCases: 52,
        },
        {
          ruleId: 'jakiro-liquid-frost-owner-damage-events',
          reviewedSourceFactCount: 12,
          verifiedStateCases: 47,
        },
      ],
      scope: 'reviewed_damage_facts_compared_across_feasible_draft_states',
    })
    expect(buildLegacyParityAudit().summary.abilityInteractionRules).toEqual({
      total: 2,
      covered: 0,
      partial: 2,
      unsupported: 0,
    })
  })


  it('records cross-engine upgrade readiness across inventory snapshots and draft states', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.pairUpgradeReadinessCoverage).toEqual({
      totalPairRules: 2,
      rulesWithUpgradeRequirement: 1,
      rulesWithoutUpgradeRequirement: 1,
      verifiedRuleIds: [
        'batrider-sticky-napalm-owner-damage-events',
        'jakiro-liquid-frost-owner-damage-events',
      ],
      inventoryStates: ['not_supplied', 'known_empty', 'scepter_only', 'shard_owned'],
      verifiedRuleInventoryStateCases: 32,
      runtimeSource: 'playing_mode_local_hero_upgrade_flags',
      completeSnapshotRequires: ['aghanims_shard', 'aghanims_scepter'],
      unknownWhen: ['disconnected', 'spectating', 'incomplete_upgrade_flags'],
      scope: 'cross_engine_matrix_with_playing_mode_local_gsi_feed_not_spectator_row_attribution',
    })
    expect(audit.summary.abilityInteractionRules).toEqual({
      total: 2,
      covered: 0,
      partial: 2,
      unsupported: 0,
    })
  })

  it('keeps audit entries aligned with every source registry ID', () => {
    const audit = buildLegacyParityAudit()

    expect(
      audit.entries
        .filter((entry) => entry.family === 'ability_interaction_rule')
        .map((entry) => entry.id),
    ).toEqual(ABILITY_INTERACTION_RULES.map((rule) => rule.id))
    expect(
      audit.entries.filter((entry) => entry.family === 'innate_rule').map((entry) => entry.id),
    ).toEqual(INNATE_RULES.map((rule) => rule.id))
    expect(
      audit.entries
        .filter((entry) => entry.family === 'draft_plan_family')
        .map((entry) => entry.id),
    ).toEqual(DRAFT_PLAN_KINDS)
  })

  it('records selector-level innate parity without claiming typed effect or runtime parity', () => {
    const audit = buildLegacyParityAudit()
    const innateEntries = audit.entries.filter((entry) => entry.family === 'innate_rule')

    expect(innateEntries).toHaveLength(19)
    expect(innateEntries.every((entry) => entry.parityStatus === 'partial')).toBe(true)
    expect(innateEntries.every((entry) => entry.canonicalMatchKind === 'innate_modifier')).toBe(
      true,
    )
    expect(
      innateEntries.every((entry) =>
        entry.canonicalParityTestCoverage.some((coverage) =>
          coverage.includes('canonical-innate-rule-matcher.test.ts'),
        ),
      ),
    ).toBe(true)
    expect(audit.innateRuleBridge).toMatchObject({
      totalRules: 19,
      canonicalSelectorMatcherReadyRules: 19,
      canonicalMatcherReadyRules: 0,
    })
    expect(
      innateEntries.every((entry) =>
        entry.knownGaps.some((gap) => gap.toLowerCase().includes('typed mechanicalfact effect')),
      ),
    ).toBe(true)
  })

  it('records the real mechanic-registry candidate coverage separately from synthetic selector tests', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.innateSelectorFixtureCoverage).toEqual({
      registryRuleCount: 19,
      selectorPositiveFixtureCount: 18,
      actorMatrixFixtureRuleIds: ['phantom-lancer-illusory-armaments-allied-hero-illusions'],
      positiveFixtureSource: 'selector_derived_synthetic',
      registryAbilityCount: 99,
      noRegistryCandidateRuleIds: [
        'lone-druid-summon-spirit-bear-savage-roar',
        'lone-druid-summon-spirit-bear-spirit-link',
        'faceless-void-chronosphere-model-immunity',
      ],
      scope: 'selector_semantics_not_real_ability_evidence',
    })
  })

  it('inventories legacy innate effect categories without treating candidates as mappings', () => {
    const audit = buildLegacyParityAudit()
    const coverage = audit.innateEffectMappingCoverage

    expect(coverage.totalRules).toBe(19)
    expect(coverage.uniqueLegacyEffectCategories).toBe(6)
    expect(coverage.typedEffectMappedRules).toBe(0)
    expect(
      coverage.categories.map(({ legacyEffect, ruleCount }) => [legacyEffect, ruleCount]),
    ).toEqual([
      ['illusion_damage', 3],
      ['mobility', 1],
      ['spell_damage', 4],
      ['summon_attack_speed', 1],
      ['survivability', 2],
      ['utility', 8],
    ])
    expect(
      coverage.categories.every(
        (category) =>
          category.mappingStatus === 'category_only_not_mapped' &&
          category.possibleCanonicalEffectKinds.length > 0 &&
          category.requiredEvidence.length > 0,
      ),
    ).toBe(true)
    expect(coverage.scope).toBe('candidate_kinds_are_hints_not_typed_fact_mappings')
  })

  it('reports real InnateRule to MechanicalFact links without claiming typed effect parity', () => {
    const coverage = buildLegacyParityAudit().innateMechanicalFactAdapterCoverage

    expect(coverage).toMatchObject({
      totalRules: 19,
      rulesWithCandidateMatches: 15,
      rulesRequiringActorContext: 1,
      rulesWithoutCandidateMatches: 3,
      fullEffectMappings: 0,
      scope: 'links_existing_mechanical_facts_without_inventing_innate_effects',
    })
    expect(coverage.rulesWithMechanicalFactLinks).toBeGreaterThan(0)
    expect(coverage.rulesWithCandidateOnlyLinks).toBeGreaterThan(0)
    expect(coverage.candidateMatchCount).toBeGreaterThanOrEqual(15)
    expect(coverage.matchedFactCount).toBeGreaterThan(0)
    expect(
      coverage.rules.find(
        (rule) => rule.ruleId === 'phantom-lancer-illusory-armaments-allied-hero-illusions',
      ),
    ).toMatchObject({
      status: 'actor_context_required',
      candidateMatchCount: 0,
      matchedFactCount: 0,
    })
    expect(
      coverage.rules
        .filter((rule) => rule.status === 'no_candidate_match')
        .map((rule) => rule.ruleId)
        .sort(),
    ).toEqual([
      'faceless-void-chronosphere-model-immunity',
      'lone-druid-summon-spirit-bear-savage-roar',
      'lone-druid-summon-spirit-bear-spirit-link',
    ])

    const bane = coverage.rules.find(
      (rule) => rule.ruleId === 'bane-nightmare-attacks-on-sleeping-units',
    )
    expect(bane).toMatchObject({
      status: 'candidate_only',
      candidateMatchCount: 1,
      matchedFactCount: 0,
      candidateAbilityNames: ['bane_nightmare'],
      matchedFactIds: [],
      candidateOnlyAbilityNames: ['bane_nightmare'],
    })

    const beastmaster = coverage.rules.find(
      (rule) => rule.ruleId === 'beastmaster-inner-beast-player-controlled-units',
    )
    expect(beastmaster?.status).toBe('mechanical_facts_linked')
    expect(beastmaster?.candidateMatchCount).toBeGreaterThan(0)
    expect(beastmaster?.matchedFactCount).toBeGreaterThan(0)
    expect(beastmaster?.matchedFactIds.length).toBeGreaterThan(0)
  })

  it('records only the three verified ability-grant sub-effects as typed', () => {
    const coverage = buildLegacyParityAudit().innateTypedSubeffectCoverage

    expect(coverage).toMatchObject({
      totalRules: 19,
      rulesWithTypedSubeffects: 3,
      fullRuleMappings: 0,
      scope: 'verified_typed_subeffects_only_not_full_innate_effect_mapping',
      mappings: [
        {
          ruleId: 'tinker-rearm-grants-keen-conveyance',
          sourceAbilityName: 'tinker_rearm',
          grantedAbilityName: 'tinker_keen_conveyance',
          effectKind: 'ability_grant',
          factId: 'tinker_rearm:0:ability_grant',
          evidenceUrl: 'https://liquipedia.net/dota2/Tinker',
          evidenceState: 'verified',
          remainsPartial: true,
        },
        {
          ruleId: 'earth-spirit-stone-remnant-magnetize-unlock',
          sourceAbilityName: 'earth_spirit_magnetize',
          grantedAbilityName: 'earth_spirit_stone_caller',
          effectKind: 'ability_grant',
          factId: 'earth_spirit_magnetize:0:ability_grant',
          evidenceUrl: 'https://liquipedia.net/dota2/Ability_Draft',
          evidenceState: 'verified',
          remainsPartial: true,
        },
        {
          ruleId: 'monkey-king-mischief-wukongs-command-unlock',
          sourceAbilityName: 'monkey_king_wukongs_command',
          grantedAbilityName: 'monkey_king_mischief',
          effectKind: 'ability_grant',
          factId: 'monkey_king_wukongs_command:0:ability_grant',
          evidenceUrl: 'https://liquipedia.net/dota2/Monkey_King',
          evidenceState: 'verified',
          requiredHeroModel: 'monkey_king',
          remainsPartial: true,
        },
      ],
    })
  })

  it('records both verified directions of Troll Battle Stance as typed sub-effects', () => {
    const coverage = buildLegacyParityAudit().innateTypedTransformationCoverage

    expect(coverage).toMatchObject({
      totalRules: 19,
      rulesWithTypedTransformations: 1,
      transformationFactCount: 2,
      fullRuleMappings: 0,
      scope: 'verified_directional_transformation_subeffects_only_not_full_innate_effect_mapping',
      mappings: [
        {
          ruleId: 'troll-warlord-battle-stance-whirling-axes',
          sourceAbilityName: 'troll_warlord_whirling_axes_melee',
          factId: 'troll_warlord_whirling_axes_melee:0:transformation',
          transformationId: 'battle_stance',
          transformationState: 'enabled',
          requiredHeroModel: 'trollwarlord',
          evidenceUrl: 'https://liquipedia.net/dota2/Troll_Warlord',
          evidenceState: 'verified',
          abilityDraftAvailability: 'available',
          remainsPartial: true,
        },
        {
          ruleId: 'troll-warlord-battle-stance-whirling-axes',
          sourceAbilityName: 'troll_warlord_whirling_axes_ranged',
          factId: 'troll_warlord_whirling_axes_ranged:0:transformation',
          transformationId: 'battle_stance',
          transformationState: 'disabled',
          requiredHeroModel: 'trollwarlord',
          evidenceUrl: 'https://liquipedia.net/dota2/Troll_Warlord',
          evidenceState: 'verified',
          abilityDraftAvailability: 'available',
          remainsPartial: true,
        },
      ],
    })
  })

  it('keeps the attack-carry legacy plan explicitly unsupported', () => {
    const audit = buildLegacyParityAudit()
    const attackCarry = audit.entries.find(
      (entry) => entry.family === 'draft_plan_family' && entry.id === 'attackCarry',
    )

    expect(attackCarry).toMatchObject({
      parityStatus: 'unsupported',
      canonicalMatchKind: null,
    })
    expect(audit.attackCarryPolicyDecision).toMatchObject({
      family: 'attackCarry',
      disposition: 'legacy_only_explicitly_unsupported',
      legacyHeuristicPreserved: true,
      canonicalMatcherEnabled: false,
      outputConfidence: 'inferred',
    })
    expect(audit.attackCarryPolicyDecision.reopenCriteria).toHaveLength(3)
  })

  it('confirms explicit source-event exclusion evidence for every curated damage record', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.pairEventPropertyCoverage).toEqual({
      requiredProperties: ['hp_removal', 'no_reflection', 'item_source'],
      legacyDamageRecordCount: 13,
      fullyAnnotatedRecordCount: 13,
      incompleteRecordCount: 0,
    })
  })

  it('distinguishes schema adaptation from behavioral parity for all legacy ability facts', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.abilityMechanicDataset).toMatchObject({
      registryAbilityCount: 99,
      abilityDraftAbilityCount: 96,
      legacyFactCount: 113,
      canonicalDatasetValid: true,
      canonicalDatasetIssueCount: 0,
      behaviorParity: 'schema_adapter_validated_not_exhaustively_behavioral',
    })
    expect(audit.abilityMechanicDataset.canonicalFactCount).toBeGreaterThanOrEqual(113)
  })

  it('records the innate catalogue separately from mechanical parity', () => {
    const audit = buildLegacyParityAudit()

    expect(audit.innateHeroCatalogue).toMatchObject({
      activeProfileCount: 127,
      pendingProfileCount: 1,
      pendingHeroNames: ['bex'],
    })
    expect(audit.innateHeroCatalogue.legacyRuleHeroesPendingInCatalogue).toContain('bex')
  })
})
