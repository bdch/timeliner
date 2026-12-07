import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import {
  ACTIVITY_VIEW,
  GOALS_VIEW,
  VIEW_DEFINITIONS,
} from "../src/views/definitions.ts";

const EXPECTED_VIEWS = ["Goals", "Activity"];

test("defines two distinct views", () => {
  assert.equal(VIEW_DEFINITIONS.length, EXPECTED_VIEWS.length);
  assert.deepEqual(
    new Set(VIEW_DEFINITIONS.map((view) => view.type)).size,
    VIEW_DEFINITIONS.length,
  );
  assert.deepEqual(
    VIEW_DEFINITIONS.map((view) => view.displayText),
    EXPECTED_VIEWS,
  );
  assert.deepEqual(
    VIEW_DEFINITIONS.map((view) => view.defaultZoom),
    ["year", "week"],
  );
  assert.equal(
    new Set(VIEW_DEFINITIONS.map((view) => view.openCommandId)).size,
    VIEW_DEFINITIONS.length,
  );

  for (const view of VIEW_DEFINITIONS) {
    assert.equal(typeof view.load, "function");
  }
});

test("every view module has exactly one definition", async () => {
  const dir = new URL("../src/views/", import.meta.url);
  const files = (await readdir(dir)).filter((file) =>
    file.endsWith("-view.ts"),
  );
  const source = await readFile(new URL("definitions.ts", dir), "utf8");

  assert.ok(files.length > 0);

  for (const file of files) {
    const specifier = `import("./${file.slice(0, -3)}")`;
    const count = source.split(specifier).length - 1;
    assert.equal(count, 1, `${file} needs exactly one definition`);
  }
});

test("both views consume the shared engine", async () => {
  const read = (file) =>
    readFile(new URL(`../src/views/${file}`, import.meta.url), "utf8");

  const goalsView = await read("goals-view.ts");
  assert.match(goalsView, /from "\.\/goals-render"/);

  const goalsRender = await read("goals-render.ts");
  assert.match(goalsRender, /from "\.\.\/engine\/render(\.ts)?"/);
  assert.match(goalsRender, /from "\.\.\/engine\/time-axis(\.ts)?"/);

  const activityView = await read("activity-view.ts");
  assert.match(activityView, /from "\.\.\/engine\/render"/);
  assert.match(activityView, /from "\.\.\/engine\/time-axis"/);
});

test("the engine never imports an adapter", async () => {
  const dir = new URL("../src/engine/", import.meta.url);
  const files = (await readdir(dir, { recursive: true }))
    .filter((file) => file.endsWith(".ts"))
    .map((file) => file.replace(/\\/g, "/"));

  assert.ok(files.length > 0);

  for (const file of files) {
    const source = await readFile(new URL(file, dir), "utf8");
    assert.doesNotMatch(source, /adapters\//, file);
  }
});

test("plugin wiring uses the view and command modules", async () => {
  const main = await readFile(
    new URL("../src/main.ts", import.meta.url),
    "utf8",
  );

  assert.match(main, /registerViews\(this\)/);
  assert.match(main, /registerCommands\(this\)/);
  assert.match(main, /resolveTimelineSettings\(/);
  assert.match(main, /vaultPathFinder\(/);
  assert.match(main, /saveData\(resolved\.settings\)/);
  assert.doesNotMatch(main, /class TimelineSettingTab/);
  assert.doesNotMatch(main, /composeGoal|logSampleActivity/);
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

test("release bundle has no sample command or leaf detach", async () => {
  const bundle = await readFile(new URL("../main.js", import.meta.url), "utf8");

  assert.ok(!bundle.includes("log-sample-activity-event"));
  assert.ok(!bundle.includes("Log sample activity event"));
  assert.ok(!bundle.includes("detachLeavesOfType"));
});

test("release metadata matches the Timeliner identity", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../manifest.json", import.meta.url), "utf8"),
  );
  const packageJson = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  const versions = JSON.parse(
    await readFile(new URL("../versions.json", import.meta.url), "utf8"),
  );

  assert.equal(manifest.id, "timeliner");
  assert.equal(manifest.name, "Timeliner");
  assert.equal(manifest.name.includes("Obsidian"), false);
  assert.equal(manifest.version, "1.0.0");
  assert.equal(manifest.minAppVersion, "1.5.0");
  assert.equal(manifest.isDesktopOnly, false);
  assert.equal(packageJson.name, "timeliner");
  assert.equal(packageJson.version, manifest.version);
  assert.equal(versions[manifest.version], manifest.minAppVersion);
});
