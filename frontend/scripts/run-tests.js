import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MIN_TEST_FILES = 18;
const MIN_TESTS = 175;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const testsDir = join(root, "src", "lib", "monitoring", "__tests__");
const files = readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.js"))
  .sort()
  .map((name) => join("src", "lib", "monitoring", "__tests__", name));

if (files.length === 0) {
  console.error("No monitoring test files were discovered.");
  process.exit(1);
}

if (files.length < MIN_TEST_FILES) {
  console.error(
    `Discovered ${files.length} test files; expected at least ${MIN_TEST_FILES}.`,
  );
  process.exit(1);
}

console.log(`Discovered ${files.length} test files`);

const result = spawnSync(
  process.execPath,
  ["--test", "--test-reporter=tap", ...files],
  {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  },
);

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

const tests = Number((result.stdout.match(/^# tests (\d+)\r?$/m) || [])[1]);
const pass = Number((result.stdout.match(/^# pass (\d+)\r?$/m) || [])[1]);
const fail = Number((result.stdout.match(/^# fail (\d+)\r?$/m) || [])[1]);

if (!Number.isFinite(tests) || !Number.isFinite(pass) || !Number.isFinite(fail)) {
  console.error("Could not read the node:test TAP summary.");
  process.exit(1);
}

console.log(`Executed ${tests} tests; ${pass} passed; ${fail} failed`);

if (tests < MIN_TESTS || pass < MIN_TESTS || fail !== 0 || pass !== tests) {
  console.error(
    `Expected at least ${MIN_TESTS} passing tests with no failures; got ${pass} passed of ${tests}.`,
  );
  process.exit(1);
}

process.exit(result.status ?? 1);
