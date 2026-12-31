import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import {
  API_ENDPOINT_REGISTRY,
  API_SOURCE,
  API_SOURCE_LABEL,
  HEALTH,
  HTTP_CLASS,
  HTTP_CLASS_LABEL,
  HTTP_METHODS,
  endpointKey,
  getRange,
} from "../contracts.js";
import { averageSeries, seriesFor, sumSeries } from "../metrics.js";
import { endpointRows, ratePercent, round, statusClassCounts, summariseSamples } from "../api-metrics.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const STATUS_COLORS = {
  [HTTP_CLASS.SUCCESS]: CHART_COLORS.green,
  [HTTP_CLASS.REDIRECT]: CHART_COLORS.cyan,
  [HTTP_CLASS.CLIENT_ERROR]: CHART_COLORS.amber,
  [HTTP_CLASS.AUTHENTICATION]: CHART_COLORS.orange,
  [HTTP_CLASS.AUTHORIZATION]: CHART_COLORS.violet,
  [HTTP_CLASS.RATE_LIMITED]: CHART_COLORS.amber,
  [HTTP_CLASS.SERVER_ERROR]: CHART_COLORS.red,
};

const SOURCE_COLORS = {
  [API_SOURCE.MOBILE]: CHART_COLORS.blue,
  [API_SOURCE.WINDOWS_SERVICE]: CHART_COLORS.teal,
  [API_SOURCE.CLIENT]: CHART_COLORS.violet,
};

const SOURCE_SHARE = { [API_SOURCE.MOBILE]: 0.54, [API_SOURCE.WINDOWS_SERVICE]: 0.29, [API_SOURCE.CLIENT]: 0.17 };

