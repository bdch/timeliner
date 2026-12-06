import {
  DEFAULT_DONE_STATUSES,
  DEFAULT_OPEN_STATUSES,
} from "../adapters/activity-watch.ts";
import {
  DEFAULT_GOAL_CONFIG,
  DEFAULT_STATUS_ALIASES,
  canonicalGoalStatus,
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
  taskDoneStatuses: DEFAULT_DONE_STATUSES.join(", "),
  taskOpenStatuses: DEFAULT_OPEN_STATUSES.join(", "),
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
  const aliases: Record<string, GoalStatus> = Object.create(null);

  for (const entry of value.split(/[,\n]+/)) {
    const [alias, target] = entry.split("=").map((part) => part.trim());

    if (!alias || !target) {
      continue;
    }

    const status = canonicalGoalStatus(target);

    if (!status) {
      continue;
    }

    aliases[alias.normalize("NFC").toLowerCase()] = status;
  }

  return { ...aliases };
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

    if (!canonicalGoalStatus(target)) {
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

export function applyLegacyVaultDefaults(
  settings: TimelineSettings,
  stored: Partial<TimelineSettings> | null | undefined,
  findPath: (path: string) => string | undefined,
): TimelineSettings {
  const next = { ...settings };

  if (!stored?.goalFolder) {
    const legacyFolder = findPath("Ziele");

    if (legacyFolder) {
      next.goalFolder = legacyFolder;
    }
  }

  if (!stored?.goalTemplate) {
    const legacyTemplate = findPath("Templates/Ziel Template.md");

    if (legacyTemplate) {
      next.goalTemplate = legacyTemplate;
    }
  }

  return next;
}

export interface ResolvedTimelineSettings {
  readonly settings: TimelineSettings;
  readonly migrated: boolean;
  readonly migratedGoalFolder: boolean;
  readonly migratedGoalTemplate: boolean;
  readonly ambiguousGoalFolder: boolean;
  readonly ambiguousGoalTemplate: boolean;
}

export function resolveTimelineSettings(
  stored: Partial<TimelineSettings> | null | undefined,
  findPath: (path: string) => string | undefined,
): ResolvedTimelineSettings {
  const normalized = normalizeSettings(stored);
  const cachedPaths = new Map<string, string | undefined>();
  const findCachedPath = (path: string): string | undefined => {
    const key = path.normalize("NFC").toLowerCase();

    if (!cachedPaths.has(key)) {
      cachedPaths.set(key, findPath(path));
    }

    return cachedPaths.get(key);
  };
  const settings = applyLegacyVaultDefaults(
    normalized,
    stored,
    findCachedPath,
  );
  const legacyFolder = stored?.goalFolder
    ? undefined
    : findCachedPath("Ziele");
  const goalsFolder = stored?.goalFolder
    ? undefined
    : findCachedPath("Goals");
  const legacyTemplate = stored?.goalTemplate
    ? undefined
    : findCachedPath("Templates/Ziel Template.md");
  const goalTemplate = stored?.goalTemplate
    ? undefined
    : findCachedPath("Templates/Goal Template.md");

  return {
    settings,
    migrated:
      settings.goalFolder !== normalized.goalFolder ||
      settings.goalTemplate !== normalized.goalTemplate,
    migratedGoalFolder: settings.goalFolder !== normalized.goalFolder,
    migratedGoalTemplate:
      settings.goalTemplate !== normalized.goalTemplate,
    ambiguousGoalFolder: Boolean(legacyFolder && goalsFolder),
    ambiguousGoalTemplate: Boolean(legacyTemplate && goalTemplate),
  };
}

export function vaultFindPath(
  files: readonly { readonly path: string }[],
  path: string,
): string | undefined {
  return vaultPathFinder(files)(path);
}

export function vaultPathFinder(
  files: readonly { readonly path: string }[],
): (path: string) => string | undefined {
  const paths = new Map<string, string>();

  for (const file of files) {
    paths.set(file.path.normalize("NFC").toLowerCase(), file.path);
  }

  return (path) => paths.get(path.normalize("NFC").toLowerCase());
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
