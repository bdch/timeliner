import assert from "node:assert/strict";
import test from "node:test";
import {
  allOf,
  byCategory,
  byColor,
  byFolder,
  byStatus,
  byTags,
  byType,
  byWindow,
  queryItems,
} from "../src/engine/query.ts";

const goals = [
  {
    path: "Goals/Studies.md",
    tags: ["goal", "timeline"],
    type: "range",
    status: "active",
    color: "blue",
    categories: ["University"],
    start: new Date(2024, 9, 1),
    end: new Date(2028, 2, 31),
  },
  {
    path: "Goals/Emigrate.md",
    tags: ["goal"],
    type: "point",
    status: "achieved",
    color: "green",
    categories: ["Trips"],
    start: new Date(2025, 5, 1),
    end: new Date(2025, 5, 1),
  },
  {
    path: "Notes/Idea.md",
    tags: ["note"],
    type: "note",
    categories: ["Ideas"],
    start: new Date(2026, 0, 1),
    end: new Date(2026, 0, 1),
  },
];

test("filters compose with AND semantics", () => {
  const result = queryItems(
    goals,
    byTags(["goal", "#timeline"]),
    byFolder("Goals"),
    byWindow(new Date(2025, 0, 1), new Date(2025, 11, 31)),
    byStatus(["ACTIVE"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Goals/Studies.md"]);
});

test("any value inside one filter matches, filters still combine with AND", () => {
  const result = queryItems(goals, byType(["point", "range"]), byStatus(["achieved"]));

  assert.deepEqual(result.map((goal) => goal.path), ["Goals/Emigrate.md"]);
});

test("empty filters do not constrain", () => {
  const everything = allOf(
    byTags([]),
    byFolder(""),
    byType([]),
    byStatus([]),
    byColor([]),
    byCategory([]),
  );

  assert.equal(goals.filter(everything).length, goals.length);
});

test("color and category combine with the other filters", () => {
  const result = queryItems(
    goals,
    byStatus(["active"]),
    byColor(["BLUE"]),
    byCategory(["university"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Goals/Studies.md"]);
});

test("color and category match any selected value", () => {
  const result = queryItems(
    goals,
    byColor(["green", "blue"]),
    byCategory(["Trips"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Goals/Emigrate.md"]);
});

test("window includes overlapping ranges and points on the boundary", () => {
  const result = queryItems(
    goals,
    byWindow(new Date(2028, 2, 31), new Date(2028, 2, 31)),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Goals/Studies.md"]);
});

test("folder filter is prefix based and case insensitive", () => {
  assert.deepEqual(
    queryItems(goals, byFolder("goals/")).map((goal) => goal.path),
    ["Goals/Studies.md", "Goals/Emigrate.md"],
  );
});
