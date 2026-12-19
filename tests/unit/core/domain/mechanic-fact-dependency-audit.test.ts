import { describe, expect, it } from 'vitest'
import mechanicFactData from '../../../../resources/data/mechanic_facts.json'
import {
  MECHANIC_FACT_SCHEMA_VERSION,
  type MechanicFactDataset,
  type MechanicalFact,
} from '@core/domain/mechanic-fact-model'
import { auditMechanicFactDependencies } from '@core/domain/mechanic-fact-dependency-audit'

const dataset = mechanicFactData as unknown as MechanicFactDataset

const evidence = {
  state: 'verified' as const,
  confidence: 'high' as const,
  sources: [{ sourceType: 'secondary_reference' as const }],
}

function fact(
  id: string,
  name: string,
  overrides: Partial<MechanicalFact> = {},
): MechanicalFact {
  return {
    id,
    source: { kind: 'ability', name },
    patch: { verifiedFrom: '7.42a' },
    abilityDraftAvailability: 'unknown',
    trigger: { event: 'ability_cast' },
    effects: [],
    evidence,
    ...overrides,
  }
}

describe('auditMechanicFactDependencies', () => {
  it('resolves relationship and condition declarations to every matching ability fact', () => {
    const source = fact('source-base', 'source_ability')
    const sourceVariant = fact('source-scepter', 'source_ability', {
      source: { kind: 'ability_variant', name: 'source_ability', variantId: 'source_scepter' },
    })
    const dependent = fact('dependent', 'dependent_ability', {
      relationships: [{ kind: 'requires', targetAbilityName: 'source_ability' }],
      conditions: [
        { kind: 'ability', abilityName: 'source_ability', state: 'required' },
        { kind: 'ability', abilityName: 'unrelated_ability', state: 'excluded' },
      ],
    })
    const conditionOnly = fact('condition-only', 'condition_only', {
      conditions: [{ kind: 'ability', abilityName: 'missing_ability', state: 'required' }],
      relationships: [
        { kind: 'excludes_reset', targetAbilityName: 'ignored_reset_target' },
        { kind: 'conflicts_with', targetAbilityName: 'ignored_conflict_target' },
      ],
    })

    const result = auditMechanicFactDependencies({
      schemaVersion: MECHANIC_FACT_SCHEMA_VERSION,
      facts: [source, sourceVariant, dependent, conditionOnly],
    })

    expect(result.referenceCount).toBe(2)
    expect(result.resolvedReferenceCount).toBe(1)
    expect(result.unresolvedReferenceCount).toBe(1)
    expect(result.references).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          dependentFactId: 'dependent',
          dependentAbilityName: 'dependent_ability',
          requiredAbilityName: 'source_ability',
          sourceFactIds: ['source-base', 'source-scepter'],
          referencePaths: ['facts[2].conditions[0]', 'facts[2].relationships[0]'],
        }),
        expect.objectContaining({
          dependentFactId: 'condition-only',
          requiredAbilityName: 'missing_ability',
          sourceFactIds: [],
          referencePaths: ['facts[3].conditions[0]'],
        }),
      ]),
    )
    expect(result.missingSourceAbilityNames).toEqual(['missing_ability'])
  })

  it('audits every dependency in the canonical dataset and exposes unresolved source ability facts', () => {
    const result = auditMechanicFactDependencies(dataset)

    expect(result).toMatchObject({
      referenceCount: 30,
      resolvedReferenceCount: 9,
      unresolvedReferenceCount: 21,
    })
    expect(result.missingSourceAbilityNames).toEqual([
      'abaddon_death_coil',
      'axe_battle_hunger',
      'bounty_hunter_jinada',
      'dark_willow_bramble_maze',
      'drow_ranger_frost_arrows',
      'earthshaker_aftershock',
      'elder_titan_ancestral_spirit',
      'faceless_void_time_lock',
      'gyrocopter_rocket_barrage',
      'luna_lucent_beam',
      'medusa_stone_gaze',
      'mirana_starfall',
      'pangolier_swashbuckle',
      'shadow_shaman_mass_serpent_ward',
      'slardar_amplify_damage',
      'spectre_spectral_dagger',
      'spirit_breaker_greater_bash',
      'ursa_enrage',
      'winter_wyvern_splinter_blast',
    ])
    expect(
      result.unresolvedReferences.every((reference) => reference.sourceFactIds.length === 0),
    ).toBe(true)
  })

  it('keeps multiple source facts for one required ability individually addressable', () => {
    const result = auditMechanicFactDependencies(dataset)
    const chaosKnight = result.references.find(
      (reference) =>
        reference.dependentFactId === 'chaos_knight_chaos_bolt:0:illusion' &&
        reference.requiredAbilityName === 'chaos_knight_phantasm',
    )
    const bristleback = result.references.find(
      (reference) =>
        reference.dependentFactId === 'bristleback_bristleback:0:ability_dependency' &&
        reference.requiredAbilityName === 'bristleback_quill_spray',
    )

    expect(chaosKnight?.sourceFactIds).toEqual([
      'chaos_knight_phantasm:0:illusion',
      'chaos_knight_phantasm:1:illusion',
    ])
    expect(bristleback?.sourceFactIds).toEqual([
      'bristleback_quill_spray:0:ability_dependency',
      'bristleback_quill_spray:1:damage',
    ])
  })
})
