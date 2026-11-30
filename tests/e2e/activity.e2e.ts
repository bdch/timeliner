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

function activityView() {
  return browser.$(
    '.workspace-leaf-content[data-type="ote-activity-view"]',
  );
}

async function saveScreenshot(name: string): Promise<void> {
  mkdirSync(screenshotsDir, { recursive: true });
  await browser.saveScreenshot(path.join(screenshotsDir, name));
}

async function countRows(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-row").length : 0;
  });
}

async function countHeatCells(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    if (!view) return 0;
    return view.querySelectorAll(".ote-heat-cell:not(.ote-heat-0)").length;
  });
}

describe("Activity view in a real vault", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();

    await browser.executeObsidian(async ({ app }) => {
      const dir = `${app.vault.configDir}/plugins/obisidian-timeline`;
      await app.vault.adapter.mkdir(dir).catch(() => {});

      const events = [
        {
          id: "a1",
          timestamp: Date.now() - 1000,
          type: "note",
          origin: "core",
          title: "Note A",
          path: "Notes/A.md",
        },
        {
          id: "a2",
          timestamp: Date.now() - 2000,
          type: "task",
          origin: "tasks",
          title: "Task B",
          path: "TaskNotes/Tasks/B.md",
        },
        {
          id: "a3",
          timestamp: Date.now() - 3000,
          type: "capture",
          origin: "clippings",
          title: "Capture C",
          path: "Clippings/C.md",
        },
      ];

      await app.vault.adapter.write(
        `${dir}/activity-log.jsonl`,
        `${events.map((event) => JSON.stringify(event)).join("\n")}\n`,
      );
    });
  });

  it("renders events, filters by type, and shows the heatmap", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");

    await expect(activityView()).toBeDisplayed();
    assert.equal(await countRows(), 3);

    const tasksChip = activityView().$(
      '//div[contains(@class,"ote-chip") and text()="Tasks"]',
    );
    await tasksChip.click();

    await browser.waitUntil(async () => (await countRows()) === 1, {
      timeout: 5000,
      timeoutMsg: "Activity type filter did not apply",
    });

    assert.ok((await countHeatCells()) >= 1);

    await saveScreenshot("activity-view.png");
  });
});
