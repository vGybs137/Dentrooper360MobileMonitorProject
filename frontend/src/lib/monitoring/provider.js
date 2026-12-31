import { createSimulationEngine } from "./engine.js";
import { buildOverview } from "./view.js";
import { buildAuthSecurity, relatedAuthRecords } from "./views/auth.js";
import { buildSync, relatedSyncExecutions } from "./views/sync.js";
import { buildOutbox } from "./views/outbox.js";
import { buildServices, buildServiceDetail } from "./views/services.js";
import { buildClinics, buildClinicDetail } from "./views/clinics.js";
import { buildLiveEvents, relatedEvents } from "./views/events.js";
import { buildApi, buildEndpointDetail } from "./views/api.js";
import { buildDatabases, buildDatabaseDetail } from "./views/databases.js";
import { buildMobile, buildErrorGroupDetail } from "./views/mobile.js";
import { buildDevices, buildDeviceDetail } from "./views/devices.js";
import { buildLicensing, buildLicenseDetail } from "./views/licensing.js";
import { buildLogs, relatedLogs } from "./views/logs.js";
import { clinicInvestigation, deviceInvestigation, requestInvestigation } from "./views/investigation.js";
import { buildDependencies, buildTraceDetail, buildTraces } from "./views/traces.js";
import { buildCrashDetail, buildCrashes } from "./views/crashes.js";
import { buildRegressions, buildReleaseComparison, buildReleaseDetail, buildReleases } from "./views/releases.js";
import { buildUsage } from "./views/usage.js";
import { buildTelemetryHealth } from "./views/telemetry.js";
import { buildQueryPerformance } from "./views/queries.js";
import { buildMobilePerformance } from "./views/performance.js";
import { buildIncidentDetail, buildIncidents } from "./views/incidents.js";

/**
 * Monitoring data provider contract.
 *
 * The UI only ever talks to this shape, so a production telemetry API can
 * replace the mock without touching a single component. Every read takes the
 * same parameters a REST endpoint would: range, scope, filters, sort, page.
 *
 * @typedef {Object} MonitoringProvider
 * @property {"mock"|"http"} kind
 * @property {(listener: () => void) => () => void} subscribe      live snapshot notifications
 * @property {() => import("./contracts.js").MonitoringSnapshot} getSnapshot
 * @property {() => void} start
 * @property {() => void} stop
 * @property {Object} controls   pause / resume / reset / triggerScenario / clearScenario / setSpeed
 *
 * A future `createHttpProvider(baseUrl)` implements the same read methods with
 * `fetch` against the monitoring API, and `subscribe` over SSE/WebSocket.
 * Nothing in `src/components` or `src/routes` changes.
 */
