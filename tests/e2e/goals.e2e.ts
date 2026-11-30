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
  await input.setValue("Open Lebensziele timeline");
  await browser.keys(["Enter"]);

  await expect(goalsView()).toBeDisplayed();
}

async function saveScreenshot(name: string): Promise<void> {
  mkdirSync(screenshotsDir, { recursive: true });
  await browser.saveScreenshot(path.join(screenshotsDir, name));
}

async function assertNoCardOverlap(): Promise<void> {
  const boxes = await browser.execute(() => {
    const view = document.querySelector(
      '.workspace-leaf-content[data-type="ote-goals-view"]',
    );

    if (!view) {
      return [];
    }

    return Array.from(view.querySelectorAll(".ote-span-card")).map((card) => {
      const rect = card.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      };
    });
  });

  for (let first = 0; first < boxes.length; first += 1) {
    for (let second = first + 1; second < boxes.length; second += 1) {
      const left = boxes[first]!;
      const right = boxes[second]!;
      const overlaps =
        left.left < right.right &&
        right.left < left.right &&
        left.top < right.bottom &&
        right.top < left.bottom;

      assert.ok(!overlaps, `cards ${first} and ${second} overlap`);
    }
  }
}

describe("Lebensziele view in a real vault", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();
  });

  it("opens from the command palette and renders every goal", async () => {
    await openFromCommandPalette();

    await expect(goalsView().$$(".ote-span")).toBeElementsArrayOfSize(4);

    const cards = await goalsView().$$(
      ".ote-span-card .ote-card-title",
    );
    const titles = await cards.map((card) => card.getText());
    assert.deepEqual(titles, [
      "Beispielziel - Studium",
      "Beispielziel - Punkt",
      "Beispielziel - Nebenjob",
      "Beispielziel - Auswandern",
    ]);

    await assertNoCardOverlap();
    await saveScreenshot("goals-view.png");
  });

  it("opens from the ribbon and follows a frontmatter change", async () => {
    const ribbon = browser.$(
      '.side-dock-ribbon-action[aria-label="Open Lebensziele timeline"]',
    );
    await ribbon.click();
    await expect(goalsView()).toBeDisplayed();

    const pointCard = goalsView().$(
      '.ote-span-card[data-id="Ziele/Beispielziel - Punkt.md"]',
    );
    await expect(pointCard).toHaveText(/erreicht/);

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
      async () => /verworfen/.test(await pointCard.getText()),
      {
        timeout: 10_000,
        timeoutMsg: "Point goal did not re-render after the frontmatter change",
      },
    );

    const activityLog = await browser.executeObsidian(async ({ app }) => {
      const path = `${app.vault.configDir}/plugins/obisidian-timeline/activity-log.jsonl`;
      try {
        return await app.vault.adapter.read(path);
      } catch {
        return "";
      }
    });
    assert.match(activityLog, /goal-status-changed/);
    assert.match(activityLog, /Ziele\/Beispielziel - Punkt\.md/);

    await assertNoCardOverlap();
    await saveScreenshot("goals-view-updated.png");
  });
});
