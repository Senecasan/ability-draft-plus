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
      transformationId: 2,
      transformationState: 2,
      eventCounters: 1,
      dispelStrength: 3,
      statusEffects: 14,
      targetStatusInteractions: 1,
      requiredAbilities: 30,
      resourceName: 6,
      cooldownResetExclusions: 1,
    })
  })

  it('inventories every status component without collapsing omitted and unknown fields', () => {
    const statusInventory = inventory.statusMechanics

    expect(statusInventory).toMatchObject({
      statusBearingFactCount: 14,
      statusRecordCount: 31,
      uniqueStatusIdCount: 18,
      relationshipCount: 2,
      dispelFactCount: 3,
    })
    expect(statusInventory.records).toHaveLength(31)
    expect(new Set(statusInventory.records.map((record) => record.statusId)).size).toBe(18)
    expect(statusInventory.records.filter((record) => record.dispel.state === 'omitted')).toHaveLength(
      14,
    )
    expect(
      statusInventory.records.filter(
        (record) => record.dispel.state === 'present' && record.dispel.value === 'unknown',
      ),
    ).toHaveLength(6)
    expect(
      statusInventory.records.filter(
        (record) => record.dispel.state === 'present' && record.dispel.value === 'strong',
      ),
    ).toHaveLength(11)

    const sticky = statusInventory.records.find((record) => record.statusId === 'sticky_napalm')
    expect(sticky).toMatchObject({
      targetTeam: { state: 'omitted' },
      sourceFactTargetTeam: { state: 'present', value: 'enemy' },
      dispel: { state: 'omitted' },
    })
    const frostbiteRoot = statusInventory.records.find(
      (record) => record.abilityName === 'crystal_maiden_frostbite' && record.statusType === 'root',
    )
    expect(frostbiteRoot?.dispel).toEqual({ state: 'present', value: 'unknown' })
  })

  it('preserves only the two explicitly authored Counter Helix status relationships', () => {
    expect(
      inventory.statusMechanics.relationships.map((relationship) => ({
        abilityName: relationship.abilityName,
        selectorKind: relationship.selectorKind,
        selectorValue: relationship.selectorValue,
        relationship: relationship.relationship,
        targetTeam: relationship.targetTeam,
        disposition: relationship.disposition,
      })),
    ).toEqual([
      {
        abilityName: 'axe_counter_helix',
        selectorKind: 'status_id',
        selectorValue: 'berserkers_call_taunt',
        relationship: 'benefits',
        targetTeam: { state: 'present', value: 'enemy' },
        disposition: { state: 'present', value: 'debuff' },
      },
      {
        abilityName: 'axe_counter_helix',
        selectorKind: 'status_id',
        selectorValue: 'troll_warlord_whirling_axes_blind',
        relationship: 'benefits',
        targetTeam: { state: 'present', value: 'enemy' },
        disposition: { state: 'present', value: 'debuff' },
      },
    ])
  })

  it('inventories the three explicit dispel sources and their actual target sides', () => {
    expect(
      inventory.statusMechanics.dispelFacts.map((fact) => ({
        abilityName: fact.abilityName,
        targetTeam: fact.targetTeam,
        dispelStrength: fact.dispelStrength,
      })),
    ).toEqual([
      {
        abilityName: 'abaddon_aphotic_shield',
        targetTeam: { state: 'present', value: 'ally' },
        dispelStrength: { state: 'present', value: 'strong' },
      },
      {
        abilityName: 'oracle_fortunes_end',
        targetTeam: { state: 'present', value: 'ally_or_enemy' },
        dispelStrength: { state: 'present', value: 'basic' },
      },
      {
        abilityName: 'legion_commander_press_the_attack',
        targetTeam: { state: 'present', value: 'ally' },
        dispelStrength: { state: 'present', value: 'strong' },
      },
    ])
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

    expect(matrix.entryCount).toBe(24)
    expect(matrix.byFamily).toEqual({
      abilityInteractionRules: 2,
      innateRules: 18,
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
    expect(matrix.nextFamilyCandidate.rationale).toContain('14 status-bearing facts')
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
})
