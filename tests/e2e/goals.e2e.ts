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
  return browser.$(
    '.workspace-leaf-content[data-type="ote-goals-view"]',
  );
}

async function openFromCommandPalette(): Promise<void> {
  await browser.keys(["Control", "p"]);

  const input = browser.$(".prompt-input");
  await input.waitForDisplayed({ timeout: 10_000 });
  await input.setValue("Open Goals timeline");
  await browser.keys(["Enter"]);

  await expect(goalsView()).toBeDisplayed();
}

async function saveScreenshot(name: string): Promise<void> {
  mkdirSync(screenshotsDir, { recursive: true });
  await browser.saveScreenshot(path.join(screenshotsDir, name));
}

async function countConflictMarkers(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-goals-view"]',
    );
    return view ? view.querySelectorAll(".ote-conflict-marker").length : 0;
  });
}

async function countSpans(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-goals-view"]',
    );
    return view ? view.querySelectorAll(".ote-span").length : 0;
  });
}

async function countEventRows(): Promise<number> {
  return browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-goals-view"]',
    );
    if (!view) return 0;
    const host = view.querySelector(".ote-events-host");
    return host ? host.querySelectorAll(".ote-row").length : 0;
  });
}

describe("Goals view in a real vault", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();
  });

  it("opens from the command palette and renders every goal", async () => {
    await openFromCommandPalette();

    await expect(goalsView().$$(".ote-span")).toBeElementsArrayOfSize(4);

    const titles = await goalsView()
      .$$(".ote-span-card .ote-card-title")
      .map((card) => card.getText());
    assert.deepEqual(titles, [
      "Example goal - Studies",
      "Example goal - Point",
      "Example goal - Side job",
      "Example goal - Emigrate",
    ]);

    assert.equal(await countConflictMarkers(), 1);

    const planLabel = await goalsView().$(".ote-plan-marker");
    await expect(planLabel).toHaveAttribute("title", /^Planned end: /);

    const pointAnchors = await browser.execute(() => {
      const view = document.querySelector(
        '.workspace-leaf-content[data-type="ote-goals-view"]',
      );
      return view ? view.querySelectorAll(".ote-span.has-anchor svg").length : 0;
    });
    assert.equal(pointAnchors, 1);

    await saveScreenshot("goals-view.png");
  });

  it("filters goals by status, color, and category", async () => {
    await openFromCommandPalette();

    const status = goalsView().$('select[data-filter="status"]');
    const color = goalsView().$('select[data-filter="color"]');
    const category = goalsView().$('select[data-filter="category"]');

    await status.selectByVisibleText("Achieved");
    await browser.waitUntil(async () => (await countSpans()) === 1, {
      timeout: 10_000,
      timeoutMsg: "Status filter did not apply",
    });
    await expect(goalsView().$(".ote-span-card")).toHaveText(/Point/);

    const lane = await browser.execute(() => {
      const span = document.querySelector(
        '.workspace-leaf-content[data-type="ote-goals-view"] .ote-span',
      );
      return span ? span.getAttribute("data-lane") : "";
    });
    assert.equal(lane, "0");

    await status.selectByVisibleText("All statuses");
    await color.selectByVisibleText("Blue");
    await browser.waitUntil(async () => (await countSpans()) === 1, {
      timeout: 10_000,
      timeoutMsg: "Color filter did not apply",
    });
    await expect(goalsView().$(".ote-span-card")).toHaveText(/Studies/);

    await color.selectByVisibleText("All colors");
    await category.selectByVisibleText("University");
    await browser.waitUntil(async () => (await countSpans()) === 2, {
      timeout: 10_000,
      timeoutMsg: "Category filter did not apply",
    });

    await status.selectByVisibleText("Active");
    await color.selectByVisibleText("Orange");
    await browser.waitUntil(async () => (await countSpans()) === 0, {
      timeout: 10_000,
      timeoutMsg: "Combined filters did not apply",
    });
    await expect(goalsView().$(".ote-span-empty")).toHaveText(
      "No goals on the timeline yet.",
    );

    await status.selectByVisibleText("All statuses");
    await color.selectByVisibleText("All colors");
    await category.selectByVisibleText("All categories");
    await browser.waitUntil(async () => (await countSpans()) === 4, {
      timeout: 10_000,
      timeoutMsg: "Filters did not reset",
    });
  });

  it("changes zoom labels and span positions without dropping goals", async () => {
    await openFromCommandPalette();

    const countLabel = async (): Promise<number> =>
      browser.execute(() => {
        const view = document.querySelector(
          '.workspace-leaf-content[data-type="ote-goals-view"]',
        );
        return view ? view.querySelectorAll(".ote-axis-label").length : 0;
      });
    const firstSpanTop = async (): Promise<number> =>
      browser.execute(() => {
        const span = document.querySelector(
          '.workspace-leaf-content[data-type="ote-goals-view"] .ote-span',
        );
        return span ? parseFloat((span as HTMLElement).style.top) : -1;
      });

    const yearLabels = await countLabel();
    const yearTop = await firstSpanTop();

    const monthButton = goalsView().$(
      '//button[contains(@class,"ote-segment") and text()="Month"]',
    );
    await monthButton.click();
    await browser.waitUntil(async () => (await countLabel()) > yearLabels, {
      timeout: 10_000,
      timeoutMsg: "Month zoom did not render",
    });
    await expect(monthButton).toHaveAttribute("aria-pressed", "true");

    const monthLabel = await goalsView().$(".ote-axis-label").getText();
    assert.match(monthLabel, /^[A-Z][a-z]{2} \d{4}$/);
    assert.notEqual(await firstSpanTop(), yearTop);
    assert.equal(await countSpans(), 4);

    const yearButton = goalsView().$(
      '//button[contains(@class,"ote-segment") and text()="Year"]',
    );
    await yearButton.click();
    await expect(yearButton).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles the event lane", async () => {
    await openFromCommandPalette();

    await browser.executeObsidian(async ({ app, obsidian }) => {
      const file = app.vault.getAbstractFileByPath(
        "Goals/Example goal - Point.md",
      );
      if (!(file instanceof obsidian.TFile)) {
        throw new Error("Missing point goal fixture");
      }
      await app.vault.process(file, (data) =>
        data.replace("status: achieved", "status: abandoned"),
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
      { timeout: 10_000, timeoutMsg: "Goal event missing" },
    );

    const toggle = goalsView().$(".ote-toggle");
    assert.match(await toggle.getText(), /Events: off/);

    await toggle.click();
    await browser.waitUntil(async () => (await countEventRows()) > 0, {
      timeout: 10_000,
      timeoutMsg: "Event lane did not render",
    });
    assert.match(await toggle.getText(), /Events: on/);

    await browser.execute(() => {
      document
        .querySelector(".ote-goals-view .ote-events-host")
        ?.scrollIntoView({ block: "start" });
    });
    await browser.pause(200);
    await saveScreenshot("goals-events-on.png");

    await toggle.click();
    await browser.waitUntil(async () => (await countEventRows()) === 0, {
      timeout: 10_000,
      timeoutMsg: "Event lane did not hide",
    });
    assert.match(await toggle.getText(), /Events: off/);

    await browser.execute(() => {
      document.querySelector(".ote-goals-view")?.scrollTo({ top: 0 });
    });
    await browser.pause(200);
    await saveScreenshot("goals-events-off.png");
  });

  it("creates a goal from the command and refreshes the view", async () => {
    await openFromCommandPalette();

    await browser.executeObsidianCommand("obisidian-timeline:create-goal-at-today");

    await browser.waitUntil(
      async () =>
        (await browser.execute(() =>
          document.querySelectorAll(
            '.workspace-leaf-content[data-type="ote-goals-view"] .ote-span',
          ).length,
        )) === 5,
      { timeout: 10_000, timeoutMsg: "New goal did not appear" },
    );

    await saveScreenshot("goals-after-insert.png");
  });

  it("re-renders when a goal's frontmatter changes", async () => {
    await openFromCommandPalette();

    const pointCard = goalsView().$(
      '.ote-span-card[data-id="Goals/Example goal - Point.md"]',
    );
    await expect(pointCard).toHaveText(/Achieved/i);

    await browser.executeObsidian(async ({ app, obsidian }) => {
      const file = app.vault.getAbstractFileByPath(
        "Goals/Example goal - Point.md",
      );
      if (!(file instanceof obsidian.TFile)) {
        throw new Error("Missing point goal fixture");
      }
      await app.vault.process(file, (data) =>
        data.replace("status: achieved", "status: abandoned"),
      );
    });

    await browser.waitUntil(
      async () => /Abandoned/i.test(await pointCard.getText()),
      {
        timeout: 10_000,
        timeoutMsg: "Point goal did not re-render",
      },
    );

    await saveScreenshot("goals-status-changed.png");
  });

  it("uses a custom goal folder and English status alias", async () => {
    try {
      const savedFolder = await browser.executeObsidian(async ({ app }) => {
        const plugins = (
          app as unknown as {
            plugins: {
              plugins: Record<
                string,
                {
                  updateSettings(
                    patch: Record<string, unknown>,
                  ): Promise<void>;
                  loadData(): Promise<Record<string, unknown> | null>;
                }
              >;
            };
          }
        ).plugins;

        const plugin = plugins.plugins["obisidian-timeline"]!;
        await plugin.updateSettings({
          goalFolder: "Objectives",
          statusAliases: "wip=active",
        });
        const data = await plugin.loadData();

        if (!app.vault.getAbstractFileByPath("Objectives")) {
          await app.vault.createFolder("Objectives");
        }

        await app.vault.create(
          "Objectives/Custom.md",
          [
            "---",
            "tags:",
            "  - goal",
            "  - timeline",
            "start-date: 2026-01-01",
            "end-date: 2026-12-31",
            "status: wip",
            "type: range",
            "showOnTimeline: true",
            "---",
            "",
          ].join("\n"),
        );

        return data?.goalFolder;
      });

      assert.equal(savedFolder, "Objectives");

      await browser.waitUntil(
        async () =>
          browser.executeObsidian(async ({ app }) => {
            const file = app.vault.getAbstractFileByPath(
              "Objectives/Custom.md",
            );
            return file
              ? Boolean(
                  app.metadataCache.getFileCache(file as never)?.frontmatter,
                )
              : false;
          }),
        { timeout: 10_000, timeoutMsg: "Custom goal metadata not resolved" },
      );

      await openFromCommandPalette();

      const card = goalsView().$(
        '.ote-span-card[data-id="Objectives/Custom.md"]',
      );
      await expect(card).toExist();
      const text = await card.getText();
      assert.match(text, /Custom/);
      assert.match(text, /^ACTIVE$/m);
      assert.doesNotMatch(text, /WIP|Unknown|paused/i);

      await expect(
        goalsView().$(
          '.ote-span-card[data-id="Goals/Example goal - Studies.md"]',
        ),
      ).not.toExist();
    } finally {
      await browser.executeObsidian(async ({ app }) => {
        const plugins = (
          app as unknown as {
            plugins: {
              plugins: Record<
                string,
                {
                  updateSettings(
                    patch: Record<string, unknown>,
                  ): Promise<void>;
                }
              >;
            };
          }
        ).plugins;

        await plugins.plugins["obisidian-timeline"]!.updateSettings({
          goalFolder: "Goals",
          statusAliases: "",
        });

        const file = app.vault.getAbstractFileByPath("Objectives/Custom.md");
        if (file) {
          await app.vault.delete(file);
        }
      });
    }
  });

  it("keeps a legacy Ziele vault when no settings were saved", async () => {
    try {
      await browser.executeObsidian(async ({ app }) => {
      const id = "obisidian-timeline";
      const manager = (
        app as unknown as {
          plugins: {
            plugins: Record<string, { loadSettings(): Promise<void> }>;
          };
        }
      ).plugins;

      try {
        await app.vault.adapter.remove(
          `${app.vault.configDir}/plugins/${id}/data.json`,
        );
      } catch {
        // No saved settings.
      }

      if (!app.vault.getAbstractFileByPath("Ziele")) {
        await app.vault.createFolder("Ziele");
      }

      const existing = app.vault.getAbstractFileByPath("Ziele/Legacy.md");
      if (existing) {
        await app.vault.delete(existing);
      }

      await app.vault.create(
        "Ziele/Legacy.md",
        [
          "---",
          "tags:",
          "  - goal",
          "  - timeline",
          "start-date: 2026-01-01",
          "end-date: 2026-12-31",
          "status: aktiv",
          "type: range",
          "showOnTimeline: true",
          "---",
          "",
        ].join("\n"),
      );

      await manager.plugins[id]!.loadSettings();
    });

    const folder = await browser.executeObsidian(async ({ app }) => {
      const manager = (
        app as unknown as {
          plugins: {
            plugins: Record<string, { settings?: { goalFolder?: string } }>;
          };
        }
      ).plugins;
      return manager.plugins["obisidian-timeline"]?.settings?.goalFolder ?? null;
    });

    assert.equal(folder, "Ziele");

    await browser.waitUntil(
      async () =>
        browser.executeObsidian(async ({ app }) => {
          const file = app.vault.getAbstractFileByPath("Ziele/Legacy.md");
          return file
            ? Boolean(
                app.metadataCache.getFileCache(file as never)?.frontmatter,
              )
            : false;
        }),
      { timeout: 10_000, timeoutMsg: "Legacy goal metadata not resolved" },
    );

    await openFromCommandPalette();

      const card = goalsView().$('.ote-span-card[data-id="Ziele/Legacy.md"]');
      await expect(card).toExist();
      assert.match(await card.getText(), /^ACTIVE$/m);
    } finally {
      await browser.executeObsidian(async ({ app }) => {
        const manager = (
          app as unknown as {
            plugins: {
              plugins: Record<
                string,
                {
                  updateSettings(
                    patch: Record<string, unknown>,
                  ): Promise<void>;
                }
              >;
            };
          }
        ).plugins;

        await manager.plugins["obisidian-timeline"]!.updateSettings({
          goalFolder: "Goals",
          statusAliases: "",
        });

        const file = app.vault.getAbstractFileByPath("Ziele/Legacy.md");
        if (file) {
          await app.vault.delete(file);
        }
      });
    }
  });
});
