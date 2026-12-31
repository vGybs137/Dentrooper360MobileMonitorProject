import { DETECTION_METHOD, REGRESSION_STATE, regressionRule } from "./contracts.js";

/**
 * Regression evaluation.
 *
 * Deliberately simple and explicit: a threshold shift between a baseline value
 * and an observed value, gated by a minimum sample size. It is not a
 * significance test, so nothing here claims statistical confidence — the
 * method label says exactly what was done.
 */
export function evaluateRegression({ metric, baseline, observed, sampleSize, minSamples, thresholdPct, direction }) {
  const rule = regressionRule(metric);
  const resolvedDirection = direction ?? rule?.direction ?? "higher_is_worse";
  const minimum = minSamples ?? rule?.minSamples ?? 30;
  const threshold = thresholdPct ?? rule?.thresholdPct ?? 20;

  const unusable = baseline === null || baseline === undefined || observed === null || observed === undefined;
  if (unusable || !Number.isFinite(baseline) || !Number.isFinite(observed) || sampleSize < minimum) {
    return {
      state: REGRESSION_STATE.INSUFFICIENT,
      baseline: Number.isFinite(baseline) ? baseline : null,
      observed: Number.isFinite(observed) ? observed : null,
      absoluteChange: null,
      percentageChange: null,
      sampleSize,
      minSamples: minimum,
      thresholdPct: threshold,
      meetsMinimum: sampleSize >= minimum,
      method: DETECTION_METHOD.INSUFFICIENT,
    };
  }

  const absoluteChange = observed - baseline;
  const percentageChange = baseline === 0 ? null : (absoluteChange / Math.abs(baseline)) * 100;
  const regressed = resolvedDirection === "lower_is_worse" ? percentageChange !== null && percentageChange <= -threshold : percentageChange !== null && percentageChange >= threshold;

  return {
    state: regressed ? REGRESSION_STATE.DETECTED : REGRESSION_STATE.WITHIN,
    baseline,
    observed,
    absoluteChange,
    percentageChange,
    sampleSize,
    minSamples: minimum,
    thresholdPct: threshold,
    meetsMinimum: true,
    method: DETECTION_METHOD.THRESHOLD,
  };
}

/** Applies the rule set to a list of candidates and keeps every verdict. */
export function evaluateAll(candidates) {
  return candidates.map((candidate) => ({ ...candidate, ...evaluateRegression(candidate) }));
}