import { ItemView, WorkspaceLeaf } from "obsidian";
import {
  isGoalPath,
  loadGoalSpans,
  type GoalColor,
  type TimelineSpan,
} from "../adapters/goals";
import {
  assignLanes,
  createSpanTimeline,
  type TimelineSpanRow,
} from "../engine/render";
import {
  addZoom,
  formatBucketLabel,
  generateBuckets,
  startOf,
  zoomLabel,
  type Zoom,
} from "../engine/time-axis";
import { GOALS_VIEW } from "./definitions";

const PX_PER_BUCKET = 64;
const MIN_HEIGHT = 240;

const COLOR_VALUES: Record<GoalColor, string> = {
  gray: "var(--text-muted)",
  blue: "var(--color-blue)",
  green: "var(--color-green)",
  orange: "var(--color-orange)",
};

export class GoalsView extends ItemView {
  private hostEl: HTMLElement | null = null;

  constructor(leaf: WorkspaceLeaf) {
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

    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });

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

    this.refresh();
  }

  async onClose(): Promise<void> {
    this.hostEl = null;
    this.contentEl.empty();
  }

  private refresh(): void {
    if (!this.hostEl) {
      return;
    }

    this.hostEl.empty();

    const spans = loadGoalSpans(this.app);
    const zoom = GOALS_VIEW.defaultZoom;
    const { from, to } = goalWindow(spans, zoom);
    const axis = generateBuckets(from, to, zoom);
    const height = Math.max(MIN_HEIGHT, axis.length * PX_PER_BUCKET);

    const timeline = createSpanTimeline(this.hostEl, {
      from,
      to,
      axis,
      height,
      emptyText: "No goals on the timeline yet.",
    });

    const lanes = assignLanes(spans);
    timeline.setSpans(spans.map((span, index) => toRow(span, lanes[index] ?? 0)));
  }
}

function toRow(span: TimelineSpan, lane: number): TimelineSpanRow {
  const dates =
    span.kind === "point"
      ? formatBucketLabel(span.start, "month")
      : `${formatBucketLabel(span.start, "month")} - ${formatBucketLabel(span.end, "month")}`;

  return {
    id: span.path,
    title: span.title,
    subtitle: `${dates} · ${span.status}`,
    start: span.start,
    end: span.end,
    kind: span.kind,
    color: COLOR_VALUES[span.color],
    lane,
    plannedEnd: span.plannedEnd,
    plannedLabel: span.plannedEnd
      ? `Plan-Ende: ${formatBucketLabel(span.plannedEnd, "month")}`
      : undefined,
  };
}

function goalWindow(
  spans: readonly TimelineSpan[],
  zoom: Zoom,
): { from: Date; to: Date } {
  const today = new Date();

  if (spans.length === 0) {
    const from = startOf(today, zoom);
    return { from, to: addZoom(from, zoom, 1) };
  }

  let earliest = Infinity;
  let latest = -Infinity;

  for (const span of spans) {
    earliest = Math.min(
      earliest,
      span.start.getTime(),
      span.plannedEnd?.getTime() ?? Infinity,
    );
    latest = Math.max(
      latest,
      span.end.getTime(),
      span.plannedEnd?.getTime() ?? -Infinity,
    );
  }

  const from = startOf(new Date(earliest), zoom);
  let to = addZoom(startOf(new Date(latest), zoom), zoom, 1);

  if (to.getTime() <= from.getTime()) {
    to = addZoom(from, zoom, 1);
  }

  return { from, to };
}
