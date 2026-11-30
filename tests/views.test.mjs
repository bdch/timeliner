import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  ACTIVITY_VIEW,
  GOALS_VIEW,
  VIEW_DEFINITIONS,
} from "../src/views/definitions.ts";

test("defines two distinct views", () => {
  assert.equal(VIEW_DEFINITIONS.length, 2);
  assert.equal(new Set(VIEW_DEFINITIONS.map((view) => view.type)).size, 2);
  assert.deepEqual(
    VIEW_DEFINITIONS.map((view) => view.displayText),
    ["Lebensziele", "Activity"],
  );
  assert.deepEqual(
    VIEW_DEFINITIONS.map((view) => view.defaultZoom),
    ["year", "week"],
  );
});

test("both views consume the shared engine", async () => {
  const read = (file) =>
    readFile(new URL(`../src/views/${file}`, import.meta.url), "utf8");

  const goalsView = await read("goals-view.ts");
  assert.match(goalsView, /from "\.\/goals-render"/);

  const goalsRender = await read("goals-render.ts");
  assert.match(goalsRender, /from "\.\.\/engine\/render"/);
  assert.match(goalsRender, /from "\.\.\/engine\/time-axis"/);

  const activityView = await read("activity-view.ts");
  assert.match(activityView, /from "\.\.\/engine\/render"/);
  assert.match(activityView, /from "\.\.\/engine\/time-axis"/);
});

test("bundle registers both views", async () => {
  const bundle = await readFile(new URL("../main.js", import.meta.url), "utf8");

  for (const view of [GOALS_VIEW, ACTIVITY_VIEW]) {
    assert.ok(bundle.includes(view.type), `missing view type: ${view.type}`);
  }
});

test("bundle never registers the ob-timeline codeblock", async () => {
  const bundle = await readFile(new URL("../main.js", import.meta.url), "utf8");

  assert.ok(!bundle.includes("ob-timeline"));
  assert.ok(!bundle.includes("registerMarkdownCodeBlockProcessor"));
});
