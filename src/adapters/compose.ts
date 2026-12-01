import type { App } from "obsidian";
import { appendActivityEvent, createActivityEvent } from "./activity.ts";

const RECENTLY_COMPOSED = new Set<string>();

export function wasRecentlyComposed(path: string): boolean {
  return RECENTLY_COMPOSED.has(path);
}

export function markComposed(path: string): void {
  RECENTLY_COMPOSED.add(path);
  setTimeout(() => RECENTLY_COMPOSED.delete(path), 2000);
}

export async function composeGoal(
  app: App,
  date: Date,
  emit: (event: ReturnType<typeof createActivityEvent>) => Promise<void> = async (event) => {
    await appendActivityEvent(app, event);
  },
): Promise<string> {
  const folder = "Ziele";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);

  const dateText = formatDate(date);
  const title = `Neues Ziel ${dateText}`;
  const path = `${folder}/${title}.md`;

  let body = "";

  try {
    if (await adapter.exists("Templates/Ziel Template.md")) {
      const raw = await adapter.read("Templates/Ziel Template.md");
      body = stripFrontmatter(raw);
    }
  } catch {
    body = "";
  }

  const frontmatter = [
    "---",
    "tags:",
    "  - goal",
    "  - timeline",
    `start-date: ${dateText}`,
    `end-date: ${dateText}`,
    "color: gray",
    "status: geplant",
    "type: range",
    "showOnTimeline: true",
    "voraussetzungen: []",
    "plan-ende:",
    "progress:",
    "categories: []",
    "---",
    "",
    body.trim(),
    "",
  ].join("\n");

  markComposed(path);
  await adapter.write(path, frontmatter);

  await emit(
    createActivityEvent({
      type: "note",
      origin: "manual",
      title: `Goal created: ${title}`,
      path,
      goalPath: path,
      reason: "goal-created",
      meta: {
        "start-date": dateText,
        "end-date": dateText,
        status: "geplant",
      },
    }),
  );

  return path;
}

export async function composeTask(
  app: App,
  date: Date,
  emit: (event: ReturnType<typeof createActivityEvent>) => Promise<void> = async (event) => {
    await appendActivityEvent(app, event);
  },
): Promise<string> {
  const folder = "TaskNotes/Tasks";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);

  const dateText = formatDate(date);
  const title = `Task ${dateText}`;
  const path = `${folder}/${title}.md`;

  const content = [
    "---",
    "tags:",
    "  - task",
    `scheduled: ${dateText}`,
    "status: open",
    "---",
    "",
    "",
  ].join("\n");

  markComposed(path);
  await adapter.write(path, content);

  await emit(
    createActivityEvent({
      type: "task",
      origin: "manual",
      title: `Task created: ${title}`,
      path,
      reason: "task-created",
      meta: { scheduled: dateText },
    }),
  );

  return path;
}

export async function composeNote(
  app: App,
  date: Date,
  emit: (event: ReturnType<typeof createActivityEvent>) => Promise<void> = async (event) => {
    await appendActivityEvent(app, event);
  },
): Promise<string> {
  const folder = "Notes";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);

  const dateText = formatDate(date);
  const title = `Note ${dateText}`;
  const path = `${folder}/${title}.md`;

  const content = [
    "---",
    "tags:",
    "  - note",
    `created: ${dateText}`,
    "---",
    "",
    "",
  ].join("\n");

  markComposed(path);
  await adapter.write(path, content);

  await emit(
    createActivityEvent({
      type: "note",
      origin: "manual",
      title: `Note created: ${title}`,
      path,
      reason: "note-created",
      meta: { created: dateText },
    }),
  );

  return path;
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  const adapter = app.vault.adapter;
  const parts = folder.split("/");
  let current = "";

  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!(await adapter.exists(current))) {
      await adapter.mkdir(current);
    }
  }
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function stripFrontmatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
}
