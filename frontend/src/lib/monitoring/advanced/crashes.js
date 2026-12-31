import { ADVANCED_LIMITS, CRASH_CATEGORY, SEVERITY, SYMBOLICATION_STATUS } from "../contracts.js";
import { createRandom, hashString, intBetween, pick, pickWeighted } from "../random.js";

/** hashString returns a number; identifiers need a stable hex suffix. */
function hexSuffix(value) {
  return Math.abs(hashString(value)).toString(16).padStart(8, "0");
}

/**
 * Native crash reports.
 *
 * Sanitized by construction: messages are templates, stacks carry module and
 * symbol names only, and breadcrumbs are limited to the allowlisted fields.
 * A report is only visible to the platform once the client uploads it, which
 * may be the next launch, so `reportedAt` is modelled separately from
 * `occurredAt`.
 */

const MESSAGES = {
  [CRASH_CATEGORY.NATIVE_EXCEPTION]: {
    android: [
      "java.lang.NullPointerException: Attempt to invoke virtual method on a null object reference (CalendarAdapter.onBind)",
      "java.lang.IllegalStateException: Cannot access database on the main thread (SyncWorker.run)",
      "java.lang.IllegalArgumentException: View already has a parent (PatientViewBinder)",
    ],
    ios: [
      "EXC_BAD_ACCESS (SIGSEGV) at 0x0000000104a2c3f0 (CalendarViewController.layoutSubviews)",
      "NSInvalidArgumentException: -[NSNull objectForKeyedSubscript:]: unrecognized selector (PatientRepository)",
      "EXC_CRASH (SIGABRT) in -[PaymentsService refreshSummaryWithCompletion:]",
    ],
  },
  [CRASH_CATEGORY.ANR]: {
    android: ["ANR in com.solt.dentrooper360: Input dispatching timed out (Calendar screen)", "ANR in com.solt.dentrooper360: Broadcast of Intent { act=SYNC_TICK }"],
    ios: ["Main thread stall exceeded 20s during scene update (CalendarViewController)"],
  },
  [CRASH_CATEGORY.OUT_OF_MEMORY]: {
    android: ["OutOfMemoryError: Failed to allocate a 24MB allocation (ImageCache)"],
    ios: ["Terminated due to memory pressure (JetsamEvent: 1.4GB footprint)"],
  },
  [CRASH_CATEGORY.WATCHDOG]: {
    android: ["Watchdog: background sync exceeded its execution window"],
    ios: ["0x8badf00d: scene-update watchdog transgression (SyncCoordinator)"],
  },
  [CRASH_CATEGORY.STACK_OVERFLOW]: {
    android: ["java.lang.StackOverflowError in SyncQueue.run"],
    ios: ["SIGSEGV: stack overflow in -[SyncQueue drain]"],
  },
  [CRASH_CATEGORY.ILLEGAL_STATE]: {
    android: ["IllegalStateException: Fragment already added: PatientDetailFragment"],
    ios: ["NSInternalInconsistencyException: attempt to insert row into a view without a window"],
  },
};

const STACKS = {
  android: [
    [
      { module: "libart.so", symbol: "art_quick_invoke_stub", inApp: false },
      { module: "Dentrooper360", symbol: "com.solt.dentrooper.calendar.CalendarAdapter.onBind", inApp: true },
      { module: "RecyclerView", symbol: "androidx.recyclerview.widget.RecyclerView.onLayout", inApp: false },
      { module: "Choreographer", symbol: "android.view.Choreographer.doFrame", inApp: false },
    ],
    [
      { module: "libhermes.so", symbol: "hermes::vm::Interpreter::interpret", inApp: false },
      { module: "Dentrooper360", symbol: "com.solt.dentrooper.sync.SyncWorker.run", inApp: true },
      { module: "WorkManager", symbol: "androidx.work.impl.WorkerWrapper.run", inApp: false },
    ],
  ],
  ios: [
    [
      { module: "Dentrooper360", symbol: "-[CalendarViewController layoutSubviews]", inApp: true },
      { module: "UIKitCore", symbol: "-[UIView layoutSubviews]", inApp: false },
      { module: "CoreFoundation", symbol: "__CFRUNLOOP_IS_CALLING_OUT_TO_AN_OBSERVER__", inApp: false },
    ],
    [
      { module: "Dentrooper360", symbol: "-[SyncCoordinator drainQueue]", inApp: true },
      { module: "libdispatch.dylib", symbol: "_dispatch_call_block_and_release", inApp: false },
      { module: "libsystem_pthread.dylib", symbol: "_pthread_wqthread", inApp: false },
    ],
  ],
};

