import test from "node:test";
import assert from "node:assert/strict";
import { countBy, matchesSearch, queryList, sumBy } from "../views/shared.js";

const ROWS = [
  { id: "a", name: "Alpha", count: 5, at: 300 },
  { id: "b", name: "Bravo", count: 1, at: 100 },
  { id: "c", name: "Charlie", count: 9, at: 200 },
  { id: "d", name: "Delta", count: 3, at: 400 },
];

test("filters are combined with AND", () => {
  const result = queryList(ROWS, { filters: [(row) => row.count > 2, (row) => row.name.startsWith("A")] });
  assert.deepEqual(result.items.map((row) => row.id), ["a"]);
});

test("sorting is stable in both directions", () => {
  const ascending = queryList(ROWS, { sort: { key: "count", dir: "asc" } });
  assert.deepEqual(ascending.items.map((row) => row.count), [1, 3, 5, 9]);
  const descending = queryList(ROWS, { sort: { key: "count", dir: "desc" } });
  assert.deepEqual(descending.items.map((row) => row.count), [9, 5, 3, 1]);
});

test("custom sort accessors are supported", () => {
  const result = queryList(ROWS, { sort: { key: "nameLength", dir: "desc" }, sorters: { nameLength: (row) => row.name.length } });
  assert.equal(result.items[0].name, "Charlie");
});

test("pagination clamps to the available pages", () => {
  const pageOne = queryList(ROWS, { page: 1, pageSize: 2 });
  assert.deepEqual(pageOne.items.map((row) => row.id), ["a", "b"]);
  assert.equal(pageOne.pageCount, 2);

  const pageTwo = queryList(ROWS, { page: 2, pageSize: 2 });
  assert.deepEqual(pageTwo.items.map((row) => row.id), ["c", "d"]);

  const beyond = queryList(ROWS, { page: 99, pageSize: 2 });
  assert.equal(beyond.page, 2);
});

test("text search matches any of the given fields", () => {
  assert.equal(matchesSearch(ROWS[0], "alph", ["name"]), true);
  assert.equal(matchesSearch(ROWS[0], "zzz", ["name", "id"]), false);
  assert.equal(matchesSearch(ROWS[0], "zzz", ["name"]), false);
  const result = queryList(ROWS, { search: "bra", searchFields: ["name"] });
  assert.deepEqual(result.items.map((row) => row.id), ["b"]);
});

test("empty and null values sort last", () => {
  const rows = [{ id: "x", at: null }, { id: "y", at: 10 }];
  const ascending = queryList(rows, { sort: { key: "at", dir: "asc" } });
  assert.deepEqual(ascending.items.map((row) => row.id), ["y", "x"]);
});

test("countBy and sumBy aggregate correctly", () => {
  assert.deepEqual(countBy(ROWS, "name").map((entry) => entry.key).sort(), ["Alpha", "Bravo", "Charlie", "Delta"]);
  assert.equal(sumBy(ROWS, "count"), 18);
  const grouped = countBy([...ROWS, { id: "e", name: "Alpha", count: 0, at: 0 }], (row) => row.name);
  assert.equal(grouped.find((entry) => entry.key === "Alpha").count, 2);
});