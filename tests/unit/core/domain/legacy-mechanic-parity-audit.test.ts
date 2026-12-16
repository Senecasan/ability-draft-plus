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
      totalSourceEntries: 24,
      abilityInteractionRules: { total: 2, covered: 0, partial: 2, unsupported: 0 },
      innateRules: { total: 18, covered: 0, partial: 0, unsupported: 18 },
      innateRulesByScope: {
        hero_model: 11,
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

  it('keeps audit entries aligned with every source registry ID', () => {
    const audit = buildLegacyParityAudit()

    expect(
      audit.entries
        .filter((entry) => entry.family === 'ability_interaction_rule')
        .map((entry) => entry.id),
    ).toEqual(ABILITY_INTERACTION_RULES.map((rule) => rule.id))
    expect(
      audit.entries
        .filter((entry) => entry.family === 'innate_rule')
        .map((entry) => entry.id),
    ).toEqual(INNATE_RULES.map((rule) => rule.id))
    expect(
      audit.entries
        .filter((entry) => entry.family === 'draft_plan_family')
        .map((entry) => entry.id),
    ).toEqual(DRAFT_PLAN_KINDS)
  })

  it('does not describe legacy innate rules as canonical until a model-fact adapter exists', () => {
    const audit = buildLegacyParityAudit()
    const innateEntries = audit.entries.filter((entry) => entry.family === 'innate_rule')

    expect(innateEntries).toHaveLength(18)
    expect(innateEntries.every((entry) => entry.parityStatus === 'unsupported')).toBe(true)
    expect(innateEntries.every((entry) => entry.canonicalMatchKind === null)).toBe(true)
    expect(innateEntries.every((entry) => entry.canonicalParityTestCoverage.length === 0)).toBe(true)
    expect(audit.innateRuleBridge).toMatchObject({
      totalRules: 18,
      canonicalMatcherReadyRules: 0,
    })
    expect(
      innateEntries.every((entry) =>
        entry.knownGaps.some((gap) => gap.toLowerCase().includes('no executable adapter from innaterule')),
      ),
    ).toBe(true)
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
      registryAbilityCount: 94,
      abilityDraftAbilityCount: 92,
      legacyFactCount: 107,
      canonicalDatasetValid: true,
      canonicalDatasetIssueCount: 0,
      behaviorParity: 'schema_adapter_validated_not_exhaustively_behavioral',
    })
    expect(audit.abilityMechanicDataset.canonicalFactCount).toBeGreaterThanOrEqual(107)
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
