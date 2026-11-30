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
