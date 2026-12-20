import { describe, expect, it } from 'vitest'
import { ABILITY_INTERACTION_RULES } from '@core/domain/ability-interaction-rules'
import { DRAFT_PLAN_KINDS } from '@core/domain/draft-plan-engine'
import { INNATE_RULES } from '@core/domain/innate-rules'
import { buildMechanicMigrationInventory } from '@core/domain/mechanic-migration-inventory'
import { buildLegacyParityAudit } from '@core/domain/legacy-mechanic-parity-audit'

describe('mechanic migration inventory', () => {
  const inventory = buildMechanicMigrationInventory()

  it('keeps the complete current legacy rule registries visible', () => {
    expect(inventory.abilityInteractions.count).toBe(2)
    expect(inventory.innateRules.count).toBe(19)
    expect(inventory.innateRules.byScope).toEqual({
      hero_model: 12,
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
    expect(inventory.innateRules.rules).toHaveLength(19)
    expect(new Set(inventory.innateRules.rules.map((rule) => rule.id)).size).toBe(19)
    expect(
      inventory.innateRules.rules.find(
        (rule) => rule.id === 'phantom-lancer-illusory-armaments-illusion-creators',
      ),
    ).toMatchObject({
      effect: 'illusion_damage',
      mechanicSelectors: [
        { kind: 'illusion', copySources: ['caster'] },
        { kind: 'illusion', copySources: ['target'], conditional: true },
      ],
    })
    expect(
      inventory.innateRules.rules.find(
        (rule) => rule.id === 'phantom-lancer-illusory-armaments-allied-hero-illusions',
      ),
    ).toMatchObject({
      interactionScope: 'teammates',
      mechanicSelectors: [{ kind: 'illusion', copySources: ['ally_heroes'] }],
    })
  })

  it('reports the current ability-fact registry without treating it as complete coverage', () => {
    expect(inventory.abilityMechanics).toMatchObject({
      registryAbilityCount: 99,
      abilityDraftAbilityCount: 96,
      unavailableAbilityNames: [
        'morphling_morph',
        'ringmaster_funhouse_mirror',
        'slardar_corrosive_haze',
      ],
      factCount: 113,
    })
    expect(inventory.abilityMechanics.countsByKind).toEqual({
      ability_dependency: 29,
      illusion: 21,
      summon: 14,
      damage: 14,
      debuff: 17,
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
    expect(inventory.abilityMechanics.facts).toHaveLength(113)
    expect(new Set(inventory.abilityMechanics.facts.map((fact) => fact.factId)).size).toBe(113)
    expect(inventory.abilityMechanics.facts.every((fact) => fact.hasEvidence)).toBe(true)
    const damageFacts = inventory.abilityMechanics.facts.filter((fact) => fact.kind === 'damage')
    const reactiveDamageFacts = damageFacts.filter((fact) => fact.trigger === 'damage_dealt')
    expect(damageFacts).toHaveLength(14)
    expect(reactiveDamageFacts).toHaveLength(13)
    expect(reactiveDamageFacts.every((fact) => fact.populatedFields.includes('damageEventProperties'))).toBe(true)
    expect(damageFacts.find((fact) => fact.abilityName === 'bristleback_quill_spray')).not.toMatchObject({ trigger: 'damage_dealt' })
    expect(
      inventory.abilityMechanics.facts.find(
        (fact) => fact.abilityName === 'ringmaster_funhouse_mirror',
      ),
    ).toMatchObject({ availableInAbilityDraft: false })
    expect(inventory.abilityMechanics.fieldsPresentByFactCount).toMatchObject({
      damageType: 14,
      damageMechanism: 14,
      damageAttribution: 14,
      damageEventProperties: 13,
      transformationId: 2,
      transformationState: 2,
      eventCounters: 1,
      dispelStrength: 3,
      statusEffects: 19,
      targetStatusInteractions: 2,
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

  it('builds a complete rule-by-rule matrix from all production registries', () => {
    const matrix = inventory.legacyRuleMatrix

    expect(matrix.entryCount).toBe(25)
    expect(matrix.byFamily).toEqual({
      abilityInteractionRules: 2,
      innateRules: 19,
      draftPlanFamilies: 4,
    })
    expect(
      matrix.entries
        .filter((entry) => entry.family === 'ability_interaction_rule')
        .map((entry) => entry.id),
    ).toEqual(ABILITY_INTERACTION_RULES.map((rule) => rule.id))
    expect(
      matrix.entries.filter((entry) => entry.family === 'innate_rule').map((entry) => entry.id),
    ).toEqual(INNATE_RULES.map((rule) => rule.id))
    expect(
      matrix.entries
        .filter((entry) => entry.family === 'draft_plan_family')
        .map((entry) => entry.id),
    ).toEqual(DRAFT_PLAN_KINDS)

    expect(
      matrix.entries
        .filter((entry) => entry.family === 'ability_interaction_rule')
        .every((entry) => entry.parityStatus === 'partial'),
    ).toBe(true)
    expect(
      matrix.entries.filter((entry) => entry.family === 'innate_rule').every((entry) => entry.parityStatus === 'partial'),
    ).toBe(true)
    expect(
      matrix.entries.find(
        (entry) => entry.id === 'phantom-lancer-illusory-armaments-allied-hero-illusions',
      )?.dimensions.ownership.values,
    ).toContain('interaction scope: teammates')
    expect(
      matrix.entries.find((entry) => entry.id === 'attackCarry')?.parityStatus,
    ).toBe('unsupported')
    expect(
      matrix.entries.filter((entry) => entry.family === 'draft_plan_family' && entry.id !== 'attackCarry')
        .every((entry) => entry.parityStatus === 'partial'),
    ).toBe(true)
  })

  it('keeps unknown dimensions explicit instead of treating absent fields as negative facts', () => {
    const sticky = inventory.legacyRuleMatrix.entries.find(
      (entry) => entry.id === 'batrider-sticky-napalm-owner-damage-events',
    )
    const beastmaster = inventory.legacyRuleMatrix.entries.find(
      (entry) => entry.id === 'beastmaster-inner-beast-player-controlled-units',
    )
    const attackCarry = inventory.legacyRuleMatrix.entries.find(
      (entry) => entry.id === 'attackCarry',
    )

    expect(sticky?.dimensions).toMatchObject({
      trigger: { status: 'documented', values: ['damage_dealt'] },
      attribution: { status: 'documented', values: ['ability_owner'] },
      dependencies: { status: 'unknown' },
      upgradeGate: { status: 'unknown' },
      exceptions: { status: 'partial' },
      patchMode: { status: 'partial' },
    })
    expect(beastmaster?.dimensions).toMatchObject({
      attribution: { status: 'unknown' },
      upgradeGate: { status: 'unknown' },
      effect: { status: 'partial' },
    })
    expect(attackCarry?.dimensions).toMatchObject({
      trigger: { status: 'not_applicable' },
      patchMode: { status: 'unknown' },
      evidence: { status: 'partial' },
    })
  })

  it('keeps reactive-damage event annotation and the next family decision evidence-backed', () => {
    const matrix = inventory.legacyRuleMatrix
    const audit = buildLegacyParityAudit()

    expect(matrix.reactiveDamageSourceCoverage).toEqual({
      damageFactCount: 13,
      fullyAnnotatedDamageFactCount: 13,
      incompleteDamageFactCount: 0,
      verifiedRuleSourceStateCases: 99,
      scope: 'current_curated_damage_facts_only_not_all_ability_sources',
    })
    expect(audit.pairEventPropertyCoverage).toEqual({
      requiredProperties: ['hp_removal', 'no_reflection', 'item_source'],
      legacyDamageRecordCount: 13,
      fullyAnnotatedRecordCount: 13,
      incompleteRecordCount: 0,
    })
    expect(matrix.nextFamilyCandidate.family).toBe('statusFollowup_and_statusCounter')
    expect(matrix.nextFamilyCandidate.rationale).toContain('19 status-bearing facts')
  })

  it('describes all four plan families and their conservative confidence policies', () => {
    const families = inventory.legacyRuleMatrix.draftPlanFamilies
    expect(families.map((family) => family.id)).toEqual([...DRAFT_PLAN_KINDS])

    expect(families.find((family) => family.id === 'controlledUnits')).toMatchObject({
      confidencePolicy: [
        'verified for typed unit-class overlap.',
        'possible for tag-only summon fallback.',
      ],
    })
    expect(families.find((family) => family.id === 'attackCarry')).toMatchObject({
      parityStatus: 'unsupported',
      confidencePolicy: ['Every emitted attackCarry result is inferred.'],
    })
    expect(families.find((family) => family.id === 'statusCounter')?.failClosedBehavior).toContain(
      'Unknown dispel strength never produces an automatic counter recommendation.',
    )
  })

  it('reports explicit resource-operation annotations separately from resource identity', () => {
    expect(inventory.abilityMechanics.fieldsPresentByFactCount.resourceName).toBeGreaterThanOrEqual(
      7,
    )
    expect(inventory.abilityMechanics.fieldsPresentByFactCount.resourceOperation).toBe(5)
    expect(
      inventory.abilityMechanics.facts.filter((fact) =>
        fact.populatedFields.includes('resourceOperation'),
      ),
    ).toHaveLength(5)
  })

})
