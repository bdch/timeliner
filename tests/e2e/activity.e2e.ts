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

async function countRows(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-row").length : 0;
  });
}

async function countGroups(selector: string): Promise<number> {
  return browser.execute((css) => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(css).length : 0;
  }, selector);
}

async function countRailAnchors(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-row-anchor svg").length : 0;
  });
}

async function countHeatCellsAll(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-heat-cell").length : 0;
  });
}

async function countBarRows(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-bar-row").length : 0;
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

async function saveScreenshot(name: string): Promise<void> {
  mkdirSync(screenshotsDir, { recursive: true });
  await browser.saveScreenshot(path.join(screenshotsDir, name));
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

  it("renders events, heatmap, and by-type bars", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");

    await expect(activityView()).toBeDisplayed();
    assert.ok(await activityView().$(".ote-activity-layout").isExisting());
    assert.ok(
      await activityView().$(".ote-activity-sidebar .ote-heatmap").isExisting(),
    );
    assert.ok(
      await activityView().$(".ote-activity-sidebar .ote-bars").isExisting(),
    );
    assert.ok(
      await activityView().$(".ote-activity-sidebar select").isExisting(),
    );
    assert.equal(await countRows(), 3);
    assert.equal(await countGroups(".ote-group-month"), 1);
    assert.ok((await countGroups(".ote-group-day")) >= 1);
    assert.equal(await countRailAnchors(), 3);
    assert.equal(await countHeatCellsAll(), 70);
    assert.ok((await countHeatCells()) >= 1);
    assert.equal(await countBarRows(), 5);

    await saveScreenshot("activity-view.png");
  });

  it("filters by type chip", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const tasksChip = activityView().$(
      '//div[contains(@class,"ote-chip") and text()="Tasks"]',
    );
    await tasksChip.click();

    await browser.waitUntil(async () => (await countRows()) === 1, {
      timeout: 5000,
      timeoutMsg: "Activity type filter did not apply",
    });

    await saveScreenshot("activity-filtered-tasks.png");

    const allChip = activityView().$(
      '//div[contains(@class,"ote-chip") and text()="All"]',
    );
    await allChip.click();

    await browser.waitUntil(async () => (await countRows()) === 3, {
      timeout: 5000,
      timeoutMsg: "Activity filter reset did not apply",
    });
  });

  it("filters by folder prefix", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const select = activityView().$(".ote-folder-filter select");
    await select.selectByAttribute("value", "TaskNotes");

    await browser.waitUntil(async () => (await countRows()) === 1, {
      timeout: 5000,
      timeoutMsg: "Folder filter did not apply",
    });

    await saveScreenshot("activity-filtered-folder.png");
  });

  it("changes zoom", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const zoomText = async () =>
      browser.execute(() => {
        const view = document.querySelector(
          '.workspace-leaf-content[data-type="ote-activity-view"]',
        );
        const el = view?.querySelector(".ote-zoom");
        return el ? el.textContent ?? "" : "";
      });

    assert.equal(await zoomText(), "Week");

    const dayChip = activityView().$(
      '//div[contains(@class,"ote-zoom-chips")]//div[contains(@class,"ote-chip") and text()="Day"]',
    );
    await dayChip.click();

    await browser.waitUntil(
      async () => (await zoomText()) === "Day",
      { timeout: 5000, timeoutMsg: "Zoom label did not update" },
    );

    await saveScreenshot("activity-zoom.png");
  });

  it("creates a note and a task from the buttons", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const noteButton = activityView().$("//button[text()='New note']");
    await noteButton.click();

    const taskButton = activityView().$("//button[text()='New task']");
    await taskButton.click();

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
        return /note-created/.test(log) && /task-created/.test(log);
      },
      { timeout: 10_000, timeoutMsg: "Composer events missing" },
    );

    await saveScreenshot("activity-after-compose.png");
  });
});
