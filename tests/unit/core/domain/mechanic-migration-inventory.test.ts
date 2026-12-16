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
    expect(inventory.abilityInteractions.rules[0]).toMatchObject({
      targetDebuffRequired: true,
      procDamagePerStackByLevel: [6, 12, 18, 24],
      maxStacks: 10,
    })
    expect(inventory.abilityInteractions.rules[1]).toMatchObject({
      requiredAbilities: ['jakiro_liquid_fire'],
      requiredUpgrade: 'shard',
      procDamagePerEventByLevel: [15, 20, 25, 30],
    })
    expect(inventory.innateRules.rules).toHaveLength(18)
    expect(new Set(inventory.innateRules.rules.map((rule) => rule.id)).size).toBe(18)
    expect(
      inventory.innateRules.rules.find(
        (rule) => rule.id === 'phantom-lancer-illusory-armaments-illusion-creators',
      ),
    ).toMatchObject({
      effect: 'illusion_damage',
      mechanicSelectors: [
        { kind: 'illusion', copySources: ['caster', 'ally_heroes'] },
        { kind: 'illusion', copySources: ['target'], conditional: true },
      ],
    })
  })

  it('reports the current ability-fact registry without treating it as complete coverage', () => {
    expect(inventory.abilityMechanics).toMatchObject({
      registryAbilityCount: 94,
      abilityDraftAbilityCount: 92,
      unavailableAbilityNames: ['morphling_morph', 'ringmaster_funhouse_mirror'],
      factCount: 107,
    })
    expect(inventory.abilityMechanics.countsByKind).toEqual({
      ability_dependency: 29,
      illusion: 21,
      summon: 14,
      damage: 13,
      debuff: 12,
      resource_interaction: 4,
      ability_grant: 3,
      buff: 2,
      dispel: 3,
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
    expect(inventory.abilityMechanics.facts).toHaveLength(107)
    expect(new Set(inventory.abilityMechanics.facts.map((fact) => fact.factId)).size).toBe(107)
    expect(inventory.abilityMechanics.facts.every((fact) => fact.hasEvidence)).toBe(true)
    const damageFacts = inventory.abilityMechanics.facts.filter((fact) => fact.kind === 'damage')
    expect(damageFacts).toHaveLength(13)
    expect(damageFacts.every((fact) => fact.populatedFields.includes('damageEventProperties'))).toBe(
      true,
    )
    expect(
      inventory.abilityMechanics.facts.find(
        (fact) => fact.abilityName === 'ringmaster_funhouse_mirror',
      ),
    ).toMatchObject({ availableInAbilityDraft: false })
    expect(inventory.abilityMechanics.fieldsPresentByFactCount).toMatchObject({
      damageType: 13,
      damageMechanism: 13,
      damageAttribution: 13,
      damageEventProperties: 13,
      eventCounters: 1,
      dispelStrength: 3,
      statusEffects: 14,
      targetStatusInteractions: 1,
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
