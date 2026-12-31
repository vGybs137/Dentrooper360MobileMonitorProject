export * from "./contracts.js";
export { buildCatalog, servicesForClinic, clinicsForService } from "./catalog.js";
export { METRIC_DEFS, SCENARIO_FACTORS, metricValue, seriesFor, sumSeries, averageSeries, percentile } from "./metrics.js";
export { HEALTH_RANK, THRESHOLDS, applyStaleness, clinicHealth, computeHealth, classifyService, higherIsBetter, isStale, lowerIsBetter, serviceReason, worstState } from "./health.js";
export { SimulationEngine, createSimulationEngine, EVENT_BUFFER_LIMIT, AUTH_BUFFER_LIMIT, SYNC_BUFFER_LIMIT, OUTBOX_ROW_LIMIT, INCIDENT_LIMIT } from "./engine.js";
export { buildOverview } from "./view.js";
export { buildAuthSecurity, relatedAuthRecords } from "./views/auth.js";
export { buildSync, relatedSyncExecutions } from "./views/sync.js";
export { buildOutbox } from "./views/outbox.js";
export { buildServices, buildServiceDetail } from "./views/services.js";
export { buildClinics, buildClinicDetail } from "./views/clinics.js";
export { buildLiveEvents, relatedEvents } from "./views/events.js";
export { buildApi, buildEndpointDetail } from "./views/api.js";
export { buildDatabases, buildDatabaseDetail, instanceState, supportMatrix } from "./views/databases.js";
export { buildMobile, buildErrorGroupDetail } from "./views/mobile.js";
export { buildDevices, buildDeviceDetail } from "./views/devices.js";
export { buildLicensing, buildLicenseDetail, failureReasonLabel as licenseFailureLabel } from "./views/licensing.js";
export { buildLogs, relatedLogs } from "./views/logs.js";
export { clinicInvestigation, deviceInvestigation, requestInvestigation } from "./views/investigation.js";
export { METRIC_DEFINITIONS, INSTRUMENTATION_REQUIREMENTS, metricDefinition, metricsByAvailability } from "./metric-catalog.js";
export { classifyHttpStatus, isBackendFailure, percentileFromSamples, ratePercent, summariseSamples } from "./api-metrics.js";
export { fingerprintFor, groupErrors, normalizeMessage } from "./error-groups.js";
export { deviceReporting, deviceState, eligibilityFor } from "./observability.js";
export { queryList, countBy, sumBy, distribution } from "./views/shared.js";
export { buildTraces, buildTraceDetail, buildDependencies, buildFailureEvidence } from "./views/traces.js";
export { buildCrashes, buildCrashDetail, groupCrashes } from "./views/crashes.js";
export { buildReleases, buildReleaseDetail, buildReleaseComparison, buildRegressions } from "./views/releases.js";
export { buildUsage } from "./views/usage.js";
export { buildTelemetryHealth } from "./views/telemetry.js";
export { buildQueryPerformance } from "./views/queries.js";
export { buildMobilePerformance } from "./views/performance.js";
export { buildIncidents, buildIncidentDetail } from "./views/incidents.js";
export { buildSpanTree, flattenTree, maxConcurrency, selfTime, traceCoverage, traceWindow, uninstrumentedGaps } from "./trace-model.js";
export { evaluateRegression, evaluateAll } from "./regression.js";
export { createMockProvider } from "./provider.js";
export { customerName, serviceName, serviceHostnames, clinicLabel } from "./lookup.js";
export {
  AUTH_EVENT_REGISTRY,
  AUTH_EVENT_TYPES,
  AUTH_CATEGORY_LABEL,
  AUTH_RISK,
  AUTH_RISK_ORDER,
  authEventDefinition,
  authEventLabel,
} from "./contracts.js";
export { classifyAuthEvent, escalateSeverity, failureReasonLabel, securityWeight, worstRisk } from "./auth-events.js";