import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SETTINGS,
  applyLegacyVaultDefaults,
  goalConfigFromSettings,
  invalidStatusAliases,
  localeFromSettings,
  normalizeSettings,
  parseStatusAliases,
  resolveTimelineSettings,
  vaultFindPath,
  vaultPathFinder,
} from "../src/plugin/config.ts";

test("settings build a goal config with normalized paths and aliases", () => {
  const config = goalConfigFromSettings({
    ...DEFAULT_SETTINGS,
    goalFolder: "/Goals/",
    goalTemplate: "//Templates/Goal.md",
    statusAliases: "active=active, paused=planned, legacy=aktiv, bad=nope",
  });

  assert.equal(config.folder, "Goals");
  assert.equal(config.template, "Templates/Goal.md");
  assert.equal(config.schema.statusAliases.active, "active");
  assert.equal(config.schema.statusAliases.paused, "planned");
  assert.equal(config.schema.statusAliases.legacy, "active");
  assert.equal(config.schema.statusAliases.bad, undefined);
  assert.equal(config.schema.statusAliases.geplant, "planned");
});

test("status aliases ignore malformed entries", () => {
  assert.deepEqual(
    parseStatusAliases("wip=active, old=erreicht, risky=atrisk, broken, =active"),
    {
      wip: "active",
      old: "achieved",
      risky: "at-risk",
    },
  );
  assert.deepEqual(
    invalidStatusAliases("wip=nope, old=verworfen, broken"),
    ["wip=nope", "broken"],
  );
  assert.deepEqual(parseStatusAliases("x=constructor, y=__proto__"), {});
  assert.deepEqual(invalidStatusAliases("x=constructor, y=__proto__"), [
    "x=constructor",
    "y=__proto__",
  ]);
});

test("vault paths match case-insensitively and keep the stored casing", () => {
  const files = [
    { path: "ziele" },
    { path: "templates/ziel template.md" },
  ];

  assert.equal(vaultFindPath(files, "Ziele"), "ziele");
  assert.equal(
    vaultFindPath(files, "Templates/Ziel Template.md"),
    "templates/ziel template.md",
  );
  assert.equal(vaultFindPath(files, "Goals"), undefined);

  const findPath = vaultPathFinder(files);
  assert.equal(findPath("Ziele"), "ziele");
  assert.equal(findPath("Goals"), undefined);
});

test("English defaults are the shipped contract", () => {
  assert.equal(DEFAULT_SETTINGS.goalFolder, "Goals");
  assert.equal(DEFAULT_SETTINGS.goalTemplate, "Templates/Goal Template.md");
  assert.equal(DEFAULT_SETTINGS.taskDoneStatuses, "done, completed, complete");
  assert.equal(DEFAULT_SETTINGS.taskOpenStatuses, "open, todo, in-progress, doing");

  const config = goalConfigFromSettings(DEFAULT_SETTINGS);
  assert.equal(config.schema.defaultStatusValue, "planned");
});

test("legacy German folders and templates stay active when unset", () => {
  const paths = new Set([
    "Goals",
    "Ziele",
    "Templates/Goal Template.md",
    "Templates/Ziel Template.md",
  ]);
  const findPath = (path) => (paths.has(path) ? path : undefined);
  const migrated = applyLegacyVaultDefaults(
    DEFAULT_SETTINGS,
    {},
    findPath,
  );

  assert.equal(migrated.goalFolder, "Ziele");
  assert.equal(migrated.goalTemplate, "Templates/Ziel Template.md");

  const stored = applyLegacyVaultDefaults(
    DEFAULT_SETTINGS,
    { goalFolder: "Goals" },
    findPath,
  );

  assert.equal(stored.goalFolder, "Goals");
  assert.equal(stored.goalTemplate, "Templates/Ziel Template.md");
});

test("legacy defaults resolve once and stop migrating when stored", () => {
  const paths = new Set(["Ziele", "Templates/Ziel Template.md"]);
  const findPath = (path) => (paths.has(path) ? path : undefined);
  const first = resolveTimelineSettings({}, findPath);

  assert.equal(first.migrated, true);
  assert.equal(first.migratedGoalFolder, true);
  assert.equal(first.migratedGoalTemplate, true);
  assert.equal(first.ambiguousGoalFolder, false);
  assert.equal(first.ambiguousGoalTemplate, false);
  assert.equal(first.settings.goalFolder, "Ziele");

  const second = resolveTimelineSettings(first.settings, () => "Goals");

  assert.equal(second.migrated, false);
  assert.equal(second.settings.goalFolder, "Ziele");
  assert.equal(second.settings.goalTemplate, "Templates/Ziel Template.md");
});

test("fully configured settings skip path lookups", () => {
  let calls = 0;
  const resolved = resolveTimelineSettings(
    {
      ...DEFAULT_SETTINGS,
      goalFolder: "Goals",
      goalTemplate: "Templates/Goal Template.md",
    },
    () => {
      calls += 1;
      return undefined;
    },
  );

  assert.equal(calls, 0);
  assert.equal(resolved.migrated, false);
});

test("both legacy and new templates are reported as ambiguous", () => {
  const resolved = resolveTimelineSettings({}, (path) => path);

  assert.equal(resolved.ambiguousGoalTemplate, true);
  assert.equal(resolved.settings.goalTemplate, "Templates/Ziel Template.md");
});

test("a case-variant legacy folder keeps its real path", () => {
  const paths = new Set(["ziele", "templates/ziel template.md"]);
  const resolved = resolveTimelineSettings(
    {},
    (path) => {
      const lower = path.toLowerCase();
      return [...paths].find((entry) => entry.toLowerCase() === lower);
    },
  );

  assert.equal(resolved.settings.goalFolder, "ziele");
  assert.equal(
    resolved.settings.goalTemplate,
    "templates/ziel template.md",
  );
  assert.equal(resolved.migratedGoalTemplate, true);
});

test("both legacy and new folders are reported as ambiguous", () => {
  const resolved = resolveTimelineSettings(
    {},
    (path) => path,
  );

  assert.equal(resolved.settings.goalFolder, "Ziele");
  assert.equal(resolved.ambiguousGoalFolder, true);
});

test("an invalid locale falls back to English", () => {
  assert.equal(
    localeFromSettings({ ...DEFAULT_SETTINGS, locale: "not-a-locale" }),
    "en-US",
  );
  assert.equal(
    localeFromSettings({ ...DEFAULT_SETTINGS, locale: "de-DE" }),
    "de-DE",
  );
});

test("stored settings are validated on load", () => {
  const settings = normalizeSettings({
    ...DEFAULT_SETTINGS,
    defaultZoom: "century",
    goalFolder: "//Goals/",
    locale: "not-a-locale",
    showEvents: "true",
  });

  assert.equal(settings.defaultZoom, "year");
  assert.equal(settings.goalFolder, "Goals");
  assert.equal(settings.locale, "en-US");
  assert.equal(settings.showEvents, false);
});
