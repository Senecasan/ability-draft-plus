import type { AbilityShiftRow } from '@core/database/repositories/ability-repository'
import type { RoleShiftCoverage } from '@shared/types/app-store'

// @DEV-GUIDE: Reports the real Windrun shift-data coverage used by role scoring.
// This is diagnostic only: a missing value stays unknown and is never synthesized.
// The scan processor keeps its existing fail-closed gate when no ability GPM shifts exist.

export type RoleShiftCoverageStatus = 'checking' | 'unavailable' | 'partial' | 'ready'

type GpmShiftRow = Pick<AbilityShiftRow, 'gpmShift'>

export function buildRoleShiftCoverage(
  abilityRows: readonly GpmShiftRow[],
  heroRows: readonly GpmShiftRow[],
): RoleShiftCoverage {
  return {
    abilityRows: abilityRows.length,
    abilityRowsWithGpmShift: abilityRows.filter((row) => row.gpmShift !== null).length,
    heroRows: heroRows.length,
    heroRowsWithGpmShift: heroRows.filter((row) => row.gpmShift !== null).length,
  }
}

export function getRoleShiftCoverageStatus(
  coverage: RoleShiftCoverage | null,
): RoleShiftCoverageStatus {
  if (coverage === null) return 'checking'
  if (coverage.abilityRowsWithGpmShift === 0) return 'unavailable'

  const abilitiesComplete = coverage.abilityRowsWithGpmShift === coverage.abilityRows
  const heroesComplete = coverage.heroRowsWithGpmShift === coverage.heroRows
  return abilitiesComplete && heroesComplete ? 'ready' : 'partial'
}
