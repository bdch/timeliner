import type { ActivityEvent, ActivityType } from "../adapters/activity";
import {
  ACTIVITY_TYPES,
  compareActivityEvents,
  eventFolder,
} from "../adapters/activity.ts";
import { ACTIVITY_TYPE_META, activityRow } from "./event-card.ts";
import { UI_TEXT } from "../engine/strings.ts";
import type {
  TimelineGroup,
  TimelineGroupHeader,
  TimelineRow,
} from "../engine/render.ts";
import { addZoom, formatDate, startOf } from "../engine/time-axis.ts";

export interface ActivityTypeGroup {
  readonly label: string;
  readonly types: readonly ActivityType[];
}

export const ACTIVITY_TYPE_GROUPS = {
  note: { label: ACTIVITY_TYPE_META.note.plural, types: ["note"] },
  task: { label: ACTIVITY_TYPE_META.task.plural, types: ["task"] },
  capture: { label: ACTIVITY_TYPE_META.capture.plural, types: ["capture"] },
  canvas: {
    label: `${ACTIVITY_TYPE_META.canvas.plural} & ${ACTIVITY_TYPE_META.snippet.plural.toLowerCase()}`,
    types: ["canvas", "snippet"],
  },
} as const satisfies Record<string, ActivityTypeGroup>;

export type ActivityChipId = keyof typeof ACTIVITY_TYPE_GROUPS | "all";

export function createActivityHeader(
  parent: HTMLElement,
  displayText: string,
): void {
  const header = parent.createDiv({ cls: "ote-header" });
  header.createEl("h2", { text: displayText });
}

export function activityGroups(
  events: readonly ActivityEvent[],
  now = new Date(),
  locale = "en-US",
): TimelineGroup[] {
  const ordered = [...events].sort((left, right) =>
    compareActivityEvents(right, left),
  );

  const dayCounts = new Map<number, number>();

  for (const event of ordered) {
    const key = startOf(new Date(event.timestamp), "day").getTime();
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  const todayKey = startOf(now, "day").getTime();
  const groups: {
    month?: TimelineGroupHeader;
    day?: TimelineGroupHeader;
    rows: TimelineRow[];
  }[] = [];
  let lastMonthKey: number | undefined;
  let lastDayKey: number | undefined;
  let current: (typeof groups)[number] | undefined;

  for (const event of ordered) {
    const date = new Date(event.timestamp);
    const dayKey = startOf(date, "day").getTime();
    const monthKey = startOf(date, "month").getTime();
    const dayCount = dayCounts.get(dayKey) ?? 1;

    if (dayKey !== lastDayKey) {
      const group: (typeof groups)[number] = {
        day: {
          id: `day-${dayKey}`,
          label: formatDayLabel(date, locale),
          meta:
            dayKey === todayKey
              ? UI_TEXT.activity.today
              : `${dayCount} event${dayCount === 1 ? "" : "s"}`,
        },
        rows: [],
      };

      if (monthKey !== lastMonthKey) {
        group.month = {
          id: `month-${monthKey}`,
          label: formatMonthLabel(date, locale),
        };
        lastMonthKey = monthKey;
      }

      groups.push(group);
      current = group;
      lastDayKey = dayKey;
    }

    current?.rows.push(
      activityRow(
        event,
        formatDate(
          date,
          {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          },
          locale,
        ),
      ),
    );
  }

  return groups;
}

export function folderOptions(events: readonly ActivityEvent[]): string[] {
  const folders = new Set<string>();

  for (const event of events) {
    const folder = eventFolder(event);

    if (folder) {
      folders.add(folder);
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
  now = new Date(),
  locale = "en-US",
): void {
  parent.empty();
  parent.createDiv({
    cls: "ote-heatmap-title",
    text: UI_TEXT.activity.heatmapTitle(HEATMAP_WEEKS),
  });

  const grid = parent.createDiv({ cls: "ote-heatmap-grid" });
  grid.style.gridTemplateColumns = `repeat(${HEATMAP_WEEKS}, 1fr)`;

  for (const cell of heatmapCells(events, now)) {
    const element = grid.createDiv({ cls: "ote-heat-cell" });
    element.addClass(`ote-heat-${cell.intensity}`);

    if (cell.future) {
      element.addClass("is-future");
    }

    const label = formatDate(
      cell.date,
      {
        weekday: "short",
        day: "2-digit",
        month: "short",
      },
      locale,
    );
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

const BAR_TYPES = ACTIVITY_TYPES.map((type) => ({
  type,
  label: ACTIVITY_TYPE_META[type].plural,
}));

export function barRows(events: readonly ActivityEvent[]): BarRow[] {
  const counts = new Map<ActivityType, number>();

  for (const event of events) {
    counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
  }

  return BAR_TYPES.map(({ type, label }) => ({
    type,
    label,
    color: ACTIVITY_TYPE_META[type].color,
    count: counts.get(type) ?? 0,
  }));
}

export function renderBars(
  parent: HTMLElement,
  events: readonly ActivityEvent[],
): void {
  parent.empty();
  parent.createDiv({ cls: "ote-bars-title", text: UI_TEXT.activity.byType });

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

function formatMonthLabel(date: Date, locale: string): string {
  return formatDate(
    date,
    {
      month: "long",
      year: "numeric",
    },
    locale,
  );
}

function formatDayLabel(date: Date, locale: string): string {
  return formatDate(
    date,
    {
      weekday: "short",
      day: "numeric",
      month: "short",
    },
    locale,
  );
}

