import { isUnidentifiedModel } from './hero-identification'
import { heroNameToken } from './own-row-detection'

/** One picked hero model attributed to the player who drafted it. */
export interface ModelAssignment {
  /** Pool hero row (model tile order). */
  poolHeroOrder: number
  /** Player index 0-9 (scan convention). */
  playerIndex: number
}

export interface GsiModelAssignmentInput {
  /** Identified model tiles from the draft pool. */
  poolModels: readonly {
    heroOrder: number
    heroName: string | null
    dbHeroId: number | null
  }[]
  /** GSI model names paired with their already-correlated visual draft rows. */
  players: readonly {
    playerIndex: number
    heroName: string
  }[]
}

/**
 * Resolve spectate/replay GSI hero names to pool model tiles.
 *
 * Unlike card OCR, GSI provides the authoritative hero name directly, so an
 * unidentified pool tile is never guessed by elimination. Both the player row
 * and pool tile must resolve one-to-one; conflicting or duplicate observations
 * are dropped rather than arbitrarily assigned.
 */
export function resolveGsiModelAssignments(
  input: GsiModelAssignmentInput,
): ModelAssignment[] {
  const modelsByToken = new Map<string, number[]>()
  const orderCounts = new Map<number, number>()

  for (const model of input.poolModels) {
    if (
      !Number.isInteger(model.heroOrder) ||
      model.heroOrder < 0 ||
      model.heroOrder > 11
    ) {
      continue
    }
    orderCounts.set(model.heroOrder, (orderCounts.get(model.heroOrder) ?? 0) + 1)
    if (
      model.dbHeroId === null ||
      model.heroName === null ||
      isUnidentifiedModel(model.heroName)
    ) {
      continue
    }
    const token = heroNameToken(model.heroName)
    if (token.length === 0) continue
    const orders = modelsByToken.get(token) ?? []
    orders.push(model.heroOrder)
    modelsByToken.set(token, orders)
  }

  const candidates: ModelAssignment[] = []
  for (const player of input.players) {
    if (
      !Number.isInteger(player.playerIndex) ||
      player.playerIndex < 0 ||
      player.playerIndex > 9
    ) {
      continue
    }
    const token = heroNameToken(player.heroName)
    if (token.length === 0) continue
    const orders = modelsByToken.get(token) ?? []
    if (orders.length !== 1 || orderCounts.get(orders[0]) !== 1) continue
    candidates.push({
      poolHeroOrder: orders[0],
      playerIndex: player.playerIndex,
    })
  }

  const playerCounts = new Map<number, number>()
  const poolCounts = new Map<number, number>()
  for (const candidate of candidates) {
    playerCounts.set(candidate.playerIndex, (playerCounts.get(candidate.playerIndex) ?? 0) + 1)
    poolCounts.set(candidate.poolHeroOrder, (poolCounts.get(candidate.poolHeroOrder) ?? 0) + 1)
  }

  return candidates
    .filter(
      (candidate) =>
        playerCounts.get(candidate.playerIndex) === 1 &&
        poolCounts.get(candidate.poolHeroOrder) === 1,
    )
    .sort((a, b) => a.poolHeroOrder - b.poolHeroOrder)
}
