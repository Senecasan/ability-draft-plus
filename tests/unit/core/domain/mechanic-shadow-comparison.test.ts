import { describe, expect, it } from 'vitest'
import type { AbilityInteractionMatch } from '@core/domain/ability-interaction-engine'
import type { DraftPlanMatch } from '@core/domain/draft-plan-engine'
import type {
  MechanicDraftContextPlanResult,
  DraftContextCompleteness,
} from '@core/domain/mechanic-draft-context'
import type { MechanicFactMatch } from '@core/domain/mechanic-fact-matcher'
import type { MechanicPlan } from '@core/domain/mechanic-plan-composer'
import {
  buildMechanicShadowComparison,
  type BuildMechanicShadowComparisonInput,
} from '@core/domain/mechanic-shadow-comparison'

const knownCompleteness: DraftContextCompleteness = {
  patch: 'known',
  self: 'known',
  teammates: 'known',
  opponents: 'known',
  candidatePool: 'known',
}

const provisionalCoverage: BuildMechanicShadowComparisonInput['coverage'] = {
  abilityFacts: 'legacy_curated_subset',
  heroModelFacts: 'unavailable',
  patch: 'unknown',
}

function canonicalMatch(
  overrides: Partial<MechanicFactMatch> &
    Pick<MechanicFactMatch, 'id' | 'kind' | 'sourceAbilityName' | 'candidateAbilityName'>,
): MechanicFactMatch {
  return {
    id: overrides.id,
    kind: overrides.kind,
    event: overrides.kind === 'event_reaction' ? 'damage_dealt' : undefined,
    sourceFactId: 'source-fact',
    candidateFactId: 'candidate-fact',
    sourceAbilityName: overrides.sourceAbilityName,
    candidateAbilityName: overrides.candidateAbilityName,
    sourceOwnerRole: 'self',
    candidateOwnerRole: 'candidate',
    confidence: 'verified',
    reason: 'Typed fixture edge.',
    evidenceUrls: [],
    conditions: [],
    ...overrides,
  } as MechanicFactMatch
}

function canonicalPlan(
  matches: readonly MechanicFactMatch[] = [],
  direction: MechanicPlan['direction'] = 'draft_to_pool',
): MechanicPlan {
  return {
    id: `plan:${direction}:${matches.map((match) => match.id).join('|')}`,
    direction,
    sourceAbilityName: matches[0]?.sourceAbilityName ?? 'source',
    existingAbilityNames: [matches[0]?.sourceAbilityName ?? 'source'],
    steps: [],
    matches,
    confidence: 'verified',
    reason: 'Canonical fixture plan.',
    evidenceUrls: [],
    conditions: [],
  }
}

function composition(
  plans: readonly MechanicPlan[],
  contextCompleteness: DraftContextCompleteness = knownCompleteness,
): MechanicDraftContextPlanResult {
  return {
    plans,
    truncated: false,
    exploredPaths: plans.reduce((total, plan) => total + plan.matches.length, 0),
    contextCompleteness,
  }
}

function legacyPlan(
  overrides: Partial<DraftPlanMatch> &
    Pick<DraftPlanMatch, 'matchId' | 'abilityName' | 'plan' | 'sourceNames'>,
): DraftPlanMatch {
  return {
    effects: [],
    confidence: 'verified',
    ...overrides,
  }
}

function legacyPair(
  sourceAbilityName: string,
  candidateAbilityName: string,
  damageMechanism = 'magical' as const,
): AbilityInteractionMatch {
  return {
    kind: 'event_reaction',
    event: 'damage_dealt',
    sourceAbilityName,
    candidateAbilityName,
    abilityName: candidateAbilityName,
    partnerAbilityName: sourceAbilityName,
    partnerDisplayName: sourceAbilityName,
    ruleId: 'test-pair-rule',
    matchId: `legacy:${sourceAbilityName}:${candidateAbilityName}`,
    interactionNameKey: 'test.interaction',
    reason: 'Legacy fixture pair.',
    verifiedPatch: '7.42a',
    conditional: false,
    draftReady: true,
    damageEvents: [
      {
        damageMechanism,
        attribution: 'ability_owner',
        targetTeam: 'enemy',
      },
    ],
    excludedDamageProperties: ['hp_removal', 'no_reflection', 'item_source'],
    conditions: [],
    evidenceUrls: [],
  } as unknown as AbilityInteractionMatch
}