export function createMockProvider({ seed = 20260101, tickMs = 2500, minutesPerTick = 1, now } = {}) {
  const engine = createSimulationEngine({ seed, tickMs, minutesPerTick, now });
  const snapshot = () => engine.getSnapshot();

  return {
    kind: "mock",
    subscribe: (listener) => engine.subscribe(listener),
    getSnapshot: () => engine.getSnapshot(),
    start: () => engine.start(),
    stop: () => engine.stop(),
    controls: {
      pause: () => engine.pause(),
      resume: () => engine.resume(),
      reset: () => engine.reset(),
      triggerScenario: (key) => engine.triggerScenario(key),
      clearScenario: () => engine.clearScenario(),
      setSpeed: (multiplier) => engine.setSpeed(multiplier),
    },

    async getOverview({ rangeKey, customerId = null, staleAfterMs = 180_000 }) {
      return buildOverview(snapshot(), { rangeKey, customerId, staleAfterMs });
    },

    async getIncidents({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildIncidents(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getIncidentDetail({ incidentId }) {
      return buildIncidentDetail(snapshot(), incidentId);
    },

    async getAuthAudit({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 25, staleAfterMs = 180_000 }) {
      return buildAuthSecurity(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getAuthEventDetail({ recordId }) {
      const current = snapshot();
      const record = current.authEvents.find((item) => item.id === recordId) ?? null;
      if (!record) return null;
      return { record, related: relatedAuthRecords(current, record) };
    },

    async getSyncMonitor({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 15, staleAfterMs = 180_000 }) {
      return buildSync(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getSyncExecutionDetail({ executionId }) {
      const current = snapshot();
      const execution = current.syncExecutions.find((item) => item.id === executionId) ?? null;
      if (!execution) return null;
      return {
        execution,
        related: relatedSyncExecutions(current, execution),
        events: current.events.filter((event) => event.correlationId === execution.correlationId).slice(0, 10),
      };
    },

    async getOutboxMonitor({ rangeKey, customerId = null, filters = {}, remoteSort, coreSort, remotePage = 1, corePage = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildOutbox(snapshot(), { rangeKey, customerId, filters, remoteSort, coreSort, remotePage, corePage, pageSize, staleAfterMs });
    },

    async getServicesMonitor({ customerId = null, rangeKey, filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildServices(snapshot(), { customerId, rangeKey, filters, sort, page, pageSize, staleAfterMs });
    },

    async getServiceDetail({ serviceId, rangeKey, staleAfterMs = 180_000 }) {
      return buildServiceDetail(snapshot(), serviceId, { rangeKey, staleAfterMs });
    },

    async getClinicsMonitor({ filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildClinics(snapshot(), { filters, sort, page, pageSize, staleAfterMs });
    },

    async getClinicDetail({ customerId, rangeKey, staleAfterMs = 180_000 }) {
      return buildClinicDetail(snapshot(), customerId, { rangeKey, staleAfterMs });
    },

    async getLiveEvents({ filters = {}, page = 1, pageSize = 50, staleAfterMs = 180_000 }) {
      return buildLiveEvents(snapshot(), { filters, page, pageSize, staleAfterMs });
    },

    async getEventDetail({ eventId }) {
      const current = snapshot();
      const event = current.events.find((item) => item.id === eventId) ?? null;
      if (!event) return null;
      return { event, related: relatedEvents(current, event) };
    },

    // --- Phase 2 reads -----------------------------------------------------
    async getApiMonitor({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 10, requestFilters = {}, requestPage = 1, requestPageSize = 15, staleAfterMs = 180_000 }) {
      return buildApi(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, requestFilters, requestPage, requestPageSize, staleAfterMs });
    },

    async getEndpointDetail({ route, method, rangeKey }) {
      return buildEndpointDetail(snapshot(), { route, method, rangeKey });
    },

    async getDatabaseMonitor({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 10, staleAfterMs = 180_000 }) {
      return buildDatabases(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getDatabaseDetail({ instanceId, rangeKey }) {
      return buildDatabaseDetail(snapshot(), instanceId, { rangeKey });
    },

    async getMobileMonitor({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 10, errorFilters = {}, errorPage = 1, errorPageSize = 10, staleAfterMs = 180_000 }) {
      return buildMobile(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, errorFilters, errorPage, errorPageSize, staleAfterMs });
    },

    async getErrorGroupDetail({ groupId, rangeKey }) {
      return buildErrorGroupDetail(snapshot(), groupId, { rangeKey });
    },

    async getDevicesMonitor({ filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildDevices(snapshot(), { filters, sort, page, pageSize, staleAfterMs });
    },

    async getDeviceDetail({ deviceId, rangeKey }) {
      return buildDeviceDetail(snapshot(), deviceId, { rangeKey });
    },

    async getLicensingMonitor({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 10, staleAfterMs = 180_000 }) {
      return buildLicensing(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getLicenseDetail({ customerId, rangeKey }) {
      return buildLicenseDetail(snapshot(), customerId, { rangeKey });
    },

    async getLogs({ rangeKey, filters = {}, sort, page = 1, pageSize = 25, staleAfterMs = 180_000 }) {
      return buildLogs(snapshot(), { rangeKey, filters, sort, page, pageSize, staleAfterMs });
    },

    async getLogDetail({ logId }) {
      const current = snapshot();
      const log = current.logs.find((entry) => entry.id === logId) ?? null;
      if (!log) return null;
      return { log, related: relatedLogs(current, log) };
    },

    async getInvestigation({ kind, id }) {
      const current = snapshot();
      if (kind === "clinic") return clinicInvestigation(current, id);
      if (kind === "device") return deviceInvestigation(current, id);
      if (kind === "request") return requestInvestigation(current, id);
      if (kind === "trace") return buildTraceDetail(current, id);
      if (kind === "crash") return buildCrashDetail(current, id);
      if (kind === "release") return buildReleaseDetail(current, id);
      return null;
    },

    // --- Phase 3 reads -----------------------------------------------------
    async getTraces({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 15, staleAfterMs = 180_000 }) {
      return buildTraces(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getTraceDetail({ traceId, rangeKey }) {
      return buildTraceDetail(snapshot(), traceId, { rangeKey });
    },

    async getDependencies({ rangeKey }) {
      return buildDependencies(snapshot(), { rangeKey });
    },

    async getCrashes({ rangeKey, customerId = null, filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildCrashes(snapshot(), { rangeKey, customerId, filters, sort, page, pageSize, staleAfterMs });
    },

    async getCrashDetail({ groupId }) {
      return buildCrashDetail(snapshot(), groupId);
    },

    async getReleases({ rangeKey, filters = {}, sort, page = 1, pageSize = 12, staleAfterMs = 180_000 }) {
      return buildReleases(snapshot(), { rangeKey, filters, sort, page, pageSize, staleAfterMs });
    },

    async getReleaseDetail({ releaseId, rangeKey }) {
      return buildReleaseDetail(snapshot(), releaseId, { rangeKey });
    },

    async getReleaseComparison({ component, baselineId, currentId }) {
      return buildReleaseComparison(snapshot(), { component, baselineId, currentId });
    },

    async getRegressions({ state = null, component = null } = {}) {
      return buildRegressions(snapshot(), { state, component });
    },

    async getUsage({ rangeKey, filters = {}, staleAfterMs = 180_000 }) {
      return buildUsage(snapshot(), { rangeKey, filters, staleAfterMs });
    },

    async getTelemetryHealth({ staleAfterMs = 180_000 } = {}) {
      return buildTelemetryHealth(snapshot(), { staleAfterMs });
    },

    async getQueryPerformance({ rangeKey, filters = {}, sort, page = 1, pageSize = 12 }) {
      return buildQueryPerformance(snapshot(), { rangeKey, filters, sort, page, pageSize });
    },

    async getMobilePerformance({ rangeKey, platform = null }) {
      return buildMobilePerformance(snapshot(), { rangeKey, platform });
    },
  };
}