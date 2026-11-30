import type { ActivityEvent, ActivityType } from "../adapters/activity";
import { ACTIVITY_TYPE_LABELS } from "../adapters/activity";
import { createTimeline, type TimelineRow } from "../engine/render";
import { zoomLabel, type Zoom } from "../engine/time-axis";

export function createActivityHeader(
  parent: HTMLElement,
  displayText: string,
  zoom: Zoom,
): HTMLElement {
  const header = parent.createDiv({ cls: "ote-header" });
  header.createEl("h2", { text: displayText });
  const zoomEl = header.createSpan({ cls: "ote-zoom", text: zoomLabel(zoom) });
  return zoomEl;
}

export function activityRows(
  events: readonly ActivityEvent[],
  zoom: Zoom,
): TimelineRow[] {
  return events.map((event) => ({
    id: event.id,
    timeLabel: formatEventTime(event.timestamp, zoom),
    title: event.title,
    subtitle: subtitleFor(event),
    kind: "dot",
    color: activityColor(event.type),
    lane: 0,
  }));
}

export function renderHeatmap(
  parent: HTMLElement,
  events: readonly ActivityEvent[],
): void {
  parent.empty();
  parent.createDiv({ cls: "ote-heatmap-title", text: "Last 10 weeks" });

  const grid = parent.createDiv({ cls: "ote-heatmap-grid" });

  const end = events.reduce(
    (max, event) => Math.max(max, event.timestamp),
    Date.now(),
  );
  const start = end - 70 * 86_400_000;
  const counts = new Map<number, number>();

  for (const event of events) {
    if (event.timestamp < start) {
      continue;
    }

    const day = Math.floor((event.timestamp - start) / 86_400_000);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...counts.values());

  for (let day = 0; day < 70; day += 1) {
    const cell = grid.createDiv({ cls: "ote-heat-cell" });
    const count = counts.get(day) ?? 0;
    const intensity =
      count === 0 ? 0 : Math.min(4, Math.ceil((count / maxCount) * 4));
    cell.addClass(`ote-heat-${intensity}`);
    cell.setAttribute("title", `${count} event${count === 1 ? "" : "s"}`);
  }
}

export function renderBars(
  parent: HTMLElement,
  events: readonly ActivityEvent[],
): void {
  parent.empty();
  parent.createDiv({ cls: "ote-bars-title", text: "By type" });

  const counts = new Map<string, number>();

  for (const event of events) {
    const label = ACTIVITY_TYPE_LABELS[event.type];
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...counts.values());
  const labels = ["Notes", "Tasks", "Captures", "Canvas & snippets"];

  for (const label of labels) {
    const count = counts.get(label) ?? 0;
    const row = parent.createDiv({ cls: "ote-bar-row" });
    row.createSpan({ cls: "ote-bar-label", text: label });
    row.createSpan({ cls: "ote-bar-count", text: String(count) });
    const track = row.createDiv({ cls: "ote-bar-track" });
    const fill = track.createDiv({ cls: "ote-bar-fill" });
    fill.style.width = `${(count / maxCount) * 100}%`;
  }
}

function subtitleFor(event: ActivityEvent): string | undefined {
  const parts: string[] = [];

  if (event.path) {
    parts.push(event.path);
  }

  if (event.excerpt) {
    parts.push(event.excerpt);
  }

  return parts.length > 0 ? parts.join(" \u00b7 ") : undefined;
}

function formatEventTime(timestamp: number, zoom: Zoom): string {
  const date = new Date(timestamp);

  if (zoom === "day") {
    return new Intl.DateTimeFormat("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  if (zoom === "week") {
    return new Intl.DateTimeFormat("de-DE", {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  if (zoom === "month") {
    return new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function activityColor(type: ActivityType): string {
  switch (type) {
    case "note":
      return "var(--color-blue)";
    case "task":
      return "var(--color-green)";
    case "capture":
      return "var(--color-orange)";
    default:
      return "var(--text-muted)";
  }
}
