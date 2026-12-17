import { describe, expect, it } from 'vitest'
import type { AbilityTag } from '@core/domain/ability-tags'
import {
  evaluateInnateModifiers,
  type InnateAbilityCandidate,
  type InnateMatch,
  type InnateRule,
} from '@core/domain/innate-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import {
  getInnateAbilityMechanics,
  INNATE_ABILITY_MECHANICS,
  type InnateAbilityMechanic,
} from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { buildLegacyInnateRuleBridge } from '@core/domain/legacy-innate-rule-bridge'
import {
  evaluateCanonicalInnateModifiers,
  type CanonicalInnateAbilityCandidate,
  type CanonicalInnateModifierMatch,
} from '@core/domain/canonical-innate-rule-matcher'

const abilityNames = Object.keys(INNATE_ABILITY_MECHANICS)
const draftedAbilityNames = abilityNames

const legacyCandidates: InnateAbilityCandidate[] = abilityNames.map((abilityName) => ({
  abilityName,
  displayName: abilityName,
  mechanics: getInnateAbilityMechanics(abilityName),
}))

const canonicalCandidates: CanonicalInnateAbilityCandidate[] = abilityNames.map((abilityName) => ({
  abilityName,
  displayName: abilityName,
  facts: adaptLegacyAbilityMechanics(abilityName, getInnateAbilityMechanics(abilityName)),
}))

function comparableLegacy(match: InnateMatch) {
  return {
    matchId: match.matchId,
    heroName: match.heroName,
    abilityName: match.abilityName,
    displayName: match.displayName,
    ruleId: match.ruleId,
    innateName: match.innateName,
    effect: match.effect,
    reason: match.reason,
    verifiedPatch: match.verifiedPatch,
    evidence: match.evidence,
    conditional: match.conditional,
    strong: match.strong,
    upgrade: match.upgrade,
    variantAbilityName: match.variantAbilityName,
    variantDisplayName: match.variantDisplayName,
    requiredAbilities: match.requiredAbilities,
    damageTickIntervalSeconds: match.damageTickIntervalSeconds,
    damageTickCountByLevel: match.damageTickCountByLevel,
    scope: match.scope ?? 'hero_model',
  }
}

function comparableCanonical(match: CanonicalInnateModifierMatch) {
  return {
    matchId: match.matchId,
    heroName: match.heroName,
    abilityName: match.abilityName,
    displayName: match.displayName,
    ruleId: match.ruleId,
    innateName: match.innateName,
    effect: match.effect,
    reason: match.reason,
    verifiedPatch: match.verifiedPatch,
    evidence: match.evidence,
    conditional: match.conditional,
    strong: match.strong,
    upgrade: match.upgrade,
    variantAbilityName: match.variantAbilityName,
    variantDisplayName: match.variantDisplayName,
    requiredAbilities: match.requiredAbilities,
    damageTickIntervalSeconds: match.damageTickIntervalSeconds,
    damageTickCountByLevel: match.damageTickCountByLevel,
    scope: match.scope,
  }
}

