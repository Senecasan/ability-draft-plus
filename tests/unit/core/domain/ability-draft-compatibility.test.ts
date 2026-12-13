import { describe, expect, it } from 'vitest'
import { ABILITY_DRAFT_COMPATIBILITY } from '@core/domain/ability-draft-compatibility'

describe('ABILITY_DRAFT_COMPATIBILITY', () => {
  it('uses unique stable IDs and Valve evidence for every record', () => {
    const ids = ABILITY_DRAFT_COMPATIBILITY.map((record) => record.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ABILITY_DRAFT_COMPATIBILITY.every((record) => record.mode === 'ability_draft')).toBe(true)
    expect(ABILITY_DRAFT_COMPATIBILITY.every((record) => record.confidence === 'official_patch_note')).toBe(
      true,
    )
    expect(ABILITY_DRAFT_COMPATIBILITY.every((record) => record.sourceUrl.includes('dota2.com'))).toBe(
      true,
    )
  })

  it('keeps bug-fix records separate from current draft rules', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY.filter((record) => record.status === 'historical_fix').length).toBeGreaterThan(0)
    expect(ABILITY_DRAFT_COMPATIBILITY.filter((record) => record.status === 'current_rule').length).toBeGreaterThan(0)
  })

  it('records known shard grants and Troll Whirling Axes mutual exclusion', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'ogre-ignite-fire-shield',
          relatedAbility: 'Fire Shield',
          requirement: 'aghanims_shard',
        }),
        expect.objectContaining({
          id: 'troll-whirling-axes-mutual-exclusion',
          kind: 'mutual_exclusion',
        }),
      ]),
    )
  })
})
