import { ItemView, Notice, WorkspaceLeaf } from "obsidian";
import {
  isGoalPath,
  loadGoalSpans,
  type GoalColor,
  type GoalStatus,
  type TimelineSpan,
} from "../adapters/goals";
import { loadActivityEvents, type ActivityEvent } from "../adapters/activity";
import { composeGoal } from "../adapters/compose";
import { formatDate, startOf, type Zoom } from "../engine/time-axis";
import { activityRow } from "./event-card";
import { byCategory, byColor, byStatus, queryItems } from "../engine/query";
import { GOALS_VIEW } from "./definitions";
import { renderGoals } from "./goals-render";
import { createGoalsControls, type GoalsControlsHandle } from "./goals-controls";
import { createTimeline } from "../engine/render";
import { UI_TEXT } from "../engine/strings.ts";
import type TimelinePlugin from "../main";

export class GoalsView extends ItemView {
  private hostEl: HTMLElement | null = null;
  private eventsEl: HTMLElement | null = null;
  private controls: GoalsControlsHandle | null = null;
  private zoom: Zoom = GOALS_VIEW.defaultZoom;
  private statusFilter: GoalStatus | "all" = "all";
  private colorFilter: GoalColor | "all" = "all";
  private categoryFilter = "all";
  private categories: string[] = [];
  private reportedIssues = new Set<string>();

  constructor(leaf: WorkspaceLeaf, private readonly plugin: TimelinePlugin) {
    super(leaf);
  }

  getViewType(): string {
    return GOALS_VIEW.type;
  }

  getDisplayText(): string {
    return GOALS_VIEW.displayText;
  }

  getIcon(): string {
    return GOALS_VIEW.icon;
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("ote-view", "ote-goals-view");

    const header = this.contentEl.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: GOALS_VIEW.displayText });

    this.zoom = this.plugin.getGoalZoom();

    this.controls = createGoalsControls(
      this.contentEl,
      {
        zoom: this.zoom,
        status: this.statusFilter,
        color: this.colorFilter,
        category: this.categoryFilter,
        categories: this.categories,
        eventsOn: this.plugin.getShowEvents(),
      },
      {
        onZoom: (zoom) => {
          this.zoom = zoom;
          void this.refresh();
        },
        onStatus: (status) => {
          this.statusFilter = status;
          void this.refresh();
        },
        onColor: (color) => {
          this.colorFilter = color;
          void this.refresh();
        },
        onCategory: (category) => {
          this.categoryFilter = category;
          void this.refresh();
        },
        onToggleEvents: () => {
          void this.toggleEvents();
        },
      },
    );

    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
    this.eventsEl = this.contentEl.createDiv({ cls: "ote-events-host" });

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (isGoalPath(file.path, this.plugin.getGoalConfig().folder)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(this.app.metadataCache.on("resolved", () => this.refresh()));

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path, this.plugin.getGoalConfig().folder)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        const folder = this.plugin.getGoalConfig().folder;

        if (isGoalPath(file.path, folder) || isGoalPath(oldPath, folder)) {
          this.refresh();
        }
      }),
    );

    await this.refresh();
  }

  async onClose(): Promise<void> {
    this.hostEl = null;
    this.eventsEl = null;
    this.controls = null;
    this.contentEl.empty();
  }

  private async createGoal(date: Date): Promise<void> {
    await composeGoal(
      this.app,
      date,
      this.plugin.getGoalConfig(),
      (event) => this.plugin.recordActivity(event),
    );
    await this.refresh();
  }

  setDefaultZoom(zoom: Zoom): void {
    this.zoom = zoom;
  }

  async refresh(): Promise<void> {
    if (!this.hostEl || !this.eventsEl) {
      return;
    }

    this.hostEl.empty();
    this.eventsEl.empty();

    const spans = loadGoalSpans(
      this.app,
      this.plugin.getGoalConfig(),
      (issue) => {
        const key = `${issue.path}:${issue.field}`;

        if (this.reportedIssues.has(key)) {
          return;
        }

        this.reportedIssues.add(key);
        new Notice(`Goal skipped: ${issue.path} (${issue.field})`);
      },
    );
    this.categories = collectCategories(spans);

    if (
      this.categoryFilter !== "all" &&
      !this.categories.includes(this.categoryFilter)
    ) {
      this.categoryFilter = "all";
    }

    const visible = this.filteredSpans(spans);
    const eventsByGoal = this.plugin.getShowEvents()
      ? await this.loadEventsByGoal(visible)
      : undefined;

    renderGoals(
      this.hostEl,
      visible,
      this.zoom,
      eventsByGoal,
      (date) => {
        const snapped = startOf(date, this.zoom);
        void this.createGoal(snapped);
      },
      this.plugin.getLocale(),
    );

    this.controls?.update({
      zoom: this.zoom,
      status: this.statusFilter,
      color: this.colorFilter,
      category: this.categoryFilter,
      categories: this.categories,
      eventsOn: this.plugin.getShowEvents(),
    });

    if (this.plugin.getShowEvents()) {
      await this.renderEvents(visible);
    }
  }

  private filteredSpans(spans: readonly TimelineSpan[]): TimelineSpan[] {
    return queryItems<TimelineSpan>(
      spans,
      byStatus<TimelineSpan>(
        this.statusFilter === "all" ? [] : [this.statusFilter],
      ),
      byColor<TimelineSpan>(
        this.colorFilter === "all" ? [] : [this.colorFilter],
      ),
      byCategory<TimelineSpan>(
        this.categoryFilter === "all" ? [] : [this.categoryFilter],
      ),
    );
  }

  private async toggleEvents(): Promise<void> {
    await this.plugin.setShowEvents(!this.plugin.getShowEvents());
    await this.refresh();
  }

  private async loadEventsByGoal(
    spans: readonly TimelineSpan[],
  ): Promise<Map<string, ActivityEvent[]>> {
    const events = await loadActivityEvents(
      this.app,
      this.plugin.getActivityLogPath(),
    );
    const goalPaths = new Set(spans.map((span) => span.path));
    const map = new Map<string, ActivityEvent[]>();

    for (const event of events) {
      if (!event.goalPath || !goalPaths.has(event.goalPath)) {
        continue;
      }

      const list = map.get(event.goalPath) ?? [];
      list.push(event);
      map.set(event.goalPath, list);
    }

    return map;
  }

  private async renderEvents(spans: readonly TimelineSpan[]): Promise<void> {
    if (!this.eventsEl) {
      return;
    }

    const allEvents = await loadActivityEvents(
      this.app,
      this.plugin.getActivityLogPath(),
    );
    const goalPaths = new Set(spans.map((span) => span.path));
    const goalEvents = allEvents
      .filter((event) => event.goalPath && goalPaths.has(event.goalPath))
      .sort((left, right) => left.timestamp - right.timestamp);

    const timeline = createTimeline(this.eventsEl, {
      emptyText: UI_TEXT.goals.emptyEvents,
    });

    timeline.setGroups([
      {
        rows: goalEvents.map((event) =>
          activityRow(
            event,
            formatDate(
              new Date(event.timestamp),
              {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              },
              this.plugin.getLocale(),
            ),
          ),
        ),
      },
    ]);
  }
}

function collectCategories(spans: readonly TimelineSpan[]): string[] {
  const categories = new Set<string>();

  for (const span of spans) {
    for (const category of span.categories) {
      categories.add(category);
    }
  }

  return [...categories].sort((left, right) => left.localeCompare(right));
}

export function create(
  leaf: WorkspaceLeaf,
  plugin: TimelinePlugin,
): GoalsView {
  return new GoalsView(leaf, plugin);
}
