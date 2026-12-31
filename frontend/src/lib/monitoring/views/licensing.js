import { CHART_COLORS } from "../../chart-theme.js";
import { formatNumber, formatPercent } from "../../format.js";
import { HEALTH, LICENSE_ELIGIBILITY, LICENSE_ELIGIBILITY_LABEL, LICENSE_PRODUCT, getRange } from "../contracts.js";
import { seriesFor, sumSeries } from "../metrics.js";
import { ratePercent, round } from "../api-metrics.js";
import { eligibilityFor } from "../observability.js";
import { countBy, distribution, queryList, telemetryBlock, windowFor } from "./shared.js";

const ELIGIBILITY_COLORS = {
  [LICENSE_ELIGIBILITY.ELIGIBLE]: CHART_COLORS.green,
  [LICENSE_ELIGIBILITY.INELIGIBLE]: CHART_COLORS.red,
  [LICENSE_ELIGIBILITY.UNKNOWN]: CHART_COLORS.slate,
};

export const FAILURE_REASON_LABEL = {
  license_expired: "License expired",
  signature_invalid: "Signature invalid",
  clinic_not_covered: "Clinic not covered",
  activation_limit_reached: "Activation limit reached",
};

export function failureReasonLabel(reason) {
  return reason ? FAILURE_REASON_LABEL[reason] ?? reason : null;
}

/** Licensing overview: eligibility per clinic, validation activity and failure reasons. */
export function buildLicensing(
  snapshot,
  { rangeKey, customerId = null, filters = {}, sort = { key: "name", dir: "asc" }, page = 1, pageSize = 10, realNow = Date.now(), staleAfterMs = 180_000 } = {},
) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const telemetry = telemetryBlock(snapshot, { realNow, staleAfterMs });

  const validations = snapshot.licenseValidations.filter(
    (record) => record.evaluatedAt >= from && record.evaluatedAt <= to && (!customerId || record.customerId === customerId),
  );

  const clinics = snapshot.customers
    .filter((customer) => !customerId || customer.id === customerId)
    .map((customer) => {
      const service = snapshot.services.find((item) => item.clinicIds?.includes(customer.id)) ?? null;
      const history = validations.filter((record) => record.customerId === customer.id);
      const latest = history[0] ?? null;
      const eligibility = latest?.eligibility ?? eligibilityFor(service);
      const failures = history.filter((record) => record.eligibility === LICENSE_ELIGIBILITY.INELIGIBLE);
      const lastSuccess = history.find((record) => record.eligibility === LICENSE_ELIGIBILITY.ELIGIBLE) ?? null;
      return {
        customerId: customer.id,
        name: customer.name,
        code: customer.code,
        region: customer.region,
        serviceId: service?.id ?? null,
        serviceHostname: service?.hostname ?? null,
        productId: latest?.productId ?? LICENSE_PRODUCT.DENTROOPER_360,
        eligibility,
        failureReason: latest?.failureReason ?? service?.licenseFailureReason ?? null,
        licensedCustomerId: latest?.licensedCustomerId ?? (eligibility === LICENSE_ELIGIBILITY.ELIGIBLE ? customer.id : null),
        evaluatedAt: latest?.evaluatedAt ?? service?.lastHeartbeatAt ?? null,
        validations: history.length,
        failures: failures.length,
        lastSuccessAt: lastSuccess?.evaluatedAt ?? null,
        expirationAvailable: false,
        expirationAt: null,
        state:
          telemetry.stale ? HEALTH.UNKNOWN : eligibility === LICENSE_ELIGIBILITY.INELIGIBLE ? HEALTH.UNHEALTHY : eligibility === LICENSE_ELIGIBILITY.UNKNOWN ? HEALTH.UNKNOWN : HEALTH.HEALTHY,
      };
    });

  const eligible = clinics.filter((clinic) => clinic.eligibility === LICENSE_ELIGIBILITY.ELIGIBLE);
  const ineligible = clinics.filter((clinic) => clinic.eligibility === LICENSE_ELIGIBILITY.INELIGIBLE);
  const unknown = clinics.filter((clinic) => clinic.eligibility === LICENSE_ELIGIBILITY.UNKNOWN);
  const failures = validations.filter((record) => record.eligibility === LICENSE_ELIGIBILITY.INELIGIBLE);
  const lastSuccessAt = validations.find((record) => record.eligibility === LICENSE_ELIGIBILITY.ELIGIBLE)?.evaluatedAt ?? null;

  const filtered = queryList(clinics, {
    filters: [
      filters.eligibility ? (row) => row.eligibility === filters.eligibility : null,
      filters.reason ? (row) => row.failureReason === filters.reason : null,
    ].filter(Boolean),
    search: filters.search ?? "",
    searchFields: ["name", "code", "customerId", "productId"],
    sort,
    page,
    pageSize,
  });

  const validationSeries = seriesFor("license.validations", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const failureSeries = seriesFor("license.failures", { from, to, bucketMinutes: range.bucketMinutes, seed: snapshot.seed, customerId, scenarioKey: snapshot.scenarioKey });
  const totalValidations = Math.round(sumSeries(validationSeries));
  const totalFailures = Math.round(sumSeries(failureSeries));

  const kpis = [
    { id: "clinics", label: "Monitored clinics", value: clinics.length, display: formatNumber(clinics.length), context: "Licensing scope", tooltip: "Clinics with a licensing record in the selected scope." },
    { id: "eligible", label: "Eligible to sync", value: eligible.length, display: formatNumber(eligible.length), context: `${formatPercent(ratePercent(eligible.length, clinics.length) ?? 0, 0)} of clinics`, state: HEALTH.HEALTHY, tooltip: "Clinics whose latest eligibility evaluation succeeded." },
    { id: "ineligible", label: "Not eligible", value: ineligible.length, display: formatNumber(ineligible.length), context: ineligible.length > 0 ? "Synchronization blocked" : "None", state: ineligible.length > 0 ? HEALTH.UNHEALTHY : HEALTH.HEALTHY, tooltip: "Clinics whose latest evaluation returned ineligible." },
    { id: "unknown", label: "Unknown status", value: unknown.length, display: formatNumber(unknown.length), context: "Never evaluated", state: unknown.length > 0 ? HEALTH.UNKNOWN : HEALTH.HEALTHY, tooltip: "Clinics with no successful evaluation. Unknown is never treated as eligible." },
    { id: "failures", label: "Recent failures", value: failures.length, display: formatNumber(failures.length), context: `${formatNumber(totalFailures)} in range`, state: failures.length > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY, tooltip: "Eligibility evaluations that returned ineligible in the selected window." },
    { id: "activity", label: "Validation activity", value: totalValidations, display: formatNumber(totalValidations), context: `${range.label} window`, tooltip: "Eligibility evaluations performed by the Windows synchronization service." },
    { id: "last_success", label: "Last successful validation", value: lastSuccessAt, display: lastSuccessAt ? `${Math.round((snapshot.clock - lastSuccessAt) / 60_000)}m ago` : "None in range", context: "Successful eligibility", tooltip: "Most recent successful eligibility evaluation in the window." },
  ];

  return {
    generatedAt: snapshot.clock,
    simulated: snapshot.simulated,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    scope: { customerId, customerName: customerId ? snapshot.customers.find((customer) => customer.id === customerId)?.name ?? null : null },
    telemetry,
    kpis,
    summary: { clinics: clinics.length, eligible: eligible.length, ineligible: ineligible.length, unknown: unknown.length, failures: failures.length, validations: totalValidations, lastSuccessAt },
    charts: {
      eligibility: distribution(
        countBy(clinics, "eligibility"),
        (key) => LICENSE_ELIGIBILITY_LABEL[key] ?? key,
        (key) => ELIGIBILITY_COLORS[key] ?? CHART_COLORS.slate,
      ),
      reasons: distribution(
        countBy(failures, "failureReason"),
        (key) => failureReasonLabel(key) ?? "Unknown reason",
        () => CHART_COLORS.red,
      ),
      activity: validationSeries.map((point, index) => ({ t: point.t, validations: Math.round(point.value), failures: Math.round(failureSeries[index]?.value ?? 0) })),
      byClinic: distribution(
        clinics.filter((clinic) => clinic.failures > 0).map((clinic) => ({ key: clinic.name, count: clinic.failures })),
        (key) => key,
        () => CHART_COLORS.amber,
      ),
    },
    clinics: filtered,
    all: clinics,
    records: queryList(validations, { sort: { key: "evaluatedAt", dir: "desc" }, page: 1, pageSize: 12 }),
    facets: {
      eligibility: Object.values(LICENSE_ELIGIBILITY).map((value) => ({ value, label: LICENSE_ELIGIBILITY_LABEL[value] })),
      reasons: [...new Set(clinics.map((clinic) => clinic.failureReason).filter(Boolean))].map((value) => ({ value, label: failureReasonLabel(value) })),
    },
  };
}

