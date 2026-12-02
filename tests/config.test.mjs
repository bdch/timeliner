import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SETTINGS,
  goalConfigFromSettings,
  invalidStatusAliases,
  localeFromSettings,
  normalizeSettings,
  parseStatusAliases,
} from "../src/plugin/config.ts";

test("settings build a goal config with normalized paths and aliases", () => {
  const config = goalConfigFromSettings({
    ...DEFAULT_SETTINGS,
    goalFolder: "/Goals/",
    goalTemplate: "//Templates/Goal.md",
    statusAliases: "active=aktiv, paused=geplant, bad=nope",
  });

  assert.equal(config.folder, "Goals");
  assert.equal(config.template, "Templates/Goal.md");
  assert.equal(config.schema.statusAliases.active, "aktiv");
  assert.equal(config.schema.statusAliases.paused, "geplant");
  assert.equal(config.schema.statusAliases.bad, undefined);
  assert.equal(config.schema.statusAliases.geplant, "geplant");
});

test("status aliases ignore malformed entries", () => {
  assert.deepEqual(parseStatusAliases("active=aktiv, broken, =aktiv"), {
    active: "aktiv",
  });
  assert.deepEqual(
    invalidStatusAliases("active=aktiv, wip=nope, broken"),
    ["wip=nope", "broken"],
  );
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
