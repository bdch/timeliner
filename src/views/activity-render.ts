import type { ActivityEvent, ActivityType } from "../adapters/activity";
import { ACTIVITY_TYPE_LABELS } from "../adapters/activity.ts";
import { createTimeline, type TimelineRow } from "../engine/render.ts";
import { zoomLabel, type Zoom } from "../engine/time-axis.ts";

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

export interface ActivityCardFields {
  readonly eyebrow: string;
  readonly icon: string;
  readonly accent: string;
  readonly meta?: string;
  readonly excerpt?: string;
}

const TYPE_EYEBROWS: Record<ActivityType, string> = {
  note: "Note",
  task: "Task",
  capture: "Captured",
  canvas: "Canvas",
  snippet: "Snippet",
};

const REASON_EYEBROWS: Record<string, string> = {
  "note-created": "Note created",
  "note-edited": "Note edited",
  "task-created": "Task created",
  "task-completed": "Task completed",
  "task-killed": "Task killed",
  "goal-created": "Goal created",
  "goal-reached": "Goal reached",
  "goal-status-changed": "Goal status changed",
  "goal-replanned": "Goal replanned",
  capture: "Captured",
};

const ORIGIN_EYEBROWS: Record<string, string> = {
  core: "Core",
  tasks: "Tasks",
  clippings: "Clippings",
  "goal-watch": "Goal watch",
  manual: "Manual",
};

export function activityCardFields(event: ActivityEvent): ActivityCardFields {
  return {
    eyebrow: eyebrowFor(event),
    icon: iconFor(event),
    accent: activityColor(event.type),
    meta: metaFor(event),
    excerpt: excerptFor(event),
  };
}

export function activityRows(
  events: readonly ActivityEvent[],
  zoom: Zoom,
): TimelineRow[] {
  return events.map((event) => {
    const fields = activityCardFields(event);

    return {
      id: event.id,
      timeLabel: formatEventTime(event.timestamp, zoom),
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
  });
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

function eyebrowFor(event: ActivityEvent): string {
  const action = event.reason ? REASON_EYEBROWS[event.reason] : undefined;
  const base = action ?? TYPE_EYEBROWS[event.type];

  if (event.type === "capture") {
    const origin = ORIGIN_EYEBROWS[event.origin] ?? event.origin;
    return `${base} \u00b7 ${origin}`;
  }

  return base;
}

function iconFor(event: ActivityEvent): string {
  switch (event.reason) {
    case "note-created":
      return "file-plus";
    case "note-edited":
      return "pencil";
    case "task-created":
      return "list-plus";
    case "task-completed":
      return "check";
    case "task-killed":
      return "x";
    case "goal-created":
      return "flag";
    case "goal-reached":
      return "target";
    case "goal-status-changed":
    case "goal-replanned":
      return "refresh-cw";
    default:
      break;
  }

  switch (event.type) {
    case "note":
      return "file-text";
    case "task":
      return "check-square";
    case "capture":
      return "bookmark";
    case "canvas":
      return "layout-dashboard";
    case "snippet":
      return "scissors";
    default:
      return "circle";
  }
}

function metaFor(event: ActivityEvent): string | undefined {
  const parts: string[] = [];
  const path = event.path ?? event.goalPath;

  if (path) {
    parts.push(path);
  }

  if (typeof event.changes === "number" && event.changes > 0) {
    parts.push(`${event.changes} change${event.changes === 1 ? "" : "s"}`);
  }

  return parts.length > 0 ? parts.join(" \u00b7 ") : undefined;
}

function excerptFor(event: ActivityEvent): string | undefined {
  if (event.excerpt) {
    return event.excerpt;
  }

  if (event.reason && REASON_EYEBROWS[event.reason] === undefined) {
    return event.reason;
  }

  return undefined;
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
