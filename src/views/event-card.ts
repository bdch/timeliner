import type {
  ActivityAction,
  ActivityEvent,
  ActivityType,
} from "../adapters/activity";
import { activityEventPath } from "../adapters/activity.ts";
import type { CardContent, TimelineRow } from "../engine/render.ts";
import { goalStatusLabel } from "../engine/strings.ts";

export interface ActivityTypeMeta {
  readonly plural: string;
  readonly eyebrow: string;
  readonly icon: string;
  readonly color: string;
}

export const ACTIVITY_TYPE_META: Record<ActivityType, ActivityTypeMeta> = {
  note: {
    plural: "Notes",
    eyebrow: "Note",
    icon: "file-text",
    color: "var(--color-blue)",
  },
  task: {
    plural: "Tasks",
    eyebrow: "Task",
    icon: "check-square",
    color: "var(--color-green)",
  },
  capture: {
    plural: "Captures",
    eyebrow: "Captured",
    icon: "bookmark",
    color: "var(--color-orange)",
  },
  canvas: {
    plural: "Canvas",
    eyebrow: "Canvas",
    icon: "layout-dashboard",
    color: "var(--color-purple)",
  },
  snippet: {
    plural: "Snippets",
    eyebrow: "Snippet",
    icon: "scissors",
    color: "var(--color-pink)",
  },
};

export function activityCardContent(event: ActivityEvent): CardContent {
  return {
    title: event.title,
    eyebrow: eyebrowFor(event),
    icon: iconFor(event),
    accent: ACTIVITY_TYPE_META[event.type].color,
    meta: metaFor(event),
    excerpt: excerptFor(event),
  };
}

export function activityRow(
  event: ActivityEvent,
  timeLabel: string,
): TimelineRow {
  const card = activityCardContent(event);

  return {
    ...card,
    id: event.id,
    timeLabel,
    kind: "dot",
    color: card.accent,
    lane: 0,
  };
}

const ORIGIN_LABELS: Record<string, string> = {
  core: "Core",
  tasks: "Tasks",
  clippings: "Clippings",
  "goal-watch": "Goal watch",
  manual: "Manual",
};

function actionLabel(action: ActivityAction): string {
  return action === "status-changed" ? "status changed" : action;
}

function eyebrowFor(event: ActivityEvent): string {
  if (event.type === "capture") {
    const origin = ORIGIN_LABELS[event.origin] ?? event.origin;
    return `${ACTIVITY_TYPE_META.capture.eyebrow} \u00b7 ${origin}`;
  }

  const noun = event.goalPath
    ? "Goal"
    : ACTIVITY_TYPE_META[event.type].eyebrow;
  const label = event.action ? actionLabel(event.action) : undefined;

  return label ? `${noun} ${label}` : noun;
}

function iconFor(event: ActivityEvent): string {
  switch (event.action) {
    case "created":
      if (event.goalPath) {
        return "flag";
      }
      return event.type === "task" ? "list-plus" : "file-plus";
    case "edited":
      return "pencil";
    case "completed":
      return "check";
    case "killed":
      return "x";
    case "reached":
      return "target";
    case "status-changed":
    case "replanned":
    case "reopened":
      return "refresh-cw";
    case "captured":
      return "bookmark";
    default:
      return ACTIVITY_TYPE_META[event.type].icon;
  }
}

function metaFor(event: ActivityEvent): string | undefined {
  const parts: string[] = [];
  const path = activityEventPath(event);

  if (path) {
    parts.push(path);
  }

  const transition = transitionFor(event);

  if (transition) {
    parts.push(transition);
  }

  if (typeof event.changes === "number" && event.changes > 0) {
    parts.push(`${event.changes} change${event.changes === 1 ? "" : "s"}`);
  }

  if (parts.length === 0) {
    parts.push(ORIGIN_LABELS[event.origin] ?? event.origin);
  }

  return parts.length > 0 ? parts.join(" \u00b7 ") : undefined;
}

const TRANSITION_PAIRS: readonly (readonly [string, string])[] = [
  ["status_before", "status_after"],
  ["path_before", "path_after"],
  ["plan_ende_before", "plan_ende_after"],
  ["start_date_before", "start_date_after"],
  ["end_date_before", "end_date_after"],
];

function transitionFor(event: ActivityEvent): string | undefined {
  const meta = event.meta;

  if (!meta) {
    return undefined;
  }

  for (const [beforeKey, afterKey] of TRANSITION_PAIRS) {
    const before = meta[beforeKey];
    const after = meta[afterKey];

    if (
      typeof before === "string" &&
      typeof after === "string" &&
      before.trim() !== "" &&
      after.trim() !== "" &&
      before !== after
    ) {
      if (beforeKey === "status_before") {
        return `${goalStatusLabel(before)} \u2192 ${goalStatusLabel(after)}`;
      }

      return `${before} \u2192 ${after}`;
    }
  }

  return undefined;
}

function excerptFor(event: ActivityEvent): string | undefined {
  return event.excerpt ?? event.reason;
}
