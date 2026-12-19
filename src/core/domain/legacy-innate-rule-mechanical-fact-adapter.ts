import type { InnateRule } from './innate-engine'
import {
  evaluateCanonicalInnateModifiers,
  type CanonicalInnateAbilityCandidate,
  type CanonicalInnateModifierMatch,
} from './canonical-innate-rule-matcher'
import type { MechanicalFact } from './mechanic-fact-model'
import { adaptLegacyInnateRuleToBridge } from './legacy-innate-rule-bridge'

/**
 * This adapter links a legacy InnateRule to existing canonical ability facts.
 * It deliberately does not manufacture a MechanicalFact from the legacy
 * display category or from selector metadata: those fields do not define a
 * concrete in-game trigger, recipient, magnitude, or effect.
 */
export const LEGACY_INNATE_RULE_FACT_ADAPTER_SCHEMA_VERSION = 1 as const

export type LegacyInnateRuleFactLinkKind = 'mechanic_selector' | 'candidate_selector'

export type LegacyInnateRuleFactAdapterStatus =
  | 'no_candidate_match'
  | 'actor_context_required'
  | 'candidate_only'
  | 'mechanical_facts_linked'
  | 'mixed_candidate_and_fact_links'

export interface LegacyInnateRuleFactAdapterLoss {
  code:
    | 'legacy_effect_category_not_a_mechanical_effect'
    | 'selector_does_not_define_innate_effect_semantics'
    | 'candidate_selector_has_no_specific_fact_link'
    | 'actor_context_required_for_cross_owner_scope'
  path: string
  impact: 'semantic_classification' | 'fact_linkage'
  reason: string
}

export interface LegacyInnateRuleMechanicalFactMatch {
  match: CanonicalInnateModifierMatch
  linkKind: LegacyInnateRuleFactLinkKind
  candidateAbilityName: string
  candidateFactIds: readonly string[]
  matchedFactIds: readonly string[]
  /** All real facts owned by the candidate, retained as traceable context. */
  candidateFacts: readonly MechanicalFact[]
  /** Only facts selected by a mechanic selector; exact-name/tag matches stay empty. */
  matchedFacts: readonly MechanicalFact[]
}

export interface LegacyInnateRuleMechanicalFactAdaptation {
  schemaVersion: typeof LEGACY_INNATE_RULE_FACT_ADAPTER_SCHEMA_VERSION
  ruleId: string
  heroName: string
  scope: NonNullable<InnateRule['scope']>
  innateName: string
  legacyEffectCategory: InnateRule['effect']
  verifiedPatch: string
  evidence: string
  matches: readonly LegacyInnateRuleMechanicalFactMatch[]
  candidateMatchCount: number
  matchedFactCount: number
  status: LegacyInnateRuleFactAdapterStatus
  /** Effect semantics remain unmapped until reviewed evidence supports them. */
  fullEffectMappingReady: false
  losses: readonly LegacyInnateRuleFactAdapterLoss[]
}

export interface AdaptLegacyInnateRuleToMechanicalFactsInput {
  rule: InnateRule
  candidates: readonly CanonicalInnateAbilityCandidate[]
  heroName: string | null
  draftedAbilityNames?: readonly string[]
}

function candidateFactsForMatch(
  match: CanonicalInnateModifierMatch,
  candidates: readonly CanonicalInnateAbilityCandidate[],
): LegacyInnateRuleMechanicalFactMatch {
  const candidate = candidates.find((entry) => entry.abilityName === match.abilityName)
  if (!candidate) {
    throw new Error(
      `Canonical innate match ${match.matchId} references missing candidate ${match.abilityName}.`,
    )
  }

  const factsById = new Map(candidate.facts.map((fact) => [fact.id, fact]))
  const matchedFacts = match.matchedFactIds.map((factId) => {
    const fact = factsById.get(factId)
    if (!fact) {
      throw new Error(
        `Canonical innate match ${match.matchId} references missing MechanicalFact ${factId}.`,
      )
    }
    return fact
  })

  return {
    match,
    linkKind: match.selectorKind === 'mechanic' ? 'mechanic_selector' : 'candidate_selector',
    candidateAbilityName: candidate.abilityName,
    candidateFactIds: candidate.facts.map((fact) => fact.id),
    matchedFactIds: [...match.matchedFactIds],
    candidateFacts: [...candidate.facts],
    matchedFacts,
  }
}

