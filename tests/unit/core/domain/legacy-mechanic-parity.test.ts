import { describe, expect, it } from 'vitest'
import type { InnateAbilityMechanic } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { composeMechanicPlans } from '@core/domain/mechanic-plan-composer'
import { discoverDraftPlanMatches } from '@core/domain/draft-plan-engine'
import type { MechanicFactBinding } from '@core/domain/mechanic-fact-matcher'
import { INNATE_ABILITY_MECHANICS } from '@core/domain/innate-ability-mechanics'

const evidenceMechanic = 'https://liquipedia.net/dota2/Test — reviewed Ability Draft fixture.'

function bindings(
  abilityName: string,
  mechanics: readonly InnateAbilityMechanic[],
  ownerSide: MechanicFactBinding['ownerSide'] = 'friendly',
  ownerId = ownerSide === 'enemy' ? 'enemy-player' : 'drafting-player',
): MechanicFactBinding[] {
  return adaptLegacyAbilityMechanics(abilityName, mechanics).map((fact) => ({
    fact,
    ownerSide,
    ownerId,
    ownerRole: ownerSide === 'enemy' ? 'opponent' : 'self',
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

  it("preserves Axe's Berserker's Call taunt -> Counter Helix interaction", () => {
    const callMechanics = INNATE_ABILITY_MECHANICS.axe_berserkers_call
    const helixMechanics = INNATE_ABILITY_MECHANICS.axe_counter_helix
    const candidates = [
      {
        abilityName: 'axe_berserkers_call',
        displayName: "Berserker's Call",
        mechanics: callMechanics,
      },
      {
        abilityName: 'axe_counter_helix',
        displayName: 'Counter Helix',
        mechanics: helixMechanics,
      },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['axe_berserkers_call'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('axe_berserkers_call', callMechanics),
      candidateFacts: bindings('axe_counter_helix', helixMechanics),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) => match.plan === 'statusFollowup' && match.abilityName === 'axe_counter_helix',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'axe_counter_helix') &&
          plan.matches.some(
            (match) =>
              match.kind === 'status_follow_up' && match.statusId === 'berserkers_call_taunt',
          ),
      ),
    ).toBe(true)

    const unrelatedStatusMechanics: InnateAbilityMechanic[] = [
      {
        ...helixMechanics[0],
        targetStatusInteractions: [
          {
            statusId: 'unrelated_status',
            relationship: 'benefits',
            targetTeam: 'enemy',
            disposition: 'debuff',
          },
        ],
      },
    ]
    const legacyNegative = discoverDraftPlanMatches({
      candidates: [candidates[0], { ...candidates[1], mechanics: unrelatedStatusMechanics }],
      draftedAbilityNames: ['axe_berserkers_call'],
      modelRules: [],
    })
    const canonicalNegative = composeMechanicPlans({
      draftedFacts: bindings('axe_berserkers_call', callMechanics),
      candidateFacts: bindings('axe_counter_helix', unrelatedStatusMechanics),
      patch: '7.42a',
    })
    expect(
      legacyNegative.some(
        (match) => match.plan === 'statusFollowup' && match.abilityName === 'axe_counter_helix',
      ),
    ).toBe(false)
    expect(
      canonicalNegative.plans.some((plan) =>
        plan.matches.some((match) => match.kind === 'status_follow_up'),
      ),
    ).toBe(false)
  })

  it('preserves Troll Warlord Whirling Axes blind -> Axe Counter Helix interaction', () => {
    const blindMechanics = INNATE_ABILITY_MECHANICS.troll_warlord_whirling_axes_melee
    const helixMechanics = INNATE_ABILITY_MECHANICS.axe_counter_helix
    const candidates = [
      {
        abilityName: 'troll_warlord_whirling_axes_melee',
        displayName: 'Whirling Axes (Melee)',
        mechanics: blindMechanics,
      },
      {
        abilityName: 'axe_counter_helix',
        displayName: 'Counter Helix',
        mechanics: helixMechanics,
      },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['troll_warlord_whirling_axes_melee'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('troll_warlord_whirling_axes_melee', blindMechanics),
      candidateFacts: bindings('axe_counter_helix', helixMechanics),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) => match.plan === 'statusFollowup' && match.abilityName === 'axe_counter_helix',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'axe_counter_helix') &&
          plan.matches.some(
            (match) =>
              match.kind === 'status_follow_up' &&
              match.statusId === 'troll_warlord_whirling_axes_blind',
          ),
      ),
    ).toBe(true)

    const unrelatedStatusMechanics: InnateAbilityMechanic[] = [
      {
        ...helixMechanics[0],
        targetStatusInteractions: [
          {
            statusId: 'unrelated_blind',
            relationship: 'benefits',
            targetTeam: 'enemy',
            disposition: 'debuff',
          },
        ],
      },
    ]
    const legacyNegative = discoverDraftPlanMatches({
      candidates: [candidates[0], { ...candidates[1], mechanics: unrelatedStatusMechanics }],
      draftedAbilityNames: ['troll_warlord_whirling_axes_melee'],
      modelRules: [],
    })
    const canonicalNegative = composeMechanicPlans({
      draftedFacts: bindings('troll_warlord_whirling_axes_melee', blindMechanics),
      candidateFacts: bindings('axe_counter_helix', unrelatedStatusMechanics),
      patch: '7.42a',
    })

    expect(
      legacyNegative.some(
        (match) => match.plan === 'statusFollowup' && match.abilityName === 'axe_counter_helix',
      ),
    ).toBe(false)
    expect(
      canonicalNegative.plans.some((plan) =>
        plan.matches.some((match) => match.kind === 'status_follow_up'),
      ),
    ).toBe(false)
  })

  it('preserves enemy Lion Impale -> allied strong-dispel counters', () => {
    const lionMechanics = INNATE_ABILITY_MECHANICS.lion_impale
    const shieldMechanics = INNATE_ABILITY_MECHANICS.abaddon_aphotic_shield
    const pressMechanics = INNATE_ABILITY_MECHANICS.legion_commander_press_the_attack
    const fortuneMechanics = INNATE_ABILITY_MECHANICS.oracle_fortunes_end
    const candidates = [
      {
        abilityName: 'lion_impale',
        displayName: 'Lion Impale',
        mechanics: lionMechanics,
      },
      {
        abilityName: 'abaddon_aphotic_shield',
        displayName: 'Aphotic Shield',
        mechanics: shieldMechanics,
      },
      {
        abilityName: 'legion_commander_press_the_attack',
        displayName: 'Press the Attack',
        mechanics: pressMechanics,
      },
      {
        abilityName: 'oracle_fortunes_end',
        displayName: "Fortune's End",
        mechanics: fortuneMechanics,
      },
    ]

    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['lion_impale'],
      modelRules: [],
    })
    expect(
      legacy.some(
        (match) =>
          match.abilityName === 'abaddon_aphotic_shield' &&
          match.plan === 'statusCounter' &&
          match.statusCounterKind === 'cleanse' &&
          match.statusDispelStrength === 'strong' &&
          match.statusTypes?.includes('stun') === true,
      ),
    ).toBe(true)
    expect(
      legacy.some(
        (match) =>
          match.abilityName === 'legion_commander_press_the_attack' &&
          match.plan === 'statusCounter' &&
          match.statusCounterKind === 'cleanse' &&
          match.statusDispelStrength === 'strong' &&
          match.statusTypes?.includes('stun') === true,
      ),
    ).toBe(true)
    expect(
      legacy.some(
        (match) =>
          match.abilityName === 'oracle_fortunes_end' &&
          match.plan === 'statusCounter' &&
          match.statusTypes?.includes('stun') === true,
      ),
    ).toBe(false)

    const canonical = composeMechanicPlans({
      draftedFacts: bindings('lion_impale', lionMechanics, 'enemy'),
      candidateFacts: [
        ...bindings('abaddon_aphotic_shield', shieldMechanics),
        ...bindings('legion_commander_press_the_attack', pressMechanics),
        ...bindings('oracle_fortunes_end', fortuneMechanics),
      ],
      patch: '7.42a',
    })
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'abaddon_aphotic_shield') &&
          plan.matches.some(
            (match) =>
              match.kind === 'dispel_counter' &&
              match.statusId === 'lion_impale' &&
              match.statusType === 'stun' &&
              match.dispelStrength === 'strong',
          ),
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'legion_commander_press_the_attack') &&
          plan.matches.some(
            (match) =>
              match.kind === 'dispel_counter' &&
              match.statusId === 'lion_impale' &&
              match.statusType === 'stun' &&
              match.dispelStrength === 'strong',
          ),
      ),
    ).toBe(true)
    expect(
      canonical.plans.some((plan) =>
        plan.steps.some((step) => step.abilityName === 'oracle_fortunes_end'),
      ),
    ).toBe(false)

    const wrongTargetShield: InnateAbilityMechanic[] = shieldMechanics.map((mechanic) =>
      mechanic.kind === 'dispel' ? { ...mechanic, targetTeam: 'enemy' } : mechanic,
    )
    const wrongTargetLegacy = discoverDraftPlanMatches({
      candidates: [
        candidates[0],
        { ...candidates[1], mechanics: wrongTargetShield },
      ],
      draftedAbilityNames: [],
      enemyAbilityNames: ['lion_impale'],
      modelRules: [],
    })
    const wrongTargetCanonical = composeMechanicPlans({
      draftedFacts: bindings('lion_impale', lionMechanics, 'enemy'),
      candidateFacts: bindings('abaddon_aphotic_shield', wrongTargetShield),
      patch: '7.42a',
    })
    expect(
      wrongTargetLegacy.some(
        (match) => match.abilityName === 'abaddon_aphotic_shield' && match.plan === 'statusCounter',
      ),
    ).toBe(false)
    expect(
      wrongTargetCanonical.plans.some((plan) =>
        plan.steps.some((step) => step.abilityName === 'abaddon_aphotic_shield'),
      ),
    ).toBe(false)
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
  
  it('composes the researched Stone Remnant grant into an explicit consuming ability', () => {
    const magnetize = INNATE_ABILITY_MECHANICS.earth_spirit_magnetize
    const rollingBoulder = INNATE_ABILITY_MECHANICS.earth_spirit_rolling_boulder
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('earth_spirit_magnetize', magnetize),
      candidateFacts: bindings('earth_spirit_rolling_boulder', rollingBoulder),
      patch: '7.42a',
    })
    expect(
      canonical.plans.some((plan) =>
        plan.matches.some(
          (match) =>
            match.kind === 'resource_interaction' &&
            match.resourceName === 'stone_remnant' &&
            match.resourceProviderAbilityName === 'earth_spirit_magnetize' &&
            match.resourceConsumerAbilityName === 'earth_spirit_rolling_boulder',
        ),
      ),
    ).toBe(true)
  })

  it('keeps the explicit Doom Devour cooldown-reset exclusion in canonical facts', () => {
    const [devourFact] = adaptLegacyAbilityMechanics(
      'doom_bringer_devour',
      INNATE_ABILITY_MECHANICS.doom_bringer_devour,
    )
    expect(devourFact.relationships).toContainEqual({
      kind: 'excludes_reset',
      targetAbilityName: 'tinker_rearm',
    })
  })

})
