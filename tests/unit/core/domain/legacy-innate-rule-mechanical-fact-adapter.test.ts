import { describe, expect, it } from 'vitest'
import type { AbilityTag } from '@core/domain/ability-tags'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { getInnateAbilityMechanics, INNATE_ABILITY_MECHANICS } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import {
  adaptLegacyInnateRuleToMechanicalFacts,
  type AdaptLegacyInnateRuleToMechanicalFactsInput,
} from '@core/domain/legacy-innate-rule-mechanical-fact-adapter'
import type { CanonicalInnateAbilityCandidate } from '@core/domain/canonical-innate-rule-matcher'
import abilityTags from '../../../../resources/data/ability_tags.json'

const abilityNames = Object.keys(INNATE_ABILITY_MECHANICS)
const draftedAbilityNames = [
  ...abilityNames,
  ...INNATE_RULES.flatMap((rule) => rule.grantedByAbilityNames ?? []),
]
const canonicalCandidates: CanonicalInnateAbilityCandidate[] = abilityNames.map((abilityName) => ({
  abilityName,
  displayName: abilityName,
  tags: new Set((abilityTags.abilities[abilityName]?.tags ?? []) as AbilityTag[]),
  facts: adaptLegacyAbilityMechanics(abilityName, getInnateAbilityMechanics(abilityName)),
}))

function adaptRule(
  ruleId: string,
  overrides: Partial<Omit<AdaptLegacyInnateRuleToMechanicalFactsInput, 'rule' | 'candidates'>> = {},
) {
  const rule = INNATE_RULES.find((entry) => entry.id === ruleId)
  if (!rule) throw new Error(`Missing innate rule fixture ${ruleId}.`)
  return adaptLegacyInnateRuleToMechanicalFacts({
    rule,
    candidates: canonicalCandidates,
    heroName:
      overrides.heroName !== undefined
        ? overrides.heroName
        : rule.scope === 'ability_granted'
          ? null
          : rule.heroName,
    draftedAbilityNames: overrides.draftedAbilityNames ?? draftedAbilityNames,
  })
}

