import { SEVERITY_ORDER } from "./contracts.js";
import { hashString } from "./random.js";

/**
 * Error grouping.
 *
 * Recurring errors are grouped by a stable fingerprint built from the category
 * and a normalized message, so a thousand occurrences of one defect stay one
 * group instead of a thousand rows. Normalization strips identifiers, numbers
 * and volatile text before hashing.
 */
export function normalizeMessage(message) {
  return String(message ?? "")
    .replace(/\b(?:dev|req|cor|run|bat|usr|cust|svc|ent|mob|core|aud|evt|log|merr|perf|lic)_[0-9a-z]+\b/gi, "<id>")
    .replace(/[0-9a-f]{8,}/gi, "<id>")
    .replace(/\b\d+\b/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function fingerprintFor(category, message) {
  const normalized = normalizeMessage(message);
  const hash = (hashString(`${category}|${normalized}`) >>> 0).toString(16).padStart(8, "0");
  return `${category}:${hash}`;
}

/**
 * @param {Array} errors MobileApplicationEvent-shaped records
 * @returns {Array} ErrorGroup-shaped records, newest activity first
 */
export function groupErrors(errors) {
  const groups = new Map();

  for (const error of errors) {
    const id = error.fingerprint ?? fingerprintFor(error.category, error.message);
    const existing = groups.get(id);
    if (!existing) {
      groups.set(id, {
        id,
        category: error.category,
        severity: error.severity,
        message: error.message,
        stack: error.stack ?? null,
        firstAt: error.occurredAt,
        lastAt: error.occurredAt,
        occurrences: 1,
        deviceIds: new Set([error.deviceId].filter(Boolean)),
        appVersions: new Set([error.appVersion].filter(Boolean)),
        platforms: new Set([error.platform].filter(Boolean)),
        eventIds: [error.id],
        samples: [error],
      });
      continue;
    }
    existing.firstAt = Math.min(existing.firstAt, error.occurredAt);
    existing.lastAt = Math.max(existing.lastAt, error.occurredAt);
    existing.occurrences += 1;
    if (error.deviceId) existing.deviceIds.add(error.deviceId);
    if (error.appVersion) existing.appVersions.add(error.appVersion);
    if (error.platform) existing.platforms.add(error.platform);
    if (existing.eventIds.length < 50) existing.eventIds.push(error.id);
    if (existing.samples.length < 12) existing.samples.push(error);
    if ((SEVERITY_ORDER[error.severity] ?? 0) > (SEVERITY_ORDER[existing.severity] ?? 0)) existing.severity = error.severity;
  }

  return [...groups.values()]
    .map((group) => {
      const deviceIds = [...group.deviceIds];
      const appVersions = [...group.appVersions];
      const platforms = [...group.platforms];
      return { ...group, deviceIds, appVersions, platforms, deviceCount: deviceIds.length, versionCount: appVersions.length };
    })
    .sort((a, b) => b.lastAt - a.lastAt);
}

/** Affected-version and platform counts for the stability charts. */
export function errorDistribution(errors, accessor) {
  const counts = new Map();
  for (const error of errors) {
    const key = typeof accessor === "function" ? accessor(error) : error[accessor];
    const normalised = key ?? "unknown";
    counts.set(normalised, (counts.get(normalised) ?? 0) + 1);
  }
  return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}