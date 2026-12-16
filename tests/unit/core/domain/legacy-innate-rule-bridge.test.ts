import { describe, expect, it } from 'vitest'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { buildLegacyInnateRuleBridge } from '@core/domain/legacy-innate-rule-bridge'

describe('legacy innate rule bridge', () => {
  it('preserves every active rule and selector without claiming matcher parity', () => {
    const bridge = buildLegacyInnateRuleBridge()

    expect(bridge.schemaVersion).toBe(1)
    expect(bridge.records).toHaveLength(INNATE_RULES.length)
    expect(bridge.records.map((record) => record.id)).toEqual(INNATE_RULES.map((rule) => rule.id))
    expect(bridge.summary).toMatchObject({
      totalRules: INNATE_RULES.length,
      canonicalMatcherReadyRules: 0,
    })

    for (const [index, rule] of INNATE_RULES.entries()) {
      const record = bridge.records[index]
      expect(record.legacyRule).toEqual(rule)
      expect(record.source).toEqual({
        scope: rule.scope ?? 'hero_model',
        heroName: rule.heroName,
        grantedByAbilityNames: rule.grantedByAbilityNames ?? [],
      })
      expect(record.innate).toEqual({ name: rule.innateName, effect: rule.effect })
      expect(record.selectors).toEqual({
        ...(rule.abilityNames ? { abilityNames: rule.abilityNames } : {}),
        ...(rule.allTags ? { allTags: rule.allTags } : {}),
        ...(rule.anyTags ? { anyTags: rule.anyTags } : {}),
        ...(rule.excludedAbilityNames ? { excludedAbilityNames: rule.excludedAbilityNames } : {}),
        ...(rule.mechanicSelectors ? { mechanicSelectors: rule.mechanicSelectors } : {}),
      })
      expect(record.canonicalMatcherReady).toBe(false)
      expect(record.losses).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'canonical_innate_matcher_unavailable' }),
          expect.objectContaining({ code: 'legacy_effect_category_not_a_mechanical_effect' }),
        ]),
      )
    }
  })

  it('records selector explanation and conditionality as explicit downstream losses', () => {
    const record = buildLegacyInnateRuleBridge().records.find(
      (entry) => entry.id === 'phantom-lancer-illusory-armaments-illusion-creators',
    )

    expect(record?.explanation.conditionalSelectorCount).toBe(1)
    expect(record?.explanation.selectorReasons).toContain(
      'tooltip.innateReasons.phantomLancerTargetIllusions',
    )
    expect(record?.losses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'selector_explanation_metadata_unmapped' }),
        expect.objectContaining({ code: 'selector_conditionality_unmapped' }),
      ]),
    )
  })

  it('keeps hero-model adaptations distinct from ordinary hero innates', () => {
    const record = buildLegacyInnateRuleBridge().records.find(
      (entry) => entry.id === 'faceless-void-chronosphere-model-immunity',
    )

    expect(record?.source.scope).toBe('hero_model_adaptation')
    expect(record?.losses).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'hero_model_adaptation_not_executable' }),
      ]),
    )
  })

  it('preserves evidence URLs and patch metadata', () => {
    const record = buildLegacyInnateRuleBridge().records.find(
      (entry) => entry.id === 'zeus-static-field-ability-draft-lightning-spells',
    )

    expect(record?.patch.verifiedFrom).toBe('7.42a')
    expect(record?.evidence.urls).toEqual(
      expect.arrayContaining([
        'https://liquipedia.net/dota2/Zeus',
        'https://liquipedia.net/dota2/Ability_Draft',
      ]),
    )
  })
})
