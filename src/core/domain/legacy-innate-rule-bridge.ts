import type { InnateMechanicSelector, InnateRule } from './innate-engine'
import { INNATE_RULES } from './innate-rules'

export const LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION = 1 as const

export type LegacyInnateRuleBridgeLossCode =
  | 'canonical_innate_matcher_unavailable'
  | 'ability_tag_predicates_unmapped'
  | 'explicit_ability_exclusions_unmapped'
  | 'hero_model_adaptation_not_executable'
  | 'selector_explanation_metadata_unmapped'
  | 'selector_conditionality_unmapped'
  | 'legacy_effect_category_not_a_mechanical_effect'

export interface LegacyInnateRuleBridgeLoss {
  code: LegacyInnateRuleBridgeLossCode
  path: string
  impact: 'matching' | 'presentation' | 'semantic_classification'
  reason: string
}

export interface LegacyInnateRuleBridgeRecord {
  schemaVersion: typeof LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION
  id: string
  source: {
    scope: NonNullable<InnateRule['scope']>
    heroName: string
    grantedByAbilityNames: readonly string[]
  }
  innate: {
    name: string
    effect: InnateRule['effect']
  }
  availability: 'available' | 'unavailable' | 'legacy_default_available'
  selectors: {
    abilityNames?: readonly string[]
    allTags?: NonNullable<InnateRule['allTags']>
    anyTags?: NonNullable<InnateRule['anyTags']>
    excludedAbilityNames?: readonly string[]
    mechanicSelectors?: readonly InnateMechanicSelector[]
  }
  explanation: {
    reason: string
    selectorReasons: readonly string[]
    conditionalSelectorCount: number
  }
  patch: {
    verifiedFrom: string
  }
  evidence: {
    description: string
    urls: readonly string[]
  }
  legacyRule: InnateRule
  canonicalMatcherReady: false
  losses: readonly LegacyInnateRuleBridgeLoss[]
}

export interface LegacyInnateRuleBridgeSummary {
  totalRules: number
  totalMechanicSelectors: number
  canonicalMatcherReadyRules: 0
  lossCounts: Readonly<Record<LegacyInnateRuleBridgeLossCode, number>>
}

export interface LegacyInnateRuleBridge {
  schemaVersion: typeof LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION
  records: readonly LegacyInnateRuleBridgeRecord[]
  summary: LegacyInnateRuleBridgeSummary
}

const LOSS_CODES: readonly LegacyInnateRuleBridgeLossCode[] = [
  'canonical_innate_matcher_unavailable',
  'ability_tag_predicates_unmapped',
  'explicit_ability_exclusions_unmapped',
  'hero_model_adaptation_not_executable',
  'selector_explanation_metadata_unmapped',
  'selector_conditionality_unmapped',
  'legacy_effect_category_not_a_mechanical_effect',
]

function evidenceUrls(evidence: string): string[] {
  return [
    ...new Set(
      [...evidence.matchAll(/https?:\/\/[^\s)]+/g)].map((match) =>
        match[0].replace(/[.,]+$/, ''),
      ),
    ),
  ]
}

