import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browser, expect } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { beforeEach, describe, it } from "mocha";

const screenshotsDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "screenshots",
);

function goalsView() {
  return browser.$('.workspace-leaf-content[data-type="ote-goals-view"]');
}

function activityView() {
  return browser.$('.workspace-leaf-content[data-type="ote-activity-view"]');
}

async function saveScreenshot(name: string): Promise<void> {
  mkdirSync(screenshotsDir, { recursive: true });
  await browser.saveScreenshot(path.join(screenshotsDir, name));
}

describe("Cross-view goal audit flow", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();
  });

  it("records a goal status change in the activity log", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-goals-timeline");
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");

    await expect(goalsView()).toExist();
    await expect(activityView()).toBeDisplayed();

    await browser.executeObsidian(async ({ app, obsidian }) => {
      const file = app.vault.getAbstractFileByPath(
        "Ziele/Beispielziel - Punkt.md",
      );
      if (!(file instanceof obsidian.TFile)) {
        throw new Error("Missing point goal fixture");
      }
      await app.vault.process(file, (data) =>
        data.replace("status: erreicht", "status: verworfen"),
      );
    });

    await browser.waitUntil(
      async () => {
        const log = await browser.executeObsidian(async ({ app }) => {
          const path = `${app.vault.configDir}/plugins/obisidian-timeline/activity-log.jsonl`;
          try {
            return await app.vault.adapter.read(path);
          } catch {
            return "";
          }
        });
        return /"action":"status-changed"/.test(log);
      },
      { timeout: 10_000, timeoutMsg: "Goal audit event missing" },
    );

    const log = await browser.executeObsidian(async ({ app }) => {
      const path = `${app.vault.configDir}/plugins/obisidian-timeline/activity-log.jsonl`;
      try {
        return await app.vault.adapter.read(path);
      } catch {
        return "";
      }
    });
    assert.match(log, /Ziele\/Beispielziel - Punkt\.md/);

    await saveScreenshot("cross-view-goal-event.png");
  });
});
