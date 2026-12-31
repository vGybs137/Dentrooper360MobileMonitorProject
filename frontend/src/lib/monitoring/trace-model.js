/**
 * Trace hierarchy maths.
 *
 * The one rule this module exists to enforce: an operation's duration is the
 * span of time it occupied, never the arithmetic sum of its spans. Parallel
 * spans overlap, so summing them double-counts wall-clock time. Everything the
 * waterfall renders (offsets, self time, gaps, concurrency) is derived here so
 * the UI cannot invent its own arithmetic.
 */

export function spanEnd(span) {
  return span.startOffsetMs + span.durationMs;
}

/** Wall-clock window of a span set: earliest start to latest end. */
export function traceWindow(spans) {
  if (!spans || spans.length === 0) return { start: 0, end: 0, durationMs: 0 };
  let start = Infinity;
  let end = 0;
  for (const span of spans) {
    if (span.startOffsetMs < start) start = span.startOffsetMs;
    const spanFinish = spanEnd(span);
    if (spanFinish > end) end = spanFinish;
  }
  return { start: start === Infinity ? 0 : start, end, durationMs: Math.max(0, end - (start === Infinity ? 0 : start)) };
}

export function spansOverlap(a, b) {
  return a.startOffsetMs < spanEnd(b) && b.startOffsetMs < spanEnd(a);
}

/**
 * Build a parent/child forest. Missing parents and cycles are handled without
 * inventing relationships: such spans become orphan roots and are flagged, so
 * the UI can label a partially captured trace honestly.
 */
export function buildSpanTree(spans) {
  const nodes = new Map();
  for (const span of spans) nodes.set(span.spanId, { ...span, children: [], orphan: false });

  const roots = [];
  for (const node of nodes.values()) {
    const parent = node.parentSpanId ? nodes.get(node.parentSpanId) : null;
    if (parent && parent.spanId !== node.spanId) parent.children.push(node);
    else {
      node.orphan = Boolean(node.parentSpanId);
      roots.push(node);
    }
  }

  const reachable = new Set();
  const walk = (node) => {
    if (reachable.has(node.spanId)) return;
    reachable.add(node.spanId);
    for (const child of node.children) walk(child);
  };
  roots.forEach(walk);

  for (const node of nodes.values()) {
    if (!reachable.has(node.spanId)) {
      node.orphan = true;
      roots.push(node);
    }
  }

  const visited = new Set();
  const sortChildren = (node) => {
    if (visited.has(node.spanId)) return;
    visited.add(node.spanId);
    node.children.sort((a, b) => a.startOffsetMs - b.startOffsetMs || b.durationMs - a.durationMs);
    node.children.forEach(sortChildren);
  };
  roots.sort((a, b) => a.startOffsetMs - b.startOffsetMs);
  roots.forEach(sortChildren);
  return roots;
}

/** Depth-first rows for the waterfall, honouring collapsed nodes. */
export function flattenTree(roots, collapsed = new Set()) {
  const rows = [];
  const seen = new Set();
  const visit = (node, depth) => {
    if (seen.has(node.spanId)) return;
    seen.add(node.spanId);
    const hasChildren = node.children.length > 0;
    rows.push({ ...node, depth, hasChildren, expanded: hasChildren ? !collapsed.has(node.spanId) : false });
    if (hasChildren && !collapsed.has(node.spanId)) node.children.forEach((child) => visit(child, depth + 1));
  };
  roots.forEach((root) => visit(root, 0));
  return rows;
}

/** Merged length of a set of intervals. Overlaps count once. */
export function unionDuration(intervals) {
  if (!intervals || intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  let total = 0;
  let currentStart = sorted[0].start;
  let currentEnd = sorted[0].end;
  for (let index = 1; index < sorted.length; index += 1) {
    const interval = sorted[index];
    if (interval.start > currentEnd) {
      total += currentEnd - currentStart;
      currentStart = interval.start;
      currentEnd = interval.end;
    } else if (interval.end > currentEnd) {
      currentEnd = interval.end;
    }
  }
  return total + (currentEnd - currentStart);
}

/** Time a span spent executing its own work, excluding child spans. */
export function selfTime(node) {
  if (!node.children || node.children.length === 0) return node.durationMs;
  const children = node.children.map((child) => ({
    start: Math.max(0, child.startOffsetMs - node.startOffsetMs),
    end: Math.min(node.durationMs, spanEnd(child) - node.startOffsetMs),
  })).filter((interval) => interval.end > interval.start);
  return Math.max(0, node.durationMs - unionDuration(children));
}

/** Maximum number of spans active at the same instant. */
export function maxConcurrency(spans) {
  const events = [];
  for (const span of spans) {
    events.push({ at: span.startOffsetMs, delta: 1 });
    events.push({ at: spanEnd(span), delta: -1 });
  }
  events.sort((a, b) => a.at - b.at || a.delta - b.delta);
  let active = 0;
  let peak = 0;
  for (const event of events) {
    active += event.delta;
    if (active > peak) peak = active;
  }
  return peak;
}

/** True when at least two sibling spans overlap in time. */
export function hasParallelSpans(roots) {
  const check = (node) => {
    for (let index = 1; index < node.children.length; index += 1) {
      if (spansOverlap(node.children[index - 1], node.children[index])) return true;
    }
    return node.children.some(check);
  };
  return roots.some(check);
}

/**
 * Periods inside the trace window where no span was recorded. These are
 * uninstrumented time, not failures, and the waterfall labels them as such.
 */
export function uninstrumentedGaps(spans, durationMs) {
  if (!spans || spans.length === 0) return [];
  const intervals = spans.map((span) => ({ start: span.startOffsetMs, end: spanEnd(span) }));
  const sorted = intervals.sort((a, b) => a.start - b.start);
  const gaps = [];
  let cursor = 0;
  for (const interval of sorted) {
    if (interval.start > cursor) gaps.push({ start: cursor, end: interval.start, durationMs: interval.start - cursor });
    cursor = Math.max(cursor, interval.end);
  }
  if (durationMs > cursor) gaps.push({ start: cursor, end: durationMs, durationMs: durationMs - cursor });
  return gaps;
}

/** Longest chain of nested spans. Used to describe the dominant path. */
export function longestSpanChain(roots) {
  let best = [];
  const walk = (node, chain) => {
    const next = [...chain, node];
    if (next.reduce((sum, span) => sum + span.durationMs, 0) > best.reduce((sum, span) => sum + span.durationMs, 0)) best = next;
    node.children.forEach((child) => walk(child, next));
  };
  roots.forEach((root) => walk(root, []));
  return best;
}

export function summariseSpans(spans) {
  const components = [...new Set(spans.map((span) => span.component))];
  const failed = spans.filter((span) => span.status === "error");
  return {
    spanCount: spans.length,
    failedSpans: failed.length,
    components,
    errorCodes: [...new Set(failed.map((span) => span.errorCode).filter(Boolean))],
  };
}

/** Instrumented share of the trace window. */
export function traceCoverage(spans, durationMs) {
  if (durationMs <= 0) return { instrumentedMs: 0, coveragePct: 0, gaps: [] };
  const instrumentedMs = unionDuration(spans.map((span) => ({ start: span.startOffsetMs, end: spanEnd(span) })));
  return {
    instrumentedMs,
    coveragePct: Math.min(100, (instrumentedMs / durationMs) * 100),
    gaps: uninstrumentedGaps(spans, durationMs),
  };
}