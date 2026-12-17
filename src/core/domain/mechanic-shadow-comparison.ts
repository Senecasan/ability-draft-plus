import type { DraftPlanMatch } from './draft-plan-engine'
import type { MechanicFactMatch } from './mechanic-fact-matcher'
import type { DraftContextCompleteness } from './mechanic-draft-context'
import type { AbilityInteractionMatch } from './ability-interaction-engine'

export const MECHANIC_SHADOW_CATEGORIES = [
  'event_reaction',
  'status_follow_up',
  'dispel_counter',
  'unit_recipient',
] as const

export type MechanicShadowCategory = (typeof MECHANIC_SHADOW_CATEGORIES)[number]

export type MechanicShadowComparisonQuality = 'provisional_curated_subset'

export interface MechanicShadowCategoryComparison {
  category: MechanicShadowCategory
  state: 'evaluated' | 'skipped_incomplete_context'
  quality: MechanicShadowComparisonQuality
  keyGranularity: 'source_candidate' | 'candidate'
  legacyMatchCount: number
  canonicalMatchCount: number
  truePositiveCount: number | null
  falsePositiveCount: number | null
  falseNegativeCount: number | null
  precision: number | null
  recall: number | null
  legacyOnlyKeys: readonly string[]
  canonicalOnlyKeys: readonly string[]
  missingContext: readonly (keyof DraftContextCompleteness)[]
}

export interface MechanicShadowComparisonSnapshot {
  schemaVersion: 1
  sourceCoverage: 'curated_subset'
  categories: readonly MechanicShadowCategoryComparison[]
}

export interface BuildMechanicShadowComparisonInput {
  completeness: DraftContextCompleteness
  legacyPairMatches: readonly Pick<
    AbilityInteractionMatch,
    'sourceAbilityName' | 'candidateAbilityName'
  >[]
  legacyDraftPlanMatches: readonly Pick<DraftPlanMatch, 'plan' | 'abilityName'>[]
  canonicalMatches: readonly MechanicFactMatch[]
}

const LEGACY_PLAN_CATEGORY: Partial<Record<DraftPlanMatch['plan'], MechanicShadowCategory>> = {
  statusFollowup: 'status_follow_up',
  statusCounter: 'dispel_counter',
  controlledUnits: 'unit_recipient',
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort()
}

function eventReactionKey(sourceAbilityName: string, candidateAbilityName: string): string {
  return JSON.stringify([sourceAbilityName, candidateAbilityName])
}

function candidateKey(abilityName: string): string {
  return abilityName
}

function compareCategory(args: {
  category: MechanicShadowCategory
  keyGranularity: MechanicShadowCategoryComparison['keyGranularity']
  legacyKeys: readonly string[]
  canonicalKeys: readonly string[]
  missingContext: readonly (keyof DraftContextCompleteness)[]
}): MechanicShadowCategoryComparison {
  const legacy = uniqueSorted(args.legacyKeys)
  const canonical = uniqueSorted(args.canonicalKeys)

  if (args.missingContext.length > 0) {
    return {
      category: args.category,
      state: 'skipped_incomplete_context',
      quality: 'provisional_curated_subset',
      keyGranularity: args.keyGranularity,
      legacyMatchCount: legacy.length,
      canonicalMatchCount: canonical.length,
      truePositiveCount: null,
      falsePositiveCount: null,
      falseNegativeCount: null,
      precision: null,
      recall: null,
      legacyOnlyKeys: [],
      canonicalOnlyKeys: [],
      missingContext: [...args.missingContext],
    }
  }

  const canonicalSet = new Set(canonical)
  const legacySet = new Set(legacy)
  const truePositiveKeys = legacy.filter((key) => canonicalSet.has(key))
  const falseNegativeKeys = legacy.filter((key) => !canonicalSet.has(key))
  const falsePositiveKeys = canonical.filter((key) => !legacySet.has(key))
  const precisionDenominator = truePositiveKeys.length + falsePositiveKeys.length
  const recallDenominator = truePositiveKeys.length + falseNegativeKeys.length

  return {
    category: args.category,
    state: 'evaluated',
    quality: 'provisional_curated_subset',
    keyGranularity: args.keyGranularity,
    legacyMatchCount: legacy.length,
    canonicalMatchCount: canonical.length,
    truePositiveCount: truePositiveKeys.length,
    falsePositiveCount: falsePositiveKeys.length,
    falseNegativeCount: falseNegativeKeys.length,
    precision: precisionDenominator === 0 ? null : truePositiveKeys.length / precisionDenominator,
    recall: recallDenominator === 0 ? null : truePositiveKeys.length / recallDenominator,
    legacyOnlyKeys: falseNegativeKeys,
    canonicalOnlyKeys: falsePositiveKeys,
    missingContext: [],
  }
}

/**
 * Compare legacy suggestions with canonical matches without changing either
 * engine's output. Incomplete draft context is skipped, never counted as a
 * false positive/negative. Metrics remain provisional while the fact set is
 * a curated subset of Dota mechanics.
 */
