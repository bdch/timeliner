import assert from "node:assert/strict";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { beforeEach, describe, it } from "mocha";

describe("Click-to-insert composers", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();
  });

  it("creates a goal with today as start date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-goal-at-today");

    const exists = await browser.executeObsidian(async ({ app }) => {
      const today = new Date().toISOString().slice(0, 10);
      const path = `Ziele/Neues Ziel ${today}.md`;
      return app.vault.adapter.exists(path);
    });

    assert.equal(exists, true);

    const content = await browser.executeObsidian(async ({ app }) => {
      const today = new Date().toISOString().slice(0, 10);
      const path = `Ziele/Neues Ziel ${today}.md`;
      return app.vault.adapter.read(path);
    });

    assert.match(content, /tags:/);
    assert.match(content, /- goal/);
    assert.match(content, /- timeline/);
    assert.match(content, /showOnTimeline: true/);
    assert.match(content, new RegExp(`start-date: ${new Date().toISOString().slice(0, 10)}`));
  });

  it("creates a task with today as scheduled date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-task-at-today");

    const today = new Date().toISOString().slice(0, 10);
    const exists = await browser.executeObsidian(async ({ app }, today) => {
      return app.vault.adapter.exists(`TaskNotes/Tasks/Task ${today}.md`);
    }, today);

    assert.equal(exists, true);
  });

  it("creates a note with today as created date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-note-at-today");

    const today = new Date().toISOString().slice(0, 10);
    const exists = await browser.executeObsidian(async ({ app }, today) => {
      return app.vault.adapter.exists(`Notes/Note ${today}.md`);
    }, today);

    assert.equal(exists, true);
  });
});
