import { describe, expect, it } from 'vitest'
import { buildMechanicMigrationInventory } from '@core/domain/mechanic-migration-inventory'

describe('mechanic migration inventory', () => {
  const inventory = buildMechanicMigrationInventory()

  it('keeps the complete current legacy rule registries visible', () => {
    expect(inventory.abilityInteractions.count).toBe(2)
    expect(inventory.innateRules.count).toBe(18)
    expect(inventory.innateRules.byScope).toEqual({
      hero_model: 11,
      ability_granted: 6,
      hero_model_adaptation: 1,
    })
    expect(inventory.abilityInteractions.rules.map((rule) => rule.id)).toEqual([
      'batrider-sticky-napalm-owner-damage-events',
      'jakiro-liquid-frost-owner-damage-events',
    ])
    expect(inventory.innateRules.rules).toHaveLength(18)
    expect(new Set(inventory.innateRules.rules.map((rule) => rule.id)).size).toBe(18)
  })

  it('reports the current ability-fact registry without treating it as complete coverage', () => {
    expect(inventory.abilityMechanics).toMatchObject({
      registryAbilityCount: 92,
      abilityDraftAbilityCount: 90,
      unavailableAbilityNames: ['morphling_morph', 'ringmaster_funhouse_mirror'],
      factCount: 104,
    })
    expect(inventory.abilityMechanics.kindsWithoutFacts).toEqual([
      'clone',
      'aura',
      'heal',
      'reposition',
      'projectile',
    ])
    expect(inventory.abilityMechanics.fieldsPresentByFactCount.targetStatusInteractions).toBe(0)
    expect(inventory.abilityMechanics.fieldsPresentByFactCount.damageEventProperties).toBe(0)
  })

  it('keeps every legacy draft-plan family represented in the audit', () => {
    expect(inventory.draftPlanKinds).toEqual([
      'controlledUnits',
      'attackCarry',
      'statusFollowup',
      'statusCounter',
    ])
  })
})