function buildPositiveFixtureForRule(rule: InnateRule) {
  const legacy: InnateAbilityCandidate[] = []
  const canonical: CanonicalInnateAbilityCandidate[] = []

  const addCandidate = (
    abilityName: string,
    mechanics: readonly InnateAbilityMechanic[] = [],
    tags?: readonly AbilityTag[],
  ) => {
    legacy.push({
      abilityName,
      displayName: abilityName,
      tags: tags ? new Set(tags) : undefined,
      mechanics,
    })
    canonical.push({
      abilityName,
      displayName: abilityName,
      tags: tags ? new Set(tags) : undefined,
      facts: adaptLegacyAbilityMechanics(abilityName, mechanics),
    })
  }

  const exactAbilityName = rule.abilityNames?.find(
    (name) => !rule.excludedAbilityNames?.includes(name),
  )
  if (exactAbilityName) addCandidate(exactAbilityName)

  if ((rule.allTags?.length ?? 0) > 0 || (rule.anyTags?.length ?? 0) > 0) {
    const tags = [
      ...(rule.allTags ?? []),
      ...((rule.anyTags?.length ?? 0) > 0 ? [rule.anyTags![0]] : []),
    ]
    addCandidate(`tag_fixture_${rule.id}`, [], [...new Set(tags)])
  }

  for (const [index, selector] of (rule.mechanicSelectors ?? []).entries()) {
    const abilityName =
      selector.abilityNames?.find(
        (name) => !rule.abilityNames?.includes(name) && !rule.excludedAbilityNames?.includes(name),
      ) ?? `selector_fixture_${rule.id}_${index}`

    // Name/tag selectors take precedence in legacy; don't construct a mechanic
    // candidate that the old matcher would intentionally short-circuit.
    if (
      rule.abilityNames?.includes(abilityName) ||
      rule.excludedAbilityNames?.includes(abilityName)
    ) {
      continue
    }

    const targetTeam = selector.targetTeams?.[0] ?? selector.affectedTeams?.[0]
    const mechanic: InnateAbilityMechanic = {
      kind: selector.kind,
      trigger: selector.triggers?.[0] ?? 'cast',
      availableInAbilityDraft: true,
      verifiedPatch: 'test-fixture',
      evidence: 'Synthetic positive fixture derived from the registered selector.',
      ...(selector.copySources?.[0] ? { copySource: selector.copySources[0] } : {}),
      ...(targetTeam ? { targetTeam } : {}),
      ...(selector.unitTypes?.[0] ? { unitType: selector.unitTypes[0] } : {}),
      ...(selector.resourceNames?.[0] ? { resourceName: selector.resourceNames[0] } : {}),
      ...(selector.requiresOnCastEffect ? { triggersOnCastEffect: true } : {}),
      ...(selector.damageTypes?.[0] ? { damageType: selector.damageTypes[0] } : {}),
      ...(selector.damageMechanisms?.[0] ? { damageMechanism: selector.damageMechanisms[0] } : {}),
    }
    addCandidate(abilityName, [mechanic])
  }

  return {
    legacy,
    canonical,
    heroName: rule.scope === 'ability_granted' ? 'unrelated_draft_model' : rule.heroName,
    drafted: rule.grantedByAbilityNames ?? [],
  }
}

function evaluateBoth(
  rule: InnateRule,
  candidates?: {
    legacy: readonly InnateAbilityCandidate[]
    canonical: readonly CanonicalInnateAbilityCandidate[]
    heroName: string | null
    drafted?: readonly string[]
  },
) {
  const legacyInput = candidates ?? buildPositiveFixtureForRule(rule)
  const legacy = evaluateInnateModifiers({
    heroName: legacyInput.heroName,
    candidates: legacyInput.legacy,
    rules: [rule],
    draftedAbilityNames: legacyInput.drafted,
  })
  const canonical = evaluateCanonicalInnateModifiers({
    heroName: legacyInput.heroName,
    candidates: legacyInput.canonical,
    rules: buildLegacyInnateRuleBridge([rule]).records,
    draftedAbilityNames: legacyInput.drafted,
  })
  return { legacy, canonical }
}

