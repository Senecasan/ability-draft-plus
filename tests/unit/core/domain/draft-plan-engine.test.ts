import { describe, expect, it } from 'vitest'
import { discoverDraftPlanMatches } from '@core/domain/draft-plan-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'

function candidate(abilityName: string, displayName: string, tags: string[] = []) {
  return {
    abilityName,
    displayName,
    tags: new Set(tags),
    mechanics: getInnateAbilityMechanics(abilityName),
  }
}

describe('discoverDraftPlanMatches', () => {
  const candidates = [
    candidate('lycan_shapeshift', 'Shapeshift', ['mobility', 'steroid']),
    candidate('furion_force_of_nature', 'Force of Nature', ['farm_tool', 'summon']),
    candidate('lycan_summon_wolves', 'Summon Wolves', ['summon']),
    candidate('bloodseeker_bloodrage', 'Bloodrage', ['steroid', 'spell_steroid']),
    candidate('queenofpain_scream_of_pain', 'Scream of Pain', ['spell_steroid']),
    candidate('shadow_shaman_mass_serpent_ward', 'Mass Serpent Ward', ['summon']),
  ]

  it('composes a picked controlled-unit buff with any typed summon in the pool', () => {
    const matches = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['lycan_shapeshift'],
      modelRules: INNATE_RULES,
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'furion_force_of_nature',
          plan: 'controlledUnits',
          sourceNames: ['Shapeshift'],
          effects: ['movement_speed', 'critical_strike'],
          confidence: 'verified',
        }),
        expect.objectContaining({
          abilityName: 'lycan_summon_wolves',
          plan: 'controlledUnits',
          sourceNames: ['Shapeshift'],
          confidence: 'verified',
        }),
      ]),
    )
  })

  it('adds the selected model innate to the same composed summon plan', () => {
    const matches = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['lycan_shapeshift'],
      modelHeroName: 'beastmaster',
      modelDisplayName: 'Beastmaster',
      modelRules: INNATE_RULES,
    })
    const treantPlan = matches.find(
      (match) => match.abilityName === 'furion_force_of_nature' && match.plan === 'controlledUnits',
    )

    expect(treantPlan).toMatchObject({
      sourceNames: ['Shapeshift', 'Inner Beast (Beastmaster)'],
      effects: ['movement_speed', 'critical_strike', 'attack_speed'],
      confidence: 'verified',
    })
  })

  it('suggests a right-click route from critical-strike sources and non-spell steroids', () => {
    const matches = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['lycan_shapeshift'],
      modelRules: INNATE_RULES,
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'bloodseeker_bloodrage',
          plan: 'attackCarry',
          sourceNames: ['Shapeshift'],
          confidence: 'inferred',
        }),
      ]),
    )
    expect(matches.some((match) => match.abilityName === 'queenofpain_scream_of_pain')).toBe(false)
  })

  it('does not infer attackCarry from a steroid tag without a hero attack source', () => {
    const steroidOnly = {
      abilityName: 'steroid_without_attack_source',
      displayName: 'Steroid Without Attack Source',
      tags: new Set(['steroid']),
      mechanics: [],
    }
    const matches = discoverDraftPlanMatches({
      candidates: [steroidOnly],
      draftedAbilityNames: ['steroid_without_attack_source'],
      modelRules: [],
    })

    expect(matches.filter((match) => match.plan === 'attackCarry')).toEqual([])
  })

  it('rejects wrong-model and upgrade-only attack_modifier facts as legacy attackCarry signals', () => {
    const wrongModelModifier = {
      kind: 'attack_modifier' as const,
      trigger: 'attack' as const,
      requiredHeroModel: 'trollwarlord',
      verifiedPatch: 'test',
      evidence: 'Test fixture: model-restricted attack modifier.',
    }
    const upgradeOnlyModifier = {
      kind: 'attack_modifier' as const,
      trigger: 'attack' as const,
      upgrade: 'shard' as const,
      verifiedPatch: 'test',
      evidence: 'Test fixture: upgrade-only attack modifier.',
    }
    const source = candidate('lycan_shapeshift', 'Shapeshift')
    const wrongModelCandidate = {
      abilityName: 'wrong_model_attack_modifier',
      displayName: 'Wrong Model Attack Modifier',
      tags: new Set<string>(),
      mechanics: [wrongModelModifier],
    }
    const upgradeOnlyCandidate = {
      abilityName: 'upgrade_only_attack_modifier',
      displayName: 'Upgrade Only Attack Modifier',
      tags: new Set<string>(),
      mechanics: [upgradeOnlyModifier],
    }

    for (const candidateWithInvalidSignal of [wrongModelCandidate, upgradeOnlyCandidate]) {
      const matches = discoverDraftPlanMatches({
        candidates: [source, candidateWithInvalidSignal],
        draftedAbilityNames: ['lycan_shapeshift', candidateWithInvalidSignal.abilityName],
        modelHeroName: 'beastmaster',
        modelRules: [],
      })

      expect(
        matches.filter(
          (match) =>
            match.plan === 'attackCarry' &&
            match.abilityName === candidateWithInvalidSignal.abilityName,
        ),
      ).toEqual([])
    }
  })

  it('uses the Beastmaster model innate as an attack-speed source for the hero itself', () => {
    const matches = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      modelHeroName: 'beastmaster',
      modelDisplayName: 'Beastmaster',
      modelRules: INNATE_RULES,
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'bloodseeker_bloodrage',
          plan: 'attackCarry',
          sourceNames: ['Inner Beast (Beastmaster)'],
          effects: ['attack_speed'],
          confidence: 'inferred',
        }),
      ]),
    )
  })

  it('composes exact status facts into follow-up suggestions without equating different disables', () => {
    const nightmare = candidate('bane_nightmare', 'Nightmare')
    const followup = {
      abilityName: 'test_sleep_followup',
      displayName: 'Sleep Follow-up',
      tags: new Set<string>(),
      mechanics: [
        {
          kind: 'damage' as const,
          trigger: 'damage_dealt' as const,
          targetTeam: 'enemy' as const,
          targetStatusInteractions: [
            { statusId: 'nightmare_sleep', relationship: 'requires' as const },
          ],
          verifiedPatch: 'test',
          evidence: 'Test fixture: explicit status prerequisite.',
        },
      ],
    }

    const matches = discoverDraftPlanMatches({
      candidates: [nightmare, followup],
      draftedAbilityNames: ['bane_nightmare'],
      modelRules: INNATE_RULES,
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'test_sleep_followup',
          plan: 'statusFollowup',
          statusTypes: ['sleep'],
          statusRelationship: 'requires',
          sourceNames: ['Nightmare'],
          confidence: 'verified',
        }),
      ]),
    )

    const differentStatus = {
      ...followup,
      abilityName: 'test_stun_followup',
      displayName: 'Stun Follow-up',
      mechanics: [
        {
          ...followup.mechanics[0],
          targetStatusInteractions: [
            { statusId: 'generic_stun', relationship: 'benefits' as const },
          ],
        },
      ],
    }
    const noFalseMatch = discoverDraftPlanMatches({
      candidates: [nightmare, differentStatus],
      draftedAbilityNames: ['bane_nightmare'],
      modelRules: INNATE_RULES,
    })
    expect(noFalseMatch).toEqual([])
  })

  it('matches explicit status families across different concrete control statuses', () => {
    const followup = {
      abilityName: 'test_movement_control_followup',
      displayName: 'Movement Control Follow-up',
      tags: new Set<string>(),
      mechanics: [
        {
          kind: 'damage' as const,
          trigger: 'damage_dealt' as const,
          targetTeam: 'enemy' as const,
          targetStatusInteractions: [
            {
              statusFamily: 'movement_control' as const,
              disposition: 'debuff' as const,
              relationship: 'benefits' as const,
            },
          ],
          verifiedPatch: 'test',
          evidence: 'Test fixture: explicit family-level relationship.',
        },
      ],
    }
    const matches = discoverDraftPlanMatches({
      candidates: [
        candidate('crystal_maiden_crystal_nova', 'Crystal Nova'),
        candidate('crystal_maiden_frostbite', 'Frostbite'),
        candidate('lion_impale', 'Earth Spike'),
        followup,
      ],
      draftedAbilityNames: ['crystal_maiden_crystal_nova', 'crystal_maiden_frostbite', 'lion_impale'],
      modelRules: INNATE_RULES,
    })
    const movementMatch = matches.find(
      (match) => match.abilityName === 'test_movement_control_followup',
    )

    expect(movementMatch).toMatchObject({
      plan: 'statusFollowup',
      statusFamily: 'movement_control',
      statusMatchKind: 'family',
      statusRelationship: 'benefits',
      statusTypes: ['movement_slow', 'root'],
      sourceNames: ['Crystal Nova', 'Frostbite'],
      confidence: 'inferred',
    })
    expect(movementMatch?.statusTypes).not.toContain('stun')
    expect(movementMatch?.statusTypes).not.toContain('attack_speed_slow')
  })

  it('matches a precise status type and keeps positive buffs separate from enemy debuffs', () => {
    const allySpeedFollowup = {
      abilityName: 'test_ally_speed_followup',
      displayName: 'Ally Speed Follow-up',
      tags: new Set<string>(),
      mechanics: [
        {
          kind: 'buff' as const,
          trigger: 'cast' as const,
          targetTeam: 'ally' as const,
          targetStatusInteractions: [
            {
              statusType: 'movement_speed_bonus' as const,
              disposition: 'buff' as const,
              targetTeam: 'ally' as const,
              relationship: 'benefits' as const,
            },
          ],
          verifiedPatch: 'test',
          evidence: 'Test fixture: explicit positive-status relationship.',
        },
      ],
    }
    const matches = discoverDraftPlanMatches({
      candidates: [candidate('lion_mana_drain', 'Mana Drain'), allySpeedFollowup],
      draftedAbilityNames: ['lion_mana_drain'],
      modelRules: INNATE_RULES,
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'test_ally_speed_followup',
          plan: 'statusFollowup',
          statusMatchKind: 'type',
          statusTypes: ['movement_speed_bonus'],
          sourceNames: ['Mana Drain'],
          statusRelationship: 'benefits',
          confidence: 'verified',
        }),
      ]),
    )
  })

  it('can match a family that intentionally spans stun, hex and shackle without matching roots', () => {
    const hardDisableFollowup = {
      abilityName: 'test_hard_disable_followup',
      displayName: 'Hard Disable Follow-up',
      tags: new Set<string>(),
      mechanics: [
        {
          kind: 'damage' as const,
          trigger: 'damage_dealt' as const,
          targetTeam: 'enemy' as const,
          targetStatusInteractions: [
            {
              statusFamily: 'hard_disable' as const,
              disposition: 'debuff' as const,
              relationship: 'requires' as const,
            },
          ],
          verifiedPatch: 'test',
          evidence: 'Test fixture: explicitly requires a hard disable.',
        },
      ],
    }
    const matches = discoverDraftPlanMatches({
      candidates: [
        candidate('lion_impale', 'Earth Spike'),
        candidate('lion_voodoo', 'Hex'),
        candidate('shadow_shaman_shackles', 'Shackles'),
        candidate('shadow_shaman_mass_serpent_ward', 'Mass Serpent Ward'),
        candidate('crystal_maiden_frostbite', 'Frostbite'),
        hardDisableFollowup,
      ],
      draftedAbilityNames: [
        'lion_impale',
        'lion_voodoo',
        'shadow_shaman_shackles',
        'shadow_shaman_mass_serpent_ward',
        'crystal_maiden_frostbite',
      ],
      modelRules: INNATE_RULES,
    })
    const hardDisable = matches.find((match) => match.abilityName === 'test_hard_disable_followup')

    expect(hardDisable).toMatchObject({
      plan: 'statusFollowup',
      statusFamily: 'hard_disable',
      statusMatchKind: 'family',
      statusTypes: ['stun', 'hex', 'shackle'],
      confidence: 'inferred',
    })
    expect(hardDisable?.statusTypes).not.toContain('root')
  })

  it('keeps composite control components and numerical magnitudes distinct', () => {
    const napalm = getInnateAbilityMechanics('batrider_sticky_napalm').flatMap(
      (mechanic) => mechanic.statusEffects ?? [],
    )
    expect(napalm).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'movement_slow',
          magnitude: {
            valuesByLevel: [2, 4, 6, 8],
            unit: 'percent',
            operation: 'add',
            perStack: true,
            maximumStacks: 10,
          },
        }),
        expect.objectContaining({
          type: 'turn_rate_slow',
          magnitude: {
            valuesByLevel: [10, 25, 40, 55],
            unit: 'percent',
            operation: 'add',
          },
        }),
      ]),
    )

    const frostbite = getInnateAbilityMechanics('crystal_maiden_frostbite').flatMap(
      (mechanic) => mechanic.statusEffects ?? [],
    )
    expect(frostbite.map((status) => status.type)).toEqual(
      expect.arrayContaining(['root', 'disarm', 'true_sight']),
    )

    const lionHex = getInnateAbilityMechanics('lion_voodoo').flatMap(
      (mechanic) => mechanic.statusEffects ?? [],
    )
    expect(lionHex.map((status) => status.type)).toEqual(
      expect.arrayContaining(['hex', 'silence', 'mute', 'disarm', 'movement_speed_set']),
    )

    const shadowHex = getInnateAbilityMechanics('shadow_shaman_voodoo').flatMap(
      (mechanic) => mechanic.statusEffects ?? [],
    )
    expect(shadowHex.find((status) => status.type === 'break')?.conditions).toEqual([
      expect.objectContaining({ kind: 'talent', talentName: 'Hex Breaks' }),
    ])

    const nightmareMovement = getInnateAbilityMechanics('bane_nightmare')
      .flatMap((mechanic) => mechanic.statusEffects ?? [])
      .find((status) => status.type === 'forced_movement')
    expect(nightmareMovement?.conditions).toEqual([
      expect.objectContaining({ kind: 'alt_cast', state: 'disabled' }),
    ])
  })

  it('suggests only dispels strong enough for enemy-held statuses', () => {
    const candidates = [
      candidate('lion_voodoo', 'Lion Hex'),
      candidate('shadow_shaman_voodoo', 'Shadow Shaman Hex'),
      candidate('abaddon_aphotic_shield', 'Aphotic Shield'),
      candidate('oracle_fortunes_end', "Fortune's End"),
      {
        abilityName: 'test_basic_silence',
        displayName: 'Test Basic Silence',
        tags: new Set<string>(),
        mechanics: [
          {
            kind: 'debuff' as const,
            trigger: 'cast' as const,
            targetTeam: 'enemy' as const,
            statusEffects: [
              {
                id: 'test_basic_silence',
                type: 'silence' as const,
                disposition: 'debuff' as const,
                targetTeam: 'enemy' as const,
                dispel: 'basic' as const,
              },
            ],
            verifiedPatch: 'test',
            evidence: 'Test fixture: explicit basic-dispellable silence.',
          },
        ],
      },
      {
        abilityName: 'test_enemy_buff',
        displayName: 'Enemy Buff',
        tags: new Set<string>(),
        mechanics: [
          {
            kind: 'buff' as const,
            trigger: 'cast' as const,
            targetTeam: 'ally' as const,
            statusEffects: [
              {
                id: 'test_enemy_buff',
                type: 'armor_bonus' as const,
                disposition: 'buff' as const,
                targetTeam: 'ally' as const,
                dispel: 'basic' as const,
              },
            ],
            verifiedPatch: 'test',
            evidence: 'Test fixture: explicit basic-dispellable enemy buff.',
          },
        ],
      },
    ]

    const strongHexCounters = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['lion_voodoo'],
      modelRules: INNATE_RULES,
    })
    expect(strongHexCounters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'abaddon_aphotic_shield',
          plan: 'statusCounter',
          statusCounterKind: 'cleanse',
          statusDispelStrength: 'strong',
          statusTypes: ['hex'],
          confidence: 'verified',
        }),
      ]),
    )
    expect(
      strongHexCounters.some(
        (match) => match.abilityName === 'oracle_fortunes_end' && match.statusTypes?.includes('hex'),
      ),
    ).toBe(false)

    const basicCounters = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['test_basic_silence'],
      modelRules: INNATE_RULES,
    })
    expect(basicCounters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'abaddon_aphotic_shield',
          plan: 'statusCounter',
          statusCounterKind: 'cleanse',
          statusDispelStrength: 'strong',
          statusTypes: ['silence'],
        }),
        expect.objectContaining({
          abilityName: 'oracle_fortunes_end',
          plan: 'statusCounter',
          statusCounterKind: 'cleanse',
          statusDispelStrength: 'basic',
          statusTypes: ['silence'],
        }),
      ]),
    )

    const enemyBuffCounters = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      enemyAbilityNames: ['test_enemy_buff'],
      modelRules: INNATE_RULES,
    })
    expect(enemyBuffCounters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'oracle_fortunes_end',
          plan: 'statusCounter',
          statusCounterKind: 'purge',
          statusTypes: ['armor_bonus'],
        }),
      ]),
    )
    expect(
      enemyBuffCounters.some((match) => match.abilityName === 'abaddon_aphotic_shield'),
    ).toBe(false)
  })

  it('does not auto-suggest a dispel for statuses with unknown dispel class', () => {
    const unknownEnemyStatus = {
      abilityName: 'test_unknown_slow',
      displayName: 'Unknown Slow',
      tags: new Set<string>(),
      mechanics: [
        {
          kind: 'debuff' as const,
          trigger: 'cast' as const,
          targetTeam: 'enemy' as const,
          statusEffects: [
            {
              id: 'test_unknown_slow',
              type: 'movement_slow' as const,
              disposition: 'debuff' as const,
            },
          ],
          verifiedPatch: 'test',
          evidence: 'Test fixture: dispel class deliberately unknown.',
        },
      ],
    }
    const matches = discoverDraftPlanMatches({
      candidates: [
        unknownEnemyStatus,
        candidate('abaddon_aphotic_shield', 'Aphotic Shield'),
        candidate('oracle_fortunes_end', "Fortune's End"),
      ],
      draftedAbilityNames: [],
      enemyAbilityNames: ['test_unknown_slow'],
      modelRules: INNATE_RULES,
    })
    expect(matches.filter((match) => match.plan === 'statusCounter')).toEqual([])
  })

  it('keeps untyped summon tags as possible leads rather than verified mechanics', () => {
    const matches = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['lycan_shapeshift'],
      modelRules: INNATE_RULES,
    })
    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'shadow_shaman_mass_serpent_ward',
          plan: 'controlledUnits',
          confidence: 'possible',
        }),
      ]),
    )
  })

  it('does not recommend drafted abilities or invent plans without an active source', () => {
    const alreadyDrafted = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: ['lycan_shapeshift', 'furion_force_of_nature'],
      modelRules: INNATE_RULES,
    })
    expect(alreadyDrafted.some((match) => match.abilityName === 'furion_force_of_nature')).toBe(
      false,
    )

    const noSource = discoverDraftPlanMatches({
      candidates,
      draftedAbilityNames: [],
      modelRules: INNATE_RULES,
    })
    expect(noSource).toEqual([])
  })
})