/** One clinic's licensing record: latest result, history and related sync failures. */
export function buildLicenseDetail(snapshot, customerId, { rangeKey } = {}) {
  const customer = snapshot.customers.find((item) => item.id === customerId);
  if (!customer) return null;
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const service = snapshot.services.find((item) => item.clinicIds?.includes(customerId)) ?? null;
  const history = snapshot.licenseValidations.filter((record) => record.customerId === customerId && record.evaluatedAt >= from).slice(0, 30);
  const latest = history[0] ?? null;
  const relatedSyncFailures = snapshot.syncExecutions.filter((execution) => execution.customerId === customerId && execution.status === "failed").slice(0, 10);
  const relatedEvents = snapshot.events.filter((event) => event.eventType === "service.license" && event.customerId === customerId).slice(0, 10);

  return {
    customer,
    service,
    latest,
    eligibility: latest?.eligibility ?? eligibilityFor(service),
    history,
    relatedSyncFailures,
    relatedEvents,
    productId: latest?.productId ?? LICENSE_PRODUCT.DENTROOPER_360,
    licensedCustomerId: latest?.licensedCustomerId ?? null,
    failureReason: latest?.failureReason ?? service?.licenseFailureReason ?? null,
    expiration: { available: false, note: "License expiration and renewal data are not reported by the synchronization service." },
    window: { from, to },
  };
}