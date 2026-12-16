import type { InnateMechanicSelector, InnateRule } from './innate-engine'
import { INNATE_RULES } from './innate-rules'

export const LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION = 1 as const

export type LegacyInnateRuleBridgeLossCode = 'legacy_effect_category_not_a_mechanical_effect'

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
  /** Selector execution is available; full typed innate effect mapping is not. */
  canonicalSelectorMatcherReady: true
  canonicalMatcherReady: false
  losses: readonly LegacyInnateRuleBridgeLoss[]
}

export interface LegacyInnateRuleBridgeSummary {
  totalRules: number
  totalMechanicSelectors: number
  canonicalSelectorMatcherReadyRules: number
  canonicalMatcherReadyRules: 0
  lossCounts: Readonly<Record<LegacyInnateRuleBridgeLossCode, number>>
}

export interface LegacyInnateRuleBridge {
  schemaVersion: typeof LEGACY_INNATE_RULE_BRIDGE_SCHEMA_VERSION
  records: readonly LegacyInnateRuleBridgeRecord[]
  summary: LegacyInnateRuleBridgeSummary
}

const LOSS_CODES: readonly LegacyInnateRuleBridgeLossCode[] = [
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

function lossesFor(): LegacyInnateRuleBridgeLoss[] {
  return [
    {
      code: 'legacy_effect_category_not_a_mechanical_effect',
      path: 'effect',
      impact: 'semantic_classification',
      reason:
        'InnateEffectKind remains a legacy display category. It does not identify a concrete typed MechanicalFact effect or magnitude, so the selector matcher does not claim complete mechanical-effect parity.',
    },
  ]
}

/** Preserve every legacy InnateRule selector while reporting what the current
 * MechanicalFact matcher still cannot execute. This bridge is not a parity claim.
 */
export function adaptLegacyInnateRuleToBridge(rule: InnateRule): LegacyInnateRuleBridgeRecord {
  const scope = rule.scope ?? 'hero_model'
  const mechanics = rule.mechanicSelectors?.map((selector) => ({ ...selector }))
  const losses = lossesFor()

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
    canonicalSelectorMatcherReady: true,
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
      canonicalSelectorMatcherReadyRules: records.length,
      canonicalMatcherReadyRules: 0,
      lossCounts,
    },
  }
}
