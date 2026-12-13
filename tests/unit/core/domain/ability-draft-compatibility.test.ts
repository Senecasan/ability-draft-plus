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

  it('keeps documented rules separate from historical fixes and marks them for retest', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY.filter((record) => record.status === 'historical_fix').length).toBeGreaterThan(0)
    expect(ABILITY_DRAFT_COMPATIBILITY.filter((record) => record.status === 'documented_rule').length).toBeGreaterThan(0)
    expect(ABILITY_DRAFT_COMPATIBILITY.filter((record) => record.status === 'documented_rule').every((record) => record.verificationStatus === 'needs_retest')).toBe(true)
  })

  it('includes official 7.41d Ability Draft fixes', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'forge-spirit-starting-level-fix',
          sourcePatch: '7.41d',
          status: 'historical_fix',
        }),
        expect.objectContaining({
          id: 'brewmaster-old-scepter-draft-pool-fix',
          sourcePatch: '7.41d',
          status: 'historical_fix',
        }),
      ]),
    )
  })

  it('records Troll Berserker’s Rage as draftable', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceAbility: "Troll Warlord Berserker's Rage",
          kind: 'draft_pool_addition',
        }),
      ]),
    )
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
