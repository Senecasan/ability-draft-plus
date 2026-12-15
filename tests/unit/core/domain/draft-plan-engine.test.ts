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
