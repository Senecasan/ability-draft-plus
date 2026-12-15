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
    expect(inventory.abilityInteractions.rules[0].excludedDamageProperties).toEqual([
      'hp_removal',
      'no_reflection',
      'item_source',
    ])
    expect(inventory.abilityInteractions.rules[1]).toMatchObject({
      requiredAbilities: ['jakiro_liquid_fire'],
      requiredUpgrade: 'shard',
    })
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
    expect(inventory.abilityMechanics.countsByKind).toEqual({
      ability_dependency: 29,
      illusion: 21,
      summon: 14,
      damage: 12,
      debuff: 11,
      resource_interaction: 4,
      ability_grant: 3,
      buff: 2,
      dispel: 2,
      transformation: 2,
      attack_modifier: 1,
      channel: 1,
      cooldown_interaction: 1,
      shield: 1,
    })
    expect(inventory.abilityMechanics.kindsWithoutFacts).toEqual([
      'clone',
      'aura',
      'heal',
      'reposition',
      'projectile',
    ])
    expect(inventory.abilityMechanics.fieldsPresentByFactCount).toMatchObject({
      damageType: 12,
      damageMechanism: 12,
      damageAttribution: 12,
      damageEventProperties: 0,
      statusEffects: 13,
      targetStatusInteractions: 0,
      requiredAbilities: 30,
      resourceName: 6,
      cooldownResetExclusions: 1,
    })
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
