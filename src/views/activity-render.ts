import type { ActivityEvent, ActivityType } from "../adapters/activity";
import { activityTypeColor } from "../adapters/activity.ts";
import { createTimeline, type TimelineRow } from "../engine/render.ts";
import {
  addZoom,
  startOf,
  zoomLabel,
  type Zoom,
} from "../engine/time-axis.ts";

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
    accent: activityTypeColor(event.type),
    meta: metaFor(event),
    excerpt: excerptFor(event),
  };
}

export function activityRows(events: readonly ActivityEvent[]): TimelineRow[] {
  const ordered = [...events].sort(
    (left, right) =>
      left.timestamp - right.timestamp || left.id.localeCompare(right.id),
  );

  const dayCounts = new Map<number, number>();

  for (const event of ordered) {
    const key = startOf(new Date(event.timestamp), "day").getTime();
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  const todayKey = startOf(new Date(), "day").getTime();

  return ordered.map((event) => {
    const fields = activityCardFields(event);
    const date = new Date(event.timestamp);
    const dayKey = startOf(date, "day").getTime();
    const monthKey = startOf(date, "month").getTime();
    const dayCount = dayCounts.get(dayKey) ?? 1;

    return {
      id: event.id,
      timeLabel: formatEventTime(date),
      title: event.title,
      kind: "dot",
      color: fields.accent,
      lane: 0,
      eyebrow: fields.eyebrow,
      icon: fields.icon,
      accent: fields.accent,
      meta: fields.meta,
      excerpt: fields.excerpt,
      month: {
        id: String(monthKey),
        label: formatMonthLabel(date),
      },
      day: {
        id: String(dayKey),
        label: formatDayLabel(date),
        meta:
          dayKey === todayKey
            ? "Today"
            : `${dayCount} event${dayCount === 1 ? "" : "s"}`,
      },
    };
  });
}

export function folderOptions(events: readonly ActivityEvent[]): string[] {
  const folders = new Set<string>();

  for (const event of events) {
    const path = event.path ?? event.goalPath;
    const slash = path?.indexOf("/") ?? -1;

    if (path && slash > 0) {
      folders.add(path.slice(0, slash));
    }
  }

  return [...folders].sort((left, right) => left.localeCompare(right));
}

const HEATMAP_WEEKS = 10;

export interface HeatmapCell {
  readonly date: Date;
  readonly count: number;
  readonly intensity: number;
  readonly future: boolean;
}

export function heatmapCells(
  events: readonly ActivityEvent[],
  now = new Date(),
): HeatmapCell[] {
  const today = startOf(now, "day");
  const currentWeek = startOf(today, "week");
  const firstWeek = addZoom(currentWeek, "week", -(HEATMAP_WEEKS - 1));
  const windowStart = firstWeek.getTime();
  const windowEnd = addZoom(currentWeek, "week", 1).getTime();

  const counts = new Map<number, number>();

  for (const event of events) {
    const day = startOf(new Date(event.timestamp), "day").getTime();

    if (day < windowStart || day >= windowEnd) {
      continue;
    }

    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const maxCount = Math.max(1, ...counts.values());
  const cells: HeatmapCell[] = [];

  for (let week = 0; week < HEATMAP_WEEKS; week += 1) {
    for (let day = 0; day < 7; day += 1) {
      const date = addZoom(firstWeek, "day", week * 7 + day);
      const count = counts.get(date.getTime()) ?? 0;
      const intensity =
        count === 0 ? 0 : Math.min(4, Math.ceil((count / maxCount) * 4));

      cells.push({
        date,
        count,
        intensity,
        future: date.getTime() > today.getTime(),
      });
    }
  }

  return cells;
}

export function renderHeatmap(
  parent: HTMLElement,
  events: readonly ActivityEvent[],
): void {
  parent.empty();
  parent.createDiv({
    cls: "ote-heatmap-title",
    text: "Activity \u00b7 last 10 weeks",
  });

  const grid = parent.createDiv({ cls: "ote-heatmap-grid" });

  for (const cell of heatmapCells(events)) {
    const element = grid.createDiv({ cls: "ote-heat-cell" });
    element.addClass(`ote-heat-${cell.intensity}`);

    if (cell.future) {
      element.addClass("is-future");
    }

    const label = new Intl.DateTimeFormat("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "short",
    }).format(cell.date);
    element.setAttribute(
      "title",
      `${label} \u00b7 ${cell.count} event${cell.count === 1 ? "" : "s"}`,
    );
  }
}

export interface BarRow {
  readonly type: ActivityType;
  readonly label: string;
  readonly color: string;
  readonly count: number;
}

const BAR_TYPES: readonly { type: ActivityType; label: string }[] = [
  { type: "note", label: "Notes" },
  { type: "task", label: "Tasks" },
  { type: "capture", label: "Captures" },
  { type: "canvas", label: "Canvas" },
  { type: "snippet", label: "Snippets" },
];

export function barRows(events: readonly ActivityEvent[]): BarRow[] {
  const counts = new Map<ActivityType, number>();

  for (const event of events) {
    counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
  }

  return BAR_TYPES.map(({ type, label }) => ({
    type,
    label,
    color: activityTypeColor(type),
    count: counts.get(type) ?? 0,
  }));
}

export function renderBars(
  parent: HTMLElement,
  events: readonly ActivityEvent[],
): void {
  parent.empty();
  parent.createDiv({ cls: "ote-bars-title", text: "By type" });

  const rows = barRows(events);
  const maxCount = Math.max(1, ...rows.map((row) => row.count));

  for (const row of rows) {
    const element = parent.createDiv({ cls: "ote-bar-row" });
    element.createSpan({ cls: "ote-bar-label", text: row.label });
    element.createSpan({ cls: "ote-bar-count", text: String(row.count) });
    const track = element.createDiv({ cls: "ote-bar-track" });
    const fill = track.createDiv({ cls: "ote-bar-fill" });
    fill.style.width = `${(row.count / maxCount) * 100}%`;
    fill.style.setProperty("--ote-bar-color", row.color);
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

function formatEventTime(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDayLabel(date: Date): string {
  return new Intl.DateTimeFormat("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

