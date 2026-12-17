import { describe, expect, it } from 'vitest'
import type { AbilityStatusFact } from '@core/domain/ability-effect-model'
import type { InnateAbilityMechanic } from '@core/domain/innate-ability-mechanics'
import { INNATE_ABILITY_MECHANICS } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { composeMechanicPlans } from '@core/domain/mechanic-plan-composer'
import { discoverDraftPlanMatches } from '@core/domain/draft-plan-engine'
import type { MechanicFactBinding } from '@core/domain/mechanic-fact-matcher'

const evidenceMechanic = 'https://liquipedia.net/dota2/Test — reviewed Ability Draft fixture.'

function bindings(
  abilityName: string,
  mechanics: readonly InnateAbilityMechanic[],
  ownerSide: MechanicFactBinding['ownerSide'] = 'friendly',
): MechanicFactBinding[] {
  return adaptLegacyAbilityMechanics(abilityName, mechanics).map((fact) => ({
    fact,
    ownerSide,
  }))
}

function makeStatus(
  disposition: 'buff' | 'debuff' = 'debuff',
  dispel?: AbilityStatusFact['dispel'],
): AbilityStatusFact {
  return {
    id: 'parity_status',
    type: 'hex',
    disposition,
    targetTeam: disposition === 'buff' ? 'ally' : 'enemy',
    ...(dispel !== undefined ? { dispel } : {}),
  }
}

function statusSourceMechanics(status: AbilityStatusFact): InnateAbilityMechanic[] {
  return [
    {
      kind: status.disposition === 'buff' ? 'buff' : 'debuff',
      trigger: 'cast',
      ...(status.targetTeam ? { targetTeam: status.targetTeam } : {}),
      statusEffects: [status],
      availableInAbilityDraft: true,
      verifiedPatch: '7.42a',
      evidence: evidenceMechanic,
    },
  ]
}

function dispelMechanics(
  strength: 'basic' | 'strong' | undefined,
  targetTeam: NonNullable<InnateAbilityMechanic['targetTeam']>,
): InnateAbilityMechanic[] {
  return [
    {
      kind: 'dispel',
      trigger: 'cast',
      targetTeam,
      ...(strength ? { dispelStrength: strength } : {}),
      availableInAbilityDraft: true,
      verifiedPatch: '7.42a',
      evidence: evidenceMechanic,
    },
  ]
}

function runDispelParity(
  sourceAbilityName: string,
  sourceMechanics: readonly InnateAbilityMechanic[],
  dispelAbilityName: string,
  dispelAbilityMechanics: readonly InnateAbilityMechanic[],
): { legacy: boolean; canonical: boolean } {
  const candidates = [
    {
      abilityName: sourceAbilityName,
      displayName: sourceAbilityName,
      mechanics: sourceMechanics,
    },
    {
      abilityName: dispelAbilityName,
      displayName: dispelAbilityName,
      mechanics: dispelAbilityMechanics,
    },
  ]
  const legacy = discoverDraftPlanMatches({
    candidates,
    draftedAbilityNames: [],
    enemyAbilityNames: [sourceAbilityName],
    modelRules: [],
  })
  const canonical = composeMechanicPlans({
    draftedFacts: bindings(sourceAbilityName, sourceMechanics, 'enemy'),
    candidateFacts: bindings(dispelAbilityName, dispelAbilityMechanics),
    patch: '7.42a',
  })

  return {
    legacy: legacy.some(
      (match) => match.plan === 'statusCounter' && match.abilityName === dispelAbilityName,
    ),
    canonical: canonical.plans.some(
      (plan) =>
        plan.steps.some((step) => step.abilityName === dispelAbilityName) &&
        plan.matches.some((match) => match.kind === 'dispel_counter'),
    ),
  }
}

function runSyntheticDispelParity(
  status: AbilityStatusFact,
  strength: 'basic' | 'strong' | undefined,
  targetTeam: NonNullable<InnateAbilityMechanic['targetTeam']>,
): { legacy: boolean; canonical: boolean } {
  return runDispelParity(
    'parity_status_source',
    statusSourceMechanics(status),
    'parity_status_cleanser',
    dispelMechanics(strength, targetTeam),
  )
}

type StatusSelector = NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number]

