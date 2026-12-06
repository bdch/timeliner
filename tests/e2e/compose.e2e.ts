import assert from "node:assert/strict";
import { browser } from "@wdio/globals";
import { obsidianPage } from "wdio-obsidian-service";
import { beforeEach, describe, it } from "mocha";

function today(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

describe("Click-to-insert composers", () => {
  beforeEach(async () => {
    await obsidianPage.resetVault();
  });

  it("creates a goal with today as start date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-goal-at-today");

    const date = today();
    const exists = await browser.executeObsidian(async ({ app }, path) => {
      return app.vault.adapter.exists(path);
    }, `Goals/New goal ${date}.md`);

    assert.equal(exists, true);

    const content = await browser.executeObsidian(async ({ app }, path) => {
      return app.vault.adapter.read(path);
    }, `Goals/New goal ${date}.md`);

    assert.match(content, /tags:/);
    assert.match(content, /- goal/);
    assert.match(content, /- timeline/);
    assert.match(content, /showOnTimeline: true/);
    assert.match(content, /status: planned/);
    assert.match(content, new RegExp(`start-date: ${date}`));
  });

  it("creates a task with today as scheduled date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-task-at-today");

    const exists = await browser.executeObsidian(async ({ app }, path) => {
      return app.vault.adapter.exists(path);
    }, `TaskNotes/Tasks/Task ${today()}.md`);

    assert.equal(exists, true);
  });

  it("creates a note with today as created date", async () => {
    await browser.executeObsidianCommand("obisidian-timeline:create-note-at-today");

    const exists = await browser.executeObsidian(async ({ app }, path) => {
      return app.vault.adapter.exists(path);
    }, `Notes/Note ${today()}.md`);

    assert.equal(exists, true);
  });
});
