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

  it('preserves real Lion and Shadow Shaman Hex -> strong-dispel parity', () => {
    const sources: readonly [string, readonly InnateAbilityMechanic[]][] = [
      ['lion_voodoo', INNATE_ABILITY_MECHANICS.lion_voodoo],
      ['shadow_shaman_voodoo', INNATE_ABILITY_MECHANICS.shadow_shaman_voodoo],
    ]
    const abaddonMechanics = INNATE_ABILITY_MECHANICS.abaddon_aphotic_shield
    const legionMechanics = INNATE_ABILITY_MECHANICS.legion_commander_press_the_attack
    const oracleMechanics = INNATE_ABILITY_MECHANICS.oracle_fortunes_end

    for (const [sourceAbilityName, sourceMechanics] of sources) {
      const candidates = [
        {
          abilityName: sourceAbilityName,
          displayName: sourceAbilityName,
          mechanics: sourceMechanics,
        },
        {
          abilityName: 'abaddon_aphotic_shield',
          displayName: 'Aphotic Shield',
          mechanics: abaddonMechanics,
        },
        {
          abilityName: 'legion_commander_press_the_attack',
          displayName: 'Press the Attack',
          mechanics: legionMechanics,
        },
        {
          abilityName: 'oracle_fortunes_end',
          displayName: "Fortune's End",
          mechanics: oracleMechanics,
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
        candidateFacts: [
          ...bindings('abaddon_aphotic_shield', abaddonMechanics),
          ...bindings('legion_commander_press_the_attack', legionMechanics),
          ...bindings('oracle_fortunes_end', oracleMechanics),
        ],
        patch: '7.42a',
      })

      for (const dispelAbilityName of [
        'abaddon_aphotic_shield',
        'legion_commander_press_the_attack',
      ]) {
        expect(
          legacy.some(
            (match) =>
              match.abilityName === dispelAbilityName &&
              match.plan === 'statusCounter' &&
              match.statusCounterKind === 'cleanse' &&
              match.statusTypes?.includes('hex') === true,
          ),
        ).toBe(true)
        const hasCanonicalHexCounter = canonical.plans.some(
          (plan) =>
            plan.steps.some((step) => step.abilityName === dispelAbilityName) &&
            plan.matches.some(
              (match) =>
                match.kind === 'dispel_counter' &&
                match.statusType === 'hex' &&
                match.dispelStrength === 'strong',
            ),
        )
        expect(
          hasCanonicalHexCounter,
          `${sourceAbilityName} -> ${dispelAbilityName}; canonical plans: ${JSON.stringify(canonical.plans.map((plan) => ({ steps: plan.steps, matches: plan.matches.map((match) => ({ kind: match.kind, statusType: match.statusType, dispelStrength: match.dispelStrength })) })))}`,
        ).toBe(true)
      }

      expect(
        legacy.some(
          (match) =>
            match.abilityName === 'oracle_fortunes_end' &&
            match.plan === 'statusCounter' &&
            match.statusTypes?.includes('hex') === true,
        ),
      ).toBe(false)
      expect(
        canonical.plans.some((plan) =>
          plan.steps.some((step) => step.abilityName === 'oracle_fortunes_end'),
        ),
      ).toBe(false)
    }
  })

  it('fails closed across omitted, unknown, death-only and undispellable statuses in both engines', () => {
    const dispelClasses = [
      { label: 'omitted', value: undefined },
      { label: 'unknown', value: 'unknown' as const },
      { label: 'death-only', value: 'death_only' as const },
      { label: 'undispellable', value: 'undispellable' as const },
    ] as const
    const strongDispel: InnateAbilityMechanic[] = [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'ally',
        dispelStrength: 'strong',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]

    for (const [index, dispelClass] of dispelClasses.entries()) {
      const status = {
        id: `parity_status_${index}`,
        type: 'stun' as const,
        disposition: 'debuff' as const,
        targetTeam: 'enemy' as const,
        ...(dispelClass.value === undefined ? {} : { dispel: dispelClass.value }),
      }
      const sourceMechanics: InnateAbilityMechanic[] = [
        {
          kind: 'debuff',
          trigger: 'cast',
          targetTeam: 'enemy',
          availableInAbilityDraft: true,
          verifiedPatch: '7.42a',
          statusEffects: [status],
          evidence: evidenceMechanic,
        },
      ]
      const candidates = [
        {
          abilityName: `parity_enemy_source_${index}`,
          displayName: 'Enemy status source',
          mechanics: sourceMechanics,
        },
        {
          abilityName: 'parity_strong_cleanse',
          displayName: 'Strong cleanse',
          mechanics: strongDispel,
        },
      ]
      const legacy = discoverDraftPlanMatches({
        candidates,
        draftedAbilityNames: [],
        enemyAbilityNames: [`parity_enemy_source_${index}`],
        modelRules: [],
      })
      const canonical = composeMechanicPlans({
        draftedFacts: bindings(`parity_enemy_source_${index}`, sourceMechanics, 'enemy'),
        candidateFacts: bindings('parity_strong_cleanse', strongDispel),
        patch: '7.42a',
      })

      expect(
        legacy.some(
          (match) =>
            match.abilityName === 'parity_strong_cleanse' && match.plan === 'statusCounter',
        ),
        `legacy should reject ${dispelClass.label} dispel metadata`,
      ).toBe(false)
      expect(
        canonical.plans.some((plan) =>
          plan.steps.some((step) => step.abilityName === 'parity_strong_cleanse'),
        ),
        `canonical should reject ${dispelClass.label} dispel metadata`,
      ).toBe(false)
    }
  })

  it('keeps cleanse and purge direction aligned and rejects the wrong dispel target side', () => {
    const enemyBuff: InnateAbilityMechanic[] = [
      {
        kind: 'buff',
        trigger: 'cast',
        targetTeam: 'ally',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        statusEffects: [
          {
            id: 'parity_enemy_armor_buff',
            type: 'armor_bonus',
            disposition: 'buff',
            targetTeam: 'ally',
            dispel: 'basic',
          },
        ],
        evidence: evidenceMechanic,
      },
    ]
    const enemyPurge: InnateAbilityMechanic[] = [
      {
        kind: 'dispel',
        trigger: 'cast',
        targetTeam: 'enemy',
        dispelStrength: 'strong',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        evidence: evidenceMechanic,
      },
    ]
    const candidates = [
      { abilityName: 'parity_enemy_buff', displayName: 'Enemy buff', mechanics: enemyBuff },
      { abilityName: 'parity_purge', displayName: 'Purge', mechanics: enemyPurge },
    ]
    const legacy = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['parity_enemy_buff'],
      modelRules: [],
    })
    const canonical = composeMechanicPlans({
      draftedFacts: bindings('parity_enemy_buff', enemyBuff, 'enemy'),
      candidateFacts: bindings('parity_purge', enemyPurge),
      patch: '7.42a',
    })

    expect(
      legacy.some(
        (match) =>
          match.abilityName === 'parity_purge' &&
          match.plan === 'statusCounter' &&
          match.statusCounterKind === 'purge',
      ),
    ).toBe(true)
    expect(
      canonical.plans.some(
        (plan) =>
          plan.steps.some((step) => step.abilityName === 'parity_purge') &&
          plan.matches.some(
            (match) =>
              match.kind === 'dispel_counter' &&
              match.statusType === 'armor_bonus' &&
              match.reason.includes('purge'),
          ),
      ),
    ).toBe(true)

    const wrongSideDispel = enemyPurge.map((mechanic) => ({
      ...mechanic,
      targetTeam: 'ally' as const,
    }))
    const wrongSideLegacy = discoverDraftPlanMatches({
      candidates: [
        candidates[0],
        { abilityName: 'parity_purge', displayName: 'Wrong-side dispel', mechanics: wrongSideDispel },
      ],
      draftedAbilityNames: [],
      enemyAbilityNames: ['parity_enemy_buff'],
      modelRules: [],
    })
    const wrongSideCanonical = composeMechanicPlans({
      draftedFacts: bindings('parity_enemy_buff', enemyBuff, 'enemy'),
      candidateFacts: bindings('parity_purge', wrongSideDispel),
      patch: '7.42a',
    })
    expect(
      wrongSideLegacy.some(
        (match) => match.abilityName === 'parity_purge' && match.plan === 'statusCounter',
      ),
    ).toBe(false)
    expect(
      wrongSideCanonical.plans.some((plan) =>
        plan.steps.some((step) => step.abilityName === 'parity_purge'),
      ),
    ).toBe(false)
  })

  it('matches status type and reviewed family selectors across engines, rejecting type, polarity and side mismatches', () => {
    const sourceMechanics: InnateAbilityMechanic[] = [
      {
        kind: 'debuff',
        trigger: 'cast',
        targetTeam: 'enemy',
        availableInAbilityDraft: true,
        verifiedPatch: '7.42a',
        statusEffects: [
          {
            id: 'parity_hard_disable',
            type: 'stun',
            disposition: 'debuff',
            targetTeam: 'enemy',
          },
        ],
        evidence: evidenceMechanic,
      },
    ]
    const selectorCases: {
      label: string
      interaction: NonNullable<InnateAbilityMechanic['targetStatusInteractions']>[number]
      expected: boolean
    }[] = [
      {
        label: 'matching status type',
        interaction: {
          statusType: 'stun',
          relationship: 'requires',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: true,
      },
      {
        label: 'matching reviewed hard-disable family',
        interaction: {
          statusFamily: 'hard_disable',
          relationship: 'requires',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: true,
      },
      {
        label: 'wrong status type',
        interaction: {
          statusType: 'root',
          relationship: 'requires',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: false,
      },
      {
        label: 'wrong status polarity',
        interaction: {
          statusType: 'stun',
          relationship: 'requires',
          targetTeam: 'enemy',
          disposition: 'buff',
        },
        expected: false,
      },
      {
        label: 'wrong target side',
        interaction: {
          statusType: 'stun',
          relationship: 'requires',
          targetTeam: 'ally',
          disposition: 'debuff',
        },
        expected: false,
      },
      {
        label: 'wrong reviewed status family',
        interaction: {
          statusFamily: 'mobility_buff',
          relationship: 'requires',
          targetTeam: 'enemy',
          disposition: 'debuff',
        },
        expected: false,
      },
    ]

    for (const [index, selectorCase] of selectorCases.entries()) {
      const followUpMechanics: InnateAbilityMechanic[] = [
        {
          kind: 'debuff',
          trigger: 'cast',
          targetTeam: 'enemy',
          availableInAbilityDraft: true,
          verifiedPatch: '7.42a',
          targetStatusInteractions: [selectorCase.interaction],
          evidence: evidenceMechanic,
        },
      ]
      const sourceAbilityName = 'parity_status_source'
      const candidateAbilityName = `parity_follow_up_${index}`
      const candidates = [
        {
          abilityName: sourceAbilityName,
          displayName: 'Status source',
          mechanics: sourceMechanics,
        },
        {
          abilityName: candidateAbilityName,
          displayName: selectorCase.label,
          mechanics: followUpMechanics,
        },
      ]
      const legacy = discoverDraftPlanMatches({
        candidates,
        draftedAbilityNames: [sourceAbilityName],
        modelRules: [],
      })
      const canonical = composeMechanicPlans({
        draftedFacts: bindings(sourceAbilityName, sourceMechanics),
        candidateFacts: bindings(candidateAbilityName, followUpMechanics),
        patch: '7.42a',
      })
      expect(
        legacy.some(
          (match) =>
            match.abilityName === candidateAbilityName && match.plan === 'statusFollowup',
        ),
        `legacy: ${selectorCase.label}`,
      ).toBe(selectorCase.expected)
      expect(
        canonical.plans.some((plan) =>
          plan.steps.some((step) => step.abilityName === candidateAbilityName),
        ),
        `canonical: ${selectorCase.label}`,
      ).toBe(selectorCase.expected)
    }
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