function runStatusFollowupParity(
  selector: StatusSelector,
): { legacy: boolean; canonical: boolean } {
  const sourceAbilityName = 'parity_status_source'
  const followupAbilityName = 'parity_status_followup'
  const sourceMechanics = statusSourceMechanics(makeStatus('debuff', 'strong'))
  const followupMechanics: InnateAbilityMechanic[] = [
    {
      kind: 'damage',
      trigger: 'damage_dealt',
      targetTeam: 'enemy',
      targetStatusInteractions: [selector],
      availableInAbilityDraft: true,
      verifiedPatch: '7.42a',
      evidence: evidenceMechanic,
    },
  ]
  const candidates = [
    {
      abilityName: sourceAbilityName,
      displayName: sourceAbilityName,
      mechanics: sourceMechanics,
    },
    {
      abilityName: followupAbilityName,
      displayName: followupAbilityName,
      mechanics: followupMechanics,
    },
  ]
  const legacy = discoverDraftPlanMatches({
    candidates,
    draftedAbilityNames: [sourceAbilityName],
    modelRules: [],
  })
  const canonical = composeMechanicPlans({
    draftedFacts: bindings(sourceAbilityName, sourceMechanics),
    candidateFacts: bindings(followupAbilityName, followupMechanics),
    patch: '7.42a',
  })

  return {
    legacy: legacy.some(
      (match) =>
        match.plan === 'statusFollowup' && match.abilityName === followupAbilityName,
    ),
    canonical: canonical.plans.some(
      (plan) =>
        plan.steps.some((step) => step.abilityName === followupAbilityName) &&
        plan.matches.some((match) => match.kind === 'status_follow_up'),
    ),
  }
}


function runRegisteredStatusFollowupParity(
  sourceAbilityName: string,
  sourceMechanics: readonly InnateAbilityMechanic[],
  candidateMechanics: readonly InnateAbilityMechanic[],
  sourceOwnerSide: MechanicFactBinding['ownerSide'] = 'friendly',
  candidateOwnerSide: MechanicFactBinding['ownerSide'] = 'friendly',
): { legacy: boolean; canonical: boolean; statusType?: string; reason?: string } {
  const followupAbilityName = 'bristleback_quill_spray'
  const candidates = [
    { abilityName: sourceAbilityName, displayName: sourceAbilityName, mechanics: sourceMechanics },
    { abilityName: followupAbilityName, displayName: followupAbilityName, mechanics: candidateMechanics },
  ]
  const legacy = discoverDraftPlanMatches({
    candidates,
    draftedAbilityNames: sourceOwnerSide === 'friendly' ? [sourceAbilityName] : [],
    enemyAbilityNames: candidateOwnerSide === 'enemy' ? [followupAbilityName] : [],
    modelRules: [],
  })
  const canonical = composeMechanicPlans({
    draftedFacts: bindings(sourceAbilityName, sourceMechanics, sourceOwnerSide),
    candidateFacts: bindings(followupAbilityName, candidateMechanics, candidateOwnerSide),
    patch: '7.42a',
  })
  const statusMatch = canonical.plans.flatMap((plan) => plan.matches).find((match) => match.kind === 'status_follow_up')
  return {
    legacy: legacy.some((match) => match.plan === 'statusFollowup' && match.abilityName === followupAbilityName),
    canonical: statusMatch !== undefined,
    ...(statusMatch?.statusType ? { statusType: statusMatch.statusType } : {}),
    ...(statusMatch?.reason ? { reason: statusMatch.reason } : {}),
  }
}