const OS_VERSIONS = {
  android: ["Android 14", "Android 13", "Android 12"],
  ios: ["iOS 18.2", "iOS 18.1", "iOS 17.6"],
};

const CATEGORY_WEIGHTS = [
  { key: CRASH_CATEGORY.NATIVE_EXCEPTION, weight: 58 },
  { key: CRASH_CATEGORY.ANR, weight: 14 },
  { key: CRASH_CATEGORY.OUT_OF_MEMORY, weight: 11 },
  { key: CRASH_CATEGORY.WATCHDOG, weight: 8 },
  { key: CRASH_CATEGORY.STACK_OVERFLOW, weight: 5 },
  { key: CRASH_CATEGORY.ILLEGAL_STATE, weight: 4 },
];

const SEVERITY_BY_CATEGORY = {
  [CRASH_CATEGORY.NATIVE_EXCEPTION]: SEVERITY.ERROR,
  [CRASH_CATEGORY.ANR]: SEVERITY.ERROR,
  [CRASH_CATEGORY.OUT_OF_MEMORY]: SEVERITY.CRITICAL,
  [CRASH_CATEGORY.WATCHDOG]: SEVERITY.CRITICAL,
  [CRASH_CATEGORY.STACK_OVERFLOW]: SEVERITY.ERROR,
  [CRASH_CATEGORY.ILLEGAL_STATE]: SEVERITY.WARNING,
};

export const CRASH_SEVERITY = SEVERITY_BY_CATEGORY;

const SCREENS = ["calendar", "patients", "payments", "recalls", "settings"];

function breadcrumbsFor(random, at, platform) {
  const count = intBetween(random, 3, 6);
  const crumbs = [{ category: "lifecycle", name: "Application foregrounded", at: at - 240_000, data: { count: 1 } }];
  for (let index = 0; index < count; index += 1) {
    const roll = random();
    if (roll > 0.62) crumbs.push({ category: "navigation", name: `Opened ${pick(random, SCREENS)} screen`, at: at - intBetween(random, 5_000, 200_000), data: { screenKey: pick(random, SCREENS) } });
    else if (roll > 0.4) crumbs.push({ category: "network", name: "Request completed", at: at - intBetween(random, 2_000, 90_000), data: { outcome: pick(random, ["success", "failure", "timeout"]), durationMs: intBetween(random, 90, 8_400) } });
    else if (roll > 0.24) crumbs.push({ category: "sync", name: "Synchronization pass", at: at - intBetween(random, 10_000, 300_000), data: { count: intBetween(random, 1, 12), outcome: pick(random, ["success", "partial"]) } });
    else crumbs.push({ category: "memory", name: "Memory sample", at: at - intBetween(random, 1_000, 60_000), data: { memoryMb: intBetween(random, 180, 1_420) } });
  }
  crumbs.push({ category: "lifecycle", name: platform === "ios" ? "Terminated by the system" : "Process killed", at, data: { count: 1 } });
  return crumbs.sort((a, b) => a.at - b.at);
}

function symbolicationFor(random, flags) {
  if (flags.unsymbolicatedCrash) return random() > 0.55 ? SYMBOLICATION_STATUS.UNSYMBOLICATED : SYMBOLICATION_STATUS.PARTIAL;
  const roll = random();
  if (roll > 0.94) return SYMBOLICATION_STATUS.PENDING;
  if (roll > 0.88) return SYMBOLICATION_STATUS.PARTIAL;
  if (roll > 0.86) return SYMBOLICATION_STATUS.UNSYMBOLICATED;
  return SYMBOLICATION_STATUS.SYMBOLICATED;
}

