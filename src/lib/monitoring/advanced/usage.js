import { USAGE_MODULE } from "../contracts.js";
import { createRandom, hash01, hashString, intBetween } from "../random.js";

/**
 * Privacy-conscious usage analytics.
 *
 * Pseudonymous, aggregate only: no identifier is ever resolved to a person and
 * no content is collected. Definitions live in `USAGE_DEFINITIONS` so the UI and
 * a future collector describe the same thing.
 */

const DAY = 86_400_000;

const MODULE_WEIGHTS = [
  { key: USAGE_MODULE.CALENDAR, weight: 41 },
  { key: USAGE_MODULE.PATIENTS, weight: 26 },
  { key: USAGE_MODULE.RECALLS, weight: 11 },
  { key: USAGE_MODULE.PAYMENTS, weight: 9 },
  { key: USAGE_MODULE.AUTHENTICATION, weight: 7 },
  { key: USAGE_MODULE.SETTINGS, weight: 4 },
  { key: USAGE_MODULE.SYNCHRONIZATION, weight: 2 },
];

export const USAGE_SCREENS = [
  { key: "screen.calendar.day", label: "Calendar · day", module: USAGE_MODULE.CALENDAR, weight: 22 },
  { key: "screen.calendar.week", label: "Calendar · week", module: USAGE_MODULE.CALENDAR, weight: 17 },
  { key: "screen.patient.list", label: "Patient list", module: USAGE_MODULE.PATIENTS, weight: 16 },
  { key: "screen.patient.detail", label: "Patient detail", module: USAGE_MODULE.PATIENTS, weight: 13 },
  { key: "screen.recalls.due", label: "Recalls due", module: USAGE_MODULE.RECALLS, weight: 10 },
  { key: "screen.payments.day", label: "Daily payments", module: USAGE_MODULE.PAYMENTS, weight: 8 },
  { key: "screen.auth.unlock", label: "Unlock", module: USAGE_MODULE.AUTHENTICATION, weight: 6 },
  { key: "screen.settings.sync", label: "Synchronization settings", module: USAGE_MODULE.SETTINGS, weight: 4 },
  { key: "screen.settings.device", label: "Device settings", module: USAGE_MODULE.SETTINGS, weight: 4 },
];

function moduleTotals(random, sessions) {
  const totals = {};
  for (const entry of MODULE_WEIGHTS) {
    const share = entry.weight / 100;
    totals[entry.key] = Math.round(sessions * share * (0.9 + random() * 0.2));
  }
  return totals;
}

function screenTotals(random, sessions) {
  const totals = {};
  for (const entry of USAGE_SCREENS) {
    totals[entry.key] = Math.round(sessions * (entry.weight / 100) * (0.88 + random() * 0.24));
  }
  return totals;
}

export function initUsage(engine, now) {
  const random = createRandom((engine.seed ^ 0x2545f491) >>> 0);
  const deviceCount = engine.devices.length;
  const days = [];

  for (let index = 13; index >= 0; index -= 1) {
    const t = Math.floor((now - index * DAY) / DAY) * DAY;
    const growth = 0.84 + (13 - index) * 0.011;
    const seed = hashString(`usage:${t}`);
    const activeDevices = Math.max(4, Math.round(deviceCount * 0.66 * growth));
    const activeUsers = Math.max(3, Math.round(activeDevices * (0.58 + hash01(seed, 3) * 0.07)));
    const sessions = Math.round(activeUsers * (2.1 + hash01(seed, 5) * 0.9));
    const androidShare = 0.61 + hash01(seed, 7) * 0.04;
    const offlineSessions = Math.round(sessions * (0.12 + hash01(seed, 9) * 0.06));

    days.push({
      t,
      activeUsers,
      activeDevices,
      sessions,
      launches: Math.round(sessions * 1.18),
      offlineSessions,
      averageSessionMs: intBetween(random, 240_000, 900_000),
      byPlatform: {
        android: Math.round(activeDevices * androidShare),
        ios: Math.round(activeDevices * (1 - androidShare)),
      },
      modules: moduleTotals(random, sessions),
      screens: screenTotals(random, sessions),
    });
  }

  engine.advanced.usage = {
    days,
    today: { ...days[days.length - 1] },
    windows: { day: 1, week: 7, month: 14 },
    totals: {
      sessions: days.reduce((sum, day) => sum + day.sessions, 0),
      launches: days.reduce((sum, day) => sum + day.launches, 0),
      offlineSessions: days.reduce((sum, day) => sum + day.offlineSessions, 0),
    },
  };
}

export function tickUsage(engine, random) {
  const usage = engine.advanced.usage;
  if (!usage) return;
  if (random() > 0.55) usage.today.sessions += 1;
  if (random() > 0.6) usage.today.launches += 1;
  if (random() > 0.8) usage.today.offlineSessions += 1;
}

/** Distinct active counts per window. Monotonic by construction: day ≤ week ≤ month. */
export function usageTotals(usage) {
  const days = usage?.days ?? [];
  if (days.length === 0) return { dau: 0, wau: 0, mau: 0, activeDevices: 0, sessions: 0, launches: 0, offlineSessions: 0, averageSessionMs: 0 };
  const last = days[days.length - 1];
  const week = days.slice(-7);
  const month = days.slice(-14);
  const dau = last.activeUsers;
  const wau = Math.max(dau, ...week.map((day) => day.activeUsers));
  const mau = Math.max(wau, Math.round(Math.max(...month.map((day) => day.activeUsers)) * 1.12));
  const sessions = month.reduce((sum, day) => sum + day.sessions, 0);
  return {
    dau,
    wau,
    mau,
    activeDevices: last.activeDevices,
    sessions,
    launches: month.reduce((sum, day) => sum + day.launches, 0),
    offlineSessions: month.reduce((sum, day) => sum + day.offlineSessions, 0),
    averageSessionMs: Math.round(month.reduce((sum, day) => sum + day.averageSessionMs, 0) / month.length),
  };
}