describe('adaptLegacyInnateRuleToMechanicalFacts', () => {
  it('creates a disposition for every active InnateRule without fabricating facts', () => {
    const noRegistryCandidateRuleIds = new Set([
      'lone-druid-summon-spirit-bear-savage-roar',
      'lone-druid-summon-spirit-bear-spirit-link',
      'faceless-void-chronosphere-model-immunity',
    ])

    const adaptations = INNATE_RULES.map((rule) =>
      adaptLegacyInnateRuleToMechanicalFacts({
        rule,
        candidates: canonicalCandidates,
        heroName: rule.scope === 'ability_granted' ? null : rule.heroName,
        draftedAbilityNames,
      }),
    )

    expect(adaptations).toHaveLength(19)
    expect(adaptations.map((adaptation) => adaptation.ruleId)).toEqual(
      INNATE_RULES.map((rule) => rule.id),
    )
    expect(
      adaptations.filter(
        (adaptation) =>
          adaptation.status !== 'no_candidate_match' &&
          adaptation.status !== 'actor_context_required',
      ),
    ).toHaveLength(15)
    expect(
      adaptations
        .filter((adaptation) => adaptation.status === 'actor_context_required')
        .map((adaptation) => adaptation.ruleId),
    ).toEqual(['phantom-lancer-illusory-armaments-allied-hero-illusions'])
    expect(
      adaptations
        .filter((adaptation) => adaptation.status === 'no_candidate_match')
        .map((adaptation) => adaptation.ruleId)
        .sort(),
    ).toEqual([...noRegistryCandidateRuleIds].sort())

    for (const adaptation of adaptations) {
      expect(adaptation.schemaVersion).toBe(1)
      expect(adaptation.fullEffectMappingReady).toBe(false)
      expect(adaptation.legacyEffectCategory).toBe(
        INNATE_RULES.find((rule) => rule.id === adaptation.ruleId)?.effect,
      )
      expect(adaptation.losses).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'legacy_effect_category_not_a_mechanical_effect' }),
          expect.objectContaining({ code: 'selector_does_not_define_innate_effect_semantics' }),
        ]),
      )
      if (adaptation.status === 'actor_context_required') {
        expect(adaptation.losses).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ code: 'actor_context_required_for_cross_owner_scope' }),
          ]),
        )
      }
      expect(adaptation.matchedFactCount).toBe(
        adaptation.matches.reduce((total, match) => total + match.matchedFacts.length, 0),
      )

      for (const match of adaptation.matches) {
        expect(match.candidateAbilityName).toBe(match.match.abilityName)
        expect(match.matchedFactIds).toEqual(match.match.matchedFactIds)
        expect(match.candidateFactIds).toEqual(match.candidateFacts.map((fact) => fact.id))
        expect(match.matchedFacts.map((fact) => fact.id)).toEqual(match.matchedFactIds)
        expect(
          match.matchedFactIds.every((factId) => match.candidateFactIds.includes(factId)),
        ).toBe(true)
        expect(
          match.linkKind === 'mechanic_selector' ? match.matchedFactIds.length > 0 : true,
        ).toBe(true)
      }
    }
  })

  it('keeps exact-name Bane adaptation at candidate level while retaining its real sleep fact', () => {
    const adaptation = adaptRule('bane-nightmare-attacks-on-sleeping-units')

    expect(adaptation.status).toBe('candidate_only')
    expect(adaptation.candidateMatchCount).toBe(1)
    expect(adaptation.matchedFactCount).toBe(0)
    expect(adaptation.matches[0]).toMatchObject({
      linkKind: 'candidate_selector',
      candidateAbilityName: 'bane_nightmare',
      candidateFactIds: ['bane_nightmare:0:debuff'],
      matchedFactIds: [],
      matchedFacts: [],
    })
    expect(adaptation.matches[0].candidateFacts[0].effects).toContainEqual(
      expect.objectContaining({
        kind: 'status',
        status: expect.objectContaining({ id: 'nightmare_sleep', type: 'sleep' }),
      }),
    )
    expect(adaptation.losses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'candidate_selector_has_no_specific_fact_link' }),
      ]),
    )
    expect(adaptation.fullEffectMappingReady).toBe(false)
  })

  it('links Beastmaster to only the existing facts selected by its unit-class selectors', () => {
    const adaptation = adaptRule('beastmaster-inner-beast-player-controlled-units')
    const matchedAbilityNames = new Set(
      adaptation.matches.map((match) => match.candidateAbilityName),
    )

    expect(adaptation.status).toBe('mechanical_facts_linked')
    expect(matchedAbilityNames.size).toBe(27)
    expect(adaptation.matchedFactCount).toBeGreaterThanOrEqual(27)
    expect(
      adaptation.matches.every(
        (match) =>
          match.linkKind === 'mechanic_selector' &&
          match.matchedFactIds.length > 0 &&
          match.matchedFacts.length > 0,
      ),
    ).toBe(true)

    const familiar = adaptation.matches.find(
      (match) => match.candidateAbilityName === 'visage_summon_familiars',
    )
    const untypedSummon = adaptation.matches.find(
      (match) => match.candidateAbilityName === 'skeleton_king_reincarnation',
    )
    const wrongModelIllusion = adaptation.matches.find(
      (match) => match.candidateAbilityName === 'grimstroke_soul_chain',
    )
    expect(familiar).toBeUndefined()
    expect(untypedSummon).toBeUndefined()
    expect(wrongModelIllusion).toBeUndefined()
    expect(adaptation.fullEffectMappingReady).toBe(false)
  })

  it('does not activate ability-granted adaptations without their drafted grant', () => {
    const bane = adaptRule('bane-nightmare-attacks-on-sleeping-units', {
      draftedAbilityNames: [],
    })
    const tinker = adaptRule('tinker-rearm-grants-keen-conveyance', {
      draftedAbilityNames: [],
    })

    expect(bane.status).toBe('no_candidate_match')
    expect(tinker.status).toBe('no_candidate_match')
    expect(bane.matches).toEqual([])
    expect(tinker.matches).toEqual([])
  })

  it('does not match a hero-model innate under an unrelated model', () => {
    const beastmaster = adaptRule('beastmaster-inner-beast-player-controlled-units', {
      heroName: 'not_beastmaster',
    })

    expect(beastmaster.status).toBe('no_candidate_match')
    expect(beastmaster.matches).toEqual([])
  })
})
