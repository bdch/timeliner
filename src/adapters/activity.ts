import type { App } from "obsidian";

export type ActivityType =
  | "note"
  | "task"
  | "capture"
  | "canvas"
  | "snippet";

export interface ActivityEvent {
  readonly id: string;
  readonly timestamp: number;
  readonly type: ActivityType;
  readonly origin: string;
  readonly title: string;
  readonly path?: string;
  readonly goalPath?: string;
  readonly excerpt?: string;
  readonly changes?: number;
  readonly reason?: string;
  readonly meta?: Readonly<Record<string, string | number | boolean>>;
}

export interface ActivityEventInput {
  readonly id?: string;
  readonly timestamp?: number;
  readonly type: ActivityType;
  readonly origin: string;
  readonly title: string;
  readonly path?: string;
  readonly goalPath?: string;
  readonly excerpt?: string;
  readonly changes?: number;
  readonly reason?: string;
  readonly meta?: Readonly<Record<string, string | number | boolean>>;
}

export const ACTIVITY_TYPES: readonly ActivityType[] = [
  "note",
  "task",
  "capture",
  "canvas",
  "snippet",
];

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  note: "Notes",
  task: "Tasks",
  capture: "Captures",
  canvas: "Canvas & snippets",
  snippet: "Canvas & snippets",
};

export function activityLogPath(
  app: App,
  pluginFolder = "obisidian-timeline",
): string {
  return `${app.vault.configDir}/plugins/${pluginFolder}/activity-log.jsonl`;
}

export function createActivityEvent(input: ActivityEventInput): ActivityEvent {
  const timestamp = input.timestamp ?? Date.now();

  return {
    id: input.id ?? newId(timestamp),
    timestamp,
    type: input.type,
    origin: input.origin,
    title: input.title,
    path: input.path,
    goalPath: input.goalPath,
    excerpt: input.excerpt,
    changes: input.changes,
    reason: input.reason,
    meta: input.meta,
  };
}

export function parseActivityEvent(value: unknown): ActivityEvent | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (typeof record.id !== "string" || !record.id) {
    return null;
  }

  if (typeof record.timestamp !== "number" || !Number.isFinite(record.timestamp)) {
    return null;
  }

  if (typeof record.type !== "string" || !ACTIVITY_TYPES.includes(record.type as ActivityType)) {
    return null;
  }

  if (typeof record.origin !== "string" || typeof record.title !== "string") {
    return null;
  }

  return {
    id: record.id,
    timestamp: record.timestamp,
    type: record.type as ActivityType,
    origin: record.origin,
    title: record.title,
    path: typeof record.path === "string" ? record.path : undefined,
    goalPath: typeof record.goalPath === "string" ? record.goalPath : undefined,
    excerpt: typeof record.excerpt === "string" ? record.excerpt : undefined,
    changes: typeof record.changes === "number" ? record.changes : undefined,
    reason: typeof record.reason === "string" ? record.reason : undefined,
    meta:
      record.meta && typeof record.meta === "object"
        ? (record.meta as Record<string, string | number | boolean>)
        : undefined,
  };
}

export async function loadActivityEvents(
  app: App,
  pathOverride?: string,
): Promise<ActivityEvent[]> {
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;

  let exists = false;

  try {
    exists = await adapter.exists(path);
  } catch {
    exists = false;
  }

  if (!exists) {
    return [];
  }

  let raw = "";

  try {
    raw = await adapter.read(path);
  } catch {
    return [];
  }

  const events: ActivityEvent[] = [];
  const seen = new Set<string>();

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed) {
      continue;
    }

    try {
      const parsed = parseActivityEvent(JSON.parse(trimmed));
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        events.push(parsed);
      }
    } catch {
      // Skip malformed lines; the log stays append-only.
    }
  }

  return events.sort((left, right) => left.timestamp - right.timestamp || left.id.localeCompare(right.id));
}

export async function appendActivityEvent(
  app: App,
  input: ActivityEventInput,
  pathOverride?: string,
): Promise<ActivityEvent> {
  const event = createActivityEvent(input);
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const directory = path.slice(0, path.lastIndexOf("/"));

  if (directory && !(await safeExists(adapter, directory))) {
    await adapter.mkdir(directory);
  }

  await adapter.append(path, `${JSON.stringify(event)}\n`);
  return event;
}

export function filterActivityEvents(
  events: readonly ActivityEvent[],
  type: ActivityType | "all",
  folder: string,
): ActivityEvent[] {
  return events.filter((event) => {
    if (type !== "all" && event.type !== type) {
      return false;
    }

    if (folder && !(event.path ?? "").startsWith(folder)) {
      return false;
    }

    return true;
  });
}

export function activityTypeColor(type: ActivityType): string {
  switch (type) {
    case "note":
      return "var(--color-blue)";
    case "task":
      return "var(--color-green)";
    case "capture":
      return "var(--color-orange)";
    case "canvas":
      return "var(--color-purple)";
    case "snippet":
      return "var(--color-pink)";
    default:
      return "var(--text-muted)";
  }
}

function newId(timestamp: number): string {
  const suffix =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);

  return `${timestamp}-${suffix}`;
}

async function safeExists(
  adapter: App["vault"]["adapter"],
  path: string,
): Promise<boolean> {
  try {
    return await adapter.exists(path);
  } catch {
    return false;
  }
}
