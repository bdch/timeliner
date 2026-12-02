import type { App } from "obsidian";
import { createActivityEvent } from "./activity.ts";
import { DEFAULT_GOAL_CONFIG, type GoalConfig } from "./goals.ts";
import { normalizeVaultPath } from "./paths.ts";

export type ComposeEmitter = (
  event: ReturnType<typeof createActivityEvent>,
) => Promise<void>;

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
  config: GoalConfig,
  emit: ComposeEmitter,
): Promise<string> {
  const schema = config.schema;
  const folder = normalizeVaultPath(config.folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);

  const dateText = formatDate(date);
  const title = `New goal ${dateText}`;
  const path = `${folder}/${title}.md`;

  let body = "";

  try {
    const template = config.template
      ? normalizeVaultPath(config.template)
      : "";

    if (template && (await adapter.exists(template))) {
      const raw = await adapter.read(template);
      body = stripFrontmatter(raw);
    }
  } catch {
    body = "";
  }

  const frontmatter = [
    "---",
    "tags:",
    ...schema.tags.map((tag) => `  - ${tag}`),
    `${schema.startField}: ${dateText}`,
    `${schema.endField}: ${dateText}`,
    `color: ${schema.defaultColor}`,
    `${schema.statusField}: ${schema.defaultStatusValue}`,
    `${schema.typeField}: range`,
    `${schema.showOnTimelineField}: true`,
    `${schema.prerequisitesField}: []`,
    `${schema.plannedEndField}:`,
    "progress:",
    `${schema.categoriesField}: []`,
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
      action: "created",
      meta: {
        [schema.startField]: dateText,
        [schema.endField]: dateText,
        [schema.statusField]: schema.defaultStatusValue,
      },
    }),
  );

  return path;
}

export async function composeTask(
  app: App,
  date: Date,
  folder: string,
  emit: ComposeEmitter,
): Promise<string> {
  const target = normalizeVaultPath(folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, target);

  const dateText = formatDate(date);
  const title = `Task ${dateText}`;
  const path = `${target}/${title}.md`;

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
      action: "created",
      meta: { scheduled: dateText },
    }),
  );

  return path;
}

export async function composeNote(
  app: App,
  date: Date,
  folder: string,
  emit: ComposeEmitter,
): Promise<string> {
  const target = normalizeVaultPath(folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, target);

  const dateText = formatDate(date);
  const title = `Note ${dateText}`;
  const path = `${target}/${title}.md`;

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
      action: "created",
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
