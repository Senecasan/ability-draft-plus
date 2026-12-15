# Pair-synergy sample-size calibration

The scraper now stores the raw Windrun pair winrate and numPicks, while
synergyIncrease is calibrated before it is written to the pair tables. The
calibrated lift is what OP/Trap thresholds and the streamer draft score consume.

## Model

For each pair, the observed lift is

    d = pairWinrate - (componentWinrateA + componentWinrateB) / 2

The null pair rate is p0, the average component winrate, and the pair sample
size is n = numPicks. A zero-centred Gaussian random-effects prior is used
for the true lift, with between-pair variance tau². Approximate binomial
sampling variance for that pair is v = p0(1 - p0) / n.

The posterior mean lift is

    dPosterior = d * tau² / (tau² + v)

The scraper estimates tau² by method of moments from the current Windrun
snapshot, separately for ability–ability and hero–ability pairs:

    tau² = max(0, mean(d²) - mean(v))

This avoids choosing an arbitrary fixed pseudo-count. High-sample pairs retain
more of their observed lift; low-sample pairs are pulled more strongly toward
zero. Raw synergyWinrate remains unchanged for display, while calibrated
synergyIncrease drives scoring and OP/Trap classification.

## Fallbacks and limitations

- If fewer than two usable rows are available to estimate a group prior, raw
  lifts are preserved for that group.
- Rows with unknown or invalid numPicks are preserved as-is for backwards
  compatibility. Existing installations therefore become calibrated after a
  successful scrape populates the new pair sample-size columns.
- This is an empirical-Bayes reliability adjustment, not proof of causal
  interaction. Ability pairs are not independent (many share the same ability),
  and the component-average null baseline is an approximation. Patch-held-out
  validation is still required before treating calibrated lifts as predictive
  probabilities.

## Reproducing the source audit

Run npm run data:synergy-sample-audit in an environment configured with
CLIENT_TAG in .env, or provide the repository's CLIENT_TAG Actions secret to
the dedicated Windrun synergy sample audit workflow. The report includes
separate numPicks quantiles and histograms for both pair types, plus the same
approximate between-pair variance estimate used by the scraper.