export function buildMechanicShadowComparison(
  input: BuildMechanicShadowComparisonInput,
): MechanicShadowComparisonSnapshot {
  const requiredContext: readonly (keyof DraftContextCompleteness)[] = [
    'patch',
    'self',
    'teammates',
    'opponents',
    'candidatePool',
  ]
  const missingContext = requiredContext.filter((field) => input.completeness[field] !== 'known')

  const canonicalEvents = input.canonicalMatches.filter((match) => match.kind === 'event_reaction')
  const canonicalFollowUps = input.canonicalMatches.filter(
    (match) => match.kind === 'status_follow_up',
  )
  const canonicalCounters = input.canonicalMatches.filter(
    (match) => match.kind === 'dispel_counter',
  )
  const canonicalUnitRecipients = input.canonicalMatches.filter(
    (match) => match.kind === 'unit_recipient',
  )

  const legacyPlansFor = (category: MechanicShadowCategory) =>
    input.legacyDraftPlanMatches
      .filter((match) => LEGACY_PLAN_CATEGORY[match.plan] === category)
      .map((match) => candidateKey(match.abilityName))

  return {
    schemaVersion: 1,
    sourceCoverage: 'curated_subset',
    categories: [
      compareCategory({
        category: 'event_reaction',
        keyGranularity: 'source_candidate',
        legacyKeys: input.legacyPairMatches.map((match) =>
          eventReactionKey(match.sourceAbilityName, match.candidateAbilityName),
        ),
        canonicalKeys: canonicalEvents.map((match) =>
          eventReactionKey(match.sourceAbilityName, match.candidateAbilityName),
        ),
        missingContext,
      }),
      compareCategory({
        category: 'status_follow_up',
        keyGranularity: 'candidate',
        legacyKeys: legacyPlansFor('status_follow_up'),
        canonicalKeys: canonicalFollowUps.map((match) => candidateKey(match.candidateAbilityName)),
        missingContext,
      }),
      compareCategory({
        category: 'dispel_counter',
        keyGranularity: 'candidate',
        legacyKeys: legacyPlansFor('dispel_counter'),
        canonicalKeys: canonicalCounters.map((match) => candidateKey(match.candidateAbilityName)),
        missingContext,
      }),
      compareCategory({
        category: 'unit_recipient',
        keyGranularity: 'candidate',
        legacyKeys: legacyPlansFor('unit_recipient'),
        canonicalKeys: canonicalUnitRecipients.map((match) =>
          candidateKey(match.candidateAbilityName),
        ),
        missingContext,
      }),
    ],
  }
}

export interface MechanicShadowMetricTotals {
  evaluatedSamples: number
  skippedSamples: number
  legacyMatches: number
  canonicalMatches: number
  truePositives: number
  falsePositives: number
  falseNegatives: number
}

export interface MechanicShadowMetricsSnapshot {
  schemaVersion: 1
  sourceCoverage: 'curated_subset'
  scansRecorded: number
  categories: Readonly<Record<MechanicShadowCategory, MechanicShadowMetricTotals>>
}

function emptyTotals(): MechanicShadowMetricTotals {
  return {
    evaluatedSamples: 0,
    skippedSamples: 0,
    legacyMatches: 0,
    canonicalMatches: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
  }
}

/** In-memory aggregate only: it records counts, not draft picks or ability names. */
export function createMechanicShadowMetricsCollector() {
  let scansRecorded = 0
  const totals: Record<MechanicShadowCategory, MechanicShadowMetricTotals> = {
    event_reaction: emptyTotals(),
    status_follow_up: emptyTotals(),
    dispel_counter: emptyTotals(),
    unit_recipient: emptyTotals(),
  }

  return {
    record(snapshot: MechanicShadowComparisonSnapshot): void {
      scansRecorded += 1
      for (const result of snapshot.categories) {
        const aggregate = totals[result.category]
        if (result.state === 'skipped_incomplete_context') {
          aggregate.skippedSamples += 1
          continue
        }
        aggregate.evaluatedSamples += 1
        aggregate.legacyMatches += result.legacyMatchCount
        aggregate.canonicalMatches += result.canonicalMatchCount
        aggregate.truePositives += result.truePositiveCount ?? 0
        aggregate.falsePositives += result.falsePositiveCount ?? 0
        aggregate.falseNegatives += result.falseNegativeCount ?? 0
      }
    },
    snapshot(): MechanicShadowMetricsSnapshot {
      return {
        schemaVersion: 1,
        sourceCoverage: 'curated_subset',
        scansRecorded,
        categories: {
          event_reaction: { ...totals.event_reaction },
          status_follow_up: { ...totals.status_follow_up },
          dispel_counter: { ...totals.dispel_counter },
          unit_recipient: { ...totals.unit_recipient },
        },
      }
    },
  }
}
