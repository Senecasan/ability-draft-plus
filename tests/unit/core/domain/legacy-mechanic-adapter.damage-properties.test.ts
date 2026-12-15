import { describe, expect, it } from 'vitest'
import type { InnateAbilityMechanic } from '@core/domain/innate-ability-mechanics'
import { adaptLegacyAbilityMechanics } from '@core/domain/legacy-mechanic-adapter'
import { validateMechanicFactDataset } from '@core/domain/mechanic-fact-validator'

describe('adaptLegacyAbilityMechanics damage event properties', () => {
  it('preserves explicit event properties on source damage effects and triggers', () => {
    const mechanic: InnateAbilityMechanic = {
      kind: 'damage',
      trigger: 'damage_dealt',
      damageType: 'magical',
      damageMechanism: 'periodic',
      damageAttribution: 'ability_owner',
      targetTeam: 'enemy',
      damageEventProperties: {
        hp_removal: false,
        no_reflection: false,
        item_source: false,
      },
      verifiedPatch: '7.42a',
      evidence: 'https://liquipedia.net/dota2/Test — periodic spell damage.',
    }
    const [fact] = adaptLegacyAbilityMechanics('test_spell', [mechanic])
    expect(fact.effects[0].damage?.properties).toEqual(mechanic.damageEventProperties)
    expect(fact.trigger.damage?.properties).toEqual(mechanic.damageEventProperties)
    expect(validateMechanicFactDataset({ schemaVersion: 1, facts: [fact] }).valid).toBe(true)
  })
})
