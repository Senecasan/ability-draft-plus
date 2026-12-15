import { describe, expect, it } from 'vitest'
import {
  calibratePairSynergyIncrease,
  estimatePairLiftPriorVariance,
  type PairLiftObservation,
} from '@core/domain/synergy-calibration'

describe('estimatePairLiftPriorVariance', () => {
  it('returns null when the snapshot has fewer than two usable rows', () => {
    const observations: PairLiftObservation[] = [
      { expectedWinrate: 0.5, observedWinrate: 0.6, numPicks: 100 },
      { expectedWinrate: null, observedWinrate: 0.7, numPicks: 100 },
    ]
    expect(estimatePairLiftPriorVariance(observations)).toBeNull()
  })

  it('subtracts expected binomial noise from the observed second moment', () => {
    const observations: PairLiftObservation[] = [
      { expectedWinrate: 0.5, observedWinrate: 0.6, numPicks: 1000 },
      { expectedWinrate: 0.5, observedWinrate: 0.4, numPicks: 1000 },
    ]
    // Mean squared lift = 0.01; mean binomial variance = 0.00025.
    expect(estimatePairLiftPriorVariance(observations)).toBeCloseTo(0.00975)
  })

  it('never estimates a negative prior variance', () => {
    const observations: PairLiftObservation[] = [
      { expectedWinrate: 0.5, observedWinrate: 0.51, numPicks: 10 },
      { expectedWinrate: 0.5, observedWinrate: 0.49, numPicks: 10 },
    ]
    expect(estimatePairLiftPriorVariance(observations)).toBe(0)
  })
})

describe('calibratePairSynergyIncrease', () => {
  it('retains more lift for a larger sample size', () => {
    const lowSample = calibratePairSynergyIncrease(0.1, 0.5, 10, 0.01)
    const highSample = calibratePairSynergyIncrease(0.1, 0.5, 1000, 0.01)

    expect(lowSample).toBeCloseTo(0.1 * (0.01 / 0.035))
    expect(highSample).toBeCloseTo(0.1 * (0.01 / 0.01025))
    expect(highSample).toBeGreaterThan(lowSample)
  })

  it('shrinks toward zero when the snapshot estimates no between-pair lift variance', () => {
    expect(calibratePairSynergyIncrease(0.12, 0.5, 10, 0)).toBe(0)
  })

  it('preserves legacy values when sample size or a prior is unavailable', () => {
    expect(calibratePairSynergyIncrease(0.12, 0.5, 0, 0.01)).toBe(0.12)
    expect(calibratePairSynergyIncrease(0.12, null, 10, 0.01)).toBe(0.12)
    expect(calibratePairSynergyIncrease(0.12, 0.5, 10, null)).toBe(0.12)
  })
})
