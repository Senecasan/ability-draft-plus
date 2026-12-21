import { describe, expect, it } from 'vitest'
import type { AbilityInteractionMatch } from '@core/domain/ability-interaction-engine'
import type { DraftPlanMatch } from '@core/domain/draft-plan-engine'
import type {
  MechanicDraftContextPlanResult,
  DraftContextCompleteness,
} from '@core/domain/mechanic-draft-context'
import type { MechanicFactMatch } from '@core/domain/mechanic-fact-matcher'
import type { MechanicCondition } from '@core/domain/mechanic-fact-model'
import type { MechanicPlan } from '@core/domain/mechanic-plan-composer'
import {
  buildMechanicShadowComparison,
  MECHANIC_INTERACTION_PARITY_CONTRACT,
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
  matches?: readonly MechanicFactMatch[],
  matcherResultsTruncated = false,
): MechanicDraftContextPlanResult {
  const observedMatches = matches ?? [
    ...new Map(plans.flatMap((plan) => plan.matches).map((match) => [match.id, match])).values(),
  ]
  return {
    plans,
    matches: observedMatches,
    matcherResultsTruncated,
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
  it('declares every matcher kind and exactly four defensible legacy counterparts', () => {
    const contractEntries = Object.entries(MECHANIC_INTERACTION_PARITY_CONTRACT)
    expect(contractEntries.map(([kind]) => kind).sort()).toEqual([
      'ability_dependency',
      'ability_grant',
      'cooldown_interaction',
      'dispel_counter',
      'event_reaction',
      'resource_interaction',
      'status_follow_up',
      'unit_recipient',
    ])
    expect(
      contractEntries
        .filter(([, contract]) => contract.legacyFamily !== null)
        .map(([kind]) => kind)
        .sort(),
    ).toEqual(['dispel_counter', 'event_reaction', 'status_follow_up', 'unit_recipient'])
    expect(
      contractEntries
        .filter(([, contract]) => contract.legacyFamily !== null)
        .map(([, contract]) => contract.legacyFamily)
        .sort(),
    ).toEqual(['ability_interaction', 'controlledUnits', 'statusCounter', 'statusFollowup'])
    expect(MECHANIC_INTERACTION_PARITY_CONTRACT.event_reaction).toMatchObject({
      acceptedDirection: 'draft_to_pool',
      requiredSourceOwnerRoles: ['self'],
      requiredCandidateOwnerRoles: ['candidate'],
      patchRequirement: 'known',
      requiredProvenance: ['fact_ids', 'damage_mechanism'],
    })
    expect(MECHANIC_INTERACTION_PARITY_CONTRACT.resource_interaction).toMatchObject({
      legacyFamily: null,
      acceptedDirection: 'actor_local',
      requiredProvenance: ['fact_ids', 'same_owner_identity'],
      nonLegacyTreatment: 'canonical_only',
    })
    expect(MECHANIC_INTERACTION_PARITY_CONTRACT.ability_dependency.nonLegacyTreatment).toBe(
      'canonical_only_or_explanatory',
    )
  })

  it('counts exact one-hop draft-plan and pair agreements once', () => {
    const eventCondition: MechanicCondition = {
      kind: 'ability',
      abilityName: 'batrider_flamebreak',
      state: 'required',
    }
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
            sourceOwnerId: 'draft-owner',
            candidateOwnerId: 'pool-owner',
            conditions: [eventCondition],
            evidenceUrls: ['https://example.test/event-evidence'],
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
    expect(report.comparableEdgeAuditSummary).toMatchObject({
      edgeCount: 2,
      agreedEdgeCount: 2,
      canonicalOnlyEdgeCount: 0,
      legacyOnlyEdgeCount: 0,
      edgesTruncated: false,
    })
    expect(report.comparableEdgeAudit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          family: 'ability_interaction',
          state: 'agreed',
          comparisonDetail: 'magical',
          legacyMatchIds: ['legacy:batrider_flamebreak:batrider_sticky_napalm'],
          canonicalMatchIds: ['canonical:event-reaction:1'],
          canonicalEvidence: expect.objectContaining({
            matcherKinds: ['event_reaction'],
            sourceFactIds: ['source-fact'],
            candidateFactIds: ['candidate-fact'],
            sourceAbilityIds: ['batrider_flamebreak'],
            candidateAbilityIds: ['batrider_sticky_napalm'],
            sourceOwnerIds: ['draft-owner'],
            candidateOwnerIds: ['pool-owner'],
            sourceOwnerRoles: ['self'],
            candidateOwnerRoles: ['candidate'],
            conditions: [eventCondition],
            evidenceUrls: ['https://example.test/event-evidence'],
            weakestConfidence: 'verified',
          }),
          legacyFieldAvailability: {
            sourceFactIds: 'unavailable',
            candidateFactIds: 'unavailable',
            conditions: 'unavailable',
            evidenceUrls: 'unavailable',
            ownerIds: 'unavailable',
            ownerRoles: 'membership_only',
          },
        }),
        expect.objectContaining({
          family: 'controlledUnits',
          state: 'agreed',
        }),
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
    expect(report.comparableEdgeAuditSummary).toMatchObject({
      edgeCount: 2,
      agreedEdgeCount: 0,
      canonicalOnlyEdgeCount: 1,
      legacyOnlyEdgeCount: 1,
      edgesTruncated: false,
    })
    expect(report.comparableEdgeAudit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          family: 'controlledUnits',
          state: 'legacy_only',
          canonicalMatchIds: [],
          legacyFieldAvailability: expect.objectContaining({
            sourceFactIds: 'unavailable',
            conditions: 'unavailable',
            evidenceUrls: 'unavailable',
            ownerRoles: 'membership_only',
          }),
        }),
        expect.objectContaining({
          family: 'statusFollowup',
          state: 'canonical_only',
          legacyMatchIds: [],
          legacyFieldAvailability: expect.objectContaining({
            ownerRoles: 'not_emitted',
          }),
        }),
      ]),
    )
  })

  it('merges multi-fact provenance deterministically and retains the weakest confidence', () => {
    const conditionA: MechanicCondition = {
      kind: 'ability',
      abilityName: 'alpha_dependency',
      state: 'required',
    }
    const conditionB: MechanicCondition = {
      kind: 'ability',
      abilityName: 'beta_dependency',
      state: 'required',
    }
    const first = canonicalMatch({
      id: 'z-match',
      kind: 'unit_recipient',
      sourceAbilityName: 'lycan_shapeshift',
      candidateAbilityName: 'naga_siren_mirror_image',
      sourceFactId: 'source-fact-z',
      candidateFactId: 'candidate-fact-z',
      confidence: 'verified',
      conditions: [conditionB],
      evidenceUrls: ['https://example.test/z', 'https://example.test/shared'],
    })
    const second = canonicalMatch({
      id: 'a-match',
      kind: 'unit_recipient',
      sourceAbilityName: 'lycan_shapeshift',
      candidateAbilityName: 'naga_siren_mirror_image',
      sourceFactId: 'source-fact-a',
      candidateFactId: 'candidate-fact-a',
      confidence: 'possible',
      conditions: [conditionA, conditionB],
      evidenceUrls: ['https://example.test/a', 'https://example.test/shared'],
    })
    const report = compare({
      legacyDraftPlanMatches: [
        legacyPlan({
          matchId: 'legacy:controlled:agreed',
          abilityName: 'naga_siren_mirror_image',
          plan: 'controlledUnits',
          sourceNames: ['Shapeshift'],
        }),
      ],
      sourceAbilityNamesByDisplayName: new Map([['Shapeshift', ['lycan_shapeshift']]]),
      legacyDraftedAbilityNames: ['lycan_shapeshift'],
      canonicalComposition: composition([canonicalPlan([first]), canonicalPlan([second])]),
    })

    expect(report.comparableEdgeAuditSummary).toMatchObject({
      edgeCount: 1,
      agreedEdgeCount: 1,
      canonicalOnlyEdgeCount: 0,
      legacyOnlyEdgeCount: 0,
      edgesTruncated: false,
    })
    expect(report.comparableEdgeAudit[0]).toMatchObject({
      family: 'controlledUnits',
      state: 'agreed',
      legacyMatchIds: ['legacy:controlled:agreed'],
      canonicalMatchIds: ['a-match', 'z-match'],
      canonicalEvidence: {
        matcherKinds: ['unit_recipient'],
        sourceFactIds: ['source-fact-a', 'source-fact-z'],
        candidateFactIds: ['candidate-fact-a', 'candidate-fact-z'],
        sourceAbilityIds: ['lycan_shapeshift'],
        candidateAbilityIds: ['naga_siren_mirror_image'],
        sourceOwnerRoles: ['self'],
        candidateOwnerRoles: ['candidate'],
        conditions: [conditionA, conditionB],
        evidenceUrls: [
          'https://example.test/a',
          'https://example.test/shared',
          'https://example.test/z',
        ],
        weakestConfidence: 'possible',
      },
    })
  })

  it('requires fact provenance for a legacy-comparable event edge', () => {
    const missingProvenance = canonicalMatch({
      id: 'event:missing-facts',
      kind: 'event_reaction',
      sourceAbilityName: 'batrider_flamebreak',
      candidateAbilityName: 'batrider_sticky_napalm',
      sourceFactId: '',
      candidateFactId: '',
      damageMechanism: 'magical',
    })
    const report = compare({
      canonicalComposition: composition([canonicalPlan([missingProvenance])]),
    })

    expect(report.matcherDiagnostics.byKind.event_reaction.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 0,
      not_comparable: 1,
      excluded: 0,
    })
    expect(report.matcherDiagnostics.byKind.event_reaction.excludedFromParityByReason).toEqual({
      fact_provenance_missing: 1,
    })
    expect(report.summary.potentialFalsePositivePairCount).toBe(0)
    expect(report.summary.potentialFalseNegativePairCount).toBe(0)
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
              sourceOwnerRole: 'candidate',
              candidateOwnerRole: 'self',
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
      maxComparableEdgeAudit: 1,
    })

    expect(report.summary.discrepancyCount).toBe(3)
    expect(report.discrepancies).toHaveLength(1)
    expect(report.comparableEdgeAuditSummary).toMatchObject({
      edgeCount: 3,
      agreedEdgeCount: 0,
      canonicalOnlyEdgeCount: 0,
      legacyOnlyEdgeCount: 3,
      edgesTruncated: true,
    })
    expect(report.comparableEdgeAudit).toHaveLength(1)
  })

  it('inventories every matcher kind and keeps canonical-only families out of legacy parity', () => {
    const matches = [
      canonicalMatch({
        id: 'inventory:unit',
        kind: 'unit_recipient',
        sourceAbilityName: 'drafted_unit_source',
        candidateAbilityName: 'pool_unit_recipient',
      }),
      canonicalMatch({
        id: 'inventory:status',
        kind: 'status_follow_up',
        sourceAbilityName: 'drafted_status_source',
        candidateAbilityName: 'pool_status_followup',
        confidence: 'conditional',
      }),
      canonicalMatch({
        id: 'inventory:dispel',
        kind: 'dispel_counter',
        sourceAbilityName: 'enemy_status_source',
        candidateAbilityName: 'pool_dispel',
        sourceOwnerRole: 'opponent',
      }),
      canonicalMatch({
        id: 'inventory:event',
        kind: 'event_reaction',
        sourceAbilityName: 'drafted_damage_source',
        candidateAbilityName: 'pool_event_listener',
        damageMechanism: 'magical',
      }),
      canonicalMatch({
        id: 'inventory:resource',
        kind: 'resource_interaction',
        sourceAbilityName: 'drafted_resource_source',
        candidateAbilityName: 'pool_resource_user',
        confidence: 'possible',
      }),
      canonicalMatch({
        id: 'inventory:grant',
        kind: 'ability_grant',
        sourceAbilityName: 'drafted_grant_source',
        candidateAbilityName: 'pool_granted_ability_user',
      }),
      canonicalMatch({
        id: 'inventory:cooldown',
        kind: 'cooldown_interaction',
        sourceAbilityName: 'drafted_reset_source',
        candidateAbilityName: 'pool_reset_target',
      }),
      canonicalMatch({
        id: 'inventory:dependency',
        kind: 'ability_dependency',
        sourceAbilityName: 'drafted_dependency',
        candidateAbilityName: 'pool_dependent_ability',
        numericBonusEligibility: 'explanatory_only',
      }),
    ]
    const report = compare({
      canonicalComposition: composition(matches.map((match) => canonicalPlan([match]))),
    })
    const diagnostics = report.matcherDiagnostics

    expect(Object.keys(diagnostics.byKind).sort()).toEqual([
      'ability_dependency',
      'ability_grant',
      'cooldown_interaction',
      'dispel_counter',
      'event_reaction',
      'resource_interaction',
      'status_follow_up',
      'unit_recipient',
    ])
    expect(Object.values(diagnostics.byKind).every((item) => item.support === 'supported')).toBe(
      true,
    )
    expect(diagnostics.summary).toMatchObject({
      rawUniqueMatchCount: 8,
      semanticEdgeCount: 8,
      byClassification: {
        legacy_comparable: 4,
        canonical_only: 3,
        not_comparable: 0,
        excluded: 1,
      },
      canonicalOnlyExampleCount: 3,
      canonicalOnlyExamplesTruncated: false,
    })
    expect(report.summary).toMatchObject({
      matcherRawUniqueMatchCount: 8,
      matcherSemanticEdgeCount: 8,
      canonicalOnlySemanticEdgeCount: 3,
      potentialFalsePositiveDraftPlanCount: 3,
      potentialFalseNegativeDraftPlanCount: 0,
      potentialFalsePositivePairCount: 1,
      potentialFalseNegativePairCount: 0,
    })
    expect(diagnostics.byKind.status_follow_up.byConfidence).toEqual({
      verified: 0,
      conditional: 1,
      possible: 0,
    })
    expect(diagnostics.byKind.resource_interaction.byConfidence).toEqual({
      verified: 0,
      conditional: 0,
      possible: 1,
    })
    expect(diagnostics.byKind.resource_interaction.byOwnerRole).toEqual([
      { sourceOwnerRole: 'self', candidateOwnerRole: 'candidate', count: 1 },
    ])
    expect(diagnostics.byKind.resource_interaction.excludedFromParityByReason).toEqual({
      no_legacy_equivalent: 1,
    })
  })

  it('keeps canonical-only resource, grant, and cooldown edges out of legacy parity counts', () => {
    const matches = [
      canonicalMatch({
        id: 'canonical-only:resource',
        kind: 'resource_interaction',
        sourceAbilityName: 'drafted_resource_source',
        candidateAbilityName: 'pool_resource_user',
      }),
      canonicalMatch({
        id: 'canonical-only:grant',
        kind: 'ability_grant',
        sourceAbilityName: 'drafted_grant_source',
        candidateAbilityName: 'pool_granted_ability',
      }),
      canonicalMatch({
        id: 'canonical-only:cooldown',
        kind: 'cooldown_interaction',
        sourceAbilityName: 'drafted_cooldown_resetter',
        candidateAbilityName: 'pool_cooldown_target',
      }),
    ]
    const report = compare({
      canonicalComposition: composition(matches.map((match) => canonicalPlan([match]))),
    })

    expect(report.matcherDiagnostics.summary.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 3,
      not_comparable: 0,
      excluded: 0,
    })
    expect(report.summary).toMatchObject({
      canonicalOnlySemanticEdgeCount: 3,
      potentialFalsePositiveDraftPlanCount: 0,
      potentialFalseNegativeDraftPlanCount: 0,
      potentialFalsePositivePairCount: 0,
      potentialFalseNegativePairCount: 0,
    })
  })

  it('classifies teammate-to-pool mechanic edges as canonical-only when legacy only sees self picks', () => {
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:teammate-status',
            kind: 'status_follow_up',
            sourceAbilityName: 'teammate_status_source',
            candidateAbilityName: 'self_pool_followup',
            sourceOwnerRole: 'teammate',
            candidateOwnerRole: 'candidate',
          }),
        ]),
      ]),
    })

    expect(report.matcherDiagnostics.byKind.status_follow_up.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 1,
      not_comparable: 0,
      excluded: 0,
    })
    expect(report.matcherDiagnostics.canonicalOnlyExamples).toEqual([
      expect.objectContaining({
        matcherKind: 'status_follow_up',
        sourceAbilityName: 'teammate_status_source',
        candidateAbilityName: 'self_pool_followup',
      }),
    ])
    expect(report.summary.potentialFalsePositiveDraftPlanCount).toBe(0)
    expect(report.summary.potentialFalseNegativeDraftPlanCount).toBe(0)
  })

  it('deduplicates raw match IDs and semantic ability edges across repeated plans', () => {
    const first = canonicalMatch({
      id: 'resource:first-fact-pair',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_engine',
      candidateAbilityName: 'pool_resource_consumer',
    })
    const duplicatePath = canonicalMatch({
      id: 'resource:second-fact-pair',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_engine',
      candidateAbilityName: 'pool_resource_consumer',
      sourceFactId: 'source-fact-variant',
      candidateFactId: 'candidate-fact-variant',
    })
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan([first]),
        canonicalPlan([first]),
        canonicalPlan([duplicatePath]),
      ]),
    })
    const diagnostic = report.matcherDiagnostics.byKind.resource_interaction

    expect(diagnostic.rawUniqueMatchCount).toBe(2)
    expect(diagnostic.semanticEdgeCount).toBe(1)
    expect(diagnostic.byDirection).toEqual({
      draft_to_pool: 1,
      pool_to_draft: 0,
      pool_to_pool: 0,
      unknown: 0,
    })
    expect(report.matcherDiagnostics.canonicalOnlyExamples).toHaveLength(1)
    expect(report.matcherDiagnostics.canonicalOnlyExamples[0].factIds).toEqual(
      expect.arrayContaining([
        'source-fact',
        'candidate-fact',
        'source-fact-variant',
        'candidate-fact-variant',
      ]),
    )
  })

  it('classifies missing actor ownership as not-comparable and explicit owner mismatches as excluded', () => {
    const missingOwner = canonicalMatch({
      id: 'resource:unknown-owner',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_source',
      candidateAbilityName: 'pool_resource_target',
      sourceOwnerRole: 'unknown',
      candidateOwnerRole: 'unknown',
    })
    const wrongOwner = canonicalMatch({
      id: 'resource:wrong-owner',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_source_other',
      candidateAbilityName: 'pool_resource_target_other',
      sourceOwnerRole: 'teammate',
      candidateOwnerRole: 'candidate',
    })
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan([missingOwner]),
        canonicalPlan([wrongOwner]),
      ]),
    })
    const diagnostic = report.matcherDiagnostics.byKind.resource_interaction

    expect(diagnostic.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 0,
      not_comparable: 1,
      excluded: 1,
    })
    expect(diagnostic.excludedFromParityByReason).toEqual({
      owner_identity_mismatch: 1,
      owner_identity_unknown: 1,
    })
  })

  it('keeps canonical-only aggregate counts intact when example details are truncated', () => {
    const plans = Array.from({ length: 3 }, (_, index) =>
      canonicalPlan([
        canonicalMatch({
          id: 'resource:example:' + index,
          kind: 'resource_interaction',
          sourceAbilityName: 'drafted_resource_source_' + index,
          candidateAbilityName: 'pool_resource_target_' + index,
        }),
      ]),
    )
    const report = compare({
      canonicalComposition: composition(plans),
      maxCanonicalOnlyExamples: 1,
    })

    expect(report.matcherDiagnostics.summary).toMatchObject({
      canonicalOnlyExampleCount: 3,
      canonicalOnlyExamplesTruncated: true,
      semanticEdgeCount: 3,
    })
    expect(report.matcherDiagnostics.canonicalOnlyExamples).toHaveLength(1)
  })

  it('uses the full matcher inventory when the returned plan list is capped', () => {
    const planned = canonicalMatch({
      id: 'resource:planned',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_engine',
      candidateAbilityName: 'pool_resource_user',
    })
    const omittedByPlanCap = canonicalMatch({
      id: 'resource:omitted-from-plans',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_other_resource_engine',
      candidateAbilityName: 'pool_other_resource_user',
    })
    const report = compare({
      canonicalComposition: composition(
        [canonicalPlan([planned])],
        knownCompleteness,
        [planned, omittedByPlanCap],
      ),
    })

    expect(report.matcherDiagnostics.summary).toMatchObject({
      rawUniqueMatchCount: 2,
      semanticEdgeCount: 2,
      matcherResultsTruncated: false,
      canonicalOnlyExampleCount: 2,
    })
    expect(report.matcherDiagnostics.byKind.resource_interaction.rawUniqueMatchCount).toBe(2)
  })

  it('marks unknown patch context as not-comparable rather than asserting a current-patch edge', () => {
    const match = canonicalMatch({
      id: 'resource:unknown-patch',
      kind: 'resource_interaction',
      sourceAbilityName: 'drafted_resource_source',
      candidateAbilityName: 'pool_resource_target',
    })
    const report = compare({
      canonicalComposition: composition(
        [canonicalPlan([match])],
        { ...knownCompleteness, patch: 'unknown' },
      ),
    })

    expect(report.matcherDiagnostics.byKind.resource_interaction.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 0,
      not_comparable: 1,
      excluded: 0,
    })
    expect(report.matcherDiagnostics.byKind.resource_interaction.excludedFromParityByReason).toEqual({
      current_patch_unknown: 1,
    })
  })

  it('marks reverse legacy-comparable edges as not-comparable instead of parity errors', () => {
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan(
          [
            canonicalMatch({
              id: 'canonical:reverse-only',
              kind: 'status_follow_up',
              sourceAbilityName: 'pool_status_source',
              candidateAbilityName: 'drafted_status_target',
              sourceOwnerRole: 'candidate',
              candidateOwnerRole: 'self',
            }),
          ],
          'pool_to_draft',
        ),
      ]),
    })

    expect(report.matcherDiagnostics.byKind.status_follow_up.byClassification).toEqual({
      legacy_comparable: 0,
      canonical_only: 0,
      not_comparable: 1,
      excluded: 0,
    })
    expect(report.matcherDiagnostics.byKind.status_follow_up.excludedFromParityByReason).toEqual({
      reverse_plan_orientation: 1,
    })
    expect(report.summary.potentialFalsePositiveDraftPlanCount).toBe(0)
    expect(report.summary.potentialFalseNegativeDraftPlanCount).toBe(0)
  })

  it('keeps multi-step canonical paths outside one-hop legacy parity counters', () => {
    const report = compare({
      canonicalComposition: composition([
        canonicalPlan([
          canonicalMatch({
            id: 'canonical:multi-step:first',
            kind: 'status_follow_up',
            sourceAbilityName: 'drafted_status_source',
            candidateAbilityName: 'pool_intermediate',
          }),
          canonicalMatch({
            id: 'canonical:multi-step:second',
            kind: 'unit_recipient',
            sourceAbilityName: 'pool_intermediate',
            candidateAbilityName: 'pool_final_followup',
            sourceOwnerRole: 'candidate',
            candidateOwnerRole: 'candidate',
          }),
        ]),
      ]),
    })

    expect(report.summary).toMatchObject({
      canonicalDraftPlanEdgeCount: 1,
      skippedCanonicalMultiStepPlanMatchCount: 1,
      potentialFalsePositiveDraftPlanCount: 1,
      potentialFalseNegativeDraftPlanCount: 0,
    })
    expect(report.matcherDiagnostics.summary.byClassification).toMatchObject({
      legacy_comparable: 1,
      not_comparable: 1,
    })
  })
})
