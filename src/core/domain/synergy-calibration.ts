/**
 * Empirical-Bayes calibration for Windrun pair win-rate lifts.
 *
 * Each pair's raw lift is the observed pair winrate minus the average component
 * winrate. We model true pair lifts as zero-centred random effects with variance
 * tau². The observation noise under the pair's null baseline p0 is approximated
 * by p0(1-p0)/n. The posterior mean is therefore:
 *
 *   liftPosterior = liftObserved * tau² / (tau² + p0(1-p0)/n)
 *
 * tau² is estimated by method of moments across the current pair snapshot:
 *
 *   tau² = max(0, mean(liftObserved²) - mean(p0(1-p0)/n))
 *
 * Separate snapshots are calibrated for ability-ability and hero-ability pairs.
 * This is a conservative reliability adjustment, not a causal estimate.
 */

export interface PairLiftObservation {
  /** Average component winrate used as the null pair baseline; null when unknown. */
  expectedWinrate: number | null
  /** Raw Windrun pair winrate. */
  observedWinrate: number
  /** Number of Windrun games represented by the pair. */
  numPicks: number
}

/**
 * Estimate between-pair lift variance after subtracting approximate binomial
 * sampling noise. Returns null when fewer than two usable rows exist; callers
 * should then preserve the raw lift rather than pretend a prior was estimated.
 */
export function estimatePairLiftPriorVariance(
  observations: PairLiftObservation[],
): number | null {
  const valid = observations.filter(
    (row) =>
      row.expectedWinrate !== null &&
      Number.isFinite(row.expectedWinrate) &&
      row.expectedWinrate >= 0 &&
      row.expectedWinrate <= 1 &&
      Number.isFinite(row.observedWinrate) &&
      row.observedWinrate >= 0 &&
      row.observedWinrate <= 1 &&
      Number.isFinite(row.numPicks) &&
      row.numPicks > 0,
  )

  if (valid.length < 2) return null

  let squaredLiftTotal = 0
  let samplingVarianceTotal = 0

  for (const row of valid) {
    const expected = row.expectedWinrate as number
    const observedLift = row.observedWinrate - expected
    squaredLiftTotal += observedLift ** 2
    samplingVarianceTotal += (expected * (1 - expected)) / row.numPicks
  }

  const meanSquaredLift = squaredLiftTotal / valid.length
  const meanSamplingVariance = samplingVarianceTotal / valid.length
  return Math.max(0, meanSquaredLift - meanSamplingVariance)
}

/**
 * Shrink one raw lift toward zero according to its sampling uncertainty.
 *
 * Legacy rows with unknown sample counts, unknown baselines, or no estimated
 * group prior are left unchanged until the next successful Windrun scrape.
 */
export function calibratePairSynergyIncrease(
  observedLift: number,
  expectedWinrate: number | null,
  numPicks: number,
  priorVariance: number | null,
): number {
  if (
    priorVariance === null ||
    !Number.isFinite(priorVariance) ||
    priorVariance < 0 ||
    expectedWinrate === null ||
    !Number.isFinite(expectedWinrate) ||
    expectedWinrate < 0 ||
    expectedWinrate > 1 ||
    !Number.isFinite(numPicks) ||
    numPicks <= 0 ||
    !Number.isFinite(observedLift)
  ) {
    return observedLift
  }

  const samplingVariance = (expectedWinrate * (1 - expectedWinrate)) / numPicks
  const totalVariance = priorVariance + samplingVariance
  if (totalVariance <= 0) return observedLift

  const reliability = priorVariance / totalVariance
  return observedLift * reliability
}
