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

async function waitForText(needle: string): Promise<void> {
  await browser.waitUntil(
    async () => (await activityView().getText()).includes(needle),
    { timeout: 10_000, timeoutMsg: `Missing activity text: ${needle}` },
  );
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

async function countHeatCells(selector: string): Promise<number> {
  return browser.execute((query: string) => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(query).length : 0;
  }, selector);
}

async function countBarRows(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-activity-view"]',
    );
    return view ? view.querySelectorAll(".ote-bar-row").length : 0;
  });
}

async function countHeatCellsNonZero(): Promise<number> {
  return countHeatCells(".ote-heat-cell:not(.ote-heat-0)");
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
          action: "created",
        },
        {
          id: "a2",
          timestamp: Date.now() - 2000,
          type: "task",
          origin: "tasks",
          title: "Task B",
          path: "TaskNotes/Tasks/B.md",
          action: "completed",
        },
        {
          id: "a3",
          timestamp: Date.now() - 3000,
          type: "capture",
          origin: "clippings",
          title: "Capture C",
          path: "Clippings/C.md",
          action: "captured",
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
    assert.equal(await countHeatCells(".ote-heat-cell"), 70);
    assert.ok((await countHeatCellsNonZero()) >= 1);
    assert.equal(await countBarRows(), 5);
    assert.equal(await countGroups(".ote-segmented"), 1);
    assert.equal(await countGroups(".ote-segment"), 4);
    assert.equal(await countGroups(".ote-segment.is-active"), 1);

    await saveScreenshot("activity-view.png");
  });

  it("filters by type chip", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const tasksChip = activityView().$(
      '//button[contains(@class,"ote-chip") and text()="Tasks"]',
    );
    await tasksChip.click();

    await browser.waitUntil(async () => (await countRows()) === 1, {
      timeout: 5000,
      timeoutMsg: "Activity type filter did not apply",
    });

    await saveScreenshot("activity-filtered-tasks.png");

    const allChip = activityView().$(
      '//button[contains(@class,"ote-chip") and text()="All"]',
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

    await select.selectByAttribute("value", "");
    await browser.waitUntil(async () => (await countRows()) === 3, {
      timeout: 5000,
      timeoutMsg: "Activity folder filter reset did not apply",
    });
  });

  it("changes zoom", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    const zoomText = async () =>
      browser.execute(() => {
        const view = document.querySelector(
          '.workspace-leaf-content[data-type="ote-activity-view"]',
        );
        const el = view?.querySelector(".ote-segment.is-active");
        return el ? el.textContent ?? "" : "";
      });

    assert.equal(await zoomText(), "Week");

    const dayChip = activityView().$(
      '//div[contains(@class,"ote-segmented")]//button[text()="Day"]',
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
        return /"action":"created"/.test(log) && /Note created/.test(log) && /Task created/.test(log);
      },
      { timeout: 10_000, timeoutMsg: "Composer events missing" },
    );

    await saveScreenshot("activity-after-compose.png");
  });

  it("logs task and note changes without external plugins", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:open-activity-timeline");
    await expect(activityView()).toBeDisplayed();

    await browser.executeObsidian(async ({ app, obsidian }) => {
      const file = app.vault.getAbstractFileByPath(
        "TaskNotes/Tasks/Beispieltask.md",
      );
      if (!(file instanceof obsidian.TFile)) {
        throw new Error("Missing task fixture");
      }
      await app.vault.process(file, (data) =>
        data.replace("status: open", "status: done"),
      );
    });

    await waitForText("Task completed");

    await browser.executeObsidian(async ({ app, obsidian }) => {
      const file = app.vault.getAbstractFileByPath(
        "TaskNotes/Tasks/Beispieltask.md",
      );
      if (!(file instanceof obsidian.TFile)) {
        throw new Error("Missing task fixture");
      }
      await app.vault.process(file, (data) =>
        data.replace("status: done", "status: open"),
      );
    });

    await waitForText("Task reopened");

    await browser.executeObsidian(async ({ app }) => {
      if (!app.vault.getAbstractFileByPath("Notes")) {
        await app.vault.createFolder("Notes");
      }

      const file = await app.vault.create(
        "Notes/Producer.md",
        "# Producer\n",
      );
      await app.vault.append(file, "\nchanged");
    });

    await waitForText("Note edited");
  });
});
