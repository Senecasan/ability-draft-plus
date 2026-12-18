import { describe, expect, it } from 'vitest'
import {
  buildRoleShiftCoverage,
  getRoleShiftCoverageStatus,
} from '@core/domain/role-shift-coverage'

const row = (gpmShift: number | null): { gpmShift: number | null } => ({ gpmShift })

describe('role shift data coverage', () => {
  it('keeps an empty seed database explicitly unavailable', () => {
    const coverage = buildRoleShiftCoverage([], [])

    expect(coverage).toEqual({
      abilityRows: 0,
      abilityRowsWithGpmShift: 0,
      heroRows: 0,
      heroRowsWithGpmShift: 0,
    })
    expect(getRoleShiftCoverageStatus(coverage)).toBe('unavailable')
  })

  it('counts populated GPM shifts without treating missing values as zero', () => {
    const coverage = buildRoleShiftCoverage(
      [row(0.2), row(null), row(-0.1)],
      [row(null), row(0.3)],
    )

    expect(coverage).toEqual({
      abilityRows: 3,
      abilityRowsWithGpmShift: 2,
      heroRows: 2,
      heroRowsWithGpmShift: 1,
    })
    expect(getRoleShiftCoverageStatus(coverage)).toBe('partial')
  })

  it('reports complete only when all ability and hero rows have shift values', () => {
    const coverage = buildRoleShiftCoverage([row(0), row(0.1)], [row(-0.2)])

    expect(getRoleShiftCoverageStatus(coverage)).toBe('ready')
  })

  it('distinguishes an uninitialized store from an unavailable data set', () => {
    expect(getRoleShiftCoverageStatus(null)).toBe('checking')
  })
})
