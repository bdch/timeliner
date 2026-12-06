import type { App, EventRef, TFile } from "obsidian";
import { createActivityEvent, type ActivityEventInput } from "./activity.ts";
import { wasRecentlyComposed } from "./compose.ts";
import { normalizeVaultPath } from "./paths.ts";

export interface ActivityWatchConfig {
  readonly taskFolder: string;
  readonly noteFolder: string;
  readonly goalFolder: string;
  readonly taskDoneStatuses?: string;
  readonly taskOpenStatuses?: string;
  readonly noteDebounceMs?: number;
}

export type ActivityWatchEmitter = (event: ActivityEventInput) => Promise<void>;

export const DEFAULT_DONE_STATUSES = ["done", "completed", "complete"] as const;
export const DEFAULT_OPEN_STATUSES = [
  "open",
  "todo",
  "in-progress",
  "doing",
] as const;
const LEGACY_DONE_STATUSES = ["erledigt"];
const LEGACY_OPEN_STATUSES = ["offen"];
const DEFAULT_NOTE_DEBOUNCE_MS = 800;

function statusSet(
  value: string | undefined,
  defaults: readonly string[],
  legacy: readonly string[],
): ReadonlySet<string> {
  const configured = value
    ? new Set(
        value
          .split(/[,\n]+/)
          .map((status) => status.trim().toLowerCase())
          .filter(Boolean),
      )
    : new Set(defaults);
  const statuses = configured.size > 0 ? configured : new Set(defaults);
  const usesDefaults =
    configured.size === 0 ||
    (configured.size === defaults.length &&
      defaults.every((status) => configured.has(status)));

  if (usesDefaults) {
    for (const status of legacy) {
      statuses.add(status);
    }
  }

  return statuses;
}

export class ActivityWatcher {
  private readonly app: App;
  private readonly emit: ActivityWatchEmitter;
  private readonly config: () => ActivityWatchConfig;
  private readonly taskStatuses = new Map<string, string>();
  private readonly noteTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private ready = false;
  private resolvedSeeded = false;
  private refs: { offref: (ref: EventRef) => void; ref: EventRef }[] = [];

  constructor(
    app: App,
    emit: ActivityWatchEmitter,
    config: ActivityWatchConfig | (() => ActivityWatchConfig),
  ) {
    this.app = app;
    this.emit = emit;
    this.config = typeof config === "function" ? config : () => config;
  }

  start(): void {
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("resolved", () => {
        if (!this.resolvedSeeded) {
          this.resolvedSeeded = true;
          this.seedTasks();
        }
      }),
    });

    this.app.workspace?.onLayoutReady?.(() => this.seedTasks());

    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("changed", (file) => {
        void this.handleTask(file as TFile);
      }),
    });

    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("modify", (file) => {
        this.scheduleNote(file as TFile);
      }),
    });

    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("rename", (file, oldPath) => {
        const status = this.taskStatuses.get(oldPath);

        if (status !== undefined) {
          this.taskStatuses.delete(oldPath);
          this.taskStatuses.set(file.path, status);
        }

        this.cancelNote(oldPath);
      }),
    });

    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        this.taskStatuses.delete(file.path);
        this.cancelNote(file.path);
      }),
    });
  }

  reload(): void {
    this.taskStatuses.clear();
    this.ready = false;
    this.resolvedSeeded = false;
    this.seedTasks();
  }

  stop(): void {
    for (const entry of this.refs) {
      entry.offref(entry.ref);
    }

    this.refs = [];

    for (const timer of this.noteTimers.values()) {
      clearTimeout(timer);
    }

    this.noteTimers.clear();
  }

  private seedTasks(): void {
    const folder = normalizeVaultPath(this.config().taskFolder);

    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isUnder(file.path, folder) || this.taskStatuses.has(file.path)) {
        continue;
      }

      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
      const status = taskStatus(frontmatter);

      if (status) {
        this.taskStatuses.set(file.path, status);
      }
    }

    this.ready = true;
  }

  private async handleTask(file: TFile): Promise<void> {
    if (!this.ready || !isUnder(file.path, this.config().taskFolder)) {
      return;
    }

    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
    const status = taskStatus(frontmatter);

    if (!status) {
      return;
    }

    const previous = this.taskStatuses.get(file.path);
    this.taskStatuses.set(file.path, status);

    if (
      previous === undefined ||
      previous === status ||
      wasRecentlyComposed(file.path)
    ) {
      return;
    }

    const done = statusSet(
      this.config().taskDoneStatuses,
      DEFAULT_DONE_STATUSES,
      LEGACY_DONE_STATUSES,
    );
    const open = statusSet(
      this.config().taskOpenStatuses,
      DEFAULT_OPEN_STATUSES,
      LEGACY_OPEN_STATUSES,
    );

    if (done.has(status) && !done.has(previous)) {
      await this.emit(
        createActivityEvent({
          type: "task",
          origin: "tasks",
          title: `Task completed: ${file.basename}`,
          path: file.path,
          action: "completed",
          meta: { status_before: previous, status_after: status },
        }),
      );
      return;
    }

    if (open.has(status) && done.has(previous)) {
      await this.emit(
        createActivityEvent({
          type: "task",
          origin: "tasks",
          title: `Task reopened: ${file.basename}`,
          path: file.path,
          action: "reopened",
          meta: { status_before: previous, status_after: status },
        }),
      );
    }
  }

  private scheduleNote(file: TFile): void {
    if (
      !file.path.endsWith(".md") ||
      wasRecentlyComposed(file.path) ||
      !isUnder(file.path, this.config().noteFolder) ||
      isUnder(file.path, this.config().taskFolder) ||
      isUnder(file.path, this.config().goalFolder)
    ) {
      return;
    }

    this.cancelNote(file.path);
    const delay = this.config().noteDebounceMs ?? DEFAULT_NOTE_DEBOUNCE_MS;
    const timer = setTimeout(() => {
      this.noteTimers.delete(file.path);
      void this.emit(
        createActivityEvent({
          type: "note",
          origin: "core",
          title: `Note edited: ${file.basename}`,
          path: file.path,
          action: "edited",
        }),
      );
    }, delay);

    this.noteTimers.set(file.path, timer);
  }

  private cancelNote(path: string): void {
    const timer = this.noteTimers.get(path);

    if (timer !== undefined) {
      clearTimeout(timer);
      this.noteTimers.delete(path);
    }
  }
}

function taskStatus(
  frontmatter: Record<string, unknown> | undefined,
): string {
  const value = frontmatter?.status;
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isUnder(path: string, folder: string): boolean {
  const prefix = normalizeVaultPath(folder);

  if (!prefix) {
    return false;
  }

  const normalized = normalizeVaultPath(path);
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}
