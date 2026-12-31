/**
 * Formatting helpers shared by every monitoring surface.
 *
 * All date/time output uses an explicit locale and time zone (UTC) so the same
 * value renders identically everywhere and never depends on the host machine.
 */

export const DISPLAY_LOCALE = "en-GB";
export const DISPLAY_TIME_ZONE = "UTC";

const numberFormat = new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat(DISPLAY_LOCALE, { notation: "compact", maximumFractionDigits: 1 });

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return numberFormat.format(value);
}

export function formatDecimal(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (digits === 1) return oneDecimal.format(value);
  return new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function formatCompact(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (Math.abs(value) < 1000) return formatNumber(value);
  return compactFormat.format(value);
}

export function formatPercent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${formatDecimal(value, digits)}%`;
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${formatDecimal(ms / 1000, 1)}s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  if (minutes < 60) return `${minutes}m ${seconds}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export function formatAge(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "—";
  if (ms < 1000) return "just now";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function formatClock(timestamp) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(timestamp));
}

export function formatTime(timestamp) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(timestamp));
}

export function formatDateTime(timestamp) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(timestamp));
}

export function formatDate(timestamp) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(timestamp));
}

/** Axis labels: clock time for short ranges, calendar dates for long ones. */
export function formatAxisTime(timestamp, bucketMinutes = 60) {
  if (bucketMinutes >= 1440) {
    return new Intl.DateTimeFormat(DISPLAY_LOCALE, { day: "2-digit", month: "short", timeZone: DISPLAY_TIME_ZONE }).format(
      new Date(timestamp),
    );
  }
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  }).format(new Date(timestamp));
}

export function formatRangeLabel(from, to, bucketMinutes) {
  const sameDay = new Date(from).getUTCDate() === new Date(to).getUTCDate();
  return sameDay ? `${formatAxisTime(from, 60)} – ${formatDateTime(to)} ${DISPLAY_TIME_ZONE}` : `${formatDateTime(from)} – ${formatDateTime(to)} ${DISPLAY_TIME_ZONE}`;
}

export function formatValueWithUnit(value, unit) {
  if (value === null || value === undefined) return "—";
  return unit ? `${formatNumber(value)} ${unit}` : formatNumber(value);
}