function lossesFor(rule: InnateRule): LegacyInnateRuleBridgeLoss[] {
  const losses: LegacyInnateRuleBridgeLoss[] = [
    {
      code: 'canonical_innate_matcher_unavailable',
      path: 'mechanicSelectors',
      impact: 'matching',
      reason:
        'The canonical matcher has no innate_modifier relationship that evaluates this rule against candidate ability facts. The bridge preserves the rule but is not executable by the matcher.',
    },
    {
      code: 'legacy_effect_category_not_a_mechanical_effect',
      path: 'effect',
      impact: 'semantic_classification',
      reason:
        'InnateEffectKind is a legacy recommendation category; it does not identify a concrete typed MechanicalFact effect or magnitude.',
    },
  ]

  if ((rule.allTags?.length ?? 0) > 0 || (rule.anyTags?.length ?? 0) > 0) {
    losses.push({
      code: 'ability_tag_predicates_unmapped',
      path: 'allTags/anyTags',
      impact: 'matching',
      reason:
        'The canonical matcher does not evaluate legacy AbilityTag conjunction/disjunction predicates against candidate facts.',
    })
  }
  if ((rule.excludedAbilityNames?.length ?? 0) > 0) {
    losses.push({
      code: 'explicit_ability_exclusions_unmapped',
      path: 'excludedAbilityNames',
      impact: 'matching',
      reason:
        'The canonical matcher has no innate-rule exclusion selector for these exact ability names.',
    })
  }
  if (rule.scope === 'hero_model_adaptation') {
    losses.push({
      code: 'hero_model_adaptation_not_executable',
      path: 'scope',
      impact: 'matching',
      reason:
        'Hero-model adaptation is distinct from a normal hero-model innate and has no dedicated canonical match policy.',
    })
  }

  const selectors = rule.mechanicSelectors ?? []
  if (selectors.some((selector) => Boolean(selector.reason))) {
    losses.push({
      code: 'selector_explanation_metadata_unmapped',
      path: 'mechanicSelectors[].reason',
      impact: 'presentation',
      reason:
        'Selector-specific explanation overrides are preserved in the bridge but the canonical match result has no innate selector explanation field.',
    })
  }
  if (selectors.some((selector) => selector.conditional === true)) {
    losses.push({
      code: 'selector_conditionality_unmapped',
      path: 'mechanicSelectors[].conditional',
      impact: 'presentation',
      reason:
        'Legacy selector conditionality is preserved but cannot yet be represented as a canonical condition or confidence rule.',
    })
  }

  return losses
}

/** Preserve every legacy InnateRule selector while reporting what the current
 * MechanicalFact matcher still cannot execute. This bridge is not a parity claim.
 */
export function adaptLegacyInnateRuleToBridge(rule: InnateRule): LegacyInnateRuleBridgeRecord {
  const scope = rule.scope ?? 'hero_model'
  const mechanics = rule.mechanicSelectors?.map((selector) => ({ ...selector }))
  const losses = lossesFor(rule)

  return {
    schemaVersion: LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION,
    id: rule.id,
    source: {
      scope,
      heroName: rule.heroName,
      grantedByAbilityNames: [...(rule.grantedByAbilityNames ?? [])],
    },
    innate: {
      name: rule.innateName,
      effect: rule.effect,
    },
    availability:
      rule.availableInAbilityDraft === false
        ? 'unavailable'
        : rule.availableInAbilityDraft === true
          ? 'available'
          : 'legacy_default_available',
    selectors: {
      ...(rule.abilityNames ? { abilityNames: [...rule.abilityNames] } : {}),
      ...(rule.allTags ? { allTags: [...rule.allTags] } : {}),
      ...(rule.anyTags ? { anyTags: [...rule.anyTags] } : {}),
      ...(rule.excludedAbilityNames
        ? { excludedAbilityNames: [...rule.excludedAbilityNames] }
        : {}),
      ...(mechanics ? { mechanicSelectors: mechanics } : {}),
    },
    explanation: {
      reason: rule.reason,
      selectorReasons: (rule.mechanicSelectors ?? [])
        .flatMap((selector) => (selector.reason ? [selector.reason] : [])),
      conditionalSelectorCount: (rule.mechanicSelectors ?? []).filter(
        (selector) => selector.conditional === true,
      ).length,
    },
    patch: {
      verifiedFrom: rule.verifiedPatch,
    },
    evidence: {
      description: rule.evidence,
      urls: evidenceUrls(rule.evidence),
    },
    legacyRule: {
      ...rule,
      ...(mechanics ? { mechanicSelectors: mechanics } : {}),
    },
    canonicalMatcherReady: false,
    losses,
  }
}

/** Build an exhaustive bridge inventory from the currently active legacy registry. */
export function buildLegacyInnateRuleBridge(
  rules: readonly InnateRule[] = INNATE_RULES,
): LegacyInnateRuleBridge {
  const records = rules.map(adaptLegacyInnateRuleToBridge)
  const lossCounts = Object.fromEntries(LOSS_CODES.map((code) => [code, 0])) as Record<
    LegacyInnateRuleBridgeLossCode,
    number
  >

  for (const record of records) {
    for (const loss of record.losses) {
      lossCounts[loss.code] += 1
    }
  }

  return {
    schemaVersion: LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION,
    records,
    summary: {
      totalRules: records.length,
      totalMechanicSelectors: records.reduce(
        (total, record) => total + (record.selectors.mechanicSelectors?.length ?? 0),
        0,
      ),
      canonicalMatcherReadyRules: 0,
      lossCounts,
    },
  }
}