describe('status producer/consumer and dispel parity', () => {
  it.each([
    { name: 'Bristleback Viscous Nasal Goo', source: 'bristleback_viscous_nasal_goo' },
    { name: 'Tidehunter Gush', source: 'tidehunter_gush' },
    { name: 'Templar Assassin Meld', source: 'templar_assassin_meld' },
    { name: 'Vengeful Spirit Wave of Terror', source: 'vengefulspirit_wave_of_terror' },
  ])('$name -> active Quill Spray armor-reduction follow-up', ({ source }) => {
    const producer = INNATE_ABILITY_MECHANICS[source]
    const consumer = INNATE_ABILITY_MECHANICS.bristleback_quill_spray.filter((mechanic) => mechanic.kind === 'damage')
    const result = runRegisteredStatusFollowupParity(source, producer, consumer)
    expect(result.legacy).toBe(true)
    expect(result.canonical).toBe(true)
    expect(result.statusType).toBe('armor_reduction')
    expect(result.reason).toContain('status type "armor_reduction"')
  })

  it('does not use catalog-only Slardar Corrosive Haze as an Ability Draft producer', () => {
    const source = 'slardar_corrosive_haze'
    const producer = INNATE_ABILITY_MECHANICS[source]
    const consumer = INNATE_ABILITY_MECHANICS.bristleback_quill_spray.filter(
      (mechanic) => mechanic.kind === 'damage',
    )
    expect(producer.every((mechanic) => mechanic.availableInAbilityDraft === false)).toBe(true)
    const result = runRegisteredStatusFollowupParity(source, producer, consumer)
    expect(result.legacy).toBe(false)
    expect(result.canonical).toBe(false)
  })

  it('rejects invalid armor-reduction follow-up sides, polarity, type, status, relation, ownership and gates', () => {
    const source = 'tidehunter_gush'
    const producer = INNATE_ABILITY_MECHANICS[source]
    const consumer = INNATE_ABILITY_MECHANICS.bristleback_quill_spray.filter((mechanic) => mechanic.kind === 'damage')
    const damage = consumer[0]
    if (!damage) throw new Error('Quill Spray damage fact is missing.')
    const selector = damage.targetStatusInteractions?.[0]
    if (!selector) throw new Error('Quill Spray armor-reduction selector is missing.')
    const cases: Array<{
      name: string
      sourceMechanics: readonly InnateAbilityMechanic[]
      candidateMechanics: readonly InnateAbilityMechanic[]
      candidateOwnerSide?: MechanicFactBinding['ownerSide']
    }> = [
      { name: 'wrong target side', sourceMechanics: producer, candidateMechanics: [{ ...damage, targetStatusInteractions: [{ ...selector, targetTeam: 'ally' }] }] },
      { name: 'wrong polarity', sourceMechanics: producer, candidateMechanics: [{ ...damage, targetStatusInteractions: [{ ...selector, disposition: 'buff' }] }] },
      { name: 'wrong status type', sourceMechanics: producer, candidateMechanics: [{ ...damage, targetStatusInteractions: [{ statusType: 'hex', relationship: 'benefits', targetTeam: 'enemy', disposition: 'debuff' }] }] },
      { name: 'missing status record', sourceMechanics: producer.map((m) => ({ ...m, statusEffects: [] })), candidateMechanics: consumer },
      { name: 'unknown status recipient side', sourceMechanics: producer.map((m) => ({ ...m, targetTeam: undefined, statusEffects: (m.statusEffects ?? []).map((s) => ({ ...s, targetTeam: undefined })) })), candidateMechanics: consumer },
      { name: 'unregistered consumer relationship', sourceMechanics: producer, candidateMechanics: [{ ...damage, targetStatusInteractions: undefined }] },
      { name: 'candidate owned by the opposing side', sourceMechanics: producer, candidateMechanics: consumer, candidateOwnerSide: 'enemy' },
      { name: 'producer unavailable in Ability Draft', sourceMechanics: producer.map((m) => ({ ...m, availableInAbilityDraft: false })), candidateMechanics: consumer },
      { name: 'consumer unavailable in Ability Draft', sourceMechanics: producer, candidateMechanics: consumer.map((m) => ({ ...m, availableInAbilityDraft: false })) },
    ]
    for (const testCase of cases) {
      const result = runRegisteredStatusFollowupParity(source, testCase.sourceMechanics, testCase.candidateMechanics, 'friendly', testCase.candidateOwnerSide ?? 'friendly')
      expect(result.legacy, testCase.name).toBe(false)
      expect(result.canonical, testCase.name).toBe(false)
    }
  })

  it.each([
    {
      name: 'real Lion Hex -> Abaddon strong cleanse',
      source: 'lion_voodoo',
      dispel: 'abaddon_aphotic_shield',
      expected: true,
    },
    {
      name: 'real Shadow Shaman Hex -> Legion Commander strong cleanse',
      source: 'shadow_shaman_voodoo',
      dispel: 'legion_commander_press_the_attack',
      expected: true,
    },
    {
      name: 'basic Fortune End does not cover strong Lion Hex',
      source: 'lion_voodoo',
      dispel: 'oracle_fortunes_end',
      expected: false,
    },
  ])('$name', ({ source, dispel, expected }) => {
    const result = runDispelParity(
      source,
      INNATE_ABILITY_MECHANICS[source],
      dispel,
      INNATE_ABILITY_MECHANICS[dispel],
    )

    expect(result.legacy).toBe(expected)
    expect(result.canonical).toBe(expected)
  })

  it('compares exact, type and family follow-ups plus their negative selector dimensions', () => {
    const cases: Array<{ name: string; selector: StatusSelector; expected: boolean }> = [
      {
        name: 'exact ID',
        selector: {
          statusId: 'parity_status',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: true,
      },
      {
        name: 'wrong ID',
        selector: {
          statusId: 'different_status',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: false,
      },
      {
        name: 'matching status type',
        selector: {
          statusType: 'hex',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: true,
      },
      {
        name: 'wrong status type',
        selector: {
          statusType: 'stun',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: false,
      },
      {
        name: 'matching reviewed family',
        selector: {
          statusFamily: 'hard_disable',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: true,
      },
      {
        name: 'wrong family',
        selector: {
          statusFamily: 'movement_control',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: false,
      },
      {
        name: 'wrong polarity',
        selector: {
          statusId: 'parity_status',
          relationship: 'benefits',
          targetTeam: 'enemy',
          disposition: 'buff',
        },
        expected: false,
      },
      {
        name: 'wrong target side',
        selector: {
          statusId: 'parity_status',
          relationship: 'benefits',
          targetTeam: 'ally',
          disposition: 'debuff',
        },
        expected: false,
      },
    ]

    for (const testCase of cases) {
      const result = runStatusFollowupParity(testCase.selector)
      expect(result.legacy, testCase.name).toBe(testCase.expected)
      expect(result.canonical, testCase.name).toBe(testCase.expected)
    }
  })

  it('compares cleanse strength and rejects unknown, omitted and non-dispellable statuses', () => {
    const cases: Array<{
      name: string
      status: AbilityStatusFact
      strength: 'basic' | 'strong' | undefined
      targetTeam: NonNullable<InnateAbilityMechanic['targetTeam']>
      expected: boolean
    }> = [
      {
        name: 'basic dispel covers basic status',
        status: makeStatus('debuff', 'basic'),
        strength: 'basic',
        targetTeam: 'ally',
        expected: true,
      },
      {
        name: 'strong dispel covers basic status',
        status: makeStatus('debuff', 'basic'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: true,
      },
      {
        name: 'strong status rejects basic dispel',
        status: makeStatus('debuff', 'strong'),
        strength: 'basic',
        targetTeam: 'ally',
        expected: false,
      },
      {
        name: 'strong dispel covers strong status',
        status: makeStatus('debuff', 'strong'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: true,
      },
      {
        name: 'explicit unknown dispel stays unknown',
        status: makeStatus('debuff', 'unknown'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: false,
      },
      {
        name: 'omitted dispel is not inferred',
        status: makeStatus('debuff'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: false,
      },
      {
        name: 'death-only status is not cleansed',
        status: makeStatus('debuff', 'death_only'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: false,
      },
      {
        name: 'undispellable status is not cleansed',
        status: makeStatus('debuff', 'undispellable'),
        strength: 'strong',
        targetTeam: 'ally',
        expected: false,
      },
      {
        name: 'wrong cleanse recipient side',
        status: makeStatus('debuff', 'basic'),
        strength: 'strong',
        targetTeam: 'enemy',
        expected: false,
      },
      {
        name: 'dispel fact without strength is not automatic',
        status: makeStatus('debuff', 'basic'),
        strength: undefined,
        targetTeam: 'ally',
        expected: false,
      },
    ]

    for (const testCase of cases) {
      const result = runSyntheticDispelParity(
        testCase.status,
        testCase.strength,
        testCase.targetTeam,
      )
      expect(result.legacy, testCase.name).toBe(testCase.expected)
      expect(result.canonical, testCase.name).toBe(testCase.expected)
    }
  })

  it('compares purge direction for enemy-team buffs and rejects a wrong recipient side', () => {
    const status = makeStatus('buff', 'basic')
    const correctSide = runSyntheticDispelParity(status, 'basic', 'enemy')
    const wrongSide = runSyntheticDispelParity(status, 'basic', 'ally')

    expect(correctSide.legacy).toBe(true)
    expect(correctSide.canonical).toBe(true)
    expect(wrongSide.legacy).toBe(false)
    expect(wrongSide.canonical).toBe(false)
  })
})
