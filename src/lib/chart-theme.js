/**
 * Chart tokens. Fixed hex values chosen to stay legible on both the light and
 * dark surfaces, so charts do not need to re-mount when the theme changes.
 */

export const CHART_COLORS = {
  blue: "#3b82f6",
  teal: "#14b8a6",
  amber: "#f59e0b",
  red: "#ef4444",
  violet: "#8b5cf6",
  slate: "#94a3b8",
  green: "#22c55e",
  cyan: "#06b6d4",
};

export const SERIES_COLORS = {
  requests: CHART_COLORS.blue,
  errors: CHART_COLORS.red,
  p50: CHART_COLORS.teal,
  p95: CHART_COLORS.amber,
  p99: CHART_COLORS.violet,
  success: CHART_COLORS.green,
  failed: CHART_COLORS.red,
  records: CHART_COLORS.cyan,
  authSuccess: CHART_COLORS.blue,
  authFailure: CHART_COLORS.red,
};

export const HEALTH_COLORS = {
  healthy: CHART_COLORS.green,
  degraded: CHART_COLORS.amber,
  unhealthy: CHART_COLORS.red,
  unreachable: CHART_COLORS.violet,
  unknown: CHART_COLORS.slate,
};

export const SEVERITY_COLORS = {
  debug: CHART_COLORS.slate,
  information: CHART_COLORS.blue,
  warning: CHART_COLORS.amber,
  error: CHART_COLORS.red,
  critical: CHART_COLORS.violet,
};

export const AXIS_TICK = { fill: "#8b8f9a", fontSize: 11 };
export const GRID_STROKE = "rgba(148, 163, 184, 0.16)";
export const CHART_MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };