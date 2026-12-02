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
    path: "Ziele/Studium.md",
    tags: ["goal", "timeline"],
    type: "range",
    status: "aktiv",
    color: "blue",
    categories: ["University"],
    start: new Date(2024, 9, 1),
    end: new Date(2028, 2, 31),
  },
  {
    path: "Ziele/Auswandern.md",
    tags: ["goal"],
    type: "point",
    status: "erreicht",
    color: "green",
    categories: ["Trips"],
    start: new Date(2025, 5, 1),
    end: new Date(2025, 5, 1),
  },
  {
    path: "Notes/Idee.md",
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
    byFolder("Ziele"),
    byWindow(new Date(2025, 0, 1), new Date(2025, 11, 31)),
    byStatus(["AKTIV"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Ziele/Studium.md"]);
});

test("any value inside one filter matches, filters still combine with AND", () => {
  const result = queryItems(goals, byType(["point", "range"]), byStatus(["erreicht"]));

  assert.deepEqual(result.map((goal) => goal.path), ["Ziele/Auswandern.md"]);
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
    byStatus(["aktiv"]),
    byColor(["BLUE"]),
    byCategory(["university"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Ziele/Studium.md"]);
});

test("color and category match any selected value", () => {
  const result = queryItems(
    goals,
    byColor(["green", "blue"]),
    byCategory(["Trips"]),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Ziele/Auswandern.md"]);
});

test("window includes overlapping ranges and points on the boundary", () => {
  const result = queryItems(
    goals,
    byWindow(new Date(2028, 2, 31), new Date(2028, 2, 31)),
  );

  assert.deepEqual(result.map((goal) => goal.path), ["Ziele/Studium.md"]);
});

test("folder filter is prefix based and case insensitive", () => {
  assert.deepEqual(
    queryItems(goals, byFolder("ziele/")).map((goal) => goal.path),
    ["Ziele/Studium.md", "Ziele/Auswandern.md"],
  );
});
