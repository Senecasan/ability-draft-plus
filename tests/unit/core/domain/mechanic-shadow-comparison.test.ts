import { describe, expect, it } from 'vitest'
import {
  buildMechanicShadowComparison,
  createMechanicShadowMetricsCollector,
} from '@core/domain/mechanic-shadow-comparison'
import type { MechanicFactMatch } from '@core/domain/mechanic-fact-matcher'

const completeContext = {
  patch: 'known',
  self: 'known',
  teammates: 'known',
  opponents: 'known',
  candidatePool: 'known',
} as const

function canonicalMatch(
  id: string,
  kind: MechanicFactMatch['kind'],
  sourceAbilityName: string,
  candidateAbilityName: string,
): MechanicFactMatch {
  return {
    id,
    kind,
    sourceFactId: `${sourceAbilityName}:fact`,
    candidateFactId: `${candidateAbilityName}:fact`,
    sourceAbilityName,
    candidateAbilityName,
    confidence: 'verified',
    reason: 'Reviewed shadow fixture.',
    evidenceUrls: [],
    conditions: [],
  }
}

describe('mechanic shadow comparison', () => {
  it('calculates provisional pair-level and candidate-level TP/FP/FN independently', () => {
    const result = buildMechanicShadowComparison({
      completeness: completeContext,
      legacyPairMatches: [
        { sourceAbilityName: 'batrider_firefly', candidateAbilityName: 'batrider_sticky_napalm' },
        { sourceAbilityName: 'jakiro_dual_breath', candidateAbilityName: 'jakiro_liquid_frost' },
      ],
      legacyDraftPlanMatches: [
        { plan: 'statusFollowup', abilityName: 'axe_counter_helix' },
        { plan: 'statusFollowup', abilityName: 'troll_whirling_axes' },
        { plan: 'statusCounter', abilityName: 'abaddon_aphotic_shield' },
        { plan: 'controlledUnits', abilityName: 'furion_force_of_nature' },
        { plan: 'attackCarry', abilityName: 'bloodseeker_bloodrage' },
      ],
      canonicalMatches: [
        canonicalMatch(
          'event:1',
          'event_reaction',
          'batrider_firefly',
          'batrider_sticky_napalm',
        ),
        canonicalMatch(
          'event:2',
          'event_reaction',
          'jakiro_macropyre',
          'jakiro_liquid_frost',
        ),
        canonicalMatch(
          'followup:1',
          'status_follow_up',
          'axe_berserkers_call',
          'axe_counter_helix',
        ),
        canonicalMatch(
          'followup:2',
          'status_follow_up',
          'troll_whirling_axes',
          'troll_battle_trance',
        ),
        canonicalMatch(
          'counter:1',
          'dispel_counter',
          'lion_impale',
          'abaddon_aphotic_shield',
        ),
        canonicalMatch(
          'unit:1',
          'unit_recipient',
          'lycan_shapeshift',
          'furion_force_of_nature',
        ),
      ],
    })

    expect(result).toMatchObject({
      schemaVersion: 1,
      sourceCoverage: 'curated_subset',
    })
    expect(result.categories).toEqual([
      expect.objectContaining({
        category: 'event_reaction',
        state: 'evaluated',
        keyGranularity: 'source_candidate',
        legacyMatchCount: 2,
        canonicalMatchCount: 2,
        truePositiveCount: 1,
        falsePositiveCount: 1,
        falseNegativeCount: 1,
        precision: 0.5,
        recall: 0.5,
      }),
      expect.objectContaining({
        category: 'status_follow_up',
        state: 'evaluated',
        keyGranularity: 'candidate',
        legacyMatchCount: 2,
        canonicalMatchCount: 2,
        truePositiveCount: 1,
        falsePositiveCount: 1,
        falseNegativeCount: 1,
      }),
      expect.objectContaining({
        category: 'dispel_counter',
        state: 'evaluated',
        legacyMatchCount: 1,
        canonicalMatchCount: 1,
        truePositiveCount: 1,
        falsePositiveCount: 0,
        falseNegativeCount: 0,
      }),
      expect.objectContaining({
        category: 'unit_recipient',
        state: 'evaluated',
        legacyMatchCount: 1,
        canonicalMatchCount: 1,
        truePositiveCount: 1,
        falsePositiveCount: 0,
        falseNegativeCount: 0,
      }),
    ])
    expect(result.categories.some((category) => category.legacyOnlyKeys.includes('bloodseeker_bloodrage'))).toBe(
      false,
    )
  })

  it('skips comparisons with incomplete scan context instead of counting false positives or negatives', () => {
    const result = buildMechanicShadowComparison({
      completeness: { ...completeContext, opponents: 'partial' },
      legacyPairMatches: [
        { sourceAbilityName: 'batrider_firefly', candidateAbilityName: 'batrider_sticky_napalm' },
      ],
      legacyDraftPlanMatches: [{ plan: 'statusFollowup', abilityName: 'axe_counter_helix' }],
      canonicalMatches: [
        canonicalMatch(
          'event:1',
          'event_reaction',
          'batrider_firefly',
          'batrider_sticky_napalm',
        ),
      ],
    })

    expect(result.categories.every((category) => category.state === 'skipped_incomplete_context')).toBe(
      true,
    )
    expect(result.categories[0]).toMatchObject({
      legacyMatchCount: 1,
      canonicalMatchCount: 1,
      truePositiveCount: null,
      falsePositiveCount: null,
      falseNegativeCount: null,
      missingContext: ['opponents'],
    })
  })

  it('aggregates only counts and never retains match keys or ability names', () => {
    const collector = createMechanicShadowMetricsCollector()
    const sample = buildMechanicShadowComparison({
      completeness: completeContext,
      legacyPairMatches: [
        { sourceAbilityName: 'private_source', candidateAbilityName: 'private_candidate' },
      ],
      legacyDraftPlanMatches: [],
      canonicalMatches: [],
    })

    collector.record(sample)
    collector.record(sample)
    const totals = collector.snapshot()

    expect(totals).toMatchObject({
      schemaVersion: 1,
      sourceCoverage: 'curated_subset',
      scansRecorded: 2,
      categories: {
        event_reaction: {
          evaluatedSamples: 2,
          legacyMatches: 2,
          canonicalMatches: 0,
          falseNegatives: 2,
        },
        status_follow_up: { evaluatedSamples: 2 },
      },
    })
    expect(JSON.stringify(totals)).not.toContain('private_source')
    expect(JSON.stringify(totals)).not.toContain('private_candidate')
  })
})
