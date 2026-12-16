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

function evaluateBoth(
  rule: InnateRule,
  candidates?: {
    legacy: readonly InnateAbilityCandidate[]
    canonical: readonly CanonicalInnateAbilityCandidate[]
    heroName: string | null
    drafted?: readonly string[]
  },
) {
  const legacyInput = candidates ?? {
    legacy: legacyCandidates,
    canonical: canonicalCandidates,
    heroName: rule.scope === 'ability_granted' ? 'unrelated_draft_model' : rule.heroName,
    drafted: draftedAbilityNames,
  }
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

  it('keeps hero-model ownership and ability-granted activation gates distinct', () => {
    const modelRule = INNATE_RULES.find((rule) => rule.scope !== 'ability_granted')
    const grantedRule = INNATE_RULES.find((rule) => rule.scope === 'ability_granted')
    if (!modelRule || !grantedRule)
      throw new Error('Expected model and ability-granted innate fixtures')

    const wrongModel = evaluateBoth(modelRule, {
      legacy: legacyCandidates,
      canonical: canonicalCandidates,
      heroName: 'not_the_owning_model',
      drafted: draftedAbilityNames,
    })
    expect(wrongModel.legacy).toEqual([])
    expect(wrongModel.canonical).toEqual([])

    const missingGrant = evaluateBoth(grantedRule, {
      legacy: legacyCandidates,
      canonical: canonicalCandidates,
      heroName: 'not_the_owning_model',
      drafted: [],
    })
    expect(missingGrant.legacy).toEqual([])
    expect(missingGrant.canonical).toEqual([])

    const grantedOnForeignModel = evaluateBoth(grantedRule, {
      legacy: legacyCandidates,
      canonical: canonicalCandidates,
      heroName: 'unrelated_draft_model',
      drafted: draftedAbilityNames,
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
    const mechanics = [
      {
        kind: 'damage' as const,
        trigger: 'damage_dealt' as const,
        damageType: 'magical' as const,
        damageMechanism: 'direct' as const,
        requiredHeroModel: 'required_model',
        requiredAbilities: ['required_spell'],
        availableInAbilityDraft: true,
        verifiedPatch: 'test-fixture',
        evidence: 'Test fixture only.',
      },
    ]
    const legacy: InnateAbilityCandidate[] = [
      { abilityName: 'conditional_spell', displayName: 'Conditional Spell', mechanics },
    ]
    const canonical: CanonicalInnateAbilityCandidate[] = [
      {
        abilityName: 'conditional_spell',
        displayName: 'Conditional Spell',
        facts: adaptLegacyAbilityMechanics('conditional_spell', mechanics),
      },
    ]
    const missingRequirements = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'required_model',
      drafted: [],
    })
    expect(missingRequirements.legacy).toEqual([])
    expect(missingRequirements.canonical).toEqual([])

    const wrongModel = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'other_model',
      drafted: ['required_spell'],
    })
    expect(wrongModel.legacy).toEqual([])
    expect(wrongModel.canonical).toEqual([])

    const satisfied = evaluateBoth(rule, {
      legacy,
      canonical,
      heroName: 'required_model',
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
