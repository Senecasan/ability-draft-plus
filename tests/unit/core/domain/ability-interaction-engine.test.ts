import { describe, expect, it } from 'vitest'
import { evaluateAbilityInteractions } from '@core/domain/ability-interaction-engine'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'
import { getInnateAbilityMechanics } from '@core/domain/innate-ability-mechanics'

function candidate(abilityName: string, displayName: string) {
  return {
    abilityName,
    displayName,
    mechanics: getInnateAbilityMechanics(abilityName),
  }
}

const interactionCandidates = [
  candidate('batrider_sticky_napalm', 'Sticky Napalm'),
  candidate('batrider_firefly', 'Firefly'),
  candidate('batrider_flamebreak', 'Flamebreak'),
  candidate('kunkka_torrent', 'Torrent'),
  candidate('sandking_sand_storm', 'Sand Storm'),
  candidate('jakiro_dual_breath', 'Dual Breath'),
  candidate('jakiro_liquid_fire', 'Liquid Fire'),
  candidate('jakiro_macropyre', 'Macropyre'),
]

describe('evaluateAbilityInteractions', () => {
  it('connects Sticky Napalm to eligible owner-sourced direct and periodic damage', () => {
    const matches = evaluateAbilityInteractions({
      candidates: interactionCandidates,
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'batrider_firefly',
          partnerAbilityName: 'batrider_sticky_napalm',
          interactionNameKey: 'tooltip.abilityInteractions.names.stickyNapalm',
          targetDebuffRequired: true,
          conditional: true,
          draftReady: true,
          procDamagePerStackByLevel: [6, 12, 18, 24],
          maxStacks: 10,
        }),
        expect.objectContaining({
          abilityName: 'batrider_flamebreak',
          partnerAbilityName: 'batrider_sticky_napalm',
        }),
        expect.objectContaining({
          abilityName: 'kunkka_torrent',
          partnerAbilityName: 'batrider_sticky_napalm',
        }),
        expect.objectContaining({
          abilityName: 'sandking_sand_storm',
          partnerAbilityName: 'batrider_sticky_napalm',
        }),
      ]),
    )
  })

  it('suggests Sticky Napalm when an eligible damage ability is already drafted', () => {
    const matches = evaluateAbilityInteractions({
      candidates: interactionCandidates,
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: ['kunkka_torrent'],
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'batrider_sticky_napalm',
          partnerAbilityName: 'kunkka_torrent',
        }),
      ]),
    )
  })

  it('does not connect two abilities that are both still unpicked', () => {
    const matches = evaluateAbilityInteractions({
      candidates: interactionCandidates,
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: [],
    })

    expect(matches).toEqual([])
  })

  it('does not infer owner attribution for damage facts that omit it', () => {
    const matches = evaluateAbilityInteractions({
      candidates: [
        candidate('batrider_sticky_napalm', 'Sticky Napalm'),
        {
          abilityName: 'unknown_periodic_spell',
          displayName: 'Unknown Periodic Spell',
          mechanics: [
            {
              kind: 'damage',
              trigger: 'damage_dealt',
              damageType: 'magical',
              damageMechanism: 'periodic',
              targetTeam: 'enemy',
              verifiedPatch: 'test',
              evidence: 'test fixture',
            },
          ],
        },
      ],
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })

    expect(matches).toEqual([])
  })

  it('does not treat controlled-unit damage as ability-owner damage', () => {
    const matches = evaluateAbilityInteractions({
      candidates: [
        candidate('batrider_sticky_napalm', 'Sticky Napalm'),
        {
          abilityName: 'summon_periodic_spell',
          displayName: 'Summon Periodic Spell',
          mechanics: [
            {
              kind: 'damage',
              trigger: 'damage_dealt',
              damageType: 'magical',
              damageMechanism: 'periodic',
              damageAttribution: 'controlled_unit',
              targetTeam: 'enemy',
              verifiedPatch: 'test',
              evidence: 'test fixture',
            },
          ],
        },
      ],
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: ['batrider_sticky_napalm'],
    })

    expect(matches).toEqual([])
  })

  it("marks Liquid Frost's Macropyre unlock as conditional on Aghanim's Shard", () => {
    const matches = evaluateAbilityInteractions({
      candidates: interactionCandidates,
      rules: ABILITY_INTERACTION_RULES,
      draftedAbilityNames: ['jakiro_macropyre', 'jakiro_liquid_fire'],
    })

    expect(matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abilityName: 'kunkka_torrent',
          partnerAbilityName: 'jakiro_macropyre',
          interactionNameKey: 'tooltip.abilityInteractions.names.liquidFrost',
          requiredUpgrade: 'shard',
          conditional: true,
          draftReady: false,
          procDamagePerEventByLevel: [15, 20, 25, 30],
        }),
      ]),
    )
  })
})