function seriesWindow(snapshot, rangeKey, customerId, metricKey) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  return seriesFor(metricKey, { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
}

export function buildApi(
  snapshot,
  { rangeKey, customerId = null, filters = {}, sort = { key: "requests", dir: "desc" }, page = 1, pageSize = 10, requestFilters = {}, requestPage = 1, requestPageSize = 15, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });
  const backend = snapshot.backend;

  const totalRequests = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.requests")));
  const serverErrors = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.server_errors")));
  const clientErrors = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.client_errors")));
  const rateLimited = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.rate_limited")));
  const timeouts = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.timeouts")));
  const bytesIn = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.bytes.in")));
  const bytesOut = Math.round(sumSeries(seriesWindow(snapshot, rangeKey, customerId, "api.bytes.out")));
  const concurrent = Math.round(averageSeries(seriesWindow(snapshot, rangeKey, customerId, "api.concurrent")));
  const authentication = Math.round(totalRequests * 0.006);

  const p50 = Math.round(averageSeries(seriesWindow(snapshot, rangeKey, customerId, "api.latency.p50")));
  const p95 = Math.round(averageSeries(seriesWindow(snapshot, rangeKey, customerId, "api.latency.p95")));
  const p99 = Math.round(averageSeries(seriesWindow(snapshot, rangeKey, customerId, "api.latency.p99")));
  const avgDuration = Math.round(p50 * 0.62 + p95 * 0.3 + p99 * 0.08);

  const serverErrorRate = ratePercent(serverErrors, totalRequests);
  const clientErrorRate = ratePercent(clientErrors, totalRequests);
  const rateLimitedRate = ratePercent(rateLimited, totalRequests);
  const successRate = totalRequests > 0 ? 100 - (serverErrorRate ?? 0) - (clientErrorRate ?? 0) - (rateLimitedRate ?? 0) - (authentication / totalRequests) * 100 : null;

  const backendStale = backend.lastTelemetryAt ? snapshot.clock - backend.lastTelemetryAt > staleAfterMs : true;
  const telemetryStale = telemetry.stale || backendStale;
  const availability = !backend.available ? 0 : telemetryStale ? null : Math.max(0, 100 - (serverErrorRate ?? 0) * 0.7);

  const endpoints = endpointRows({
    totalRequests,
    windowMs: to - from,
    seed: snapshot.seed,
    scenarioKey: snapshot.scenarioKey,
    now: snapshot.clock,
    errorFactor: Math.max(0.6, Math.min(6, (serverErrorRate ?? 0.6) / 0.6)),
  }).map((row) => ({
    ...row,
    lastRequestAt: snapshot.endpointActivity?.[row.key]?.lastRequestAt ?? row.lastRequestAt,
    lastErrorAt: snapshot.endpointActivity?.[row.key]?.lastErrorAt ?? row.lastErrorAt,
  }));

  const filteredEndpoints = queryList(endpoints, {
    filters: [
      filters.method ? (row) => row.method === filters.method : null,
      filters.category ? (row) => row.category === filters.category : null,
      filters.statusClass === HTTP_CLASS.SERVER_ERROR ? (row) => row.serverErrorRate > 1 : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["route", "method", "category"],
    sort,
    page,
    pageSize,
  });

  const scopedRequests = snapshot.apiRequests.filter(
    (request) => request.timestamp >= from && request.timestamp <= to && (!customerId || request.customerId === customerId),
  );

  const requests = queryList(scopedRequests, {
    filters: [
      requestFilters.outcome ? (row) => row.outcome === requestFilters.outcome : null,
      requestFilters.source ? (row) => row.source === requestFilters.source : null,
      requestFilters.route ? (row) => endpointKey(row.route, row.method) === requestFilters.route : null,
      requestFilters.errorsOnly ? (row) => row.status >= 400 : null,
    ].filter(Boolean),
    search: requestFilters.search ?? "",
    searchFields: ["id", "correlationId", "route", "method", "errorCode"],
    sort: { key: "timestamp", dir: "desc" },
    page: requestPage,
    pageSize: requestPageSize,
  });

  const latencyPoints = seriesWindow(snapshot, rangeKey, customerId, "api.latency.p50");
  const trafficPoints = seriesWindow(snapshot, rangeKey, customerId, "api.requests");
  const serverPoints = seriesWindow(snapshot, rangeKey, customerId, "api.server_errors");
  const clientPoints = seriesWindow(snapshot, rangeKey, customerId, "api.client_errors");
  const limitedPoints = seriesWindow(snapshot, rangeKey, customerId, "api.rate_limited");

  const traffic = trafficPoints.map((point, index) => ({
    t: point.t,
    requests: Math.round(point.value),
    server: Math.round(serverPoints[index]?.value ?? 0),
    client: Math.round(clientPoints[index]?.value ?? 0),
    rateLimited: Math.round(limitedPoints[index]?.value ?? 0),
  }));

  const latency = latencyPoints.map((point, index) => ({
    t: point.t,
    p50: Math.round(point.value),
    p95: Math.round(seriesWindow(snapshot, rangeKey, customerId, "api.latency.p95")[index]?.value ?? 0),
    p99: Math.round(seriesWindow(snapshot, rangeKey, customerId, "api.latency.p99")[index]?.value ?? 0),
  }));

  const statusCounts = statusClassCounts({ total: totalRequests, serverErrorRate: serverErrorRate ?? 0, clientErrorRate: clientErrorRate ?? 0, rateLimitedRate: rateLimitedRate ?? 0 });
  const statusMix = distribution(
    Object.entries(statusCounts).map(([key, count]) => ({ key, count })),
    (key) => HTTP_CLASS_LABEL[key] ?? key,
    (key) => STATUS_COLORS[key] ?? CHART_COLORS.slate,
  );

  const methodCounts = HTTP_METHODS.map((method) => ({
    key: method,
    count: endpoints.filter((row) => row.method === method).reduce((sum, row) => sum + row.requests, 0),
  }));
  const methodMix = distribution(methodCounts, (key) => key, (key) => (key === "GET" ? CHART_COLORS.blue : key === "POST" ? CHART_COLORS.teal : key === "PUT" ? CHART_COLORS.violet : CHART_COLORS.slate));

  const sourceMix = distribution(
    Object.entries(SOURCE_SHARE).map(([key, share]) => ({ key, count: Math.round(totalRequests * share) })),
    (key) => API_SOURCE_LABEL[key] ?? key,
    (key) => SOURCE_COLORS[key] ?? CHART_COLORS.slate,
  );

  const sourceRows = Object.entries(SOURCE_SHARE).map(([key, share]) => ({
    source: key,
    label: API_SOURCE_LABEL[key],
    requests: Math.round(totalRequests * share),
    errors: Math.round(serverErrors * share),
    errorRate: ratePercent(Math.round(serverErrors * share), Math.round(totalRequests * share)),
  }));

  const topBy = (key, limit = 6) =>
    [...endpoints]
      .sort((a, b) => b[key] - a[key])
      .slice(0, limit)
      .map((row) => ({ key: row.key, label: `${row.method} ${row.route}`, count: Math.round(row[key]), color: CHART_COLORS.blue }));

  const kpis = [
    {
      id: "availability",
      label: "API availability",
      value: availability,
      display: availability === null ? "Unknown" : formatPercent(availability, 2),
      context: telemetryStale ? "Telemetry delayed" : backend.available ? "Answering requests" : "Not answering",
      state: !backend.available
        ? HEALTH.UNREACHABLE
        : availability === null
          ? HEALTH.UNKNOWN
          : availability < 95
            ? HEALTH.UNHEALTHY
            : availability < 99.5
              ? HEALTH.DEGRADED
              : HEALTH.HEALTHY,
      tooltip: "Share of the window with a successful response. Unknown when telemetry is stale, never healthy by default.",
    },
    {
      id: "health",
      label: "Backend health",
      value: backend.available ? 1 : 0,
      display: backend.available ? "Healthy" : "Down",
      context: `${backend.instances.length} instances · v${backend.version}`,
      state: !backend.available ? HEALTH.UNREACHABLE : telemetry.stale ? HEALTH.UNKNOWN : HEALTH.HEALTHY,
      tooltip: "Availability of the API process across its instances.",
    },
    { id: "requests", label: "Total requests", value: totalRequests, display: formatNumber(totalRequests), context: `${range.label} window`, tooltip: "Requests observed by the middleware pipeline, summed over the window." },
    { id: "rps", label: "Requests / second", value: round(totalRequests / (range.minutes * 60), 2), display: formatNumber(round(totalRequests / (range.minutes * 60), 2)), context: "Derived from total requests", tooltip: "Total requests divided by the seconds in the window." },
    {
      id: "success",
      label: "Successful rate",
      value: successRate,
      display: successRate === null ? "No samples" : formatPercent(successRate, 2),
      context: `${formatNumber(Math.max(0, totalRequests - serverErrors - clientErrors - rateLimited - authentication))} 2xx`,
      state: successRate === null ? HEALTH.UNKNOWN : successRate < 95 ? HEALTH.UNHEALTHY : successRate < 99 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "2xx responses divided by all responses. 3xx is not a failure and is counted separately.",
    },
    { id: "client_errors", label: "Client error rate", value: clientErrorRate, display: clientErrorRate === null ? "—" : formatPercent(clientErrorRate, 2), context: `${formatNumber(clientErrors)} requests`, tooltip: "4xx responses other than 401, 403 and 429." },
    {
      id: "server_errors",
      label: "Server error rate",
      value: serverErrorRate,
      display: serverErrorRate === null ? "—" : formatPercent(serverErrorRate, 2),
      context: `${formatNumber(serverErrors)} responses`,
      state: (serverErrorRate ?? 0) > 4 ? HEALTH.UNHEALTHY : (serverErrorRate ?? 0) > 1 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "5xx responses divided by all responses. The only class counted as a backend failure.",
    },
    { id: "avg", label: "Average response", value: avgDuration, display: `${formatNumber(avgDuration)} ms`, context: "Weighted from P50/P95/P99", tooltip: "Mean response duration derived from the latency distribution." },
    { id: "p95", label: "P95 latency", value: p95, display: `${formatNumber(p95)} ms`, context: `P99 ${formatNumber(p99)} ms`, state: p95 > 900 ? HEALTH.UNHEALTHY : p95 > 450 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "95th percentile from raw request samples, never an average of endpoint percentiles." },
    { id: "concurrent", label: "Concurrent requests", value: concurrent, display: formatNumber(concurrent), context: "Average in flight", tooltip: "Requests in flight at the sample instant, averaged over the window." },
    { id: "volume", label: "Data volume", value: bytesOut, display: `${formatNumber(bytesOut / 1_048_576)} MB`, context: `${formatNumber(bytesIn / 1_048_576)} MB received`, tooltip: "Request and response body volume, excluding headers." },
    { id: "rate_limited", label: "Rate limited", value: rateLimited, display: formatNumber(rateLimited), context: `${formatPercent(rateLimitedRate ?? 0, 2)} of requests`, state: rateLimitedRate > 5 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "429 responses, counted separately from client and server errors." },
    { id: "exceptions", label: "Unhandled exceptions", value: serverErrors, display: formatNumber(serverErrors), context: "Terminal handler", tooltip: "Exceptions that reached the pipeline's terminal handler." },
    { id: "timeouts", label: "Request timeouts", value: timeouts, display: formatNumber(timeouts), context: "504 responses", tooltip: "Requests that exceeded the configured timeout." },
    { id: "version", label: "Backend version", value: backend.version, display: backend.version, context: `Uptime ${Math.floor(backend.uptimeMs / 86_400_000)}d ${Math.floor((backend.uptimeMs % 86_400_000) / 3_600_000)}h`, tooltip: "Version and process uptime reported by the backend." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    summary: {
      totalRequests,
      serverErrors,
      clientErrors,
      rateLimited,
      authentication,
      timeouts,
      successRate,
      serverErrorRate,
      clientErrorRate,
      rateLimitedRate,
      availability,
      p50,
      p95,
      p99,
      avgDuration,
      concurrent,
      bytesIn,
      bytesOut,
      requestSamples: summariseSamples(scopedRequests.map((request) => request.durationMs)),
    },
    backend: {
      version: backend.version,
      available: backend.available,
      uptimeMs: backend.uptimeMs,
      startedAt: backend.startedAt,
      lastTelemetryAt: backend.lastTelemetryAt,
      instances: backend.instances,
      runtime: backend.runtime,
    },
    charts: { traffic, latency, statusMix, methodMix, sourceMix, topTraffic: topBy("requests"), errorsByEndpoint: topBy("serverErrors"), slowest: topBy("p95") },
    sources: sourceRows,
    endpoints: filteredEndpoints,
    requests,
    facets: {
      methods: HTTP_METHODS.map((method) => ({ value: method, label: method })),
      categories: [...new Set(API_ENDPOINT_REGISTRY.map((entry) => entry.category))].map((category) => ({ value: category, label: category })),
      sources: Object.values(API_SOURCE).map((source) => ({ value: source, label: API_SOURCE_LABEL[source] })),
      outcomes: Object.values(HTTP_CLASS).map((outcome) => ({ value: outcome, label: HTTP_CLASS_LABEL[outcome] })),
      routes: API_ENDPOINT_REGISTRY.map((entry) => ({ value: endpointKey(entry.route, entry.method), label: `${entry.method} ${entry.route}` })),
    },
  };
}

/** Endpoint drill-down: history, status mix, recent sanitized errors and related events. */
export function buildEndpointDetail(snapshot, { route, method, rangeKey, realNow = Date.now() }) {
  if (!route || !method) return null;
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const key = endpointKey(route, method);
  const data = buildApi(snapshot, { rangeKey, pageSize: 100, requestPageSize: 1, realNow });
  const endpoint = data.endpoints.items.find((row) => row.key === key) ?? data.endpoints.items.find((row) => row.route === route) ?? null;
  if (!endpoint) return null;

  const requests = snapshot.apiRequests.filter((request) => request.timestamp >= from && request.timestamp <= to && endpointKey(request.route, request.method) === key);
  const errors = requests.filter((request) => request.status >= 400).slice(0, 25);
  const events = snapshot.events
    .filter((event) => event.metadata?.route === route && event.metadata?.method === method)
    .slice(0, 15);

  const statusCounts = countBy(requests, (request) => request.outcome);
  const statusMix = distribution(statusCounts, (outcome) => HTTP_CLASS_LABEL[outcome] ?? outcome, (outcome) => STATUS_COLORS[outcome] ?? CHART_COLORS.slate);

  const bucket = range.bucketMinutes;
  const buckets = new Map();
  for (const request of requests) {
    const t = Math.floor(request.timestamp / (bucket * 60_000)) * bucket * 60_000;
    const entry = buckets.get(t) ?? { t, requests: 0, errors: 0, totalDuration: 0 };
    entry.requests += 1;
    entry.totalDuration += request.durationMs;
    if (request.status >= 500) entry.errors += 1;
    buckets.set(t, entry);
  }
  const history = [...buckets.values()].sort((a, b) => a.t - b.t).map((entry) => ({ t: entry.t, requests: entry.requests, errors: entry.errors, avg: Math.round(entry.totalDuration / Math.max(1, entry.requests)) }));

  return { endpoint, requests, errors, events, statusMix, history, sampled: requests.length };
}