export function createCrashReport(engine, random, { at }) {
  const flags = engine.advanced?.flags ?? {};
  const forcedPlatform = flags.nativeAndroidCrash ? "android" : flags.nativeIosCrash ? "ios" : null;
  const platform = forcedPlatform ?? (random() > 0.38 ? "android" : "ios");
  const pool = engine.devices.filter((device) => device.platform === platform);
  const device = pool.length > 0 ? pick(random, pool) : pick(random, engine.devices);
  const category = forcedPlatform
    ? forcedPlatform === "ios" ? pick(random, [CRASH_CATEGORY.WATCHDOG, CRASH_CATEGORY.NATIVE_EXCEPTION]) : pick(random, [CRASH_CATEGORY.NATIVE_EXCEPTION, CRASH_CATEGORY.ANR])
    : pickWeighted(random, CATEGORY_WEIGHTS).key;

  const messages = MESSAGES[category][platform] ?? MESSAGES[category].android;
  const message = pick(random, messages);
  const stack = pick(random, STACKS[platform]).map((frame) => ({ ...frame, offset: intBetween(random, 16, 9_999) }));
  const mobileReleases = engine.advanced.releases.filter((release) => release.component === "mobile_app");
  const currentRelease = mobileReleases.find((release) => release.status === "current") ?? mobileReleases[0];
  const olderRelease = flags.releaseCrashIncrease && random() > 0.35 ? mobileReleases[1] : currentRelease;
  const release = olderRelease ?? currentRelease;
  const symbolication = symbolicationFor(random, flags);
  const delayMinutes = flags.delayedCrashReport ? intBetween(random, 240, 540) : random() > 0.4 ? intBetween(random, 2, 45) : 0;
  const occurredAt = at;
  const reportedAt = occurredAt + delayMinutes * 60_000;
  const memoryMb = intBetween(random, 210, 1_180) + (flags.memoryPressure ? 620 : 0);

  engine.advanced.crashSeq += 1;

  return {
    id: `crash_${(0x4d000 + engine.advanced.crashSeq).toString(16)}`,
    fingerprint: `crash_${hexSuffix(`${category}|${message}|${stack[1]?.symbol ?? ""}`)}`,
    category,
    severity: SEVERITY_BY_CATEGORY[category],
    platform,
    message,
    deviceId: device?.id ?? "dev_unknown",
    deviceModel: device?.model ?? (platform === "ios" ? "iPhone 13" : "Pixel 8"),
    osVersion: device?.osVersion ?? pick(random, OS_VERSIONS[platform]),
    appVersion: release?.version ?? "4.8.2",
    build: release?.build ?? "4820",
    releaseId: release?.id ?? null,
    sessionId: `ses_${hexSuffix(`${device?.id}:${occurredAt}`)}`,
    thread: pick(random, ["main", "sync-worker", "hermes", "io-queue"]),
    symbolication,
    stack: symbolication === SYMBOLICATION_STATUS.UNSYMBOLICATED ? stack.map((frame) => ({ ...frame, symbol: `<unresolved> +0x${frame.offset.toString(16)}` })) : stack,
    breadcrumbs: breadcrumbsFor(random, occurredAt, platform),
    memory: { memoryMb, peakMb: Math.round(memoryMb * 1.22), pressure: flags.memoryPressure || category === CRASH_CATEGORY.OUT_OF_MEMORY },
    terminated: category === CRASH_CATEGORY.OUT_OF_MEMORY || category === CRASH_CATEGORY.WATCHDOG,
    customerId: device?.customerId ?? null,
    occurredAt,
    reportedAt: reportedAt <= engine.clock ? reportedAt : null,
    correlationId: `cor_${hexSuffix(`crash:${device?.id}:${occurredAt}`)}`,
  };
}

export function pushCrash(engine, report) {
  engine.advanced.crashReports = [report, ...engine.advanced.crashReports].slice(0, ADVANCED_LIMITS.crashReports);
}

export function initCrashes(engine, now) {
  engine.advanced.crashSeq = 0;
  engine.advanced.crashReports = [];
  const random = createRandom((engine.seed ^ 0x68e31da4) >>> 0);
  for (let index = 0; index < 34; index += 1) {
    pushCrash(engine, createCrashReport(engine, random, { at: now - intBetween(random, 90_000, 6 * 3_600_000) }));
  }
}

export function tickCrashes(engine, random) {
  const count = intBetween(random, 0, ADVANCED_LIMITS.crashReportsPerTick);
  for (let index = 0; index < count; index += 1) {
    pushCrash(engine, createCrashReport(engine, random, { at: engine.clock - intBetween(random, 0, 20_000) }));
  }
}