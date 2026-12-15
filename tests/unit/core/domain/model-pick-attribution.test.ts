import { describe, expect, it } from 'vitest'
import { resolveGsiModelAssignments } from '@core/domain/model-pick-attribution'

function poolModel(
  heroOrder: number,
  heroName: string | null,
  dbHeroId: number | null = heroName === null ? null : heroOrder + 1,
) {
  return { heroOrder, heroName, dbHeroId }
}

describe('resolveGsiModelAssignments', () => {
  it('resolves exact GSI hero names to unique pool tiles and player rows', () => {
    const assignments = resolveGsiModelAssignments({
      poolModels: [
        poolModel(2, 'drowranger'),
        poolModel(0, 'zeus'),
        poolModel(3, 'phantom_lancer'),
      ],
      players: [
        { playerIndex: 5, heroName: 'phantom_lancer' },
        { playerIndex: 0, heroName: 'zuus' },
        { playerIndex: 3, heroName: 'drow_ranger' },
        { playerIndex: 1, heroName: 'not_in_pool' },
      ],
    })

    expect(assignments).toEqual([
      { poolHeroOrder: 0, playerIndex: 0 },
      { poolHeroOrder: 2, playerIndex: 3 },
      { poolHeroOrder: 3, playerIndex: 5 },
    ])
  })

  it('does not guess an unidentified or unmatched pool tile', () => {
    const assignments = resolveGsiModelAssignments({
      poolModels: [
        poolModel(0, 'lina'),
        poolModel(1, 'unknown_model_1'),
        poolModel(2, null),
      ],
      players: [
        { playerIndex: 0, heroName: 'lina' },
        { playerIndex: 1, heroName: 'crystal_maiden' },
        { playerIndex: 2, heroName: 'unknown_model_1' },
      ],
    })

    expect(assignments).toEqual([{ poolHeroOrder: 0, playerIndex: 0 }])
  })

  it('rejects duplicate pool identities, duplicate player claims, and duplicate tile claims', () => {
    const duplicatePoolIdentity = resolveGsiModelAssignments({
      poolModels: [poolModel(0, 'zeus'), poolModel(1, 'zuus')],
      players: [{ playerIndex: 0, heroName: 'zeus' }],
    })
    expect(duplicatePoolIdentity).toEqual([])

    const duplicatePlayerClaim = resolveGsiModelAssignments({
      poolModels: [poolModel(0, 'lina'), poolModel(1, 'drowranger')],
      players: [
        { playerIndex: 0, heroName: 'lina' },
        { playerIndex: 0, heroName: 'drow_ranger' },
      ],
    })
    expect(duplicatePlayerClaim).toEqual([])

    const duplicateTileClaim = resolveGsiModelAssignments({
      poolModels: [poolModel(0, 'lina')],
      players: [
        { playerIndex: 0, heroName: 'lina' },
        { playerIndex: 1, heroName: 'lina' },
      ],
    })
    expect(duplicateTileClaim).toEqual([])
  })

  it('ignores invalid seat and pool indices', () => {
    const assignments = resolveGsiModelAssignments({
      poolModels: [poolModel(-1, 'lina'), poolModel(12, 'zeus'), poolModel(2, 'drowranger')],
      players: [
        { playerIndex: -1, heroName: 'drow_ranger' },
        { playerIndex: 10, heroName: 'drow_ranger' },
        { playerIndex: 3, heroName: 'drow_ranger' },
      ],
    })

    expect(assignments).toEqual([{ poolHeroOrder: 2, playerIndex: 3 }])
  })
})
