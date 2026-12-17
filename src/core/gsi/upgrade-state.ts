import type { UpgradeKind } from '../domain/ability-tags'
import { gsiSnapshotMode } from './parser'
import type { GsiSnapshot } from './types'

/**
 * Return a complete owned-upgrade snapshot for the local player.
 *
 * Dota's playing-mode local hero block reports both Aghanim flags explicitly.
 * A false flag is known absence; a missing flag, spectator snapshot or stale
 * connection is unknown. Spectator rows are deliberately not attributed to the
 * local drafter.
 */
export function getLocalOwnedUpgrades(
  snapshot: GsiSnapshot | null,
  connected: boolean,
): readonly UpgradeKind[] | undefined {
  if (!connected || !snapshot || gsiSnapshotMode(snapshot) !== 'playing') return undefined

  const live = snapshot.localPlayer?.live
  if (
    typeof live?.hasShard !== 'boolean' ||
    typeof live.hasScepter !== 'boolean'
  ) {
    return undefined
  }

  const owned: UpgradeKind[] = []
  if (live.hasShard) owned.push('shard')
  if (live.hasScepter) owned.push('scepter')
  return owned
}
