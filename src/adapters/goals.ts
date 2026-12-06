import type { App } from "obsidian";

export type GoalStatus =
  | "planned"
  | "active"
  | "achieved"
  | "at-risk"
  | "abandoned"
  | "unknown";

export type GoalColor = "gray" | "blue" | "green" | "orange" | "red";

export interface GoalSchema {
  readonly tags: readonly string[];
  readonly typeField: string;
  readonly statusField: string;
  readonly colorField: string;
  readonly startField: string;
  readonly endField: string;
  readonly plannedEndField: string;
  readonly showOnTimelineField: string;
  readonly prerequisitesField: string;
  readonly categoriesField: string;
  readonly statusAliases: Readonly<Record<string, GoalStatus>>;
  readonly defaultStatusValue: string;
  readonly defaultColor: GoalColor;
}

export interface GoalConfig {
  readonly folder: string;
  readonly template: string;
  readonly schema: GoalSchema;
}

export interface GoalIssue {
  readonly path: string;
  readonly field: string;
  readonly reason: string;
}

export interface TimelineSpan {
  readonly path: string;
  readonly title: string;
  readonly start: Date;
  readonly end: Date;
  readonly endExplicit: boolean;
  readonly plannedEnd?: Date;
  readonly status: GoalStatus;
  readonly rawStatus: string;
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
  "planned",
  "active",
  "achieved",
  "at-risk",
  "abandoned",
];

export const GOAL_COLORS: readonly GoalColor[] = [
  "gray",
  "blue",
  "green",
  "orange",
  "red",
];

export const DEFAULT_STATUS_ALIASES: Readonly<Record<string, GoalStatus>> = {
  planned: "planned",
  geplant: "planned",
  active: "active",
  aktiv: "active",
  achieved: "achieved",
  erreicht: "achieved",
  "at-risk": "at-risk",
  atrisk: "at-risk",
  "gefährdet": "at-risk",
  abandoned: "abandoned",
  verworfen: "abandoned",
};

export function canonicalGoalStatus(value: string): GoalStatus | undefined {
  const normalized = value.normalize("NFC").trim().toLowerCase();

  return Object.hasOwn(DEFAULT_STATUS_ALIASES, normalized)
    ? DEFAULT_STATUS_ALIASES[normalized]
    : undefined;
}

export const DEFAULT_GOAL_SCHEMA: GoalSchema = {
  tags: ["goal", "timeline"],
  typeField: "type",
  statusField: "status",
  colorField: "color",
  startField: "start-date",
  endField: "end-date",
  plannedEndField: "plan-ende",
  showOnTimelineField: "showOnTimeline",
  prerequisitesField: "voraussetzungen",
  categoriesField: "categories",
  statusAliases: DEFAULT_STATUS_ALIASES,
  defaultStatusValue: "planned",
  defaultColor: "gray",
};

export const DEFAULT_GOAL_CONFIG: GoalConfig = {
  folder: "Goals",
  template: "Templates/Goal Template.md",
  schema: DEFAULT_GOAL_SCHEMA,
};

export function normalizeStatus(
  value: unknown,
  aliases: Readonly<Record<string, GoalStatus>> = DEFAULT_STATUS_ALIASES,
): GoalStatus {
  const normalized =
    typeof value === "string"
      ? value.normalize("NFC").trim().toLowerCase()
      : "";
  return Object.hasOwn(aliases, normalized)
    ? (aliases[normalized] ?? "unknown")
    : "unknown";
}

export function colorForStatus(status: GoalStatus): GoalColor {
  if (status === "unknown") {
    return "red";
  }

  if (status === "active") {
    return "blue";
  }

  if (status === "achieved") {
    return "green";
  }

  if (status === "at-risk") {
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

export function parseGoalNote(
  note: GoalNote,
  schema: GoalSchema = DEFAULT_GOAL_SCHEMA,
): TimelineSpan | null {
  const frontmatter = note.frontmatter;
  const tags = splitTags(frontmatter.tags);

  if (!schema.tags.every((tag) => tags.includes(tag))) {
    return null;
  }

  const show = frontmatter[schema.showOnTimelineField];

  if (show !== true && show !== "true") {
    return null;
  }

  const start = parseGoalDate(frontmatter[schema.startField]);

  if (!start) {
    return null;
  }

  const kind =
    frontmatter[schema.typeField] === "point" ? "point" : "range";
  const rawEnd = parseGoalDate(frontmatter[schema.endField]);
  const end = kind === "point" ? start : (rawEnd ?? start);

  if (end.getTime() < start.getTime()) {
    return null;
  }

  const rawStatus =
    typeof frontmatter[schema.statusField] === "string"
      ? String(frontmatter[schema.statusField])
      : "";
  const status = normalizeStatus(rawStatus, schema.statusAliases);

  return {
    path: note.path,
    title: note.basename,
    start,
    end,
    endExplicit: rawEnd !== null,
    plannedEnd: parseGoalDate(frontmatter[schema.plannedEndField]) ?? undefined,
    status,
    rawStatus,
    color: colorForStatus(status),
    kind,
    tags,
    showOnTimeline: true,
    categories: splitList(frontmatter[schema.categoriesField]),
    dependsOn: splitList(frontmatter[schema.prerequisitesField]),
    precedes: splitList(frontmatter.precedes),
    follows: splitList(frontmatter.follows),
    lane: 0,
  };
}

export function isGoalPath(
  path: string,
  folder = DEFAULT_GOAL_CONFIG.folder,
): boolean {
  const prefix = normalizePath(folder).replace(/^\/+|\/+$/g, "");

  if (!prefix) {
    return true;
  }

  const normalized = normalizePath(path).replace(/^\/+/, "");
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}

export function loadGoalSpans(
  app: App,
  config: GoalConfig = DEFAULT_GOAL_CONFIG,
  onIssue?: (issue: GoalIssue) => void,
): TimelineSpan[] {
  const spans: TimelineSpan[] = [];

  for (const file of app.vault.getMarkdownFiles()) {
    if (!isGoalPath(file.path, config.folder)) {
      continue;
    }

    const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;

    if (!frontmatter) {
      continue;
    }

    const tags = splitTags(frontmatter.tags);
    const show = frontmatter[config.schema.showOnTimelineField];
    const isCandidate =
      config.schema.tags.every((tag) => tags.includes(tag)) &&
      (show === true || show === "true");

    if (!isCandidate) {
      continue;
    }

    if (!parseGoalDate(frontmatter[config.schema.startField])) {
      onIssue?.({
        path: file.path,
        field: config.schema.startField,
        reason: "missing or invalid start date",
      });
      continue;
    }

    const span = parseGoalNote(
      {
        path: file.path,
        basename: file.basename,
        frontmatter,
      },
      config.schema,
    );

    if (!span) {
      onIssue?.({
        path: file.path,
        field: "frontmatter",
        reason: "invalid goal",
      });
      continue;
    }

    spans.push(span);
  }

  return spans.sort(
    (left, right) =>
      left.start.getTime() - right.start.getTime() ||
      left.title.localeCompare(right.title),
  );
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

