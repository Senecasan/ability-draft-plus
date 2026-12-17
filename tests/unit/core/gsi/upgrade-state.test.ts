import { describe, expect, it } from 'vitest'
import { parseGsiPayload } from '@core/gsi/parser'
import { getLocalOwnedUpgrades } from '@core/gsi/upgrade-state'

describe('getLocalOwnedUpgrades', () => {
  it('returns owned upgrades from a complete local playing snapshot', () => {
    const snapshot = parseGsiPayload({
      player: { name: 'LocalHero' },
      hero: { aghanims_shard: true, aghanims_scepter: false },
    })

    expect(getLocalOwnedUpgrades(snapshot, true)).toEqual(['shard'])
  })

  it('treats two explicit false flags as a known empty snapshot', () => {
    const snapshot = parseGsiPayload({
      player: { name: 'LocalHero' },
      hero: { aghanims_shard: false, aghanims_scepter: false },
    })

    expect(getLocalOwnedUpgrades(snapshot, true)).toEqual([])
  })

  it('keeps an incomplete local upgrade payload unknown', () => {
    const snapshot = parseGsiPayload({
      player: { name: 'LocalHero' },
      hero: { aghanims_shard: true },
    })

    expect(getLocalOwnedUpgrades(snapshot, true)).toBeUndefined()
  })

  it('keeps disconnected and missing snapshots unknown', () => {
    const snapshot = parseGsiPayload({
      player: { name: 'LocalHero' },
      hero: { aghanims_shard: true, aghanims_scepter: true },
    })

    expect(getLocalOwnedUpgrades(snapshot, false)).toBeUndefined()
    expect(getLocalOwnedUpgrades(null, false)).toBeUndefined()
  })

  it('does not attribute spectator rows to the local player', () => {
    const snapshot = parseGsiPayload({
      player: { team2: { player0: { name: 'Alice' } } },
      hero: {
        team2: {
          player0: {
            name: 'npc_dota_hero_slardar',
            aghanims_shard: true,
            aghanims_scepter: true,
          },
        },
      },
    })

    expect(getLocalOwnedUpgrades(snapshot, true)).toBeUndefined()
  })
})
