import assert from "node:assert/strict";
import test from "node:test";
import {
  addZoom,
  formatDate,
  generateBuckets,
  startOf,
  zoomLabel,
} from "../src/engine/time-axis.ts";

test("startOf normalizes to local calendar boundaries", () => {
  const wednesday = new Date(2026, 10, 25, 15, 30, 45);

  const monday = startOf(wednesday, "week");
  assert.equal(monday.getDay(), 1);
  assert.equal(monday.getDate(), 23);
  assert.equal(monday.getHours(), 0);
  assert.equal(monday.getMinutes(), 0);

  const firstOfMonth = startOf(wednesday, "month");
  assert.equal(firstOfMonth.getDate(), 1);
  assert.equal(firstOfMonth.getMonth(), 10);
});

test("addZoom moves whole calendar units", () => {
  const january = new Date(2026, 0, 31, 12);
  const monday = new Date(2026, 0, 5, 12);

  assert.equal(addZoom(january, "month", 1).getMonth(), 1);
  assert.equal(addZoom(january, "year", 2).getFullYear(), 2028);
  assert.equal(addZoom(monday, "week", 1).getDate(), 12);
});

test("generateBuckets covers the range without exceeding the limit", () => {
  const buckets = generateBuckets(
    new Date(2024, 0, 1),
    new Date(2026, 11, 31),
    "year",
    10,
  );

  assert.deepEqual(
    buckets.map((bucket) => bucket.label),
    ["2024", "2025", "2026"],
  );
  assert.equal(buckets[0]?.start.getFullYear(), 2024);
  assert.equal(buckets[2]?.end.getFullYear(), 2026);

  const limited = generateBuckets(
    new Date(2020, 0, 1),
    new Date(2029, 11, 31),
    "year",
    2,
  );
  assert.equal(limited.length, 2);
});

test("generateBuckets returns nothing for invalid input", () => {
  assert.deepEqual(generateBuckets(new Date("nope"), new Date(), "day"), []);
});

test("date labels default to English", () => {
  assert.equal(
    formatDate(new Date(2026, 0, 5), { month: "long", year: "numeric" }),
    "January 2026",
  );
});

test("zoom labels are display ready", () => {
  assert.deepEqual(
    ["day", "week", "month", "year"].map((zoom) => zoomLabel(zoom)),
    ["Day", "Week", "Month", "Year"],
  );
});
