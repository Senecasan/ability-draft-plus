import { describe, expect, it } from 'vitest'
import { ABILITY_DRAFT_COMPATIBILITY } from '@core/domain/ability-draft-compatibility'

describe('ABILITY_DRAFT_COMPATIBILITY', () => {
  it('uses unique stable IDs and labels evidence provenance accurately', () => {
    const ids = ABILITY_DRAFT_COMPATIBILITY.map((record) => record.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ABILITY_DRAFT_COMPATIBILITY.every((record) => record.mode === 'ability_draft')).toBe(true)

    const official = ABILITY_DRAFT_COMPATIBILITY.filter(
      (record) => record.confidence === 'official_patch_note',
    )
    expect(official.length).toBeGreaterThan(0)
    expect(official.every((record) => record.sourceUrl.includes('dota2.com'))).toBe(true)

    const community = ABILITY_DRAFT_COMPATIBILITY.filter(
      (record) => record.confidence === 'community_patch_report',
    )
    expect(community).toHaveLength(8)
    expect(
      community.every(
        (record) =>
          record.sourcePatch === 'December 2026 Ability Draft update' &&
          record.sourceUrl ===
            'https://www.reddit.com/r/Abilitydraft/comments/1yhie2f/ability_draft_updates_in_last_patch/' &&
          record.verificationStatus === 'needs_retest',
      ),
    ).toBe(true)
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

  it('records the December 2026 draft-pool additions without promoting Bex sub-abilities', () => {
    const additions = ABILITY_DRAFT_COMPATIBILITY.filter(
      (record) => record.kind === 'draft_pool_addition',
    ).map((record) => record.sourceAbility)

    expect(additions).toEqual(
      expect.arrayContaining([
        'Bex & Bogg — Cosmic Horrors',
        'Bex & Bogg — Eldritch Grasp',
        'Bex & Bogg — Shriek of Shuggoth',
        'Bex & Bogg — The Howling Mass',
        'Ogre Magi — Multicast',
      ]),
    )
    expect(additions).not.toEqual(
      expect.arrayContaining([
        'Bex & Bogg — Mouth of Madness',
        'Bex & Bogg — Engorge',
        'Bex & Bogg — Tendril from Beyond',
      ]),
    )
  })

  it('records the December 2026 Shard/Scepter side grants', () => {
    expect(ABILITY_DRAFT_COMPATIBILITY).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'undying-flesh-golem-zombie-bite-shard-grant',
          relatedAbility: 'Zombie Bite',
          requirement: 'aghanims_shard',
        }),
        expect.objectContaining({
          id: 'techies-proximity-mines-minefield-sign-scepter-grant',
          relatedAbility: 'Minefield Sign',
          requirement: 'aghanims_scepter',
        }),
        expect.objectContaining({
          id: 'clinkz-skeleton-walk-burning-army-scepter-grant',
          relatedAbility: 'Burning Army',
          requirement: 'aghanims_scepter',
        }),
      ]),
    )
  })

})
