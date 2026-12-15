import { describe, expect, it } from 'vitest'
import type { InnateAbilityMechanic } from '@core/domain/innate-ability-mechanics'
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

describe('legacy-to-canonical draft-plan parity', () => {
  it('preserves exact status follow-up suggestions', () => {
    const sourceMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        availableInAbilityDraft: true,
        statusEffects: [
          {
            id: 'parity_root',
            type: 'root',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        ],
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const followupMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'damage',
        trigger: 'damage_dealt',
        targetTeam: 'enemy',
        availableInAbilityDraft: true,
        targetStatusInteractions: [
          {
            statusId: 'parity_root',
            relationship: 'requires',
            targetTeam: 'enemy',
          },
        ],
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const candidates = [
      { abilityName: 'parity_root_source', displayName: 'Root Source', mechanics: sourceMechanics },
      { abilityName: 'parity_followup', displayName: 'Follow-up', mechanics: followupMechanics },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['parity_root_source'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('parity_root_source', sourceMechanics),
      candidateFacts: bindings('parity_followup', followupMechanics),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) => match.plan === 'statusFollowup' && match.abilityName === 'parity_followup',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'parity_followup') &&
          plan.matches.some((match) => match.kind === 'status_follow_up'),
      ),
    ).toBe(true)
  })

  it('preserves enemy-debuff cleanse counter suggestions', () => {
    const enemyMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        availableInAbilityDraft: true,
        statusEffects: [
          {
            id: 'parity_enemy_silence',
            type: 'silence',
            disposition: 'debuff',
            targetTeam: 'enemy',
            dispel: 'basic',
          },
        ],
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const cleanseMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        dispelStrength: 'basic',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const candidates = [
      {
        abilityName: 'parity_enemy_silence',
        displayName: 'Enemy Silence',
        mechanics: enemyMechanics,
      },
      { abilityName: 'parity_cleanse', displayName: 'Cleanse', mechanics: cleanseMechanics },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['parity_enemy_silence'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('parity_enemy_silence', enemyMechanics, 'enemy'),
      candidateFacts: bindings('parity_cleanse', cleanseMechanics),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) => match.plan === 'statusCounter' && match.abilityName === 'parity_cleanse',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'parity_cleanse') &&
          plan.matches.some((match) => match.kind === 'dispel_counter'),
      ),
    ).toBe(true)
  })

  it('preserves controlled-summon recipient plans when ownership is explicit', () => {
    const buffMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'buff',
        trigger: 'cast',
        targetTeam: 'ally',
        affectedUnitTypes: ['controlled_summon'],
        effects: ['attack_speed'],
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const summonMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'summon',
        trigger: 'cast',
        unitType: 'controlled_summon',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const candidates = [
      { abilityName: 'parity_summon_buff', displayName: 'Summon Buff', mechanics: buffMechanics },
      { abilityName: 'parity_summon', displayName: 'Summon', mechanics: summonMechanics },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['parity_summon_buff'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('parity_summon_buff', buffMechanics),
      candidateFacts: bindings('parity_summon', summonMechanics),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) => match.plan === 'controlledUnits' && match.abilityName === 'parity_summon',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.direction === 'pool_to_draft' &&
          plan.steps.some((step) => step.abilityName === 'parity_summon') &&
          plan.matches.some((match) => match.kind === 'unit_recipient'),
      ),
    ).toBe(true)
  })
})
