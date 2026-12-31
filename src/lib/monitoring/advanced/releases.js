import { RELEASE_COMPONENT, RELEASE_STATUS, REGRESSION_METRIC } from "../contracts.js";
import { evaluateRegression } from "../regression.js";
import { hash01, hashString } from "../random.js";

/**
 * Release registry and regression evaluation.
 *
 * Versions, adoption and per-release metrics are one dataset: a release is
 * never described differently by the release page and the regression page.
 * All metrics are rates over an explicit denominator (requests, sessions,
 * executions) so a release is never judged worse merely for having more users.
 */

const DAY = 86_400_000;

const CATALOG = {
  [RELEASE_COMPONENT.MOBILE]: [
    { version: "4.8.2", build: "4820", ageDays: 6, share: 0.34 },
    { version: "4.8.1", build: "4810", ageDays: 22, share: 0.41 },
    { version: "4.8.0", build: "4800", ageDays: 47, share: 0.18 },
    { version: "4.7.6", build: "4760", ageDays: 96, share: 0.07 },
  ],
  [RELEASE_COMPONENT.BACKEND]: [
    { version: "2.14.0", build: "2140", ageDays: 3, share: 0.62 },
    { version: "2.13.3", build: "2133", ageDays: 18, share: 0.3 },
    { version: "2.13.1", build: "2131", ageDays: 41, share: 0.08 },
  ],
  [RELEASE_COMPONENT.WINDOWS_SERVICE]: [
    { version: "3.6.0", build: "3600", ageDays: 9, share: 0.58 },
    { version: "3.5.2", build: "3520", ageDays: 34, share: 0.33 },
    { version: "3.5.0", build: "3500", ageDays: 78, share: 0.09 },
  ],
  [RELEASE_COMPONENT.DATABASE_SCHEMA]: [
    { version: "2026.11.1", build: "20261101", ageDays: 12, share: 0.74 },
    { version: "2026.09.2", build: "20260902", ageDays: 55, share: 0.26 },
  ],
};

export function releaseId(component, version) {
  return `rel_${component}_${String(version).replace(/\./g, "")}`;
}

function reportingPopulation(engine, component) {
  if (component === RELEASE_COMPONENT.MOBILE) return engine.devices.length;
  if (component === RELEASE_COMPONENT.BACKEND) return (engine.backend?.instances?.length ?? 3) * 2;
  if (component === RELEASE_COMPONENT.WINDOWS_SERVICE) return engine.services.length;
  return engine.customers.length;
}

export function createReleases(engine, now) {
  const releases = [];
  for (const [component, entries] of Object.entries(CATALOG)) {
    const population = reportingPopulation(engine, component);
    entries.forEach((entry, index) => {
      const seed = hashString(`${component}:${entry.version}`);
      const quality = hash01(seed, 3);
      const isNewest = index === 0;
      releases.push({
        id: releaseId(component, entry.version),
        component,
        version: entry.version,
        build: entry.build,
        releasedAt: component === RELEASE_COMPONENT.DATABASE_SCHEMA && index === 1 ? null : now - entry.ageDays * DAY,
        firstObservedAt: now - entry.ageDays * DAY + 3 * 3_600_000,
        status: isNewest ? RELEASE_STATUS.CURRENT : index === 1 ? RELEASE_STATUS.PREVIOUS : RELEASE_STATUS.RETIRED,
        reportingCount: Math.max(1, Math.round(population * entry.share)),
        adoptionPct: entry.share * 100,
        errorRate: 0.35 + quality * 1.15,
        syncSuccessRate: 96.4 + hash01(seed, 5) * 3.2,
        crashFreeSessions: 99.1 + hash01(seed, 7) * 0.85,
        startupP95: 760 + hash01(seed, 9) * 420,
        apiLatencyP95: 240 + hash01(seed, 11) * 210,
        syncDurationP95: 3_100 + hash01(seed, 13) * 2_400,
        dbQueryP95: 96 + hash01(seed, 15) * 70,
        samples: 1_200 + Math.round(hash01(seed, 17) * 2_600),
        knownRegressions: [],
      });
    });
  }
  return releases;
}

