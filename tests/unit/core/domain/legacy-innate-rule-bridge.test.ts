import { describe, expect, it } from 'vitest'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { buildLegacyInnateRuleBridge } from '@core/domain/legacy-innate-rule-bridge'

describe('legacy innate rule bridge', () => {
  it('preserves every active selector while keeping typed effect parity incomplete', () => {
    const bridge = buildLegacyInnateRuleBridge()

    expect(bridge.schemaVersion).toBe(1)
    expect(bridge.records).toHaveLength(INNATE_RULES.length)
    expect(bridge.records.map((record) => record.id)).toEqual(INNATE_RULES.map((rule) => rule.id))
    expect(bridge.summary).toMatchObject({
      totalRules: INNATE_RULES.length,
      canonicalSelectorMatcherReadyRules: INNATE_RULES.length,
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
      expect(record.canonicalSelectorMatcherReady).toBe(true)
      expect(record.canonicalMatcherReady).toBe(false)
      expect(record.losses).toEqual([
        expect.objectContaining({ code: 'legacy_effect_category_not_a_mechanical_effect' }),
      ])
    }
  })

  it('preserves selector explanation and conditionality for the canonical result', () => {
    const record = buildLegacyInnateRuleBridge().records.find(
      (entry) => entry.id === 'phantom-lancer-illusory-armaments-illusion-creators',
    )

    expect(record?.explanation.conditionalSelectorCount).toBe(1)
    expect(record?.explanation.selectorReasons).toContain(
      'tooltip.innateReasons.phantomLancerTargetIllusions',
    )
    expect(record?.canonicalSelectorMatcherReady).toBe(true)
    expect(record?.losses).toEqual([
      expect.objectContaining({ code: 'legacy_effect_category_not_a_mechanical_effect' }),
    ])
  })

  it('keeps hero-model adaptations distinct from ordinary hero innates', () => {
    const record = buildLegacyInnateRuleBridge().records.find(
      (entry) => entry.id === 'faceless-void-chronosphere-model-immunity',
    )

    expect(record?.source.scope).toBe('hero_model_adaptation')
    expect(record?.canonicalSelectorMatcherReady).toBe(true)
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
