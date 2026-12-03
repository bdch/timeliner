import type { App } from "obsidian";

export type ActivityType =
  | "note"
  | "task"
  | "capture"
  | "canvas"
  | "snippet";

export const ACTIVITY_ACTIONS = [
  "created",
  "edited",
  "completed",
  "killed",
  "reopened",
  "reached",
  "replanned",
  "status-changed",
  "captured",
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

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
  readonly action?: ActivityAction;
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
  readonly action?: ActivityAction;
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

export function isActivityAction(value: unknown): value is ActivityAction {
  return (
    typeof value === "string" &&
    (ACTIVITY_ACTIONS as readonly string[]).includes(value)
  );
}

const LEGACY_REASON_ACTIONS: Record<string, ActivityAction> = {
  "note-created": "created",
  "note-edited": "edited",
  "task-created": "created",
  "task-completed": "completed",
  "task-killed": "killed",
  "task-reopened": "reopened",
  "goal-created": "created",
  "goal-reached": "reached",
  "goal-status-changed": "status-changed",
  "goal-replanned": "replanned",
  capture: "captured",
};

export interface ResolvedActivityAction {
  readonly action?: ActivityAction;
  readonly reason?: string;
}

export function resolveActivityAction(
  action: ActivityAction | undefined,
  reason: string | undefined,
): ResolvedActivityAction {
  if (action) {
    const legacyReason =
      reason && LEGACY_REASON_ACTIONS[reason] ? undefined : reason;
    return { action, reason: legacyReason };
  }

  const legacy = reason ? LEGACY_REASON_ACTIONS[reason] : undefined;

  if (legacy) {
    return { action: legacy, reason: undefined };
  }

  return { action: undefined, reason };
}

export function activityLogPath(
  app: App,
  pluginFolder = "obisidian-timeline",
): string {
  return `${app.vault.configDir}/plugins/${pluginFolder}/activity-log.jsonl`;
}

export function createActivityEvent(input: ActivityEventInput): ActivityEvent {
  const timestamp = input.timestamp ?? Date.now();
  const resolved = resolveActivityAction(input.action, input.reason);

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
    action: resolved.action,
    reason: resolved.reason,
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

  const resolved = resolveActivityAction(
    isActivityAction(record.action) ? record.action : undefined,
    typeof record.reason === "string" ? record.reason : undefined,
  );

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
    action: resolved.action,
    reason: resolved.reason,
    meta:
      record.meta && typeof record.meta === "object"
        ? (record.meta as Record<string, string | number | boolean>)
        : undefined,
  };
}

export const MAX_LOG_BYTES = 1_000_000;
export const MAX_LOG_ARCHIVES = 3;

let rotationQueue: Promise<void> = Promise.resolve();
const newlinePaths = new WeakMap<object, Set<string>>();

function knownNewlines(app: App): Set<string> {
  let paths = newlinePaths.get(app);

  if (!paths) {
    paths = new Set<string>();
    newlinePaths.set(app, paths);
  }

  return paths;
}

export async function rotateActivityLog(
  app: App,
  path: string,
  maxBytes = MAX_LOG_BYTES,
): Promise<string | undefined> {
  const prefix = logArchivePrefix(path);
  let archive: string | undefined;

  const rotate = async (): Promise<void> => {
    const adapter = app.vault.adapter;
    let stat: Awaited<ReturnType<typeof adapter.stat>> | undefined;

    try {
      stat = await adapter.stat(path);
    } catch (error) {
      if (isMissingFile(error)) {
        return;
      }

      throw error;
    }

    if (!stat || stat.size <= maxBytes) {
      return;
    }

    const stamp = Date.now();
    let candidate = `${prefix}.${stamp}${LOG_SUFFIX}`;
    let index = 1;

    while (await adapter.exists(candidate)) {
      candidate = `${prefix}.${stamp}-${index}${LOG_SUFFIX}`;
      index += 1;
    }

    await adapter.rename(path, candidate);
    knownNewlines(app).delete(path);
    await pruneArchives(app, path, adapter);
    archive = candidate;
  };

  const run = rotationQueue.then(rotate, rotate);
  rotationQueue = run.then(
    () => undefined,
    () => undefined,
  );
  await run;
  return archive;
}

async function pruneArchives(
  app: App,
  path: string,
  adapter: App["vault"]["adapter"],
): Promise<void> {
  const directory = path.slice(0, path.lastIndexOf("/"));
  const listing = await adapter.list(directory);
  const archives = archiveFiles(listing.files, path);

  while (archives.length > MAX_LOG_ARCHIVES) {
    const oldest = archives.shift();

    if (oldest) {
      await adapter.remove(oldest);
    }
  }
}

