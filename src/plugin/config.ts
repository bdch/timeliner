import {
  DEFAULT_GOAL_CONFIG,
  DEFAULT_STATUS_ALIASES,
  GOAL_STATUSES,
  type GoalConfig,
  type GoalStatus,
} from "../adapters/goals.ts";
import { normalizeVaultPath } from "../adapters/paths.ts";
import { ZOOM_LEVELS, type Zoom } from "../engine/time-axis.ts";

export interface TimelineSettings {
  showEvents: boolean;
  goalFolder: string;
  goalTemplate: string;
  taskFolder: string;
  noteFolder: string;
  defaultZoom: Zoom;
  locale: string;
  statusAliases: string;
  taskDoneStatuses: string;
  taskOpenStatuses: string;
}

export const DEFAULT_SETTINGS: TimelineSettings = {
  showEvents: false,
  goalFolder: DEFAULT_GOAL_CONFIG.folder,
  goalTemplate: DEFAULT_GOAL_CONFIG.template,
  taskFolder: "TaskNotes/Tasks",
  noteFolder: "Notes",
  defaultZoom: "year",
  locale: "en-US",
  statusAliases: "",
  taskDoneStatuses: "done, completed, complete, erledigt",
  taskOpenStatuses: "open, todo, in-progress, doing, offen",
};

export function goalConfigFromSettings(settings: TimelineSettings): GoalConfig {
  return {
    folder: normalizeVaultPath(settings.goalFolder) || DEFAULT_SETTINGS.goalFolder,
    template:
      normalizeVaultPath(settings.goalTemplate) ||
      DEFAULT_SETTINGS.goalTemplate,
    schema: {
      ...DEFAULT_GOAL_CONFIG.schema,
      statusAliases: {
        ...DEFAULT_STATUS_ALIASES,
        ...parseStatusAliases(settings.statusAliases),
      },
    },
  };
}

export function localeFromSettings(settings: TimelineSettings): string {
  return normalizeLocale(settings.locale);
}

export function parseStatusAliases(
  value: string,
): Record<string, GoalStatus> {
  const aliases: Record<string, GoalStatus> = {};

  for (const entry of value.split(/[,\n]+/)) {
    const [alias, target] = entry.split("=").map((part) => part.trim());

    if (!alias || !target) {
      continue;
    }

    const status = target.toLowerCase() as GoalStatus;

    if (!GOAL_STATUSES.includes(status)) {
      continue;
    }

    aliases[alias.toLowerCase()] = status;
  }

  return aliases;
}

export function invalidStatusAliases(value: string): string[] {
  const invalid: string[] = [];

  for (const entry of value.split(/[,\n]+/)) {
    const trimmed = entry.trim();

    if (!trimmed) {
      continue;
    }

    const [alias, target] = trimmed.split("=").map((part) => part.trim());

    if (!alias || !target) {
      invalid.push(trimmed);
      continue;
    }

    if (!GOAL_STATUSES.includes(target.toLowerCase() as GoalStatus)) {
      invalid.push(trimmed);
    }
  }

  return invalid;
}

export function normalizeSettings(
  data: Partial<TimelineSettings> | null | undefined,
): TimelineSettings {
  const stored = data ?? {};
  const zoom =
    typeof stored.defaultZoom === "string" &&
    ZOOM_LEVELS.includes(stored.defaultZoom as Zoom)
      ? (stored.defaultZoom as Zoom)
      : DEFAULT_SETTINGS.defaultZoom;

  return {
    showEvents: stored.showEvents === true,
    goalFolder:
      normalizeVaultPath(String(stored.goalFolder ?? "")) ||
      DEFAULT_SETTINGS.goalFolder,
    goalTemplate:
      normalizeVaultPath(String(stored.goalTemplate ?? "")) ||
      DEFAULT_SETTINGS.goalTemplate,
    taskFolder:
      normalizeVaultPath(String(stored.taskFolder ?? "")) ||
      DEFAULT_SETTINGS.taskFolder,
    noteFolder:
      normalizeVaultPath(String(stored.noteFolder ?? "")) ||
      DEFAULT_SETTINGS.noteFolder,
    defaultZoom: zoom,
    locale: normalizeLocale(String(stored.locale ?? "")),
    statusAliases:
      typeof stored.statusAliases === "string" ? stored.statusAliases : "",
    taskDoneStatuses:
      typeof stored.taskDoneStatuses === "string"
        ? stored.taskDoneStatuses
        : DEFAULT_SETTINGS.taskDoneStatuses,
    taskOpenStatuses:
      typeof stored.taskOpenStatuses === "string"
        ? stored.taskOpenStatuses
        : DEFAULT_SETTINGS.taskOpenStatuses,
  };
}

export function normalizeLocale(value: string): string {
  const candidate = value.trim();

  if (!candidate) {
    return DEFAULT_SETTINGS.locale;
  }

  try {
    return Intl.DateTimeFormat.supportedLocalesOf([candidate]).length > 0
      ? candidate
      : DEFAULT_SETTINGS.locale;
  } catch {
    return DEFAULT_SETTINGS.locale;
  }
}