function compare(overrides: Partial<BuildMechanicShadowComparisonInput> = {}) {
  return buildMechanicShadowComparison({
    legacyDraftPlanMatches: [],
    legacyAbilityInteractionMatches: [],
    canonicalComposition: composition([]),
    sourceAbilityNamesByDisplayName: new Map(),
    legacyDraftedAbilityNames: [],
    legacyEnemyAbilityNames: [],
    coverage: provisionalCoverage,
    ...overrides,
  })
}

describe('buildMechanicShadowComparison', () => {
  it('counts exact one-hop draft-plan and pair agreements once', () => {
    const report = compare({
      legacyDraftPlanMatches: [
        legacyPlan({
          matchId: 'legacy:controlledUnits:1',
          abilityName: 'naga_siren_mirror_image',
          plan: 'controlledUnits',
          sourceNames: ['Shapeshift'],
        }),
      ],
      legacyAbilityInteractionMatches: [
        legacyPair('batrider_flamebreak', 'batrider_sticky_napalm'),
      ],
      canonicalComposition: composition([
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:unit-recipient:1',
            kind: 'unit_recipient',
            sourceAbilityName: 'lycan_shapeshift',
            candidateAbilityName: 'naga_siren_mirror_image',
          }),
        ]),
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:event-reaction:1',
            kind: 'event_reaction',
            sourceAbilityName: 'batrider_flamebreak',
            candidateAbilityName: 'batrider_sticky_napalm',
            damageMechanism: 'magical',
          }),
        ]),
      ]),
      sourceAbilityNamesByDisplayName: new Map([['Shapeshift', ['lycan_shapeshift']]]),
      legacyDraftedAbilityNames: ['lycan_shapeshift', 'batrider_flamebreak'],
    })

    expect(report.state).toBe('partial')
    expect(report.interpretation).toBe('provisional')
    expect(report.summary).toMatchObject({
      legacyDraftPlanEdgeCount: 1,
      canonicalDraftPlanEdgeCount: 1,
      agreedDraftPlanEdgeCount: 1,
      potentialFalsePositiveDraftPlanCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      legacyPairEdgeCount: 1,
      canonicalPairEdgeCount: 1,
      agreedPairEdgeCount: 1,
      potentialFalsePositivePairCount: 0,
      potentialFalseNegativePairCount: 0,
      discrepancyCount: 0,
    })
    expect(report.coverageBlockers).toEqual(
      expect.arrayContaining([
        'ability_facts_are_a_curated_subset',
        'hero_model_facts_unavailable',
        'current_patch_unknown',
      ]),
    )
  })

  it('reports family-specific canonical-only and legacy-only edges without duplicating discrepancies', () => {
    const report = compare({
      legacyDraftPlanMatches: [
        legacyPlan({
          matchId: 'legacy:controlled:missing',
          abilityName: 'legacy_candidate',
          plan: 'controlledUnits',
          sourceNames: ['Summon Wolves'],
        }),
      ],
      canonicalComposition: composition([
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:status:extra',
            kind: 'status_follow_up',
            sourceAbilityName: 'bane_nightmare',
            candidateAbilityName: 'canonical_candidate',
          }),
        ]),
      ]),
      sourceAbilityNamesByDisplayName: new Map([['Summon Wolves', ['lycan_summon_wolves']]]),
      legacyDraftedAbilityNames: ['lycan_summon_wolves'],
    })

    expect(report.summary).toMatchObject({
      legacyDraftPlanEdgeCount: 1,
      canonicalDraftPlanEdgeCount: 1,
      agreedDraftPlanEdgeCount: 0,
      potentialFalsePositiveDraftPlanCount: 1,
      potentialFalseNegativeDraftPlanCount: 1,
      discrepancyCount: 2,
    })
    expect(report.discrepancies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          family: 'controlledUnits',
          direction: 'legacy_only',
          sourceAbilityName: 'lycan_summon_wolves',
          candidateAbilityName: 'legacy_candidate',
        }),
        expect.objectContaining({
          family: 'statusFollowup',
          direction: 'canonical_only',
          sourceAbilityName: 'bane_nightmare',
          candidateAbilityName: 'canonical_candidate',
        }),
      ]),
    )
    expect(report.discrepancies).toHaveLength(2)
  })

  it('skips reverse legacy pair orientations that the canonical matcher cannot emit', () => {
    const report = compare({
      legacyAbilityInteractionMatches: [
        legacyPair('batrider_flamebreak', 'batrider_sticky_napalm'),
      ],
      legacyDraftedAbilityNames: ['batrider_sticky_napalm'],
    })

    expect(report.summary).toMatchObject({
      legacyPairEdgeCount: 0,
      canonicalPairEdgeCount: 0,
      potentialFalseNegativePairCount: 0,
      skippedLegacyPairOrientationMatchCount: 1,
      discrepancyCount: 0,
    })
  })

  it('keeps inferred attackCarry hints outside canonical false-negative counts', () => {
    const report = compare({
      legacyDraftPlanMatches: [
        legacyPlan({
          matchId: 'legacy:attack-carry:1',
          abilityName: 'bloodseeker_bloodrage',
          plan: 'attackCarry',
          sourceNames: ['Shapeshift'],
          confidence: 'inferred',
        }),
      ],
      sourceAbilityNamesByDisplayName: new Map([['Shapeshift', ['lycan_shapeshift']]]),
      legacyDraftedAbilityNames: ['lycan_shapeshift'],
    })

    expect(report.summary).toMatchObject({
      unsupportedAttackCarryMatchCount: 1,
      legacyDraftPlanEdgeCount: 0,
      potentialFalsePositiveDraftPlanCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      discrepancyCount: 0,
    })
  })

  it('does not count unresolved legacy model-innate display names as false negatives', () => {
    const report = compare({
      legacyDraftPlanMatches: [
        legacyPlan({
          matchId: 'legacy:controlled:model-innate',
          abilityName: 'beastmaster_summon_razorback',
          plan: 'controlledUnits',
          sourceNames: ['Inner Beast (Beastmaster)'],
        }),
      ],
      sourceAbilityNamesByDisplayName: new Map(),
      legacyDraftedAbilityNames: [],
    })

    expect(report.summary).toMatchObject({
      unresolvedLegacySourceMatchCount: 1,
      legacyDraftPlanEdgeCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      discrepancyCount: 0,
    })
  })

  it('counts non-comparable reverse paths and wrong-owner canonical edges separately', () => {
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan(
          [
            canonicalMatch({
              id: 'canonical:reverse',
              kind: 'status_follow_up',
              sourceAbilityName: 'pool_enabler',
              candidateAbilityName: 'drafted_followup',
            }),
          ],
          'pool_to_draft',
        ),
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:wrong-owner',
            kind: 'event_reaction',
            sourceAbilityName: 'enemy_source',
            candidateAbilityName: 'pool_listener',
            sourceOwnerRole: 'opponent',
            candidateOwnerRole: 'candidate',
          }),
        ]),
      ]),
    })

    expect(report.summary).toMatchObject({
      canonicalDraftPlanEdgeCount: 0,
      canonicalPairEdgeCount: 0,
      skippedCanonicalReversePlanMatchCount: 1,
      skippedCanonicalOwnershipMatchCount: 1,
      potentialFalsePositiveDraftPlanCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      discrepancyCount: 0,
    })
  })

  it('tracks explanatory-only ability dependencies without counting them as numeric parity edges', () => {
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:ability-dependency',
            kind: 'ability_dependency',
            sourceAbilityName: 'batrider_sticky_napalm',
            candidateAbilityName: 'batrider_flamebreak',
            numericBonusEligibility: 'explanatory_only',
          }),
        ]),
      ]),
    })

    expect(report.summary).toMatchObject({
      canonicalDraftPlanEdgeCount: 0,
      canonicalPairEdgeCount: 0,
      skippedCanonicalExplanatoryMatchCount: 1,
      potentialFalsePositiveDraftPlanCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      potentialFalsePositivePairCount: 0,
      potentialFalseNegativePairCount: 0,
      discrepancyCount: 0,
    })
  })

  it('marks an unknown self or candidate scan as not comparable', () => {
    const report = compare({
      canonicalComposition: composition([], {
        ...knownCompleteness,
        self: 'unknown',
      }),
    })

    expect(report.state).toBe('not_comparable')
    expect(report.interpretation).toBe('provisional')
    expect(report.coverageBlockers).toContain('context_self_unknown')
  })

  it('keeps discrepancy output bounded without changing aggregate counts', () => {
    const legacyDraftPlanMatches = Array.from({ length: 3 }, (_, index) =>
      legacyPlan({
        matchId: `legacy:${index}`,
        abilityName: `candidate_${index}`,
        plan: 'controlledUnits',
        sourceNames: ['Source'],
      }),
    )
    const report = compare({
      legacyDraftPlanMatches,
      sourceAbilityNamesByDisplayName: new Map([['Source', ['source_ability']]]),
      legacyDraftedAbilityNames: ['source_ability'],
      maxDiscrepancies: 1,
    })

    expect(report.summary.discrepancyCount).toBe(3)
    expect(report.discrepancies).toHaveLength(1)
  })
})
