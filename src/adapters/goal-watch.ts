import type { App, EventRef, TFile } from "obsidian";
import {
  DEFAULT_GOAL_CONFIG,
  isGoalPath,
  normalizeStatus,
  parseGoalDate,
  type GoalConfig,
} from "./goals.ts";
import { createActivityEvent, type ActivityEventInput } from "./activity.ts";
import { wasRecentlyComposed } from "./compose.ts";

export type GoalEventEmitter = (event: ActivityEventInput) => Promise<void>;

export class GoalWatcher {
  private readonly app: App;
  private readonly emit: GoalEventEmitter;
  private readonly config: () => GoalConfig;
  private snapshots = new Map<string, Record<string, unknown>>();
  private ready = false;
  private refs: { offref: (ref: EventRef) => void; ref: EventRef }[] = [];

  constructor(
    app: App,
    emit: GoalEventEmitter,
    config: GoalConfig | (() => GoalConfig) = DEFAULT_GOAL_CONFIG,
  ) {
    this.app = app;
    this.emit = emit;
    this.config = typeof config === "function" ? config : () => config;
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

        if (!isGoalPath(file.path, this.config().folder)) {
          return;
        }

        void this.handleChange(file as TFile);
      }),
    });

    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path, this.config().folder)) {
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

  reload(): void {
    this.snapshots.clear();
    this.ready = false;
    this.seed();
  }

  private seed(): void {
    if (this.ready) {
      return;
    }

    this.ready = true;

    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isGoalPath(file.path, this.config().folder)) {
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
    const schema = this.config().schema;
    this.snapshots.set(file.path, current);

    if (!previous) {
      if (wasRecentlyComposed(file.path)) {
        return;
      }
      const meta: Record<string, string | number | boolean> = {};
      for (const key of [
        schema.statusField,
        schema.typeField,
        schema.colorField,
        schema.startField,
        schema.endField,
        schema.plannedEndField,
        schema.showOnTimelineField,
      ]) {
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
          action: "created",
          meta,
        }),
      );
      return;
    }

    const meta: Record<string, string | number | boolean> = {};
    let statusChanged = false;
    let datesChanged = false;

    if (previous[schema.statusField] !== current[schema.statusField]) {
      statusChanged = true;
      meta.status_before = String(previous[schema.statusField] ?? "");
      meta.status_after = String(current[schema.statusField] ?? "");
      meta.status_before_normalized = normalizeStatus(
        previous[schema.statusField],
        schema.statusAliases,
      );
      meta.status_after_normalized = normalizeStatus(
        current[schema.statusField],
        schema.statusAliases,
      );
    }

    if (previous[schema.startField] !== current[schema.startField]) {
      datesChanged = true;
      meta.start_date_before = String(previous[schema.startField] ?? "");
      meta.start_date_after = String(current[schema.startField] ?? "");
    }

    if (previous[schema.endField] !== current[schema.endField]) {
      datesChanged = true;
      meta.end_date_before = String(previous[schema.endField] ?? "");
      meta.end_date_after = String(current[schema.endField] ?? "");
    }

    if (previous[schema.plannedEndField] !== current[schema.plannedEndField]) {
      datesChanged = true;
      meta.plan_ende_before = String(previous[schema.plannedEndField] ?? "");
      meta.plan_ende_after = String(current[schema.plannedEndField] ?? "");
    }

    if (datesChanged && meta.plan_ende_before === undefined) {
      meta.plan_ende_before = String(previous[schema.plannedEndField] ?? "");
      meta.plan_ende_after = String(current[schema.plannedEndField] ?? "");
    }

    if (!statusChanged && !datesChanged) {
      return;
    }

    if (statusChanged) {
      const reached =
        normalizeStatus(
          current[schema.statusField],
          schema.statusAliases,
        ) === "achieved";
      const eventMeta = { ...meta };
      if (
        reached &&
        current[schema.plannedEndField] &&
        current[schema.endField]
      ) {
        const planned = parseGoalDate(current[schema.plannedEndField]);
        const actual = parseGoalDate(current[schema.endField]);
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
          action: reached ? "reached" : "status-changed",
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
          action: "replanned",
          meta: { ...meta },
        }),
      );
    }
  }
}