/**
 * Loss-aware mapping from one legacy InnateRule to the actual MechanicalFacts
 * matched by its preserved selector. Exact-name/tag selectors are reported as
 * candidate-level links because they do not prove which specific fact enables
 * the rule. No effects, triggers, or magnitudes are inferred.
 */
export function adaptLegacyInnateRuleToMechanicalFacts(
  input: AdaptLegacyInnateRuleToMechanicalFactsInput,
): LegacyInnateRuleMechanicalFactAdaptation {
  const bridgeRecord = adaptLegacyInnateRuleToBridge(input.rule)
  const requiresActorContext =
    input.rule.scope !== 'ability_granted' &&
    (input.rule.interactionScope === 'teammates' || input.rule.interactionScope === 'opponents')
  const canonicalMatches = requiresActorContext
    ? []
    : evaluateCanonicalInnateModifiers({
        heroName: input.heroName,
        candidates: input.candidates,
        rules: [bridgeRecord],
        draftedAbilityNames: input.draftedAbilityNames,
      })
  const matches = canonicalMatches.map((match) => candidateFactsForMatch(match, input.candidates))
  const factLinkedMatches = matches.filter((match) => match.matchedFacts.length > 0)
  const candidateOnlyMatches = matches.filter((match) => match.matchedFacts.length === 0)

  const status: LegacyInnateRuleFactAdapterStatus = requiresActorContext
    ? 'actor_context_required'
    : matches.length === 0
      ? 'no_candidate_match'
      : factLinkedMatches.length > 0 && candidateOnlyMatches.length > 0
        ? 'mixed_candidate_and_fact_links'
        : factLinkedMatches.length > 0
          ? 'mechanical_facts_linked'
          : 'candidate_only'

  const losses: LegacyInnateRuleFactAdapterLoss[] = [
    {
      code: 'legacy_effect_category_not_a_mechanical_effect',
      path: 'effect',
      impact: 'semantic_classification',
      reason:
        'The legacy effect category is retained for presentation only; it does not define a concrete MechanicalFact effect or magnitude.',
    },
    {
      code: 'selector_does_not_define_innate_effect_semantics',
      path: 'mechanicSelectors',
      impact: 'semantic_classification',
      reason:
        'A selector identifies candidate mechanics affected by an innate, but does not by itself define the innate trigger, recipient rules, effect magnitude, or runtime behavior.',
    },
    ...(candidateOnlyMatches.length > 0
      ? [
          {
            code: 'candidate_selector_has_no_specific_fact_link' as const,
            path: 'selectors.abilityNames|allTags|anyTags',
            impact: 'fact_linkage' as const,
            reason:
              'An exact ability-name or tag selector matched a candidate without identifying a specific MechanicalFact; candidate facts are retained as context, not claimed as matched facts.',
          },
        ]
      : []),
    ...(requiresActorContext
      ? [
          {
            code: 'actor_context_required_for_cross_owner_scope' as const,
            path: 'interactionScope',
            impact: 'fact_linkage' as const,
            reason:
              'This single-actor adapter cannot evaluate teammate-only or opponent-only rules without the source and target seat contexts. The directed model matrix must validate their relationship before linking a candidate fact.',
          },
        ]
      : []),
  ]

  return {
    schemaVersion: LEGACY_INNATE_RULE_FACT_ADAPTER_SCHEMA_VERSION,
    ruleId: input.rule.id,
    heroName: input.rule.heroName,
    scope: input.rule.scope ?? 'hero_model',
    innateName: input.rule.innateName,
    legacyEffectCategory: input.rule.effect,
    verifiedPatch: input.rule.verifiedPatch,
    evidence: input.rule.evidence,
    matches,
    candidateMatchCount: matches.length,
    matchedFactCount: matches.reduce((total, match) => total + match.matchedFacts.length, 0),
    status,
    fullEffectMappingReady: false,
    losses,
  }
}
