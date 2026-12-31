import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { formatAge } from "../../format.js";

test("formatAge already includes the ago suffix", () => {
  assert.equal(formatAge(null), "—");
  assert.equal(formatAge(500), "just now");
  assert.equal(formatAge(5_000), "5s ago");
  assert.equal(formatAge(5 * 60_000), "5m ago");
  assert.equal(formatAge(3 * 3_600_000), "3h ago");
  assert.equal(formatAge(2 * 86_400_000), "2d ago");
  assert.equal(formatAge(5_000).includes("ago ago"), false);
});

test("passing a timestamp into formatAge produces a multi-decade age", () => {
  const timestamp = 1_767_225_600_000;
  const formatted = formatAge(timestamp);
  assert.match(formatted, /^\d+d ago$/);
  assert.notEqual(formatted, formatAge(5 * 60_000));
});

function collectSources(dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collectSources(path, files);
    else if (/\.(js|jsx)$/.test(entry.name)) files.push(path);
  }
  return files;
}

test("monitoring surfaces do not append a second ago after formatAge", () => {
  const offenders = collectSources("src").filter((file) => {
    const source = readFileSync(file, "utf8");
    return /formatAge\([\s\S]*?\)\} ago/.test(source) || /`\$\{formatAge\([\s\S]*?\)\} ago`/.test(source);
  });
  assert.deepEqual(offenders, []);
});