describe('canonical innate rule selector parity', () => {
  it.each(INNATE_RULES)('$id matches the legacy selector result', (rule) => {
    const { legacy, canonical } = evaluateBoth(rule)

    expect(legacy.length, rule.id).toBeGreaterThan(0)
    expect(canonical.map(comparableCanonical), rule.id).toEqual(legacy.map(comparableLegacy))
    expect(canonical.every((match) => match.kind === 'innate_modifier')).toBe(true)
  })

  it('matches the complete legacy registry in the same candidate/rule order', () => {
    const legacy = evaluateInnateModifiers({
      heroName: 'phantomlancer',
      candidates: legacyCandidates,
      rules: INNATE_RULES,
      draftedAbilityNames,
    })
    const canonical = evaluateCanonicalInnateModifiers({
      heroName: 'phantomlancer',
      candidates: canonicalCandidates,
      rules: buildLegacyInnateRuleBridge().records,
      draftedAbilityNames,
    })

    expect(canonical.map(comparableCanonical)).toEqual(legacy.map(comparableLegacy))
  })

  it('matches all 15 rules with real registry candidates against legacy', () => {
    const noRegistryCandidateRuleIds = new Set([
      'lone-druid-summon-spirit-bear-savage-roar',
      'lone-druid-summon-spirit-bear-spirit-link',
      'faceless-void-chronosphere-model-immunity',
    ])
    const rulesWithRegistryCandidates = INNATE_RULES.filter(
      (rule) => !noRegistryCandidateRuleIds.has(rule.id),
    )

    expect(rulesWithRegistryCandidates).toHaveLength(15)
    for (const rule of rulesWithRegistryCandidates) {
      const result = evaluateBoth(rule, {
        legacy: legacyCandidates,
        canonical: canonicalCandidates,
        heroName: rule.scope === 'ability_granted' ? 'unrelated_draft_model' : rule.heroName,
        drafted: [...draftedAbilityNames, ...(rule.grantedByAbilityNames ?? [])],
      })

      expect(result.legacy.length, rule.id).toBeGreaterThan(0)
      expect(result.canonical.map(comparableCanonical), rule.id).toEqual(
        result.legacy.map(comparableLegacy),
      )
    }
  })

  it('preserves both directed Battle Stance transitions and Troll model ownership', () => {
    const rule = INNATE_RULES.find(
      (entry) => entry.id === 'troll-warlord-battle-stance-whirling-axes',
    )
    if (!rule) throw new Error('Missing Troll Battle Stance innate rule.')

    const legacy = evaluateInnateModifiers({
      heroName: 'trollwarlord',
      candidates: legacyCandidates,
      rules: [rule],
      draftedAbilityNames,
    })
    const canonical = evaluateCanonicalInnateModifiers({
      heroName: 'trollwarlord',
      candidates: canonicalCandidates,
      rules: buildLegacyInnateRuleBridge([rule]).records,
      draftedAbilityNames,
    })

    expect(canonical.map(comparableCanonical)).toEqual(legacy.map(comparableLegacy))
    expect(canonical.map((match) => match.abilityName)).toEqual([
      'troll_warlord_whirling_axes_melee',
      'troll_warlord_whirling_axes_ranged',
    ])

    const meleeFact = canonicalCandidates
      .find((candidate) => candidate.abilityName === 'troll_warlord_whirling_axes_melee')
      ?.facts.find((fact) => fact.legacyKind === 'transformation')
    const rangedFact = canonicalCandidates
      .find((candidate) => candidate.abilityName === 'troll_warlord_whirling_axes_ranged')
      ?.facts.find((fact) => fact.legacyKind === 'transformation')
    expect(meleeFact?.effects).toContainEqual({
      kind: 'transformation',
      transformation: { id: 'battle_stance', state: 'enabled' },
    })
    expect(rangedFact?.effects).toContainEqual({
      kind: 'transformation',
      transformation: { id: 'battle_stance', state: 'disabled' },
    })

    const wrongModelLegacy = evaluateInnateModifiers({
      heroName: 'not_trollwarlord',
      candidates: legacyCandidates,
      rules: [rule],
      draftedAbilityNames,
    })
    const wrongModelCanonical = evaluateCanonicalInnateModifiers({
      heroName: 'not_trollwarlord',
      candidates: canonicalCandidates,
      rules: buildLegacyInnateRuleBridge([rule]).records,
      draftedAbilityNames,
    })
    expect(wrongModelLegacy).toEqual([])
    expect(wrongModelCanonical).toEqual([])
  })

  it('keeps the three real-registry candidate gaps explicit', () => {
    const missingCandidateRuleIds = [
      'lone-druid-summon-spirit-bear-savage-roar',
      'lone-druid-summon-spirit-bear-spirit-link',
      'faceless-void-chronosphere-model-immunity',
    ]

    for (const id of missingCandidateRuleIds) {
      const rule = INNATE_RULES.find((entry) => entry.id === id)
      if (!rule) throw new Error(`Missing audited innate rule: ${id}`)

      const drafted = [
        ...draftedAbilityNames,
        ...(rule.grantedByAbilityNames ?? []),
      ]
      const result = evaluateBoth(rule, {
        legacy: legacyCandidates,
        canonical: canonicalCandidates,
        heroName: rule.scope === 'ability_granted' ? 'unrelated_draft_model' : rule.heroName,
        drafted,
      })

      expect(result.legacy, id).toEqual([])
      expect(result.canonical, id).toEqual([])
    }
  })

  it('keeps hero-model ownership and ability-granted activation gates distinct', () => {
    const modelRule = INNATE_RULES.find((rule) => rule.scope !== 'ability_granted')
    const grantedRule = INNATE_RULES.find((rule) => rule.scope === 'ability_granted')
    if (!modelRule || !grantedRule)
      throw new Error('Expected model and ability-granted innate fixtures')

    const modelFixture = buildPositiveFixtureForRule(modelRule)
    const wrongModel = evaluateBoth(modelRule, {
      ...modelFixture,
      heroName: 'not_the_owning_model',
    })
    expect(wrongModel.legacy).toEqual([])
    expect(wrongModel.canonical).toEqual([])

    const grantedFixture = buildPositiveFixtureForRule(grantedRule)
    const missingGrant = evaluateBoth(grantedRule, {
      ...grantedFixture,
      heroName: 'not_the_owning_model',
      drafted: [],
    })
    expect(missingGrant.legacy).toEqual([])
    expect(missingGrant.canonical).toEqual([])

    const grantedOnForeignModel = evaluateBoth(grantedRule, {
      ...grantedFixture,
      heroName: 'unrelated_draft_model',
    })
    expect(grantedOnForeignModel.canonical.map(comparableCanonical)).toEqual(
      grantedOnForeignModel.legacy.map(comparableLegacy),
    )
    expect(grantedOnForeignModel.canonical.length).toBeGreaterThan(0)
  })

  it('preserves tag conjunction/disjunction, exact-name alternatives and exclusions', () => {
    const rule: InnateRule = {
      heroName: 'tag_model',
      id: 'tag-selector-parity',
      innateName: 'Tag Selector',
      effect: 'custom',
      abilityNames: ['exact_pick'],
      allTags: ['nuke', 'waveclear'],
      anyTags: ['mobility', 'hard_cc'],
      excludedAbilityNames: ['excluded_pick'],
      reason: 'Tag selector parity fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const candidateSpecs: Array<{ name: string; tags: AbilityTag[] }> = [
      { name: 'exact_pick', tags: [] },
      { name: 'tag_match', tags: ['nuke', 'waveclear', 'mobility'] },
      { name: 'missing_any_tag', tags: ['nuke', 'waveclear'] },
      { name: 'missing_all_tag', tags: ['nuke', 'mobility'] },
      { name: 'excluded_pick', tags: ['nuke', 'waveclear', 'mobility'] },
    ]
    const legacy = candidateSpecs.map(({ name, tags }) => ({
      abilityName: name,
      displayName: name,
      tags: new Set(tags),
      mechanics: [],
    }))
    const canonical = candidateSpecs.map(({ name, tags }) => ({
      abilityName: name,
      displayName: name,
      tags: new Set(tags),
      facts: [],
    }))
    const results = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'tag_model',
      drafted: [],
    })

    expect(results.canonical.map(comparableCanonical)).toEqual(results.legacy.map(comparableLegacy))
    expect(results.canonical.map((match) => match.abilityName)).toEqual(['exact_pick', 'tag_match'])
  })

  it('preserves the original unit class for selectors that do not create a unit', () => {
    const rule: InnateRule = {
      heroName: 'ward_model',
      id: 'ward-attack-selector-parity',
      innateName: 'Ward Attack Innate',
      effect: 'custom',
      mechanicSelectors: [{ kind: 'attack_modifier', unitTypes: ['ward'], triggers: ['attack'] }],
      reason: 'Ward unit selector fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const mechanics = [
      {
        kind: 'attack_modifier' as const,
        trigger: 'attack' as const,
        unitType: 'ward' as const,
        availableInAbilityDraft: true,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
    ]
    const otherMechanics = [
      {
        kind: 'attack_modifier' as const,
        trigger: 'attack' as const,
        unitType: 'hero' as const,
        availableInAbilityDraft: true,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
    ]
    const legacy: InnateAbilityCandidate[] = [
      { abilityName: 'ward_spell', displayName: 'Ward Spell', mechanics },
      { abilityName: 'hero_spell', displayName: 'Hero Spell', mechanics: otherMechanics },
    ]
    const canonical: CanonicalInnateAbilityCandidate[] = [
      {
        abilityName: 'ward_spell',
        displayName: 'Ward Spell',
        facts: adaptLegacyAbilityMechanics('ward_spell', mechanics),
      },
      {
        abilityName: 'hero_spell',
        displayName: 'Hero Spell',
        facts: adaptLegacyAbilityMechanics('hero_spell', otherMechanics),
      },
    ]
    const results = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'ward_model',
      drafted: [],
    })

    expect(results.canonical.map(comparableCanonical)).toEqual(results.legacy.map(comparableLegacy))
    expect(results.canonical).toHaveLength(1)
    expect(results.canonical.map((match) => match.abilityName)).toEqual(['ward_spell'])
    expect(results.canonical[0].matchedFactIds).toHaveLength(1)
  })

  it('keeps legacy trigger labels distinct when canonical events collapse them', () => {
    const rule: InnateRule = {
      heroName: 'attack_model',
      id: 'exact-trigger-selector-parity',
      innateName: 'Attack Trigger Selector',
      effect: 'custom',
      mechanicSelectors: [{ kind: 'attack_modifier', triggers: ['attack'] }],
      reason: 'Exact legacy trigger fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const candidateSpecs = [
      { abilityName: 'attack_exact', trigger: 'attack' as const },
      { abilityName: 'attack_landed_alias', trigger: 'attack_landed' as const },
    ]
    const legacy: InnateAbilityCandidate[] = candidateSpecs.map((entry) => ({
      abilityName: entry.abilityName,
      displayName: entry.abilityName,
      mechanics: [
        {
          kind: 'attack_modifier',
          trigger: entry.trigger,
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only.',
        },
      ],
    }))
    const canonical: CanonicalInnateAbilityCandidate[] = candidateSpecs.map((entry) => ({
      abilityName: entry.abilityName,
      displayName: entry.abilityName,
      facts: adaptLegacyAbilityMechanics(entry.abilityName, [
        {
          kind: 'attack_modifier',
          trigger: entry.trigger,
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only.',
        },
      ]),
    }))
    const results = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'attack_model',
      drafted: [],
    })

    expect(results.canonical.map(comparableCanonical)).toEqual(results.legacy.map(comparableLegacy))
    expect(results.canonical.map((match) => match.abilityName)).toEqual(['attack_exact'])
  })

  it('rejects wrong illusion copy sources and target teams', () => {
    const rule: InnateRule = {
      heroName: 'illusion_model',
      id: 'illusion-copy-source-target-team-parity',
      innateName: 'Illusion Selector',
      effect: 'custom',
      mechanicSelectors: [
        {
          kind: 'illusion',
          copySources: ['caster'],
          targetTeams: ['enemy'],
        },
      ],
      reason: 'Illusion source and target-team fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const candidateSpecs = [
      {
        abilityName: 'enemy_caster_copy',
        copySource: 'caster' as const,
        targetTeam: 'enemy' as const,
      },
      {
        abilityName: 'target_copy',
        copySource: 'target' as const,
        targetTeam: 'enemy' as const,
      },
      {
        abilityName: 'ally_caster_copy',
        copySource: 'caster' as const,
        targetTeam: 'ally' as const,
      },
    ]
    const legacy: InnateAbilityCandidate[] = candidateSpecs.map((entry) => ({
      abilityName: entry.abilityName,
      displayName: entry.abilityName,
      mechanics: [
        {
          kind: 'illusion',
          copySource: entry.copySource,
          targetTeam: entry.targetTeam,
          trigger: 'cast',
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only.',
        },
      ],
    }))
    const canonical: CanonicalInnateAbilityCandidate[] = candidateSpecs.map((entry) => ({
      abilityName: entry.abilityName,
      displayName: entry.abilityName,
      facts: adaptLegacyAbilityMechanics(entry.abilityName, [
        {
          kind: 'illusion',
          copySource: entry.copySource,
          targetTeam: entry.targetTeam,
          trigger: 'cast',
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only.',
        },
      ]),
    }))
    const results = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'illusion_model',
      drafted: [],
    })

    expect(results.canonical.map(comparableCanonical)).toEqual(results.legacy.map(comparableLegacy))
    expect(results.canonical.map((match) => match.abilityName)).toEqual(['enemy_caster_copy'])
  })

  it('uses the exact legacy mechanic deduplication key', () => {
    const rule: InnateRule = {
      heroName: 'illusion_model',
      id: 'illusion-selector-dedup-parity',
      innateName: 'Illusion Selector',
      effect: 'custom',
      mechanicSelectors: [{ kind: 'illusion', copySources: ['caster'] }],
      reason: 'Illusion selector deduplication fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const mechanics = [
      {
        kind: 'illusion' as const,
        copySource: 'caster' as const,
        trigger: 'cast' as const,
        strong: false,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
      {
        kind: 'illusion' as const,
        copySource: 'caster' as const,
        trigger: 'cast' as const,
        strong: true,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
    ]
    const legacy: InnateAbilityCandidate[] = [
      { abilityName: 'illusion_spell', displayName: 'Illusion Spell', mechanics },
    ]
    const canonical: CanonicalInnateAbilityCandidate[] = [
      {
        abilityName: 'illusion_spell',
        displayName: 'Illusion Spell',
        facts: adaptLegacyAbilityMechanics('illusion_spell', mechanics),
      },
    ]
    const results = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'illusion_model',
      drafted: [],
    })

    expect(results.legacy).toHaveLength(1)
    expect(results.legacy[0].strong).toBe(false)
    expect(results.canonical.map(comparableCanonical)).toEqual(results.legacy.map(comparableLegacy))
    expect(results.canonical[0].strong).toBe(false)
  })

  it('preserves required model and ability conditions as legacy selector gates', () => {
    const rule: InnateRule = {
      heroName: 'conditional_model',
      id: 'conditional-mechanic-selector-parity',
      innateName: 'Conditional Selector',
      effect: 'custom',
      mechanicSelectors: [{ kind: 'damage', triggers: ['damage_dealt'] }],
      reason: 'Conditional selector fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const makeCandidate = (
      requiredHeroModel: string,
    ): {
      legacy: InnateAbilityCandidate[]
      canonical: CanonicalInnateAbilityCandidate[]
    } => {
      const mechanics: InnateAbilityMechanic[] = [
        {
          kind: 'damage',
          trigger: 'damage_dealt',
          damageType: 'magical',
          damageMechanism: 'direct',
          requiredHeroModel,
          requiredAbilities: ['required_spell'],
          availableInAbilityDraft: true,
          verifiedPatch: 'test-fixture',
          evidence: 'Test fixture only.',
        },
      ]
      return {
        legacy: [{ abilityName: 'conditional_spell', displayName: 'Conditional Spell', mechanics }],
        canonical: [
          {
            abilityName: 'conditional_spell',
            displayName: 'Conditional Spell',
            facts: adaptLegacyAbilityMechanics('conditional_spell', mechanics),
          },
        ],
      }
    }

    const wrongModelCandidate = makeCandidate('other_model')
    const wrongModel = evaluateBoth(rule, {
      ...wrongModelCandidate,
      heroName: 'conditional_model',
      drafted: ['required_spell'],
    })
    expect(wrongModel.legacy).toEqual([])
    expect(wrongModel.canonical).toEqual([])

    const missingRequirementCandidate = makeCandidate('conditional_model')
    const missingRequirements = evaluateBoth(rule, {
      ...missingRequirementCandidate,
      heroName: 'conditional_model',
      drafted: [],
    })
    expect(missingRequirements.legacy).toEqual([])
    expect(missingRequirements.canonical).toEqual([])

    const satisfiedCandidate = makeCandidate('conditional_model')
    const satisfied = evaluateBoth(rule, {
      ...satisfiedCandidate,
      heroName: 'conditional_model',
      drafted: ['required_spell'],
    })
    expect(satisfied.canonical.map(comparableCanonical)).toEqual(
      satisfied.legacy.map(comparableLegacy),
    )
    expect(satisfied.canonical).toHaveLength(1)
  })

  it('rejects mechanics explicitly unavailable in Ability Draft', () => {
    const rule: InnateRule = {
      heroName: 'conditional_model',
      id: 'unavailable-mechanic-selector-parity',
      innateName: 'Unavailable Selector',
      effect: 'custom',
      mechanicSelectors: [{ kind: 'damage', triggers: ['damage_dealt'] }],
      reason: 'Unavailable selector fixture.',
      verifiedPatch: 'test-fixture',
      evidence: 'Test fixture only.',
    }
    const mechanics = [
      {
        kind: 'damage' as const,
        trigger: 'damage_dealt' as const,
        availableInAbilityDraft: false,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
    ]
    const legacy: InnateAbilityCandidate[] = [
      { abilityName: 'locked_spell', displayName: 'Locked Spell', mechanics },
    ]
    const canonical: CanonicalInnateAbilityCandidate[] = [
      {
        abilityName: 'locked_spell',
        displayName: 'Locked Spell',
        facts: adaptLegacyAbilityMechanics('locked_spell', mechanics),
      },
    ]
    const result = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'conditional_model',
      drafted: [],
    })
    expect(result.legacy).toEqual([])
    expect(result.canonical).toEqual([])
  })
})
