import { ItemView, WorkspaceLeaf } from "obsidian";
import { isGoalPath, loadGoalSpans } from "../adapters/goals";
import { loadActivityEvents, type ActivityEvent } from "../adapters/activity";
import { composeGoal } from "../adapters/compose";
import { zoomLabel, startOf } from "../engine/time-axis";
import { GOALS_VIEW } from "./definitions";
import { createGoalsHeader, renderGoals } from "./goals-render";
import { activityCardFields } from "./activity-render";
import { createTimeline } from "../engine/render";
import type TimelinePlugin from "../main";

export class GoalsView extends ItemView {
  private hostEl: HTMLElement | null = null;
  private eventsEl: HTMLElement | null = null;
  private toggleEl: HTMLElement | null = null;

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
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(GOALS_VIEW.defaultZoom),
    });

    this.toggleEl = header.createEl("button", {
      cls: "ote-toggle",
      text: this.toggleLabel(),
    });
    this.toggleEl.addEventListener("click", () => {
      void this.toggleEvents();
    });

    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
    this.eventsEl = this.contentEl.createDiv({ cls: "ote-events-host" });

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(this.app.metadataCache.on("resolved", () => this.refresh()));

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (isGoalPath(file.path) || isGoalPath(oldPath)) {
          this.refresh();
        }
      }),
    );

    await this.refresh();
  }

  async onClose(): Promise<void> {
    this.hostEl = null;
    this.eventsEl = null;
    this.toggleEl = null;
    this.contentEl.empty();
  }

  private async createGoal(date: Date): Promise<void> {
    await composeGoal(this.app, date);
    await this.refresh();
  }

  async refresh(): Promise<void> {
    if (!this.hostEl || !this.eventsEl) {
      return;
    }

    this.hostEl.empty();
    this.eventsEl.empty();

    const spans = loadGoalSpans(this.app);
    const zoom = GOALS_VIEW.defaultZoom;

    const eventsByGoal = this.plugin.getShowEvents()
      ? await this.loadEventsByGoal(spans)
      : undefined;

    renderGoals(this.hostEl, spans, zoom, eventsByGoal, (date) => {
      const snapped = startOf(date, zoom);
      void this.createGoal(snapped);
    });

    if (this.toggleEl) {
      this.toggleEl.setText(this.toggleLabel());
    }

    if (this.plugin.getShowEvents()) {
      await this.renderEvents(spans);
    }
  }

  private async toggleEvents(): Promise<void> {
    await this.plugin.setShowEvents(!this.plugin.getShowEvents());
    await this.refresh();
  }

  private toggleLabel(): string {
    return this.plugin.getShowEvents() ? "Events: on" : "Events: off";
  }

  private async loadEventsByGoal(
    spans: ReturnType<typeof loadGoalSpans>,
  ): Promise<Map<string, ActivityEvent[]>> {
    const events = await loadActivityEvents(this.app);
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

  private async renderEvents(spans: ReturnType<typeof loadGoalSpans>): Promise<void> {
    if (!this.eventsEl) {
      return;
    }

    const allEvents = await loadActivityEvents(this.app);
    const goalPaths = new Set(spans.map((span) => span.path));
    const goalEvents = allEvents
      .filter((event) => event.goalPath && goalPaths.has(event.goalPath))
      .sort((left, right) => left.timestamp - right.timestamp);

    const timeline = createTimeline(this.eventsEl, {
      emptyText: "No goal events yet.",
    });

    timeline.setRows(
      goalEvents.map((event) => {
        const fields = activityCardFields(event);

        return {
          id: event.id,
          timeLabel: new Intl.DateTimeFormat("de-DE", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date(event.timestamp)),
          title: event.title,
          kind: "dot",
          color: fields.accent,
          lane: 0,
          eyebrow: fields.eyebrow,
          icon: fields.icon,
          accent: fields.accent,
          meta: fields.meta,
          excerpt: fields.excerpt,
        };
      }),
    );
  }
}
