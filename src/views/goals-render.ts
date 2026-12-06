import type { GoalColor, TimelineSpan } from "../adapters/goals.ts";
import { goalConflicts } from "../adapters/goals.ts";
import type { ActivityEvent } from "../adapters/activity";
import {
  ANCHOR_SIZE,
  assignLanes,
  createSpanTimeline,
  type TimelineSpanRow,
} from "../engine/render.ts";
import {
  addZoom,
  formatBucketLabel,
  generateBuckets,
  startOf,
  type Zoom,
} from "../engine/time-axis.ts";
import { UI_TEXT, goalStatusLabel } from "../engine/strings.ts";

const PX_PER_BUCKET: Record<Zoom, number> = {
  year: 64,
  month: 40,
  week: 20,
  day: 10,
};
const BUCKET_LIMIT = 5000;
const MIN_HEIGHT = 240;

const COLOR_VALUES: Record<GoalColor, string> = {
  gray: "var(--text-muted)",
  blue: "var(--color-blue)",
  green: "var(--color-green)",
  orange: "var(--color-orange)",
  red: "var(--color-red)",
};

export function renderGoals(
  parent: HTMLElement,
  spans: readonly TimelineSpan[],
  zoom: Zoom,
  eventsByGoal?: Map<string, readonly ActivityEvent[]>,
  onAxisClick?: (date: Date) => void,
  locale = "en-US",
): void {
  parent.empty();

  const { from, to } = goalWindow(spans, zoom);
  const axis = generateBuckets(from, to, zoom, BUCKET_LIMIT, locale);
  const height = Math.max(MIN_HEIGHT, axis.length * PX_PER_BUCKET[zoom]);

  const timeline = createSpanTimeline(parent, {
    from,
    to,
    axis,
    height,
    emptyText: UI_TEXT.goals.empty,
    onAxisClick,
  });

  const lanes = assignLanes(spans);
  const conflicts = goalConflicts(spans);
  timeline.setSpans(
    spans.map((span, index) =>
      toRow(
        span,
        lanes[index] ?? 0,
        eventsByGoal?.get(span.path),
        conflicts.get(span.path),
        locale,
      ),
    ),
  );
}

function toRow(
  span: TimelineSpan,
  lane: number,
  events?: readonly ActivityEvent[],
  conflictWith?: readonly string[],
  locale = "en-US",
): TimelineSpanRow {
  const dates =
    span.kind === "point"
      ? formatBucketLabel(span.start, "month", locale)
      : `${formatBucketLabel(span.start, "month", locale)} - ${formatBucketLabel(span.end, "month", locale)}`;

  const deviation =
    span.status === "achieved" && span.plannedEnd && span.endExplicit
      ? Math.round(
          (span.end.getTime() - span.plannedEnd.getTime()) / 86_400_000,
        )
      : undefined;
  const meta =
    deviation === undefined
      ? dates
      : `${dates} \u00b7 ${deviation > 0 ? "+" : ""}${deviation} days`;

  const tooltip = events && events.length > 0
    ? `${span.title}\n${events.map((event) => event.title).join("\n")}`
    : span.title;

  return {
    id: span.path,
    title: span.title,
    eyebrow:
      span.status === "unknown"
        ? span.rawStatus || UI_TEXT.statusLabels.unknown
        : goalStatusLabel(span.status),
    icon: span.kind === "point" ? "target" : "flag",
    accent: COLOR_VALUES[span.color],
    meta,
    tooltip,
    start: span.start,
    end: span.end,
    kind: span.kind,
    color: COLOR_VALUES[span.color],
    lane,
    plannedEnd: span.plannedEnd,
    plannedLabel: span.plannedEnd
      ? `${UI_TEXT.goals.plannedEnd}: ${formatBucketLabel(
          span.plannedEnd,
          "month",
          locale,
        )}`
      : undefined,
    conflict: Boolean(conflictWith && conflictWith.length > 0),
    conflictWith,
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
