/**
 * Deterministic pseudo-randomness for the simulation.
 *
 * Everything is a pure function of (seed, position) so any surface can rebuild
 * the exact same series at any time — charts, tables and counters always agree.
 */

export function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Uniform value in [0, 1) for an integer position under a seed. */
export function hash01(seed, position) {
  let hash = seed ^ Math.imul(position | 0, 0x27d4eb2d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

/** Smooth (interpolated) value noise — organic curves without storing history. */
export function smoothNoise(seed, position) {
  const base = Math.floor(position);
  const fraction = position - base;
  const eased = fraction * fraction * (3 - 2 * fraction);
  const start = hash01(seed, base);
  const end = hash01(seed, base + 1);
  return start + (end - start) * eased;
}

/** Mulberry32 — a small, fast, seedable generator for sequential draws. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(random, items) {
  return items[Math.floor(random() * items.length) % items.length];
}

export function pickWeighted(random, entries, weightOf = (entry) => entry.weight ?? 1) {
  const total = entries.reduce((sum, entry) => sum + weightOf(entry), 0);
  let threshold = random() * total;
  for (const entry of entries) {
    threshold -= weightOf(entry);
    if (threshold <= 0) return entry;
  }
  return entries[entries.length - 1];
}

export function between(random, min, max) {
  return min + random() * (max - min);
}

export function intBetween(random, min, max) {
  return Math.round(between(random, min, max));
}