export function tickReleases(engine) {
  const flags = engine.advanced?.flags ?? {};
  for (const release of engine.advanced.releases) {
    release.reportingCount = Math.max(1, release.reportingCount + (Math.random() > 0.7 ? 1 : 0));
  }

  // Scenario effects land on the release objects themselves, so the release
  // list, the comparison and the regression verdict never disagree.
  const mobileReleases = engine.advanced.releases.filter((release) => release.component === RELEASE_COMPONENT.MOBILE);
  const backendReleases = engine.advanced.releases.filter((release) => release.component === RELEASE_COMPONENT.BACKEND);
  const serviceReleases = engine.advanced.releases.filter((release) => release.component === RELEASE_COMPONENT.WINDOWS_SERVICE);
  const [currentMobile, previousMobile] = mobileReleases;
  const [currentBackend, previousBackend] = backendReleases;
  const [currentService, previousService] = serviceReleases;

  if (flags.releaseCrashIncrease && currentMobile && previousMobile) {
    currentMobile.crashFreeSessions = Math.min(currentMobile.crashFreeSessions, previousMobile.crashFreeSessions - 0.6);
    currentMobile.errorRate = Math.max(currentMobile.errorRate, previousMobile.errorRate * 1.4);
  }
  if (flags.startupRegression && currentMobile && previousMobile) {
    currentMobile.startupP95 = Math.max(currentMobile.startupP95, previousMobile.startupP95 * 1.5);
  }
  if (flags.apiLatencyAfterDeployment && currentBackend && previousBackend) {
    currentBackend.apiLatencyP95 = Math.max(currentBackend.apiLatencyP95, previousBackend.apiLatencyP95 * 1.9);
    currentBackend.errorRate = Math.max(currentBackend.errorRate, previousBackend.errorRate * 1.4);
  }
  if (flags.serviceVersionSyncFailure && currentService && previousService) {
    currentService.syncSuccessRate = Math.min(currentService.syncSuccessRate, previousService.syncSuccessRate - 8);
  }
  if (flags.queryPerformanceRegression && currentBackend && previousBackend) {
    currentBackend.dbQueryP95 = Math.max(currentBackend.dbQueryP95, previousBackend.dbQueryP95 * 1.7);
  }

  if (flags.adoptionIncrease) {
    const mobile = engine.advanced.releases.filter((release) => release.component === RELEASE_COMPONENT.MOBILE);
    const [current, previous] = mobile;
    if (current && previous) {
      current.adoptionPct = Math.min(94, current.adoptionPct + 0.6);
      previous.adoptionPct = Math.max(2, previous.adoptionPct - 0.6);
      current.reportingCount = Math.round(engine.devices.length * (current.adoptionPct / 100));
      previous.reportingCount = Math.max(1, Math.round(engine.devices.length * (previous.adoptionPct / 100)));
    }
  }
}

export function currentRelease(engine, component) {
  return engine.advanced.releases.find((release) => release.component === component && release.status === RELEASE_STATUS.CURRENT) ?? null;
}

export function releasesByComponent(engine, component) {
  return engine.advanced.releases.filter((release) => release.component === component);
}

function average(values) {
  const usable = values.filter((value) => Number.isFinite(value));
  if (usable.length === 0) return null;
  return usable.reduce((sum, value) => sum + value, 0) / usable.length;
}

function relatedEvents(engine, component) {
  return engine.events
    .filter((event) => event.component === component)
    .slice(0, 3)
    .map((event) => event.id);
}

/**
 * Builds every regression verdict. Candidates exist for all monitored metrics;
 * a candidate only becomes a detection when the sample gate and the threshold
 * are both satisfied.
 */
