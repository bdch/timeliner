import type { App } from "obsidian";

export type GoalStatus =
  | "geplant"
  | "aktiv"
  | "erreicht"
  | "gefährdet"
  | "verworfen";

export type GoalColor = "gray" | "blue" | "green" | "orange";

export interface TimelineSpan {
  readonly path: string;
  readonly title: string;
  readonly start: Date;
  readonly end: Date;
  readonly endExplicit: boolean;
  readonly plannedEnd?: Date;
  readonly status: GoalStatus;
  readonly color: GoalColor;
  readonly kind: "range" | "point";
  readonly tags: readonly string[];
  readonly showOnTimeline: true;
  readonly categories: readonly string[];
  readonly dependsOn: readonly string[];
  readonly precedes: readonly string[];
  readonly follows: readonly string[];
  readonly lane: number;
}

export interface GoalNote {
  readonly path: string;
  readonly basename: string;
  readonly frontmatter: Record<string, unknown>;
}

export const GOAL_STATUSES: readonly GoalStatus[] = [
  "geplant",
  "aktiv",
  "erreicht",
  "gefährdet",
  "verworfen",
];

export const GOAL_COLORS: readonly GoalColor[] = [
  "gray",
  "blue",
  "green",
  "orange",
];

export function colorForStatus(status: GoalStatus): GoalColor {
  if (status === "aktiv") {
    return "blue";
  }

  if (status === "erreicht") {
    return "green";
  }

  if (status === "gefährdet") {
    return "orange";
  }

  return "gray";
}

export function parseGoalDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }

  if (typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dateOnly) {
    const yearText = dateOnly[1];
    const monthText = dateOnly[2];
    const dayText = dateOnly[3];

    if (!yearText || !monthText || !dayText) {
      return null;
    }

    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseGoalNote(note: GoalNote): TimelineSpan | null {
  const frontmatter = note.frontmatter;
  const tags = splitTags(frontmatter.tags);

  if (!tags.includes("goal") || !tags.includes("timeline")) {
    return null;
  }

  if (frontmatter.showOnTimeline !== true && frontmatter.showOnTimeline !== "true") {
    return null;
  }

  const start = parseGoalDate(frontmatter["start-date"]);

  if (!start) {
    return null;
  }

  const kind = frontmatter.type === "point" ? "point" : "range";
  const rawEnd = parseGoalDate(frontmatter["end-date"]);
  const end = kind === "point" ? start : (rawEnd ?? start);

  if (end.getTime() < start.getTime()) {
    return null;
  }

  const status = parseStatus(frontmatter.status);

  return {
    path: note.path,
    title: note.basename,
    start,
    end,
    endExplicit: rawEnd !== null,
    plannedEnd: parseGoalDate(frontmatter["plan-ende"]) ?? undefined,
    status,
    color: colorForStatus(status),
    kind,
    tags,
    showOnTimeline: true,
    categories: splitList(frontmatter.categories),
    dependsOn: splitList(frontmatter.voraussetzungen),
    precedes: splitList(frontmatter.precedes),
    follows: splitList(frontmatter.follows),
    lane: 0,
  };
}

export function isGoalPath(path: string, folder = "Ziele"): boolean {
  const prefix = normalizePath(folder).replace(/^\/+|\/+$/g, "");

  if (!prefix) {
    return true;
  }

  const normalized = normalizePath(path).replace(/^\/+/, "");
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}

export function loadGoalSpans(app: App, folder = "Ziele"): TimelineSpan[] {
  const spans: TimelineSpan[] = [];

  for (const file of app.vault.getMarkdownFiles()) {
    if (!isGoalPath(file.path, folder)) {
      continue;
    }

    const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;

    if (!frontmatter) {
      continue;
    }

    const span = parseGoalNote({
      path: file.path,
      basename: file.basename,
      frontmatter,
    });

    if (span) {
      spans.push(span);
    }
  }

  return spans.sort(
    (left, right) =>
      left.start.getTime() - right.start.getTime() ||
      left.title.localeCompare(right.title),
  );
}

function parseStatus(value: unknown): GoalStatus {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return GOAL_STATUSES.find((status) => status === normalized) ?? "geplant";
}

function splitTags(value: unknown): string[] {
  return toValues(value, /[,\s]+/).map((tag) =>
    tag.replace(/^#/, "").toLowerCase(),
  );
}

function splitList(value: unknown): string[] {
  return toValues(value, /[,\n]+/);
}

function toValues(value: unknown, pattern: RegExp): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(pattern)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  return [];
}

export function goalConflicts(
  spans: readonly TimelineSpan[],
): Map<string, string[]> {
  const conflicts = new Map<string, string[]>();

  for (const dependent of spans) {
    const conflicting: string[] = [];

    for (const link of dependent.dependsOn) {
      const prerequisite = resolveGoalLink(link, spans);

      if (prerequisite && dependent.start.getTime() < prerequisite.end.getTime()) {
        conflicting.push(prerequisite.title);
      }
    }

    if (conflicting.length > 0) {
      conflicts.set(dependent.path, conflicting);
    }
  }

  return conflicts;
}

function resolveGoalLink(
  link: string,
  spans: readonly TimelineSpan[],
): TimelineSpan | undefined {
  const title = (link
    .replace(/^\[\[/, "")
    .replace(/\]\]$/, "")
    .split("|")[0] ?? "")
    .trim()
    .toLowerCase();

  return spans.find(
    (span) =>
      span.title.toLowerCase() === title ||
      span.path.toLowerCase().endsWith(`${title}.md`),
  );
}

function normalizePath(path: string): string {
  return path.trim().replace(/\\/g, "/").toLowerCase();
}

