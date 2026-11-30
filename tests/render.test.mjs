import assert from "node:assert/strict";
import test from "node:test";
import { assignLanes } from "../src/engine/render.ts";
import { insertAt } from "../src/engine/insert.ts";

const day = (value) => new Date(2026, 0, value);

test("assignLanes reuses a lane when intervals only touch", () => {
  const lanes = assignLanes([
    { start: day(1), end: day(5) },
    { start: day(3), end: day(7) },
    { start: day(8), end: day(9) },
    { start: day(2), end: day(3) },
  ]);

  assert.deepEqual(lanes, [0, 1, 0, 1]);
});

test("assignLanes gives every overlapping interval its own lane", () => {
  const lanes = assignLanes([
    { start: day(1), end: day(10) },
    { start: day(2), end: day(9) },
    { start: day(3), end: day(8) },
  ]);

  assert.deepEqual(lanes, [0, 1, 2]);
});

test("assignLanes reuses a lane once the blocking interval ends", () => {
  const lanes = assignLanes([
    { start: day(1), end: day(10) },
    { start: day(2), end: day(3) },
    { start: day(4), end: day(5) },
  ]);

  assert.deepEqual(lanes, [0, 1, 1]);
});

test("assignLanes returns an empty result for no items", () => {
  assert.deepEqual(assignLanes([]), []);
});

test("insertAt forwards a copy of the clicked date", async () => {
  const requests = [];
  const composer = {
    compose: async (request) => {
      requests.push(request);
    },
  };
  const clicked = new Date(2026, 1, 3, 14, 5);

  await insertAt(composer, "goal", clicked);

  assert.equal(requests.length, 1);
  assert.equal(requests[0].kind, "goal");
  assert.notEqual(requests[0].date, clicked);
  assert.equal(requests[0].date.getTime(), clicked.getTime());
});

test("insertAt rejects an invalid date", async () => {
  const composer = { compose: async () => {} };

  await assert.rejects(insertAt(composer, "task", new Date("nope")));
});