export async function loadActivityEvents(
  app: App,
  pathOverride?: string,
): Promise<ActivityEvent[]> {
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const paths = await activityLogFiles(app, path);
  const events: ActivityEvent[] = [];
  const seen = new Set<string>();

  for (const logPath of paths) {
    let raw = "";

    try {
      raw = await adapter.read(logPath);
    } catch {
      continue;
    }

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
  }

  return events.sort(compareActivityEvents);
}

async function activityLogFiles(app: App, path: string): Promise<string[]> {
  const directory = path.slice(0, path.lastIndexOf("/"));

  try {
    const listing = await app.vault.adapter.list(directory);
    const archives = archiveFiles(listing.files, path);

    return [...archives.slice(-MAX_LOG_ARCHIVES), path];
  } catch {
    return [path];
  }
}

const LOG_SUFFIX = ".jsonl";

function logArchivePrefix(path: string): string {
  if (!path.endsWith(LOG_SUFFIX)) {
    throw new Error("Activity log path must end with .jsonl");
  }

  return path.slice(0, -LOG_SUFFIX.length);
}

function archiveFiles(files: readonly string[], path: string): string[] {
  const prefix = logArchivePrefix(path);

  return files
    .filter((file) => isArchiveName(file, prefix))
    .sort((left, right) => {
      const [leftStamp, leftIndex] = archiveOrder(left, prefix);
      const [rightStamp, rightIndex] = archiveOrder(right, prefix);
      return leftStamp - rightStamp || leftIndex - rightIndex;
    });
}

function isArchiveName(path: string, prefix: string): boolean {
  if (!path.startsWith(`${prefix}.`) || !path.endsWith(LOG_SUFFIX)) {
    return false;
  }

  const tail = path.slice(prefix.length + 1, -LOG_SUFFIX.length);
  return /^\d+(-[0-9]+)?$/.test(tail);
}

function archiveOrder(path: string, prefix: string): [number, number] {
  const tail = path.startsWith(`${prefix}.`)
    ? path.slice(prefix.length + 1, -LOG_SUFFIX.length)
    : "";
  const [stamp, index] = tail.split("-");

  return [Number(stamp) || 0, Number(index) || 0];
}

function isMissingFile(error: unknown): boolean {
  if (typeof error === "object" && error !== null) {
    if ((error as { code?: string }).code === "ENOENT") {
      return true;
    }
  }

  return String(error).includes("ENOENT");
}

export async function appendActivityEvent(
  app: App,
  input: ActivityEventInput,
  pathOverride?: string,
  onRotationError?: (error: unknown) => void,
): Promise<ActivityEvent> {
  const event = createActivityEvent(input);
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const directory = path.slice(0, path.lastIndexOf("/"));

  if (directory && !(await safeExists(adapter, directory))) {
    await adapter.mkdir(directory);
  }

  try {
    await rotateActivityLog(app, path);
  } catch (error) {
    onRotationError?.(error);
  }

  const exists = await safeExists(adapter, path);
  const knownNewline = knownNewlines(app);
  let prefix = "";

  if (exists && !knownNewline.has(path)) {
    try {
      const raw = await adapter.read(path);

      if (raw && !raw.endsWith("\n")) {
        prefix = "\n";
      }
    } catch {
      // Keep the event; the next read skips a malformed line.
    }
  }

  await adapter.append(path, `${prefix}${JSON.stringify(event)}\n`);
  knownNewline.add(path);
  return event;
}

export function activityEventPath(event: ActivityEvent): string {
  return event.path ?? event.goalPath ?? "";
}

export function eventFolder(event: ActivityEvent): string {
  const path = activityEventPath(event);
  const slash = path.indexOf("/");
  return slash > 0 ? path.slice(0, slash) : "";
}

export function eventMatchesFolder(
  event: ActivityEvent,
  folder: string,
): boolean {
  return !folder || eventFolder(event) === folder;
}

export function compareActivityEvents(
  left: ActivityEvent,
  right: ActivityEvent,
): number {
  return left.timestamp - right.timestamp || left.id.localeCompare(right.id);
}

export function filterActivityEvents(
  events: readonly ActivityEvent[],
  types: readonly ActivityType[] | "all",
  folder: string,
): ActivityEvent[] {
  return events.filter((event) => {
    if (types !== "all" && !types.includes(event.type)) {
      return false;
    }

    if (!eventMatchesFolder(event, folder)) {
      return false;
    }

    return true;
  });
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