export function buildRegressions(engine, now) {
  const flags = engine.advanced?.flags ?? {};
  const releases = engine.advanced?.releases ?? [];
  const mobile = releases.filter((release) => release.component === RELEASE_COMPONENT.MOBILE);
  const backend = releases.filter((release) => release.component === RELEASE_COMPONENT.BACKEND);
  const service = releases.filter((release) => release.component === RELEASE_COMPONENT.WINDOWS_SERVICE);

  const mobileCurrent = mobile[0];
  const mobilePrevious = mobile[1];
  const backendCurrent = backend[0];
  const backendPrevious = backend[1];
  const serviceCurrent = service[0];
  const servicePrevious = service[1];

  const memoryMb = engine.backend?.runtime?.memoryMb ?? 740;
  const cpuPct = engine.backend?.runtime?.cpuPct ?? 36;
  const queryP95 = average((engine.advanced?.queryAggregates ?? []).map((row) => row.p95)) ?? 128;
  const calendarFrame = average((engine.advanced?.rendering ?? []).filter((sample) => sample.module === "calendar").map((sample) => sample.frameDurationMs)) ?? 16.4;

  const scale = (value, factor) => (Number.isFinite(value) ? value * factor : value);
  const shift = (value, delta) => (Number.isFinite(value) ? value + delta : value);

  const apiLatencyObserved = scale(backendCurrent?.apiLatencyP95, flags.apiLatencyAfterDeployment ? 1.95 : 1.02);
  const apiErrorObserved = scale(backendCurrent?.errorRate, flags.apiLatencyAfterDeployment ? 1.6 : 1);
  const syncDurationObserved = scale(serviceCurrent?.syncDurationP95, flags.queryPerformanceRegression ? 1.25 : 1.01);
  const syncSuccessObserved = shift(serviceCurrent?.syncSuccessRate, flags.serviceVersionSyncFailure ? -11.4 : 0.2);
  const startupObserved = scale(mobileCurrent?.startupP95, flags.startupRegression ? 1.62 : 1.01);
  const crashFreeObserved = shift(mobileCurrent?.crashFreeSessions, flags.releaseCrashIncrease ? -1.35 : 0);
  const crashRateObserved = 100 - (crashFreeObserved ?? 99.4);
  const crashRateBaseline = 100 - (mobilePrevious?.crashFreeSessions ?? 99.6);
  const jsErrorObserved = scale(mobileCurrent?.errorRate, flags.releaseCrashIncrease ? 2.1 : 1);
  const calendarObserved = flags.calendarScrollRegression ? 27.8 : calendarFrame;
  const queryObserved = flags.queryPerformanceRegression ? queryP95 * 1.72 : queryP95;
  const memoryObserved = flags.memoryPressure ? memoryMb * 1.45 : memoryMb;
  const cpuObserved = flags.threadPoolSaturation || flags.concurrentFailures ? Math.min(97, cpuPct * 1.6) : cpuPct;

  const candidates = [
    {
      id: "reg_api_latency",
      metric: REGRESSION_METRIC.API_LATENCY_P95,
      component: "backend_api",
      baseline: backendPrevious?.apiLatencyP95 ?? 312,
      observed: apiLatencyObserved,
      sampleSize: 1_842,
      releaseId: backendCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [
        `P95 moved from ${Math.round(backendPrevious?.apiLatencyP95 ?? 312)} ms to ${Math.round(apiLatencyObserved ?? 0)} ms across 1,842 requests`,
        `Release ${backendCurrent?.version ?? "unknown"} has been current for ${backendCurrent ? Math.round((now - backendCurrent.firstObservedAt) / DAY) : 0} days`,
      ],
      relatedEventIds: relatedEvents(engine, "backend_api"),
    },
    {
      id: "reg_api_errors",
      metric: REGRESSION_METRIC.API_ERROR_RATE,
      component: "backend_api",
      baseline: backendPrevious?.errorRate ?? 0.8,
      observed: apiErrorObserved,
      sampleSize: 1_842,
      releaseId: backendCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Server error rate ${(apiErrorObserved ?? 0).toFixed(2)}% of 1,842 requests`],
      relatedEventIds: relatedEvents(engine, "backend_api"),
    },
    {
      id: "reg_sync_duration",
      metric: REGRESSION_METRIC.SYNC_DURATION_P95,
      component: "sync_engine",
      baseline: servicePrevious?.syncDurationP95 ?? 3_640,
      observed: syncDurationObserved,
      sampleSize: 96,
      releaseId: serviceCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`P95 synchronization duration ${Math.round(syncDurationObserved ?? 0)} ms across 96 executions`],
      relatedEventIds: relatedEvents(engine, "sync_engine"),
    },
    {
      id: "reg_sync_success",
      metric: REGRESSION_METRIC.SYNC_SUCCESS_RATE,
      component: "sync_engine",
      baseline: servicePrevious?.syncSuccessRate ?? 98.1,
      observed: syncSuccessObserved,
      sampleSize: 96,
      releaseId: serviceCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Success rate ${(syncSuccessObserved ?? 0).toFixed(2)}% of 96 executions`],
      relatedEventIds: relatedEvents(engine, "windows_service"),
    },
    {
      id: "reg_startup",
      metric: REGRESSION_METRIC.MOBILE_STARTUP_P95,
      component: "mobile_app",
      baseline: mobilePrevious?.startupP95 ?? 980,
      observed: startupObserved,
      sampleSize: flags.insufficientSamples ? 12 : 214,
      releaseId: mobileCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Startup P95 ${Math.round(startupObserved ?? 0)} ms across 214 launches`],
      relatedEventIds: relatedEvents(engine, "mobile_app"),
    },
    {
      id: "reg_native_crash",
      metric: REGRESSION_METRIC.NATIVE_CRASH_RATE,
      component: "mobile_app",
      baseline: crashRateBaseline,
      observed: crashRateObserved,
      sampleSize: 3_120,
      releaseId: mobileCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Crash rate ${crashRateObserved.toFixed(2)}% of 3,120 sessions on ${mobileCurrent?.version ?? "unknown"}`],
      relatedEventIds: relatedEvents(engine, "mobile_app"),
    },
    {
      id: "reg_js_errors",
      metric: REGRESSION_METRIC.JS_ERROR_RATE,
      component: "mobile_app",
      baseline: mobilePrevious?.errorRate ?? 0.9,
      observed: jsErrorObserved,
      sampleSize: 3_120,
      releaseId: mobileCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Runtime error rate ${(jsErrorObserved ?? 0).toFixed(2)}% of 3,120 sessions`],
      relatedEventIds: relatedEvents(engine, "mobile_app"),
    },
    {
      id: "reg_calendar",
      metric: REGRESSION_METRIC.CALENDAR_FRAME_TIME_P95,
      component: "mobile_app",
      baseline: 16.1,
      observed: calendarObserved,
      sampleSize: flags.insufficientSamples ? 9 : 148,
      releaseId: mobileCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Calendar P95 frame time ${(calendarObserved ?? 0).toFixed(1)} ms against a 16.7 ms budget`],
      relatedEventIds: relatedEvents(engine, "mobile_app"),
    },
    {
      id: "reg_db_query",
      metric: REGRESSION_METRIC.DB_QUERY_P95,
      component: "remote_database",
      baseline: 122,
      observed: queryObserved,
      sampleSize: 640,
      releaseId: null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`P95 query duration ${Math.round(queryObserved ?? 0)} ms across 640 executions`],
      relatedEventIds: relatedEvents(engine, "remote_database"),
    },
    {
      id: "reg_memory",
      metric: REGRESSION_METRIC.BACKEND_MEMORY,
      component: "backend_api",
      baseline: 742,
      observed: memoryObserved,
      sampleSize: 288,
      releaseId: backendCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`Process memory ${Math.round(memoryObserved ?? 0)} MB, peak ${Math.round((memoryObserved ?? 0) * 1.18)} MB`],
      relatedEventIds: relatedEvents(engine, "backend_api"),
    },
    {
      id: "reg_cpu",
      metric: REGRESSION_METRIC.CPU_UTILISATION,
      component: "backend_api",
      baseline: 34,
      observed: cpuObserved,
      sampleSize: 288,
      releaseId: backendCurrent?.id ?? null,
      evaluationPeriod: "Last 24 hours against the previous 7 days",
      evidence: [`CPU ${Math.round(cpuObserved ?? 0)}% of the process budget`],
      relatedEventIds: relatedEvents(engine, "backend_api"),
    },
  ];

  return candidates.map((candidate) => {
    const verdict = evaluateRegression({
      metric: candidate.metric,
      baseline: candidate.baseline,
      observed: candidate.observed,
      sampleSize: candidate.sampleSize,
    });
    return {
      ...candidate,
      ...verdict,
      detectedAt: now - 12 * 60_000,
    };
  });
}

/** Attaches detected regression ids to their release for the release list. */
export function annotateReleases(engine) {
  for (const release of engine.advanced.releases) release.knownRegressions = [];
  for (const regression of engine.advanced.regressions) {
    if (regression.state !== "detected" || !regression.releaseId) continue;
    const release = engine.advanced.releases.find((entry) => entry.id === regression.releaseId);
    if (release) release.knownRegressions.push(regression.id);
  }
}