import type { App, EventRef, TFile } from "obsidian";
import { isGoalPath, parseGoalDate } from "./goals.ts";
import { createActivityEvent, type ActivityEventInput } from "./activity.ts";
import { wasRecentlyComposed } from "./compose.ts";

export type GoalEventEmitter = (event: ActivityEventInput) => Promise<void>;

export class GoalWatcher {
  private readonly app: App;
  private readonly emit: GoalEventEmitter;
  private snapshots = new Map<string, Record<string, unknown>>();
  private ready = false;
  private refs: { offref: (ref: EventRef) => void; ref: EventRef }[] = [];

  constructor(app: App, emit: GoalEventEmitter) {
    this.app = app;
    this.emit = emit;
  }

  start(): void {
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("resolved", () => this.seed()),
    });

    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("changed", (file) => {
        if (!this.ready) {
          return;
        }

        if (!isGoalPath(file.path)) {
          return;
        }

        void this.handleChange(file as TFile);
      }),
    });

    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path)) {
          this.snapshots.delete(file.path);
        }
      }),
    });
  }

  stop(): void {
    for (const entry of this.refs) {
      entry.offref(entry.ref);
    }
    this.refs = [];
  }

  private seed(): void {
    if (this.ready) {
      return;
    }

    this.ready = true;

    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isGoalPath(file.path)) {
        continue;
      }

      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (frontmatter) {
        this.snapshots.set(file.path, { ...frontmatter });
      }
    }
  }

  private async handleChange(file: TFile): Promise<void> {
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!frontmatter) {
      return;
    }

    const current = { ...frontmatter };
    const previous = this.snapshots.get(file.path);
    this.snapshots.set(file.path, current);

    if (!previous) {
      if (wasRecentlyComposed(file.path)) {
        return;
      }
      const meta: Record<string, string | number | boolean> = {};
      for (const key of ["status", "type", "color", "start-date", "end-date", "plan-ende", "showOnTimeline"]) {
        const value = current[key];
        if (
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"
        ) {
          meta[key] = value;
        }
      }

      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: `Goal created: ${file.basename}`,
          goalPath: file.path,
          reason: "goal-created",
          meta,
        }),
      );
      return;
    }

    const meta: Record<string, string | number | boolean> = {};
    let statusChanged = false;
    let datesChanged = false;

    if (previous.status !== current.status) {
      statusChanged = true;
      meta.status_before = String(previous.status ?? "");
      meta.status_after = String(current.status ?? "");
    }

    if (previous["start-date"] !== current["start-date"]) {
      datesChanged = true;
      meta.start_date_before = String(previous["start-date"] ?? "");
      meta.start_date_after = String(current["start-date"] ?? "");
    }

    if (previous["end-date"] !== current["end-date"]) {
      datesChanged = true;
      meta.end_date_before = String(previous["end-date"] ?? "");
      meta.end_date_after = String(current["end-date"] ?? "");
    }

    if (previous["plan-ende"] !== current["plan-ende"]) {
      datesChanged = true;
      meta.plan_ende_before = String(previous["plan-ende"] ?? "");
      meta.plan_ende_after = String(current["plan-ende"] ?? "");
    }

    if (datesChanged && meta.plan_ende_before === undefined) {
      meta.plan_ende_before = String(previous["plan-ende"] ?? "");
      meta.plan_ende_after = String(current["plan-ende"] ?? "");
    }

    if (!statusChanged && !datesChanged) {
      return;
    }

    if (statusChanged) {
      const reached = current.status === "erreicht";
      const eventMeta = { ...meta };
      if (reached && current["plan-ende"] && current["end-date"]) {
        const planned = parseGoalDate(current["plan-ende"]);
        const actual = parseGoalDate(current["end-date"]);
        if (planned && actual) {
          eventMeta.deviation_days = Math.round(
            (actual.getTime() - planned.getTime()) / 86_400_000,
          );
        }
      }
      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: reached
            ? `Goal reached: ${file.basename}`
            : `Goal status changed: ${file.basename}`,
          goalPath: file.path,
          reason: reached ? "goal-reached" : "goal-status-changed",
          meta: eventMeta,
        }),
      );
    }

    if (datesChanged && !statusChanged) {
      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: `Goal replanned: ${file.basename}`,
          goalPath: file.path,
          reason: "goal-replanned",
          meta: { ...meta },
        }),
      );
    }
  }
}
