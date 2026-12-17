import { describe, expect, it } from 'vitest'
import { buildMechanicMigrationInventory } from '@core/domain/mechanic-migration-inventory'
import { buildStatusMechanicsInventory } from '@core/domain/status-mechanics-inventory'

function countBy(values: readonly string[]): Record<string, number> {
  return values.reduce<Record<string, number>>((counts, value) => {
    counts[value] = (counts[value] ?? 0) + 1
    return counts
  }, {})
}

describe('status mechanics inventory', () => {
  it('flattens every current status record while retaining fact-level provenance', () => {
    const inventory = buildStatusMechanicsInventory()

    expect(inventory.statusBearingFactCount).toBe(19)
    expect(inventory.statusCount).toBe(36)
    expect(inventory.distinctStatusIdCount).toBe(23)
    expect(inventory.statuses).toHaveLength(36)

    expect(countBy(inventory.statuses.map(({ status }) => status.disposition))).toEqual({
      debuff: 31,
      buff: 5,
    })
    expect(countBy(inventory.statuses.map(({ statusTargetTeam }) => statusTargetTeam))).toEqual({
      enemy: 26,
      ally: 4,
      omitted: 6,
    })
    expect(countBy(inventory.statuses.map(({ dispel }) => dispel))).toEqual({
      strong: 11,
      unknown: 6,
      death_only: 1,
      omitted: 18,
    })
    expect(
      countBy(inventory.statuses.map(({ debuffImmunity }) => debuffImmunity)),
    ).toEqual({
      blocked: 15,
      pierces: 2,
      omitted: 19,
    })
    expect(countBy(inventory.statuses.map(({ targetScope }) => targetScope))).toEqual({
      enemies_in_area: 7,
      primary_target: 23,
      units_in_path: 1,
      omitted: 4,
      self: 1,
    })
  })

  it('distinguishes explicit unknown values from omitted values and preserves parent fallback', () => {
    const inventory = buildStatusMechanicsInventory()
    const oracleRoot = inventory.statuses.find(
      ({ abilityName, status }) =>
        abilityName === 'oracle_fortunes_end' && status.id === 'oracle_fortunes_end',
    )
    const stickyNapalmSlow = inventory.statuses.find(
      ({ abilityName, status }) =>
        abilityName === 'batrider_sticky_napalm' && status.type === 'movement_slow',
    )

    expect(oracleRoot?.dispel).toBe('unknown')
    expect(stickyNapalmSlow?.dispel).toBe('omitted')
    expect(stickyNapalmSlow?.status).not.toHaveProperty('dispel')
    expect(stickyNapalmSlow?.statusTargetTeam).toBe('omitted')
    expect(stickyNapalmSlow?.mechanicTargetTeam).toBe('enemy')
    expect(stickyNapalmSlow?.effectiveTargetTeam).toBe('enemy')
  })

  it('records all exact and type-level status consumer selectors in the source registry', () => {
    const inventory = buildStatusMechanicsInventory()

    expect(inventory.relationshipCount).toBe(3)
    expect(
      inventory.relationships.map(({ abilityName, selectorKind, interaction }) => ({
        abilityName,
        selectorKind,
        statusId: 'statusId' in interaction ? interaction.statusId : null,
        statusType: 'statusType' in interaction ? interaction.statusType : null,
      })),
    ).toEqual([
      { abilityName: 'axe_counter_helix', selectorKind: 'id', statusId: 'berserkers_call_taunt', statusType: null },
      { abilityName: 'axe_counter_helix', selectorKind: 'id', statusId: 'troll_warlord_whirling_axes_blind', statusType: null },
      { abilityName: 'bristleback_quill_spray', selectorKind: 'type', statusId: null, statusType: 'armor_reduction' },
    ])
  })

  it('keeps dispel abilities separate from statuses they may also apply', () => {
    const inventory = buildStatusMechanicsInventory()

    expect(inventory.dispelFactCount).toBe(3)
    expect(
      inventory.dispelMechanics.map(({ abilityName, targetTeam, strength }) => ({
        abilityName,
        targetTeam,
        strength,
      })),
    ).toEqual([
      {
        abilityName: 'abaddon_aphotic_shield',
        targetTeam: 'ally',
        strength: 'strong',
      },
      {
        abilityName: 'oracle_fortunes_end',
        targetTeam: 'ally_or_enemy',
        strength: 'basic',
      },
      {
        abilityName: 'legion_commander_press_the_attack',
        targetTeam: 'ally',
        strength: 'strong',
      },
    ])
  })

  it('exposes the detailed status inventory through the central migration report', () => {
    const inventory = buildMechanicMigrationInventory()

    expect(inventory.statusMechanics.statusCount).toBe(36)
    expect(inventory.statusMechanics.relationshipCount).toBe(3)
    expect(inventory.statusMechanics.dispelFactCount).toBe(3)
  })
})
