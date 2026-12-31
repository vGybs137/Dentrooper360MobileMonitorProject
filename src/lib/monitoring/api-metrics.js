import { API_ENDPOINT_REGISTRY, HTTP_CLASS, endpointKey } from "./contracts.js";
import { SCENARIO_FACTORS } from "./metrics.js";
import { hash01, hashString } from "./random.js";

/**
 * HTTP outcome classification.
 *
 * A 4xx is not automatically a backend failure. Authentication (401),
 * authorization (403) and rate limiting (429) are their own outcomes because
 * they mean different things to whoever investigates them.
 */
export function classifyHttpStatus(status) {
  if (!Number.isFinite(status)) return HTTP_CLASS.SERVER_ERROR;
  if (status >= 500) return HTTP_CLASS.SERVER_ERROR;
  if (status === 401) return HTTP_CLASS.AUTHENTICATION;
  if (status === 403) return HTTP_CLASS.AUTHORIZATION;
  if (status === 429) return HTTP_CLASS.RATE_LIMITED;
  if (status >= 400) return HTTP_CLASS.CLIENT_ERROR;
  if (status >= 300) return HTTP_CLASS.REDIRECT;
  if (status >= 200) return HTTP_CLASS.SUCCESS;
  return HTTP_CLASS.SERVER_ERROR;
}

export function isBackendFailure(status) {
  return classifyHttpStatus(status) === HTTP_CLASS.SERVER_ERROR;
}

/** Nearest-rank percentile over raw samples. Never an average of percentiles. */
export function percentileFromSamples(values, ratio) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index];
}

export function summariseSamples(values) {
  const count = values?.length ?? 0;
  if (count === 0) return { count: 0, p50: 0, p95: 0, p99: 0, avg: 0, min: 0, max: 0 };
  const sum = values.reduce((total, value) => total + value, 0);
  return {
    count,
    p50: percentileFromSamples(values, 0.5),
    p95: percentileFromSamples(values, 0.95),
    p99: percentileFromSamples(values, 0.99),
    avg: sum / count,
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/**
 * A rate with an explicit numerator and denominator. Returns `null` when the
 * denominator is zero, so the UI can say "no samples" instead of showing 0%.
 */
export function ratePercent(numerator, denominator) {
  if (!denominator || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function factor(scenarioKey, metricKey) {
  return scenarioKey ? SCENARIO_FACTORS[scenarioKey]?.[metricKey] ?? 1 : 1;
}

/** The endpoint's own latency figures, scaled by the scenario and a stable wobble. */
export function endpointLatency(entry, { seed = 20260101, scenarioKey = null, at = Date.now() } = {}) {
  const wobble = 0.9 + hash01(seed ^ hashString(endpointKey(entry.route, entry.method)), Math.floor(at / 600_000)) * 0.22;
  return {
    p50: Math.round(entry.p50 * factor(scenarioKey, "api.latency.p50") * wobble),
    p95: Math.round(entry.p95 * factor(scenarioKey, "api.latency.p95") * wobble),
    p99: Math.round(entry.p99 * factor(scenarioKey, "api.latency.p99") * wobble),
  };
}

/**
 * Per-endpoint aggregates.
 *
 * Volume is distributed across the registry by weight; each endpoint keeps its
 * own latency profile and its own error mix. A global percentile is never
 * computed from these rows.
 */
export function endpointRows({ totalRequests, windowMs, seed = 20260101, scenarioKey = null, now = Date.now(), errorFactor = 1 }) {
  const totalWeight = API_ENDPOINT_REGISTRY.reduce((sum, entry) => sum + entry.weight, 0);
  const hours = Math.max(1 / 60, windowMs / 3_600_000);

  return API_ENDPOINT_REGISTRY.map((entry) => {
    const key = endpointKey(entry.route, entry.method);
    const hash = hashString(key);
    const share = entry.weight / totalWeight;
    const requests = Math.max(0, Math.round(totalRequests * share * (0.94 + hash01(seed ^ hash, 7) * 0.12)));
    const errorBias = 0.6 + hash01(seed ^ hash, 11) * 0.9;
    const serverRate = Math.min(18, (0.35 + hash01(seed ^ hash, 13) * 0.7) * errorBias * errorFactor);
    const clientRate = Math.min(22, (1.1 + hash01(seed ^ hash, 17) * 1.6) * errorBias);
    const authRate = entry.category === "identity" ? 2.4 : 0.4;
    const rateLimited = 0.2 + hash01(seed ^ hash, 19) * 0.6;
    const latency = endpointLatency(entry, { seed, scenarioKey, at: now });
    const serverErrors = Math.round((requests * serverRate) / 100);
    const lastRequestAt = now - Math.round(hash01(seed ^ hash, 23) * 12 * 60_000);
    const lastErrorAt = serverErrors > 0 ? now - Math.round(hash01(seed ^ hash, 29) * Math.min(windowMs, 6 * 3_600_000)) : null;

    return {
      key,
      route: entry.route,
      method: entry.method,
      category: entry.category,
      requests,
      requestsPerHour: round(requests / hours, 1),
      successRate: round(100 - serverRate - clientRate - authRate - rateLimited, 2),
      clientErrorRate: round(clientRate, 2),
      serverErrorRate: round(serverRate, 2),
      rateLimitedRate: round(rateLimited, 2),
      avgDurationMs: Math.round((latency.p50 * 0.62 + latency.p95 * 0.3 + latency.p99 * 0.08)),
      p50: latency.p50,
      p95: latency.p95,
      p99: latency.p99,
      lastRequestAt,
      lastErrorAt,
      serverErrors,
    };
  });
}

/** Status-class counts for a request population. */
export function statusClassCounts({ total, serverErrorRate = 0, clientErrorRate = 0, rateLimitedRate = 0, authRate = 0.6, redirectRate = 0.4 }) {
  const server = Math.round((total * serverErrorRate) / 100);
  const client = Math.round((total * clientErrorRate) / 100);
  const limited = Math.round((total * rateLimitedRate) / 100);
  const auth = Math.round((total * authRate) / 100);
  const redirect = Math.round((total * redirectRate) / 100);
  const success = Math.max(0, total - server - client - limited - auth - redirect);
  return {
    [HTTP_CLASS.SUCCESS]: success,
    [HTTP_CLASS.REDIRECT]: redirect,
    [HTTP_CLASS.CLIENT_ERROR]: client,
    [HTTP_CLASS.AUTHENTICATION]: auth,
    [HTTP_CLASS.AUTHORIZATION]: Math.round(auth * 0.18),
    [HTTP_CLASS.RATE_LIMITED]: limited,
    [HTTP_CLASS.SERVER_ERROR]: server,
  };
}

/** Error codes are an allowlist, never a stack trace or a message from a payload. */
export const API_ERROR_CODES = ["UNHANDLED_EXCEPTION", "DB_TIMEOUT", "DEPENDENCY_UNAVAILABLE", "VALIDATION_FAILED", "TOKEN_EXPIRED", "RATE_LIMIT_EXCEEDED"];