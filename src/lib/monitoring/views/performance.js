import { HEALTH, USAGE_MODULE, USAGE_MODULE_LABEL, getRange } from "../contracts.js";
import { percentileOf } from "../advanced/performance.js";
import { countBy, windowFor } from "./shared.js";

/**
 * Advanced mobile performance: rendering, resources and feature-level timing.
 *
 * Rendering is kept apart from network and backend latency: a slow frame is a
 * local rendering cost, and a slow request is not. Frame budgets come from each
 * device's own refresh rate, so 60 Hz and 120 Hz devices are never compared
 * against the same threshold.
 */
export function buildMobilePerformance(snapshot, { rangeKey = "24h", platform = null } = {}) {
  const range = getRange(rangeKey);
  const { from, to } = windowFor(range, snapshot.clock);
  const inWindow = (sample) => sample.occurredAt >= from && sample.occurredAt <= to && (!platform || sample.platform === platform);

  const rendering = (snapshot.renderingSamples ?? []).filter(inWindow);
  const resources = (snapshot.resourceSamples ?? []).filter(inWindow);
  const features = (snapshot.featureSamples ?? []).filter(inWindow);

  const frameDurations = rendering.map((sample) => sample.frameDurationMs);
  const fpsValues = rendering.map((sample) => sample.fps);
  const totalFrames = rendering.reduce((sum, sample) => sum + (sample.frameCount ?? 0), 0);
  const slowFrames = rendering.reduce((sum, sample) => sum + sample.slowFrames, 0);
  const frozenFrames = rendering.reduce((sum, sample) => sum + sample.frozenFrames, 0);

  const refreshRates = [...new Set(rendering.map((sample) => sample.refreshRateHz))].sort((a, b) => a - b);
  const byRefreshRate = refreshRates.map((hz) => {
    const scoped = rendering.filter((sample) => sample.refreshRateHz === hz);
    const frames = scoped.reduce((sum, sample) => sum + (sample.frameCount ?? 0), 0);
    const slow = scoped.reduce((sum, sample) => sum + sample.slowFrames, 0);
    return {
      refreshRateHz: hz,
      budgetMs: Math.round((1000 / hz) * 10) / 10,
      samples: scoped.length,
      p95FrameMs: Math.round((percentileOf(scoped.map((sample) => sample.frameDurationMs), 95) ?? 0) * 10) / 10,
      p95Fps: Math.round((percentileOf(scoped.map((sample) => sample.fps), 95) ?? 0) * 10) / 10,
      slowFramePct: frames > 0 ? (slow / frames) * 100 : null,
    };
  });

  const byModule = countBy(rendering, (sample) => sample.module).map((entry) => {
    const scoped = rendering.filter((sample) => sample.module === entry.key);
    const frames = scoped.reduce((sum, sample) => sum + (sample.frameCount ?? 0), 0);
    const slow = scoped.reduce((sum, sample) => sum + sample.slowFrames, 0);
    return {
      module: entry.key,
      label: USAGE_MODULE_LABEL[entry.key] ?? entry.key,
      samples: entry.count,
      p95FrameMs: Math.round((percentileOf(scoped.map((sample) => sample.frameDurationMs), 95) ?? 0) * 10) / 10,
      p95Fps: Math.round((percentileOf(scoped.map((sample) => sample.fps), 95) ?? 0) * 10) / 10,
      slowFramePct: frames > 0 ? (slow / frames) * 100 : null,
      freezes: scoped.reduce((sum, sample) => sum + sample.freezes, 0),
    };
  });

  const renderingKpis = [
    {
      id: "fps",
      label: "P95 frames / second",
      value: Math.round((percentileOf(fpsValues, 95) ?? 0) * 10) / 10,
      display: `${Math.round((percentileOf(fpsValues, 95) ?? 0) * 10) / 10} fps`,
      context: `${refreshRates.length} refresh rates observed`,
      state: (percentileOf(fpsValues, 5) ?? 60) < 45 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "95th percentile frame rate across reporting devices. Devices with 60, 90 and 120 Hz panels are reported separately.",
    },
    {
      id: "frame",
      label: "P95 frame time",
      value: Math.round((percentileOf(frameDurations, 95) ?? 0) * 10) / 10,
      display: `${Math.round((percentileOf(frameDurations, 95) ?? 0) * 10) / 10} ms`,
      context: "Against each device budget",
      state: (percentileOf(frameDurations, 95) ?? 0) > 24 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Rendering cost per frame. Not network or backend latency.",
    },
    {
      id: "slow",
      label: "Slow frames",
      value: totalFrames > 0 ? (slowFrames / totalFrames) * 100 : null,
      display: totalFrames > 0 ? `${Math.round((slowFrames / totalFrames) * 1000) / 10}%` : "No samples",
      context: `${slowFrames.toLocaleString("en-US")} of ${totalFrames.toLocaleString("en-US")} frames`,
      state: totalFrames === 0 ? HEALTH.UNKNOWN : (slowFrames / totalFrames) * 100 > 8 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Frames that exceeded the device's frame budget.",
    },
    {
      id: "frozen",
      label: "Frozen frames",
      value: frozenFrames,
      display: frozenFrames.toLocaleString("en-US"),
      context: `${rendering.reduce((sum, sample) => sum + sample.freezes, 0)} freezes`,
      state: frozenFrames > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Frames longer than 700 ms, counted as interface freezes.",
    },
    {
      id: "main_stall",
      label: "Main-thread stall P95",
      value: Math.round(percentileOf(rendering.map((sample) => sample.mainThreadStallMs), 95) ?? 0),
      display: `${Math.round(percentileOf(rendering.map((sample) => sample.mainThreadStallMs), 95) ?? 0)} ms`,
      context: `JS thread ${Math.round(percentileOf(rendering.map((sample) => sample.jsThreadStallMs), 95) ?? 0)} ms`,
      state: (percentileOf(rendering.map((sample) => sample.mainThreadStallMs), 95) ?? 0) > 250 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Longest observed main-thread stall in the window.",
    },
  ];

  const memoryValues = resources.map((sample) => sample.memoryMb);
  const peakValues = resources.map((sample) => sample.peakMemoryMb);
  const cpuValues = resources.map((sample) => sample.cpuPct);
  const pressureEvents = resources.filter((sample) => sample.pressure).length;
  const terminations = resources.filter((sample) => sample.terminated).length;

  const resourceKpis = [
    {
      id: "memory",
      label: "Process memory P95",
      value: Math.round(percentileOf(memoryValues, 95) ?? 0),
      display: `${Math.round(percentileOf(memoryValues, 95) ?? 0)} MB`,
      context: `Peak ${Math.round(percentileOf(peakValues, 95) ?? 0)} MB`,
      state: (percentileOf(memoryValues, 95) ?? 0) > 700 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Resident memory reported by the application process.",
    },
    {
      id: "pressure",
      label: "Memory pressure",
      value: pressureEvents,
      display: pressureEvents.toLocaleString("en-US"),
      context: `${terminations} terminations`,
      state: pressureEvents > 0 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Samples where the platform reported memory pressure. A termination is only linked when the client records one.",
    },
    {
      id: "cpu",
      label: "CPU utilisation P95",
      value: Math.round((percentileOf(cpuValues, 95) ?? 0) * 10) / 10,
      display: `${Math.round((percentileOf(cpuValues, 95) ?? 0) * 10) / 10}%`,
      context: "Process CPU share",
      state: (percentileOf(cpuValues, 95) ?? 0) > 45 ? HEALTH.DEGRADED : HEALTH.HEALTHY,
      tooltip: "Application CPU share. Battery and energy profiling remain unsupported: platform APIs do not report it consistently.",
    },
  ];

  const moduleRows = Object.values(USAGE_MODULE)
    .filter((module) => module !== USAGE_MODULE.STARTUP)
    .map((module) => {
      const scoped = features.filter((sample) => sample.module === module);
      const durations = scoped.map((sample) => sample.durationMs);
      return {
        module,
        label: USAGE_MODULE_LABEL[module],
        samples: durations.length,
        p50: Math.round(percentileOf(durations, 50) ?? 0),
        p95: Math.round(percentileOf(durations, 95) ?? 0),
        p99: Math.round(percentileOf(durations, 99) ?? 0),
        insufficient: durations.length < 20,
      };
    });

  const calendarSamples = features.filter((sample) => sample.module === USAGE_MODULE.CALENDAR && sample.calendar);
  const calendar = {
    samples: calendarSamples.length,
    initialRenderP95: Math.round(percentileOf(calendarSamples.map((sample) => sample.calendar.initialRenderMs), 95) ?? 0),
    pagePreparationP95: Math.round(percentileOf(calendarSamples.map((sample) => sample.calendar.pagePreparationMs), 95) ?? 0),
    appointmentRenderP95: Math.round(percentileOf(calendarSamples.map((sample) => sample.calendar.appointmentRenderMs), 95) ?? 0),
    horizontalScrollP95: Math.round((percentileOf(calendarSamples.map((sample) => sample.calendar.horizontalScrollP95Ms), 95) ?? 0) * 10) / 10,
    verticalScrollP95: Math.round((percentileOf(calendarSamples.map((sample) => sample.calendar.verticalScrollP95Ms), 95) ?? 0) * 10) / 10,
    droppedFramesAvg: Math.round(calendarSamples.reduce((sum, sample) => sum + sample.calendar.droppedFrames, 0) / Math.max(1, calendarSamples.length)),
    densityMax: calendarSamples.length > 0 ? Math.max(...calendarSamples.map((sample) => sample.calendar.appointmentDensity)) : null,
    insufficient: calendarSamples.length < 20,
  };

  const trendBuckets = new Map();
  for (const sample of rendering) {
    const t = Math.floor(sample.occurredAt / (range.bucketMinutes * 60_000)) * range.bucketMinutes * 60_000;
    const entry = trendBuckets.get(t) ?? { t, frames: [], slow: 0, memory: [] };
    entry.frames.push(sample.frameDurationMs);
    entry.slow += sample.slowFrames;
    trendBuckets.set(t, entry);
  }
  for (const sample of resources) {
    const t = Math.floor(sample.occurredAt / (range.bucketMinutes * 60_000)) * range.bucketMinutes * 60_000;
    const entry = trendBuckets.get(t) ?? { t, frames: [], slow: 0, memory: [] };
    entry.memory.push(sample.memoryMb);
    trendBuckets.set(t, entry);
  }
  const trend = [...trendBuckets.values()]
    .sort((a, b) => a.t - b.t)
    .map((entry) => ({
      t: entry.t,
      frameMs: Math.round((percentileOf(entry.frames, 95) ?? 0) * 10) / 10,
      memoryMb: Math.round(percentileOf(entry.memory, 95) ?? 0),
    }));

  return {
    generatedAt: snapshot.clock,
    range: { key: range.key, label: range.label, from, to, bucketMinutes: range.bucketMinutes },
    rendering: { kpis: renderingKpis, byRefreshRate, byModule, samples: rendering.length },
    resources: { kpis: resourceKpis, samples: resources.length, pressureEvents, terminations },
    features: { rows: moduleRows, calendar, samples: features.length },
    trend,
    note: "Rendering performance is local: frame budget, stalls and freezes. It is not network or backend latency, which are measured separately.",
  };
}