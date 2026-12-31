/**
 * Shared list operations used by every module view model.
 *
 * Filtering, sorting and pagination live here (not in components) so a future
 * REST provider can move the same parameters server-side without changing the
 * pages: each page passes `{ filters, search, sort, page, pageSize }`.
 */

export function inWindow(timestamp, from, to) {
  if (timestamp === null || timestamp === undefined) return false;
  return timestamp >= from && timestamp <= to;
}

export function matchesSearch(item, query, fields) {
  if (!query || !query.trim()) return true;
  const needle = query.trim().toLowerCase();
  return fields.some((field) => {
    const value = typeof field === "function" ? field(item) : item[field];
    return value !== null && value !== undefined && String(value).toLowerCase().includes(needle);
  });
}

export function compareValues(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * Apply a filter set, a text search, a sort and pagination to a list.
 *
 * @param {Array} items
 * @param {{filters?: Function[], search?: string, searchFields?: Array<string|Function>,
 *          sort?: {key: string, dir: "asc"|"desc"}|null, sorters?: Object<string, Function|string>,
 *          page?: number, pageSize?: number}} options
 */
export function queryList(items, { filters = [], search = "", searchFields = [], sort = null, sorters = {}, page = 1, pageSize = 20 } = {}) {
  const filtered = filters.length > 0 ? items.filter((item) => filters.every((predicate) => predicate(item))) : items;
  const searched = search ? filtered.filter((item) => matchesSearch(item, search, searchFields)) : filtered;

  let sorted = searched;
  if (sort && sort.key) {
    const sorter = sorters[sort.key] ?? sort.key;
    const accessor = typeof sorter === "function" ? sorter : (item) => item[sorter];
    sorted = [...searched].sort((a, b) => (sort.dir === "asc" ? compareValues(accessor(a), accessor(b)) : compareValues(accessor(b), accessor(a))));
  }

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  return {
    items: sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    total: sorted.length,
    page: currentPage,
    pageCount,
    pageSize,
  };
}

export function countBy(items, accessor) {
  const counts = new Map();
  for (const item of items) {
    const key = typeof accessor === "function" ? accessor(item) : item[accessor];
    const normalised = key ?? "unknown";
    counts.set(normalised, (counts.get(normalised) ?? 0) + 1);
  }
  return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

export function sumBy(items, accessor) {
  return items.reduce((sum, item) => sum + (typeof accessor === "function" ? accessor(item) : item[accessor] ?? 0), 0);
}

/** Distribution rows for the donut / bar charts: [{key, label, count, color}] */
export function distribution(entries, labelFor, colorFor) {
  return entries.map((entry) => ({
    key: entry.key,
    label: labelFor(entry.key),
    count: entry.count,
    color: colorFor(entry.key),
  }));
}

export function windowFor(range, now) {
  const span = range.minutes * 60_000;
  return { from: now - span, to: now, bucketMinutes: range.bucketMinutes };
}

export function telemetryBlock(snapshot, { realNow = Date.now(), staleAfterMs = 180_000 } = {}) {
  return {
    lastTelemetryAt: snapshot.lastTickAt,
    ageMs: Math.max(0, realNow - snapshot.lastTickAt),
    stale: realNow - snapshot.lastTickAt > staleAfterMs,
    paused: snapshot.paused,
    scenarioKey: snapshot.scenarioKey ?? null,
  };
}