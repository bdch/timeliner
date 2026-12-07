"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/adapters/activity.ts
function isActivityAction(value) {
  return typeof value === "string" && ACTIVITY_ACTIONS.includes(value);
}
function resolveActivityAction(action, reason) {
  if (action) {
    const legacyReason = reason && LEGACY_REASON_ACTIONS[reason] ? void 0 : reason;
    return { action, reason: legacyReason };
  }
  const legacy = reason ? LEGACY_REASON_ACTIONS[reason] : void 0;
  if (legacy) {
    return { action: legacy, reason: void 0 };
  }
  return { action: void 0, reason };
}
function activityLogPath(app, pluginFolder = "timeliner") {
  return `${app.vault.configDir}/plugins/${pluginFolder}/activity-log.jsonl`;
}
function createActivityEvent(input) {
  const timestamp = input.timestamp ?? Date.now();
  const resolved = resolveActivityAction(input.action, input.reason);
  return {
    id: input.id ?? newId(timestamp),
    timestamp,
    type: input.type,
    origin: input.origin,
    title: input.title,
    path: input.path,
    goalPath: input.goalPath,
    excerpt: input.excerpt,
    changes: input.changes,
    action: resolved.action,
    reason: resolved.reason,
    meta: input.meta
  };
}
function parseActivityEvent(value) {
  if (!value || typeof value !== "object") {
    return null;
  }
  const record = value;
  if (typeof record.id !== "string" || !record.id) {
    return null;
  }
  if (typeof record.timestamp !== "number" || !Number.isFinite(record.timestamp)) {
    return null;
  }
  if (typeof record.type !== "string" || !ACTIVITY_TYPES.includes(record.type)) {
    return null;
  }
  if (typeof record.origin !== "string" || typeof record.title !== "string") {
    return null;
  }
  const resolved = resolveActivityAction(
    isActivityAction(record.action) ? record.action : void 0,
    typeof record.reason === "string" ? record.reason : void 0
  );
  return {
    id: record.id,
    timestamp: record.timestamp,
    type: record.type,
    origin: record.origin,
    title: record.title,
    path: typeof record.path === "string" ? record.path : void 0,
    goalPath: typeof record.goalPath === "string" ? record.goalPath : void 0,
    excerpt: typeof record.excerpt === "string" ? record.excerpt : void 0,
    changes: typeof record.changes === "number" ? record.changes : void 0,
    action: resolved.action,
    reason: resolved.reason,
    meta: record.meta && typeof record.meta === "object" ? record.meta : void 0
  };
}
function knownNewlines(app) {
  let paths = newlinePaths.get(app);
  if (!paths) {
    paths = /* @__PURE__ */ new Set();
    newlinePaths.set(app, paths);
  }
  return paths;
}
async function rotateActivityLog(app, path, maxBytes = MAX_LOG_BYTES) {
  const prefix = logArchivePrefix(path);
  let archive;
  const rotate = async () => {
    const adapter = app.vault.adapter;
    let stat;
    try {
      stat = await adapter.stat(path);
    } catch (error) {
      if (isMissingFile(error)) {
        return;
      }
      throw error;
    }
    if (!stat || stat.size <= maxBytes) {
      return;
    }
    const stamp = Date.now();
    let candidate = `${prefix}.${stamp}${LOG_SUFFIX}`;
    let index = 1;
    while (await adapter.exists(candidate)) {
      candidate = `${prefix}.${stamp}-${index}${LOG_SUFFIX}`;
      index += 1;
    }
    await adapter.rename(path, candidate);
    knownNewlines(app).delete(path);
    await pruneArchives(app, path, adapter);
    archive = candidate;
  };
  const run = rotationQueue.then(rotate, rotate);
  rotationQueue = run.then(
    () => void 0,
    () => void 0
  );
  await run;
  return archive;
}
async function pruneArchives(app, path, adapter) {
  const directory = path.slice(0, path.lastIndexOf("/"));
  const listing = await adapter.list(directory);
  const archives = archiveFiles(listing.files, path);
  while (archives.length > MAX_LOG_ARCHIVES) {
    const oldest = archives.shift();
    if (oldest) {
      await adapter.remove(oldest);
    }
  }
}
async function loadActivityEvents(app, pathOverride) {
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const paths = await activityLogFiles(app, path);
  const events = [];
  const seen = /* @__PURE__ */ new Set();
  for (const logPath of paths) {
    let raw = "";
    try {
      raw = await adapter.read(logPath);
    } catch {
      continue;
    }
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }
      try {
        const parsed = parseActivityEvent(JSON.parse(trimmed));
        if (parsed && !seen.has(parsed.id)) {
          seen.add(parsed.id);
          events.push(parsed);
        }
      } catch {
      }
    }
  }
  return events.sort(compareActivityEvents);
}
async function activityLogFiles(app, path) {
  const directory = path.slice(0, path.lastIndexOf("/"));
  try {
    const listing = await app.vault.adapter.list(directory);
    const archives = archiveFiles(listing.files, path);
    return [...archives.slice(-MAX_LOG_ARCHIVES), path];
  } catch {
    return [path];
  }
}
function logArchivePrefix(path) {
  if (!path.endsWith(LOG_SUFFIX)) {
    throw new Error("Activity log path must end with .jsonl");
  }
  return path.slice(0, -LOG_SUFFIX.length);
}
function archiveFiles(files, path) {
  const prefix = logArchivePrefix(path);
  return files.filter((file) => isArchiveName(file, prefix)).sort((left, right) => {
    const [leftStamp, leftIndex] = archiveOrder(left, prefix);
    const [rightStamp, rightIndex] = archiveOrder(right, prefix);
    return leftStamp - rightStamp || leftIndex - rightIndex;
  });
}
function isArchiveName(path, prefix) {
  if (!path.startsWith(`${prefix}.`) || !path.endsWith(LOG_SUFFIX)) {
    return false;
  }
  const tail = path.slice(prefix.length + 1, -LOG_SUFFIX.length);
  return /^\d+(-[0-9]+)?$/.test(tail);
}
function archiveOrder(path, prefix) {
  const tail = path.startsWith(`${prefix}.`) ? path.slice(prefix.length + 1, -LOG_SUFFIX.length) : "";
  const [stamp, index] = tail.split("-");
  return [Number(stamp) || 0, Number(index) || 0];
}
function isMissingFile(error) {
  if (typeof error === "object" && error !== null) {
    if (error.code === "ENOENT") {
      return true;
    }
  }
  return String(error).includes("ENOENT");
}
async function appendActivityEvent(app, input, pathOverride, onRotationError) {
  const event = createActivityEvent(input);
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const directory = path.slice(0, path.lastIndexOf("/"));
  if (directory && !await safeExists(adapter, directory)) {
    await adapter.mkdir(directory);
  }
  try {
    await rotateActivityLog(app, path);
  } catch (error) {
    onRotationError?.(error);
  }
  const exists = await safeExists(adapter, path);
  const knownNewline = knownNewlines(app);
  let prefix = "";
  if (exists && !knownNewline.has(path)) {
    try {
      const raw = await adapter.read(path);
      if (raw && !raw.endsWith("\n")) {
        prefix = "\n";
      }
    } catch {
    }
  }
  await adapter.append(path, `${prefix}${JSON.stringify(event)}
`);
  knownNewline.add(path);
  return event;
}
function activityEventPath(event) {
  return event.path ?? event.goalPath ?? "";
}
function eventFolder(event) {
  const path = activityEventPath(event);
  const slash = path.indexOf("/");
  return slash > 0 ? path.slice(0, slash) : "";
}
function eventMatchesFolder(event, folder) {
  return !folder || eventFolder(event) === folder;
}
function compareActivityEvents(left, right) {
  return left.timestamp - right.timestamp || left.id.localeCompare(right.id);
}
function filterActivityEvents(events, types, folder) {
  return events.filter((event) => {
    if (types !== "all" && !types.includes(event.type)) {
      return false;
    }
    if (!eventMatchesFolder(event, folder)) {
      return false;
    }
    return true;
  });
}
function newId(timestamp) {
  const suffix = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${timestamp}-${suffix}`;
}
async function safeExists(adapter, path) {
  try {
    return await adapter.exists(path);
  } catch {
    return false;
  }
}
var ACTIVITY_ACTIONS, ACTIVITY_TYPES, LEGACY_REASON_ACTIONS, MAX_LOG_BYTES, MAX_LOG_ARCHIVES, rotationQueue, newlinePaths, LOG_SUFFIX;
var init_activity = __esm({
  "src/adapters/activity.ts"() {
    "use strict";
    ACTIVITY_ACTIONS = [
      "created",
      "edited",
      "completed",
      "killed",
      "reopened",
      "reached",
      "replanned",
      "status-changed",
      "captured"
    ];
    ACTIVITY_TYPES = [
      "note",
      "task",
      "capture",
      "canvas",
      "snippet"
    ];
    LEGACY_REASON_ACTIONS = {
      "note-created": "created",
      "note-edited": "edited",
      "task-created": "created",
      "task-completed": "completed",
      "task-killed": "killed",
      "task-reopened": "reopened",
      "goal-created": "created",
      "goal-reached": "reached",
      "goal-status-changed": "status-changed",
      "goal-replanned": "replanned",
      capture: "captured"
    };
    MAX_LOG_BYTES = 1e6;
    MAX_LOG_ARCHIVES = 3;
    rotationQueue = Promise.resolve();
    newlinePaths = /* @__PURE__ */ new WeakMap();
    LOG_SUFFIX = ".jsonl";
  }
});

// src/adapters/paths.ts
function normalizeVaultPath(value) {
  return value.replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/^\/+|\/+$/g, "");
}
var init_paths = __esm({
  "src/adapters/paths.ts"() {
    "use strict";
  }
});

// src/adapters/compose.ts
function wasRecentlyComposed(path) {
  return RECENTLY_COMPOSED.has(path);
}
function markComposed(path) {
  RECENTLY_COMPOSED.add(path);
  setTimeout(() => RECENTLY_COMPOSED.delete(path), 2e3);
}
async function composeGoal(app, date, config, emit) {
  const schema = config.schema;
  const folder = normalizeVaultPath(config.folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);
  const dateText = formatDate(date);
  const title = `New goal ${dateText}`;
  const path = `${folder}/${title}.md`;
  let body = "";
  try {
    const template = config.template ? normalizeVaultPath(config.template) : "";
    if (template && await adapter.exists(template)) {
      const raw = await adapter.read(template);
      body = stripFrontmatter(raw);
    }
  } catch {
    body = "";
  }
  const frontmatter = [
    "---",
    "tags:",
    ...schema.tags.map((tag) => `  - ${tag}`),
    `${schema.startField}: ${dateText}`,
    `${schema.endField}: ${dateText}`,
    `color: ${schema.defaultColor}`,
    `${schema.statusField}: ${schema.defaultStatusValue}`,
    `${schema.typeField}: range`,
    `${schema.showOnTimelineField}: true`,
    `${schema.prerequisitesField}: []`,
    `${schema.plannedEndField}:`,
    "progress:",
    `${schema.categoriesField}: []`,
    "---",
    "",
    body.trim(),
    ""
  ].join("\n");
  markComposed(path);
  await adapter.write(path, frontmatter);
  await emit(
    createActivityEvent({
      type: "note",
      origin: "manual",
      title: `Goal created: ${title}`,
      path,
      goalPath: path,
      action: "created",
      meta: {
        [schema.startField]: dateText,
        [schema.endField]: dateText,
        [schema.statusField]: schema.defaultStatusValue
      }
    })
  );
  return path;
}
async function composeTask(app, date, folder, emit) {
  const target = normalizeVaultPath(folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, target);
  const dateText = formatDate(date);
  const title = `Task ${dateText}`;
  const path = `${target}/${title}.md`;
  const content = [
    "---",
    "tags:",
    "  - task",
    `scheduled: ${dateText}`,
    "status: open",
    "---",
    "",
    ""
  ].join("\n");
  markComposed(path);
  await adapter.write(path, content);
  await emit(
    createActivityEvent({
      type: "task",
      origin: "manual",
      title: `Task created: ${title}`,
      path,
      action: "created",
      meta: { scheduled: dateText }
    })
  );
  return path;
}
async function composeNote(app, date, folder, emit) {
  const target = normalizeVaultPath(folder);
  const adapter = app.vault.adapter;
  await ensureFolder(app, target);
  const dateText = formatDate(date);
  const title = `Note ${dateText}`;
  const path = `${target}/${title}.md`;
  const content = [
    "---",
    "tags:",
    "  - note",
    `created: ${dateText}`,
    "---",
    "",
    ""
  ].join("\n");
  markComposed(path);
  await adapter.write(path, content);
  await emit(
    createActivityEvent({
      type: "note",
      origin: "manual",
      title: `Note created: ${title}`,
      path,
      action: "created",
      meta: { created: dateText }
    })
  );
  return path;
}
async function ensureFolder(app, folder) {
  const adapter = app.vault.adapter;
  const parts = folder.split("/");
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!await adapter.exists(current)) {
      await adapter.mkdir(current);
    }
  }
}
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function stripFrontmatter(raw) {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
}
var RECENTLY_COMPOSED;
var init_compose = __esm({
  "src/adapters/compose.ts"() {
    "use strict";
    init_activity();
    init_paths();
    RECENTLY_COMPOSED = /* @__PURE__ */ new Set();
  }
});

// src/adapters/goals.ts
function canonicalGoalStatus(value) {
  const normalized = value.normalize("NFC").trim().toLowerCase();
  return Object.hasOwn(DEFAULT_STATUS_ALIASES, normalized) ? DEFAULT_STATUS_ALIASES[normalized] : void 0;
}
function normalizeStatus(value, aliases = DEFAULT_STATUS_ALIASES) {
  const normalized = typeof value === "string" ? value.normalize("NFC").trim().toLowerCase() : "";
  return Object.hasOwn(aliases, normalized) ? aliases[normalized] ?? "unknown" : "unknown";
}
function colorForStatus(status) {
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
function parseGoalDate(value) {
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
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function parseGoalNote(note, schema = DEFAULT_GOAL_SCHEMA) {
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
  const kind = frontmatter[schema.typeField] === "point" ? "point" : "range";
  const rawEnd = parseGoalDate(frontmatter[schema.endField]);
  const end = kind === "point" ? start : rawEnd ?? start;
  if (end.getTime() < start.getTime()) {
    return null;
  }
  const rawStatus = typeof frontmatter[schema.statusField] === "string" ? String(frontmatter[schema.statusField]) : "";
  const status = normalizeStatus(rawStatus, schema.statusAliases);
  return {
    path: note.path,
    title: note.basename,
    start,
    end,
    endExplicit: rawEnd !== null,
    plannedEnd: parseGoalDate(frontmatter[schema.plannedEndField]) ?? void 0,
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
    lane: 0
  };
}
function isGoalPath(path, folder = DEFAULT_GOAL_CONFIG.folder) {
  const prefix = normalizePath(folder).replace(/^\/+|\/+$/g, "");
  if (!prefix) {
    return true;
  }
  const normalized = normalizePath(path).replace(/^\/+/, "");
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}
function loadGoalSpans(app, config = DEFAULT_GOAL_CONFIG, onIssue) {
  const spans = [];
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
    const isCandidate = config.schema.tags.every((tag) => tags.includes(tag)) && (show === true || show === "true");
    if (!isCandidate) {
      continue;
    }
    if (!parseGoalDate(frontmatter[config.schema.startField])) {
      onIssue?.({
        path: file.path,
        field: config.schema.startField,
        reason: "missing or invalid start date"
      });
      continue;
    }
    const span = parseGoalNote(
      {
        path: file.path,
        basename: file.basename,
        frontmatter
      },
      config.schema
    );
    if (!span) {
      onIssue?.({
        path: file.path,
        field: "frontmatter",
        reason: "invalid goal"
      });
      continue;
    }
    spans.push(span);
  }
  return spans.sort(
    (left, right) => left.start.getTime() - right.start.getTime() || left.title.localeCompare(right.title)
  );
}
function splitTags(value) {
  return toValues(value, /[,\s]+/).map(
    (tag) => tag.replace(/^#/, "").toLowerCase()
  );
}
function splitList(value) {
  return toValues(value, /[,\n]+/);
}
function toValues(value, pattern) {
  if (Array.isArray(value)) {
    return value.filter((entry) => typeof entry === "string").map((entry) => entry.trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(pattern).map((entry) => entry.trim()).filter(Boolean);
  }
  return [];
}
function goalConflicts(spans) {
  const conflicts = /* @__PURE__ */ new Map();
  for (const dependent of spans) {
    const conflicting = [];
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
function resolveGoalLink(link, spans) {
  const title = (link.replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0] ?? "").trim().toLowerCase();
  return spans.find(
    (span) => span.title.toLowerCase() === title || span.path.toLowerCase().endsWith(`${title}.md`)
  );
}
function normalizePath(path) {
  return path.trim().replace(/\\/g, "/").toLowerCase();
}
var GOAL_STATUSES, GOAL_COLORS, DEFAULT_STATUS_ALIASES, DEFAULT_GOAL_SCHEMA, DEFAULT_GOAL_CONFIG;
var init_goals = __esm({
  "src/adapters/goals.ts"() {
    "use strict";
    GOAL_STATUSES = [
      "planned",
      "active",
      "achieved",
      "at-risk",
      "abandoned"
    ];
    GOAL_COLORS = [
      "gray",
      "blue",
      "green",
      "orange",
      "red"
    ];
    DEFAULT_STATUS_ALIASES = {
      planned: "planned",
      geplant: "planned",
      active: "active",
      aktiv: "active",
      achieved: "achieved",
      erreicht: "achieved",
      "at-risk": "at-risk",
      atrisk: "at-risk",
      "gef\xE4hrdet": "at-risk",
      abandoned: "abandoned",
      verworfen: "abandoned"
    };
    DEFAULT_GOAL_SCHEMA = {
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
      defaultColor: "gray"
    };
    DEFAULT_GOAL_CONFIG = {
      folder: "Goals",
      template: "Templates/Goal Template.md",
      schema: DEFAULT_GOAL_SCHEMA
    };
  }
});

// src/engine/strings.ts
function goalStatusLabel(status) {
  const normalized = status.normalize("NFC").trim().toLowerCase();
  return Object.hasOwn(UI_TEXT.statusLabels, normalized) ? UI_TEXT.statusLabels[normalized] ?? status : status;
}
var UI_TEXT;
var init_strings = __esm({
  "src/engine/strings.ts"() {
    "use strict";
    UI_TEXT = {
      goalsView: "Goals",
      activityView: "Activity",
      commands: {
        openGoals: "Open Goals timeline",
        openActivity: "Open Activity timeline",
        refreshActivity: "Refresh Activity timeline",
        createGoal: "Create goal at today",
        createTask: "Create task at today",
        createNote: "Create note at today"
      },
      settings: {
        eventLane: "Show event lane in Goals",
        eventLaneDesc: "Render goal-related events as points below the spans."
      },
      goals: {
        eventsOn: "Events: on",
        eventsOff: "Events: off",
        empty: "No goals on the timeline yet.",
        emptyEvents: "No goal events yet.",
        plannedEnd: "Planned end"
      },
      statusLabels: {
        planned: "Planned",
        geplant: "Planned",
        active: "Active",
        aktiv: "Active",
        achieved: "Achieved",
        erreicht: "Achieved",
        "at-risk": "At risk",
        atrisk: "At risk",
        "gef\xE4hrdet": "At risk",
        abandoned: "Abandoned",
        verworfen: "Abandoned",
        unknown: "Unknown"
      },
      colors: {
        gray: "Gray",
        blue: "Blue",
        green: "Green",
        orange: "Orange",
        red: "Red"
      },
      filters: {
        status: "Status",
        color: "Color",
        category: "Category",
        allStatuses: "All statuses",
        allColors: "All colors",
        allCategories: "All categories"
      },
      zoom: "Zoom",
      activity: {
        newNote: "New note",
        newTask: "New task",
        folder: "Folder",
        allFolders: "All folders",
        empty: "No activity recorded yet.",
        today: "Today",
        byType: "By type",
        heatmapTitle: (weeks) => `Activity \xB7 last ${weeks} weeks`
      },
      conflicts: {
        marker: (names) => `Conflict: ${names}`,
        startsBefore: (names) => `Conflict: starts before ${names}`
      }
    };
  }
});

// src/engine/time-axis.ts
function startOf(date, zoom) {
  const result = new Date(date.getTime());
  result.setHours(0, 0, 0, 0);
  if (zoom === "week") {
    const mondayOffset = (result.getDay() + 6) % 7;
    result.setDate(result.getDate() - mondayOffset);
  } else if (zoom === "month") {
    result.setDate(1);
  } else if (zoom === "year") {
    result.setMonth(0, 1);
  }
  return result;
}
function addZoom(date, zoom, amount = 1) {
  const result = startOf(date, zoom);
  if (zoom === "day") {
    result.setDate(result.getDate() + amount);
  } else if (zoom === "week") {
    result.setDate(result.getDate() + amount * 7);
  } else if (zoom === "month") {
    result.setMonth(result.getMonth() + amount);
  } else {
    result.setFullYear(result.getFullYear() + amount);
  }
  return result;
}
function generateBuckets(from, to, zoom, limit = 500, locale = DEFAULT_LOCALE) {
  if (limit <= 0 || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return [];
  }
  const endMs = Math.max(from.getTime(), to.getTime());
  const buckets = [];
  let cursor = startOf(from, zoom);
  while (cursor.getTime() <= endMs && buckets.length < limit) {
    const next = addZoom(cursor, zoom, 1);
    buckets.push({
      start: new Date(cursor.getTime()),
      end: new Date(next.getTime() - 1),
      label: formatBucketLabel(cursor, zoom, locale)
    });
    cursor = next;
  }
  return buckets;
}
function formatDate2(date, options, locale = DEFAULT_LOCALE) {
  return new Intl.DateTimeFormat(locale, options).format(date);
}
function formatBucketLabel(date, zoom, locale = DEFAULT_LOCALE) {
  const options = zoom === "year" ? { year: "numeric" } : zoom === "month" ? { month: "short", year: "numeric" } : { day: "2-digit", month: "2-digit" };
  return formatDate2(date, options, locale);
}
function zoomLabel(zoom) {
  return zoom.charAt(0).toUpperCase() + zoom.slice(1);
}
var ZOOM_LEVELS, DEFAULT_LOCALE;
var init_time_axis = __esm({
  "src/engine/time-axis.ts"() {
    "use strict";
    ZOOM_LEVELS = ["day", "week", "month", "year"];
    DEFAULT_LOCALE = "en-US";
  }
});

// src/views/event-card.ts
function activityCardContent(event) {
  return {
    title: event.title,
    eyebrow: eyebrowFor(event),
    icon: iconFor(event),
    accent: ACTIVITY_TYPE_META[event.type].color,
    meta: metaFor(event),
    excerpt: excerptFor(event)
  };
}
function activityRow(event, timeLabel) {
  const card = activityCardContent(event);
  return {
    ...card,
    id: event.id,
    timeLabel,
    kind: "dot",
    color: card.accent,
    lane: 0
  };
}
function actionLabel(action) {
  return action === "status-changed" ? "status changed" : action;
}
function eyebrowFor(event) {
  if (event.type === "capture") {
    const origin = ORIGIN_LABELS[event.origin] ?? event.origin;
    return `${ACTIVITY_TYPE_META.capture.eyebrow} \xB7 ${origin}`;
  }
  const noun = event.goalPath ? "Goal" : ACTIVITY_TYPE_META[event.type].eyebrow;
  const label = event.action ? actionLabel(event.action) : void 0;
  return label ? `${noun} ${label}` : noun;
}
function iconFor(event) {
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
function metaFor(event) {
  const parts = [];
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
  return parts.length > 0 ? parts.join(" \xB7 ") : void 0;
}
function transitionFor(event) {
  const meta = event.meta;
  if (!meta) {
    return void 0;
  }
  for (const [beforeKey, afterKey] of TRANSITION_PAIRS) {
    const before = meta[beforeKey];
    const after = meta[afterKey];
    if (typeof before === "string" && typeof after === "string" && before.trim() !== "" && after.trim() !== "" && before !== after) {
      if (beforeKey === "status_before") {
        return `${goalStatusLabel(before)} \u2192 ${goalStatusLabel(after)}`;
      }
      return `${before} \u2192 ${after}`;
    }
  }
  return void 0;
}
function excerptFor(event) {
  return event.excerpt ?? event.reason;
}
var ACTIVITY_TYPE_META, ORIGIN_LABELS, TRANSITION_PAIRS;
var init_event_card = __esm({
  "src/views/event-card.ts"() {
    "use strict";
    init_activity();
    init_strings();
    ACTIVITY_TYPE_META = {
      note: {
        plural: "Notes",
        eyebrow: "Note",
        icon: "file-text",
        color: "var(--color-blue)"
      },
      task: {
        plural: "Tasks",
        eyebrow: "Task",
        icon: "check-square",
        color: "var(--color-green)"
      },
      capture: {
        plural: "Captures",
        eyebrow: "Captured",
        icon: "bookmark",
        color: "var(--color-orange)"
      },
      canvas: {
        plural: "Canvas",
        eyebrow: "Canvas",
        icon: "layout-dashboard",
        color: "var(--color-purple)"
      },
      snippet: {
        plural: "Snippets",
        eyebrow: "Snippet",
        icon: "scissors",
        color: "var(--color-pink)"
      }
    };
    ORIGIN_LABELS = {
      core: "Core",
      tasks: "Tasks",
      clippings: "Clippings",
      "goal-watch": "Goal watch",
      manual: "Manual"
    };
    TRANSITION_PAIRS = [
      ["status_before", "status_after"],
      ["path_before", "path_after"],
      ["plan_ende_before", "plan_ende_after"],
      ["start_date_before", "start_date_after"],
      ["end_date_before", "end_date_after"]
    ];
  }
});

// src/engine/query.ts
function allOf(...filters) {
  return (item) => filters.every((filter) => filter(item));
}
function byStatus(statuses) {
  const wanted = statuses.map(normalizeValue);
  if (wanted.length === 0) {
    return () => true;
  }
  return (item) => item.status !== void 0 && wanted.includes(normalizeValue(item.status));
}
function byColor(colors) {
  const wanted = colors.map(normalizeValue);
  if (wanted.length === 0) {
    return () => true;
  }
  return (item) => item.color !== void 0 && wanted.includes(normalizeValue(item.color));
}
function byCategory(categories) {
  const wanted = categories.map(normalizeValue);
  if (wanted.length === 0) {
    return () => true;
  }
  return (item) => {
    const present = (item.categories ?? []).map(normalizeValue);
    return wanted.some((category) => present.includes(category));
  };
}
function queryItems(items, ...filters) {
  return items.filter(allOf(...filters));
}
function normalizeValue(value) {
  return value.trim().toLowerCase();
}
var init_query = __esm({
  "src/engine/query.ts"() {
    "use strict";
  }
});

// src/engine/icons.ts
function renderIcon(parent, name) {
  const parts = ICONS[name] ?? ICONS.circle ?? [];
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const part of parts) {
    const element = document.createElementNS(SVG_NS, part.tag);
    if (part.tag === "path") {
      element.setAttribute("d", part.d);
    } else if (part.tag === "circle") {
      element.setAttribute("cx", part.cx);
      element.setAttribute("cy", part.cy);
      element.setAttribute("r", part.r);
    } else if (part.tag === "rect") {
      element.setAttribute("x", part.x);
      element.setAttribute("y", part.y);
      element.setAttribute("width", part.width);
      element.setAttribute("height", part.height);
      element.setAttribute("rx", part.rx);
    } else {
      element.setAttribute("x1", part.x1);
      element.setAttribute("y1", part.y1);
      element.setAttribute("x2", part.x2);
      element.setAttribute("y2", part.y2);
    }
    svg.appendChild(element);
  }
  parent.appendChild(svg);
}
var SVG_NS, ICONS;
var init_icons = __esm({
  "src/engine/icons.ts"() {
    "use strict";
    SVG_NS = "http://www.w3.org/2000/svg";
    ICONS = {
      "file-text": [
        { tag: "path", d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" },
        { tag: "path", d: "M14 2v4a2 2 0 0 0 2 2h4" },
        { tag: "path", d: "M10 9H8" },
        { tag: "path", d: "M16 13H8" },
        { tag: "path", d: "M16 17H8" }
      ],
      "file-plus": [
        { tag: "path", d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" },
        { tag: "path", d: "M14 2v4a2 2 0 0 0 2 2h4" },
        { tag: "path", d: "M9 15h6" },
        { tag: "path", d: "M12 18v-6" }
      ],
      pencil: [
        {
          tag: "path",
          d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
        },
        { tag: "path", d: "m15 5 4 4" }
      ],
      "list-plus": [
        { tag: "path", d: "M11 12H3" },
        { tag: "path", d: "M16 6H3" },
        { tag: "path", d: "M16 18H3" },
        { tag: "path", d: "M18 9v6" },
        { tag: "path", d: "M21 12h-6" }
      ],
      check: [{ tag: "path", d: "M20 6 9 17l-5-5" }],
      x: [
        { tag: "path", d: "M18 6 6 18" },
        { tag: "path", d: "m6 6 12 12" }
      ],
      flag: [
        {
          tag: "path",
          d: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"
        },
        { tag: "line", x1: "4", y1: "22", x2: "4", y2: "15" }
      ],
      target: [
        { tag: "circle", cx: "12", cy: "12", r: "10" },
        { tag: "circle", cx: "12", cy: "12", r: "6" },
        { tag: "circle", cx: "12", cy: "12", r: "2" }
      ],
      "refresh-cw": [
        { tag: "path", d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" },
        { tag: "path", d: "M21 3v5h-5" },
        { tag: "path", d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" },
        { tag: "path", d: "M8 16H3v5" }
      ],
      "check-square": [
        { tag: "path", d: "m9 11 3 3L22 4" },
        {
          tag: "path",
          d: "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"
        }
      ],
      bookmark: [
        { tag: "path", d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" }
      ],
      "layout-dashboard": [
        { tag: "rect", x: "3", y: "3", width: "7", height: "9", rx: "1" },
        { tag: "rect", x: "14", y: "3", width: "7", height: "5", rx: "1" },
        { tag: "rect", x: "14", y: "12", width: "7", height: "9", rx: "1" },
        { tag: "rect", x: "3", y: "16", width: "7", height: "5", rx: "1" }
      ],
      scissors: [
        { tag: "circle", cx: "6", cy: "6", r: "3" },
        { tag: "path", d: "M8.12 8.12 12 12" },
        { tag: "path", d: "M20 4 8.12 15.88" },
        { tag: "circle", cx: "6", cy: "18", r: "3" },
        { tag: "path", d: "M14.8 14.8 20 20" }
      ],
      circle: [{ tag: "circle", cx: "12", cy: "12", r: "10" }]
    };
  }
});

// src/engine/render.ts
function assignLanes(items) {
  const order = items.map((item, index) => ({
    index,
    start: item.start.getTime(),
    end: item.end.getTime()
  })).sort((left, right) => left.start - right.start || left.index - right.index);
  const laneEnds = [];
  const lanes = new Array(items.length).fill(0);
  for (const item of order) {
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) {
      lane = laneEnds.length;
    }
    laneEnds[lane] = item.end;
    lanes[item.index] = lane;
  }
  return lanes;
}
function createTimeline(parent, options) {
  const root = parent.createDiv({ cls: "ote-timeline" });
  const rowsEl = root.createDiv({ cls: "ote-rows" });
  const setGroups = (groups) => {
    rowsEl.empty();
    const rowCount = groups.reduce(
      (count, group) => count + group.rows.length,
      0
    );
    if (rowCount === 0) {
      rowsEl.createDiv({ cls: "ote-empty", text: options.emptyText });
      return;
    }
    for (const group of groups) {
      if (group.month) {
        renderGroupHeader(rowsEl, "month", group.month);
      }
      if (group.day) {
        renderGroupHeader(rowsEl, "day", group.day);
      }
      for (const row of group.rows) {
        renderTimelineRow(rowsEl, row);
      }
    }
  };
  setGroups([]);
  return { root, setGroups };
}
function renderTimelineRow(parent, row) {
  const rowEl = parent.createDiv({ cls: "ote-row" });
  rowEl.dataset.id = row.id;
  rowEl.createDiv({ cls: "ote-row-time", text: row.timeLabel });
  const marker = rowEl.createDiv({ cls: "ote-row-marker" });
  marker.addClass(row.kind === "segment" ? "is-segment" : "is-dot");
  marker.style.setProperty("--ote-lane", String(row.lane ?? 0));
  if (row.color) {
    marker.style.setProperty("--ote-color", row.color);
  }
  if (row.icon && row.kind !== "segment") {
    marker.addClass("has-icon");
    const anchor = marker.createDiv({ cls: "ote-row-anchor" });
    renderIcon(anchor, row.icon);
  }
  const card = rowEl.createDiv({ cls: "ote-card" });
  renderCardContent(card, row);
}
function createSpanTimeline(parent, options) {
  const fromMs = options.from.getTime();
  const rangeMs = Math.max(1, options.to.getTime() - fromMs);
  const height = Math.max(0, options.height);
  const topOf = (date) => clampRatio((date.getTime() - fromMs) / rangeMs) * height;
  const root = parent.createDiv({ cls: "ote-span-timeline" });
  const gutter = root.createDiv({ cls: "ote-span-gutter" });
  gutter.style.height = `${height}px`;
  if (options.onAxisClick) {
    gutter.addClass("ote-axis-clickable");
    gutter.addEventListener("click", (event) => {
      const rect = gutter.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / Math.max(1, rect.height)));
      const date = new Date(fromMs + ratio * rangeMs);
      options.onAxisClick?.(date);
    });
  }
  for (const bucket of options.axis) {
    const label = gutter.createDiv({ cls: "ote-axis-label", text: bucket.label });
    label.style.top = `${topOf(bucket.start)}px`;
  }
  const body = root.createDiv({ cls: "ote-span-body" });
  body.style.height = `${height}px`;
  body.createDiv({ cls: "ote-span-rail" });
  const items = body.createDiv({ cls: "ote-span-items" });
  const setSpans = (spans) => {
    items.empty();
    if (spans.length === 0) {
      items.createDiv({ cls: "ote-empty ote-span-empty", text: options.emptyText });
      return;
    }
    const cards = [];
    for (const span of spans) {
      const isPoint = span.kind === "point";
      const hasAnchor = isPoint && Boolean(span.icon);
      const anchorSize = hasAnchor ? ANCHOR_SIZE : SPAN_WIDTH;
      const laneLeft = SPAN_LEFT + span.lane * LANE_STEP;
      const segmentLeft = hasAnchor ? laneLeft - (ANCHOR_SIZE - SPAN_WIDTH) / 2 : laneLeft;
      const startTop = topOf(span.start);
      const endTop = topOf(span.end);
      const segmentTop = isPoint ? startTop - anchorSize / 2 : startTop;
      const segmentHeight = isPoint ? anchorSize : Math.max(SPAN_WIDTH, endTop - startTop);
      const segment = items.createDiv({ cls: "ote-span" });
      segment.addClass(isPoint ? "is-point" : "is-range");
      segment.style.top = `${segmentTop}px`;
      segment.style.height = `${segmentHeight}px`;
      segment.style.left = `${segmentLeft}px`;
      segment.dataset.lane = String(span.lane);
      segment.setAttribute("aria-label", span.title);
      segment.setAttribute("title", span.tooltip ?? span.title);
      if (hasAnchor && span.icon) {
        segment.addClass("has-anchor");
        renderIcon(segment, span.icon);
      }
      if (span.conflict) {
        segment.addClass("is-conflict");
        const marker = items.createDiv({ cls: "ote-conflict-marker" });
        marker.style.top = `${isPoint ? startTop - 8 : startTop}px`;
        marker.style.left = `${segmentLeft + anchorSize + 2}px`;
        marker.setAttribute(
          "aria-label",
          UI_TEXT.conflicts.marker(
            span.conflictWith?.join(", ") ?? "dependency"
          )
        );
        marker.setAttribute(
          "title",
          UI_TEXT.conflicts.startsBefore(
            span.conflictWith?.join(", ") ?? "dependency"
          )
        );
      }
      if (span.color) {
        segment.style.setProperty("--ote-color", span.color);
      }
      if (span.plannedEnd) {
        const marker = items.createDiv({ cls: "ote-plan-marker" });
        marker.style.top = `${topOf(span.plannedEnd)}px`;
        marker.style.left = `${segmentLeft - 3}px`;
        marker.setAttribute("aria-label", span.plannedLabel ?? UI_TEXT.goals.plannedEnd);
        marker.setAttribute("title", span.plannedLabel ?? UI_TEXT.goals.plannedEnd);
      }
      const card = items.createDiv({ cls: "ote-span-card" });
      const cardTop = isPoint ? startTop - 8 : startTop;
      card.style.top = `${cardTop}px`;
      card.style.left = `${segmentLeft + anchorSize + 12}px`;
      card.dataset.id = span.id;
      renderCardContent(card, span);
      cards.push({ element: card, top: cardTop });
    }
    placeCards(cards);
  };
  setSpans([]);
  return { root, setSpans };
}
function renderGroupHeader(parent, level, header) {
  const group = parent.createDiv({ cls: `ote-group ote-group-${level}` });
  group.dataset.id = header.id;
  group.createSpan({ cls: "ote-group-label", text: header.label });
  if (header.meta) {
    group.createSpan({ cls: "ote-group-meta", text: header.meta });
  }
}
function renderCardContent(card, content) {
  if (content.accent) {
    card.style.setProperty("--ote-accent", content.accent);
  }
  if (content.eyebrow || content.icon) {
    const eyebrow = card.createDiv({ cls: "ote-card-eyebrow" });
    if (content.icon) {
      const icon = eyebrow.createSpan({ cls: "ote-card-icon" });
      renderIcon(icon, content.icon);
    }
    if (content.eyebrow) {
      eyebrow.createSpan({ cls: "ote-card-eyebrow-text", text: content.eyebrow });
    }
  }
  card.createDiv({ cls: "ote-card-title", text: content.title });
  const meta = content.meta;
  if (meta) {
    card.createDiv({ cls: "ote-card-meta", text: meta });
  }
  if (content.excerpt) {
    card.createDiv({ cls: "ote-card-excerpt", text: content.excerpt });
  }
}
function placeCards(cards) {
  cards.sort((left, right) => left.top - right.top);
  let nextTop = -Infinity;
  for (const card of cards) {
    const top = Math.max(card.top, nextTop);
    if (top !== card.top) {
      card.element.style.top = `${top}px`;
    }
    nextTop = top + card.element.offsetHeight + CARD_GAP;
  }
}
function clampRatio(value) {
  return Math.min(1, Math.max(0, value));
}
var LANE_STEP, SPAN_WIDTH, ANCHOR_SIZE, SPAN_LEFT, CARD_GAP;
var init_render = __esm({
  "src/engine/render.ts"() {
    "use strict";
    init_icons();
    init_strings();
    LANE_STEP = 16;
    SPAN_WIDTH = 10;
    ANCHOR_SIZE = 22;
    SPAN_LEFT = 5;
    CARD_GAP = 4;
  }
});

// src/views/goals-render.ts
function renderGoals(parent, spans, zoom, eventsByGoal, onAxisClick, locale = "en-US") {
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
    onAxisClick
  });
  const lanes = assignLanes(spans);
  const conflicts = goalConflicts(spans);
  timeline.setSpans(
    spans.map(
      (span, index) => toRow(
        span,
        lanes[index] ?? 0,
        eventsByGoal?.get(span.path),
        conflicts.get(span.path),
        locale
      )
    )
  );
}
function toRow(span, lane, events, conflictWith, locale = "en-US") {
  const dates = span.kind === "point" ? formatBucketLabel(span.start, "month", locale) : `${formatBucketLabel(span.start, "month", locale)} - ${formatBucketLabel(span.end, "month", locale)}`;
  const deviation = span.status === "achieved" && span.plannedEnd && span.endExplicit ? Math.round(
    (span.end.getTime() - span.plannedEnd.getTime()) / 864e5
  ) : void 0;
  const meta = deviation === void 0 ? dates : `${dates} \xB7 ${deviation > 0 ? "+" : ""}${deviation} days`;
  const tooltip = events && events.length > 0 ? `${span.title}
${events.map((event) => event.title).join("\n")}` : span.title;
  return {
    id: span.path,
    title: span.title,
    eyebrow: span.status === "unknown" ? span.rawStatus || UI_TEXT.statusLabels.unknown : goalStatusLabel(span.status),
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
    plannedLabel: span.plannedEnd ? `${UI_TEXT.goals.plannedEnd}: ${formatBucketLabel(
      span.plannedEnd,
      "month",
      locale
    )}` : void 0,
    conflict: Boolean(conflictWith && conflictWith.length > 0),
    conflictWith
  };
}
function goalWindow(spans, zoom) {
  const today = /* @__PURE__ */ new Date();
  if (spans.length === 0) {
    const from2 = startOf(today, zoom);
    return { from: from2, to: addZoom(from2, zoom, 1) };
  }
  let earliest = Infinity;
  let latest = -Infinity;
  for (const span of spans) {
    earliest = Math.min(
      earliest,
      span.start.getTime(),
      span.plannedEnd?.getTime() ?? Infinity
    );
    latest = Math.max(
      latest,
      span.end.getTime(),
      span.plannedEnd?.getTime() ?? -Infinity
    );
  }
  const from = startOf(new Date(earliest), zoom);
  let to = addZoom(startOf(new Date(latest), zoom), zoom, 1);
  if (to.getTime() <= from.getTime()) {
    to = addZoom(from, zoom, 1);
  }
  return { from, to };
}
var PX_PER_BUCKET, BUCKET_LIMIT, MIN_HEIGHT, COLOR_VALUES;
var init_goals_render = __esm({
  "src/views/goals-render.ts"() {
    "use strict";
    init_goals();
    init_render();
    init_time_axis();
    init_strings();
    PX_PER_BUCKET = {
      year: 64,
      month: 40,
      week: 20,
      day: 10
    };
    BUCKET_LIMIT = 5e3;
    MIN_HEIGHT = 240;
    COLOR_VALUES = {
      gray: "var(--text-muted)",
      blue: "var(--color-blue)",
      green: "var(--color-green)",
      orange: "var(--color-orange)",
      red: "var(--color-red)"
    };
  }
});

// src/views/controls.ts
function createChoiceButton(parent, cls, label, onSelect) {
  const button = parent.createEl("button", { cls, text: label });
  button.setAttribute("type", "button");
  button.addEventListener("click", onSelect);
  return button;
}
function setChoiceState(button, active) {
  button.setAttribute("aria-pressed", String(active));
  button.classList.toggle("is-active", active);
}
function createFilterSelect(parent, name, label, options, value, onChange) {
  const wrap = parent.createEl("label", { cls: "ote-filter" });
  wrap.createSpan({ cls: "ote-filter-label", text: label });
  const select = wrap.createEl("select", { cls: "ote-filter-select" });
  select.dataset.filter = name;
  select.setAttribute("aria-label", label);
  fillSelect(select, options, value);
  select.addEventListener("change", () => onChange(select.value));
  return select;
}
function fillSelect(select, options, value) {
  select.empty();
  for (const option of options) {
    const element = select.createEl("option", { text: option.label });
    element.value = option.value;
  }
  select.value = value;
}
var init_controls = __esm({
  "src/views/controls.ts"() {
    "use strict";
  }
});

// src/views/goals-controls.ts
function createGoalsControls(parent, initial, handlers) {
  const bar = parent.createDiv({ cls: "ote-goals-controls" });
  const statusSelect = createFilterSelect(
    bar,
    "status",
    UI_TEXT.filters.status,
    [
      { value: "all", label: UI_TEXT.filters.allStatuses },
      ...FILTER_STATUSES.map((status) => ({
        value: status,
        label: goalStatusLabel(status)
      }))
    ],
    initial.status,
    (value) => handlers.onStatus(value === "all" ? "all" : value)
  );
  const colorSelect = createFilterSelect(
    bar,
    "color",
    UI_TEXT.filters.color,
    [
      { value: "all", label: UI_TEXT.filters.allColors },
      ...GOAL_COLORS.map((color) => ({
        value: color,
        label: UI_TEXT.colors[color] ?? color
      }))
    ],
    initial.color,
    (value) => handlers.onColor(value === "all" ? "all" : value)
  );
  let categories = initial.categories;
  const categorySelect = createFilterSelect(
    bar,
    "category",
    UI_TEXT.filters.category,
    categoryOptions(categories),
    initial.category,
    handlers.onCategory
  );
  const zoomGroup = bar.createDiv({ cls: "ote-segmented" });
  zoomGroup.setAttribute("role", "group");
  zoomGroup.setAttribute("aria-label", UI_TEXT.zoom);
  const zoomButtons = /* @__PURE__ */ new Map();
  for (const zoom of ZOOM_LEVELS) {
    zoomButtons.set(
      zoom,
      createChoiceButton(
        zoomGroup,
        "ote-segment",
        zoomLabel(zoom),
        () => handlers.onZoom(zoom)
      )
    );
  }
  const eventsButton = bar.createEl("button", { cls: "ote-toggle" });
  eventsButton.addEventListener("click", handlers.onToggleEvents);
  const update = (state) => {
    statusSelect.value = state.status;
    colorSelect.value = state.color;
    if (sameStrings(categories, state.categories)) {
      categorySelect.value = state.category;
    } else {
      categories = state.categories;
      fillSelect(categorySelect, categoryOptions(categories), state.category);
    }
    for (const [zoom, button] of zoomButtons) {
      setChoiceState(button, zoom === state.zoom);
    }
    eventsButton.textContent = state.eventsOn ? UI_TEXT.goals.eventsOn : UI_TEXT.goals.eventsOff;
  };
  update(initial);
  return { update };
}
function categoryOptions(categories) {
  return [
    { value: "all", label: UI_TEXT.filters.allCategories },
    ...categories.map((category) => ({
      value: category,
      label: categoryLabel(category)
    }))
  ];
}
function categoryLabel(category) {
  return category.replace(/^\[\[/, "").replace(/\]\]$/, "");
}
function sameStrings(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
var FILTER_STATUSES;
var init_goals_controls = __esm({
  "src/views/goals-controls.ts"() {
    "use strict";
    init_goals();
    init_strings();
    init_time_axis();
    init_controls();
    FILTER_STATUSES = [...GOAL_STATUSES, "unknown"];
  }
});

// src/views/goals-view.ts
var goals_view_exports = {};
__export(goals_view_exports, {
  GoalsView: () => GoalsView,
  create: () => create
});
function collectCategories(spans) {
  const categories = /* @__PURE__ */ new Set();
  for (const span of spans) {
    for (const category of span.categories) {
      categories.add(category);
    }
  }
  return [...categories].sort((left, right) => left.localeCompare(right));
}
function create(leaf, plugin) {
  return new GoalsView(leaf, plugin);
}
var import_obsidian, GoalsView;
var init_goals_view = __esm({
  "src/views/goals-view.ts"() {
    "use strict";
    import_obsidian = require("obsidian");
    init_goals();
    init_activity();
    init_compose();
    init_time_axis();
    init_event_card();
    init_query();
    init_definitions();
    init_goals_render();
    init_goals_controls();
    init_render();
    init_strings();
    GoalsView = class extends import_obsidian.ItemView {
      constructor(leaf, plugin) {
        super(leaf);
        this.plugin = plugin;
      }
      hostEl = null;
      eventsEl = null;
      controls = null;
      zoom = GOALS_VIEW.defaultZoom;
      statusFilter = "all";
      colorFilter = "all";
      categoryFilter = "all";
      categories = [];
      reportedIssues = /* @__PURE__ */ new Set();
      getViewType() {
        return GOALS_VIEW.type;
      }
      getDisplayText() {
        return GOALS_VIEW.displayText;
      }
      getIcon() {
        return GOALS_VIEW.icon;
      }
      async onOpen() {
        this.contentEl.empty();
        this.contentEl.addClass("ote-view", "ote-goals-view");
        const header = this.contentEl.createDiv({ cls: "ote-header" });
        header.createEl("h2", { text: GOALS_VIEW.displayText });
        this.zoom = this.plugin.getGoalZoom();
        this.controls = createGoalsControls(
          this.contentEl,
          {
            zoom: this.zoom,
            status: this.statusFilter,
            color: this.colorFilter,
            category: this.categoryFilter,
            categories: this.categories,
            eventsOn: this.plugin.getShowEvents()
          },
          {
            onZoom: (zoom) => {
              this.zoom = zoom;
              void this.refresh();
            },
            onStatus: (status) => {
              this.statusFilter = status;
              void this.refresh();
            },
            onColor: (color) => {
              this.colorFilter = color;
              void this.refresh();
            },
            onCategory: (category) => {
              this.categoryFilter = category;
              void this.refresh();
            },
            onToggleEvents: () => {
              void this.toggleEvents();
            }
          }
        );
        this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
        this.eventsEl = this.contentEl.createDiv({ cls: "ote-events-host" });
        this.registerEvent(
          this.app.metadataCache.on("changed", (file) => {
            if (isGoalPath(file.path, this.plugin.getGoalConfig().folder)) {
              this.refresh();
            }
          })
        );
        this.registerEvent(this.app.metadataCache.on("resolved", () => this.refresh()));
        this.registerEvent(
          this.app.vault.on("delete", (file) => {
            if (isGoalPath(file.path, this.plugin.getGoalConfig().folder)) {
              this.refresh();
            }
          })
        );
        this.registerEvent(
          this.app.vault.on("rename", (file, oldPath) => {
            const folder = this.plugin.getGoalConfig().folder;
            if (isGoalPath(file.path, folder) || isGoalPath(oldPath, folder)) {
              this.refresh();
            }
          })
        );
        await this.refresh();
      }
      async onClose() {
        this.hostEl = null;
        this.eventsEl = null;
        this.controls = null;
        this.contentEl.empty();
      }
      async createGoal(date) {
        await composeGoal(
          this.app,
          date,
          this.plugin.getGoalConfig(),
          (event) => this.plugin.recordActivity(event)
        );
        await this.refresh();
      }
      setDefaultZoom(zoom) {
        this.zoom = zoom;
      }
      async refresh() {
        if (!this.hostEl || !this.eventsEl) {
          return;
        }
        this.hostEl.empty();
        this.eventsEl.empty();
        const spans = loadGoalSpans(
          this.app,
          this.plugin.getGoalConfig(),
          (issue) => {
            const key = `${issue.path}:${issue.field}`;
            if (this.reportedIssues.has(key)) {
              return;
            }
            this.reportedIssues.add(key);
            new import_obsidian.Notice(`Goal skipped: ${issue.path} (${issue.field})`);
          }
        );
        this.categories = collectCategories(spans);
        if (this.categoryFilter !== "all" && !this.categories.includes(this.categoryFilter)) {
          this.categoryFilter = "all";
        }
        const visible = this.filteredSpans(spans);
        const eventsByGoal = this.plugin.getShowEvents() ? await this.loadEventsByGoal(visible) : void 0;
        renderGoals(
          this.hostEl,
          visible,
          this.zoom,
          eventsByGoal,
          (date) => {
            const snapped = startOf(date, this.zoom);
            void this.createGoal(snapped);
          },
          this.plugin.getLocale()
        );
        this.controls?.update({
          zoom: this.zoom,
          status: this.statusFilter,
          color: this.colorFilter,
          category: this.categoryFilter,
          categories: this.categories,
          eventsOn: this.plugin.getShowEvents()
        });
        if (this.plugin.getShowEvents()) {
          await this.renderEvents(visible);
        }
      }
      filteredSpans(spans) {
        return queryItems(
          spans,
          byStatus(
            this.statusFilter === "all" ? [] : [this.statusFilter]
          ),
          byColor(
            this.colorFilter === "all" ? [] : [this.colorFilter]
          ),
          byCategory(
            this.categoryFilter === "all" ? [] : [this.categoryFilter]
          )
        );
      }
      async toggleEvents() {
        await this.plugin.setShowEvents(!this.plugin.getShowEvents());
        await this.refresh();
      }
      async loadEventsByGoal(spans) {
        const events = await loadActivityEvents(
          this.app,
          this.plugin.getActivityLogPath()
        );
        const goalPaths = new Set(spans.map((span) => span.path));
        const map = /* @__PURE__ */ new Map();
        for (const event of events) {
          if (!event.goalPath || !goalPaths.has(event.goalPath)) {
            continue;
          }
          const list = map.get(event.goalPath) ?? [];
          list.push(event);
          map.set(event.goalPath, list);
        }
        return map;
      }
      async renderEvents(spans) {
        if (!this.eventsEl) {
          return;
        }
        const allEvents = await loadActivityEvents(
          this.app,
          this.plugin.getActivityLogPath()
        );
        const goalPaths = new Set(spans.map((span) => span.path));
        const goalEvents = allEvents.filter((event) => event.goalPath && goalPaths.has(event.goalPath)).sort((left, right) => left.timestamp - right.timestamp);
        const timeline = createTimeline(this.eventsEl, {
          emptyText: UI_TEXT.goals.emptyEvents
        });
        timeline.setGroups([
          {
            rows: goalEvents.map(
              (event) => activityRow(
                event,
                formatDate2(
                  new Date(event.timestamp),
                  {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false
                  },
                  this.plugin.getLocale()
                )
              )
            )
          }
        ]);
      }
    };
  }
});

// src/views/activity-render.ts
function createActivityHeader(parent, displayText) {
  const header = parent.createDiv({ cls: "ote-header" });
  header.createEl("h2", { text: displayText });
}
function activityGroups(events, now = /* @__PURE__ */ new Date(), locale = "en-US") {
  const ordered = [...events].sort(
    (left, right) => compareActivityEvents(right, left)
  );
  const dayCounts = /* @__PURE__ */ new Map();
  for (const event of ordered) {
    const key = startOf(new Date(event.timestamp), "day").getTime();
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }
  const todayKey = startOf(now, "day").getTime();
  const groups = [];
  let lastMonthKey;
  let lastDayKey;
  let current;
  for (const event of ordered) {
    const date = new Date(event.timestamp);
    const dayKey = startOf(date, "day").getTime();
    const monthKey = startOf(date, "month").getTime();
    const dayCount = dayCounts.get(dayKey) ?? 1;
    if (dayKey !== lastDayKey) {
      const group = {
        day: {
          id: `day-${dayKey}`,
          label: formatDayLabel(date, locale),
          meta: dayKey === todayKey ? UI_TEXT.activity.today : `${dayCount} event${dayCount === 1 ? "" : "s"}`
        },
        rows: []
      };
      if (monthKey !== lastMonthKey) {
        group.month = {
          id: `month-${monthKey}`,
          label: formatMonthLabel(date, locale)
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
        formatDate2(
          date,
          {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
          },
          locale
        )
      )
    );
  }
  return groups;
}
function folderOptions(events) {
  const folders = /* @__PURE__ */ new Set();
  for (const event of events) {
    const folder = eventFolder(event);
    if (folder) {
      folders.add(folder);
    }
  }
  return [...folders].sort((left, right) => left.localeCompare(right));
}
function heatmapCells(events, now = /* @__PURE__ */ new Date()) {
  const today = startOf(now, "day");
  const currentWeek = startOf(today, "week");
  const firstWeek = addZoom(currentWeek, "week", -(HEATMAP_WEEKS - 1));
  const windowStart = firstWeek.getTime();
  const windowEnd = addZoom(currentWeek, "week", 1).getTime();
  const counts = /* @__PURE__ */ new Map();
  for (const event of events) {
    const day = startOf(new Date(event.timestamp), "day").getTime();
    if (day < windowStart || day >= windowEnd) {
      continue;
    }
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const maxCount = Math.max(1, ...counts.values());
  const cells = [];
  for (let week = 0; week < HEATMAP_WEEKS; week += 1) {
    for (let day = 0; day < 7; day += 1) {
      const date = addZoom(firstWeek, "day", week * 7 + day);
      const count = counts.get(date.getTime()) ?? 0;
      const intensity = count === 0 ? 0 : Math.min(4, Math.ceil(count / maxCount * 4));
      cells.push({
        date,
        count,
        intensity,
        future: date.getTime() > today.getTime()
      });
    }
  }
  return cells;
}
function renderHeatmap(parent, events, now = /* @__PURE__ */ new Date(), locale = "en-US") {
  parent.empty();
  parent.createDiv({
    cls: "ote-heatmap-title",
    text: UI_TEXT.activity.heatmapTitle(HEATMAP_WEEKS)
  });
  const grid = parent.createDiv({ cls: "ote-heatmap-grid" });
  grid.style.gridTemplateColumns = `repeat(${HEATMAP_WEEKS}, 1fr)`;
  for (const cell of heatmapCells(events, now)) {
    const element = grid.createDiv({ cls: "ote-heat-cell" });
    element.addClass(`ote-heat-${cell.intensity}`);
    if (cell.future) {
      element.addClass("is-future");
    }
    const label = formatDate2(
      cell.date,
      {
        weekday: "short",
        day: "2-digit",
        month: "short"
      },
      locale
    );
    element.setAttribute(
      "title",
      `${label} \xB7 ${cell.count} event${cell.count === 1 ? "" : "s"}`
    );
  }
}
function barRows(events) {
  const counts = /* @__PURE__ */ new Map();
  for (const event of events) {
    counts.set(event.type, (counts.get(event.type) ?? 0) + 1);
  }
  return BAR_TYPES.map(({ type, label }) => ({
    type,
    label,
    color: ACTIVITY_TYPE_META[type].color,
    count: counts.get(type) ?? 0
  }));
}
function renderBars(parent, events) {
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
    fill.style.width = `${row.count / maxCount * 100}%`;
    fill.style.setProperty("--ote-bar-color", row.color);
  }
}
function formatMonthLabel(date, locale) {
  return formatDate2(
    date,
    {
      month: "long",
      year: "numeric"
    },
    locale
  );
}
function formatDayLabel(date, locale) {
  return formatDate2(
    date,
    {
      weekday: "short",
      day: "numeric",
      month: "short"
    },
    locale
  );
}
var ACTIVITY_TYPE_GROUPS, HEATMAP_WEEKS, BAR_TYPES;
var init_activity_render = __esm({
  "src/views/activity-render.ts"() {
    "use strict";
    init_activity();
    init_event_card();
    init_strings();
    init_time_axis();
    ACTIVITY_TYPE_GROUPS = {
      note: { label: ACTIVITY_TYPE_META.note.plural, types: ["note"] },
      task: { label: ACTIVITY_TYPE_META.task.plural, types: ["task"] },
      capture: { label: ACTIVITY_TYPE_META.capture.plural, types: ["capture"] },
      canvas: {
        label: `${ACTIVITY_TYPE_META.canvas.plural} & ${ACTIVITY_TYPE_META.snippet.plural.toLowerCase()}`,
        types: ["canvas", "snippet"]
      }
    };
    HEATMAP_WEEKS = 10;
    BAR_TYPES = ACTIVITY_TYPES.map((type) => ({
      type,
      label: ACTIVITY_TYPE_META[type].plural
    }));
  }
});

// src/views/activity-view.ts
var activity_view_exports = {};
__export(activity_view_exports, {
  ActivityView: () => ActivityView,
  create: () => create2
});
function sameStrings2(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
function create2(leaf, plugin) {
  return new ActivityView(leaf, plugin);
}
var import_obsidian2, TYPE_CHIPS, ZOOM_WINDOW_MS, ActivityView;
var init_activity_view = __esm({
  "src/views/activity-view.ts"() {
    "use strict";
    import_obsidian2 = require("obsidian");
    init_activity();
    init_render();
    init_strings();
    init_time_axis();
    init_compose();
    init_definitions();
    init_activity_render();
    init_controls();
    TYPE_CHIPS = [
      { label: "All", value: "all" },
      ...Object.keys(ACTIVITY_TYPE_GROUPS).map((id) => ({ label: ACTIVITY_TYPE_GROUPS[id].label, value: id }))
    ];
    ZOOM_WINDOW_MS = {
      day: 864e5,
      week: 7 * 864e5,
      month: 30 * 864e5,
      year: 365 * 864e5
    };
    ActivityView = class extends import_obsidian2.ItemView {
      constructor(leaf, plugin) {
        super(leaf);
        this.plugin = plugin;
      }
      hostEl = null;
      timeline = null;
      chipsEl = null;
      zoomControlEl = null;
      chipButtons = /* @__PURE__ */ new Map();
      zoomButtons = /* @__PURE__ */ new Map();
      folderDropdown = null;
      heatmapEl = null;
      barsEl = null;
      events = [];
      selectedChip = "all";
      folderFilter = "";
      folderOptionsCache = [];
      zoom = ACTIVITY_VIEW.defaultZoom;
      getViewType() {
        return ACTIVITY_VIEW.type;
      }
      getDisplayText() {
        return ACTIVITY_VIEW.displayText;
      }
      getIcon() {
        return ACTIVITY_VIEW.icon;
      }
      async onOpen() {
        this.contentEl.empty();
        this.contentEl.addClass("ote-view", "ote-activity-view");
        const layout = this.contentEl.createDiv({ cls: "ote-activity-layout" });
        const main = layout.createDiv({ cls: "ote-activity-main" });
        const sidebar = layout.createDiv({ cls: "ote-activity-sidebar" });
        createActivityHeader(main, ACTIVITY_VIEW.displayText);
        const controls = main.createDiv({ cls: "ote-activity-controls" });
        this.chipsEl = controls.createDiv({ cls: "ote-chips" });
        this.chipsEl.setAttribute("role", "group");
        this.chipsEl.setAttribute("aria-label", "Type");
        this.createChips();
        this.zoomControlEl = controls.createDiv({ cls: "ote-segmented" });
        this.zoomControlEl.setAttribute("role", "group");
        this.zoomControlEl.setAttribute("aria-label", "Zoom");
        this.createZoomControl();
        const actions = controls.createDiv({ cls: "ote-actions" });
        const noteButton = actions.createEl("button", {
          text: UI_TEXT.activity.newNote
        });
        noteButton.addEventListener("click", () => {
          void this.createNote();
        });
        const taskButton = actions.createEl("button", {
          text: UI_TEXT.activity.newTask
        });
        taskButton.addEventListener("click", () => {
          void this.createTask();
        });
        this.heatmapEl = sidebar.createDiv({ cls: "ote-heatmap" });
        this.barsEl = sidebar.createDiv({ cls: "ote-bars" });
        const folderWrap = sidebar.createDiv({ cls: "ote-folder-filter" });
        folderWrap.createDiv({
          cls: "ote-filter-label",
          text: UI_TEXT.activity.folder
        });
        this.folderDropdown = new import_obsidian2.DropdownComponent(folderWrap);
        this.folderDropdown.selectEl.setAttribute(
          "aria-label",
          UI_TEXT.activity.folder
        );
        this.folderDropdown.onChange((value) => {
          this.folderFilter = value;
          void this.refresh();
        });
        this.hostEl = main.createDiv({ cls: "ote-timeline-host" });
        const timeline = createTimeline(this.hostEl, {
          emptyText: UI_TEXT.activity.empty
        });
        this.timeline = timeline;
        this.registerEvent(
          this.app.vault.on("modify", (file) => {
            if (file.path.endsWith("activity-log.jsonl")) {
              this.refresh();
            }
          })
        );
        this.registerEvent(
          this.app.vault.on("create", (file) => {
            if (file.path.endsWith("activity-log.jsonl")) {
              this.refresh();
            }
          })
        );
        await this.refresh();
      }
      async onClose() {
        this.hostEl = null;
        this.timeline = null;
        this.chipsEl = null;
        this.zoomControlEl = null;
        this.chipButtons.clear();
        this.zoomButtons.clear();
        this.folderDropdown = null;
        this.folderOptionsCache = [];
        this.contentEl.empty();
      }
      async refresh() {
        this.events = await loadActivityEvents(
          this.app,
          this.plugin.getActivityLogPath()
        );
        this.renderFolderOptions();
        this.syncChips();
        this.syncZoomControl();
        const filtered = this.filteredEvents();
        const visible = this.zoomedEvents(filtered);
        const sidebarEvents = filterActivityEvents(
          this.events,
          "all",
          this.folderFilter
        );
        const now = /* @__PURE__ */ new Date();
        const locale = this.plugin.getLocale();
        if (this.timeline) {
          this.timeline.setGroups(activityGroups(visible, now, locale));
        }
        if (this.heatmapEl) {
          renderHeatmap(this.heatmapEl, sidebarEvents, now, locale);
        }
        if (this.barsEl) {
          renderBars(this.barsEl, sidebarEvents);
        }
      }
      async createNote() {
        await composeNote(
          this.app,
          /* @__PURE__ */ new Date(),
          this.plugin.getSettings().noteFolder,
          (event) => this.plugin.recordActivity(event)
        );
        await this.refresh();
      }
      async createTask() {
        await composeTask(
          this.app,
          /* @__PURE__ */ new Date(),
          this.plugin.getSettings().taskFolder,
          (event) => this.plugin.recordActivity(event)
        );
        await this.refresh();
      }
      filteredEvents() {
        if (this.selectedChip === "all") {
          return filterActivityEvents(this.events, "all", this.folderFilter);
        }
        return filterActivityEvents(
          this.events,
          ACTIVITY_TYPE_GROUPS[this.selectedChip].types,
          this.folderFilter
        );
      }
      zoomedEvents(events) {
        if (events.length === 0) {
          return events;
        }
        const newest = events.reduce((max, event) => Math.max(max, event.timestamp), 0);
        const cutoff = newest - ZOOM_WINDOW_MS[this.zoom];
        return events.filter((event) => event.timestamp >= cutoff);
      }
      renderFolderOptions() {
        if (!this.folderDropdown) {
          return;
        }
        const folders = folderOptions(this.events);
        if (this.folderFilter && !folders.includes(this.folderFilter)) {
          this.folderFilter = "";
        }
        if (sameStrings2(folders, this.folderOptionsCache)) {
          this.folderDropdown.setValue(this.folderFilter);
          return;
        }
        this.folderOptionsCache = folders;
        this.folderDropdown.selectEl.empty();
        this.folderDropdown.addOption("", UI_TEXT.activity.allFolders);
        for (const folder of folders) {
          this.folderDropdown.addOption(folder, folder);
        }
        this.folderDropdown.setValue(this.folderFilter);
      }
      createChips() {
        if (!this.chipsEl) {
          return;
        }
        this.chipButtons.clear();
        for (const chip of TYPE_CHIPS) {
          this.chipButtons.set(
            chip.value,
            createChoiceButton(this.chipsEl, "ote-chip", chip.label, () => {
              this.selectedChip = chip.value;
              void this.refresh();
            })
          );
        }
        this.syncChips();
      }
      syncChips() {
        for (const [value, button] of this.chipButtons) {
          setChoiceState(button, value === this.selectedChip);
        }
      }
      createZoomControl() {
        if (!this.zoomControlEl) {
          return;
        }
        this.zoomButtons.clear();
        for (const zoom of ["day", "week", "month", "year"]) {
          this.zoomButtons.set(
            zoom,
            createChoiceButton(
              this.zoomControlEl,
              "ote-segment",
              zoomLabel(zoom),
              () => {
                this.zoom = zoom;
                void this.refresh();
              }
            )
          );
        }
        this.syncZoomControl();
      }
      syncZoomControl() {
        for (const [zoom, button] of this.zoomButtons) {
          setChoiceState(button, zoom === this.zoom);
        }
      }
    };
  }
});

// src/views/definitions.ts
var GOALS_VIEW, ACTIVITY_VIEW, VIEW_DEFINITIONS;
var init_definitions = __esm({
  "src/views/definitions.ts"() {
    "use strict";
    init_strings();
    GOALS_VIEW = {
      type: "ote-goals-view",
      displayText: UI_TEXT.goalsView,
      icon: "target",
      defaultZoom: "year",
      openLabel: UI_TEXT.commands.openGoals,
      openCommandId: "open-goals-timeline",
      load: () => Promise.resolve().then(() => (init_goals_view(), goals_view_exports))
    };
    ACTIVITY_VIEW = {
      type: "ote-activity-view",
      displayText: UI_TEXT.activityView,
      icon: "activity",
      defaultZoom: "week",
      openLabel: UI_TEXT.commands.openActivity,
      openCommandId: "open-activity-timeline",
      refreshCommand: {
        id: "refresh-activity-timeline",
        label: UI_TEXT.commands.refreshActivity
      },
      load: () => Promise.resolve().then(() => (init_activity_view(), activity_view_exports))
    };
    VIEW_DEFINITIONS = [
      GOALS_VIEW,
      ACTIVITY_VIEW
    ];
  }
});

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TimelinePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian4 = require("obsidian");

// src/adapters/activity-watch.ts
init_activity();
init_compose();
init_paths();
var DEFAULT_DONE_STATUSES = ["done", "completed", "complete"];
var DEFAULT_OPEN_STATUSES = [
  "open",
  "todo",
  "in-progress",
  "doing"
];
var LEGACY_DONE_STATUSES = ["erledigt"];
var LEGACY_OPEN_STATUSES = ["offen"];
var DEFAULT_NOTE_DEBOUNCE_MS = 800;
function statusSet(value, defaults, legacy) {
  const configured = value ? new Set(
    value.split(/[,\n]+/).map((status) => status.trim().toLowerCase()).filter(Boolean)
  ) : new Set(defaults);
  const statuses = configured.size > 0 ? configured : new Set(defaults);
  const usesDefaults = configured.size === 0 || configured.size === defaults.length && defaults.every((status) => configured.has(status));
  if (usesDefaults) {
    for (const status of legacy) {
      statuses.add(status);
    }
  }
  return statuses;
}
var ActivityWatcher = class {
  app;
  emit;
  config;
  taskStatuses = /* @__PURE__ */ new Map();
  noteTimers = /* @__PURE__ */ new Map();
  ready = false;
  resolvedSeeded = false;
  refs = [];
  constructor(app, emit, config) {
    this.app = app;
    this.emit = emit;
    this.config = typeof config === "function" ? config : () => config;
  }
  start() {
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("resolved", () => {
        if (!this.resolvedSeeded) {
          this.resolvedSeeded = true;
          this.seedTasks();
        }
      })
    });
    this.app.workspace?.onLayoutReady?.(() => this.seedTasks());
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("changed", (file) => {
        void this.handleTask(file);
      })
    });
    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("modify", (file) => {
        this.scheduleNote(file);
      })
    });
    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("rename", (file, oldPath) => {
        const status = this.taskStatuses.get(oldPath);
        if (status !== void 0) {
          this.taskStatuses.delete(oldPath);
          this.taskStatuses.set(file.path, status);
        }
        this.cancelNote(oldPath);
      })
    });
    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        this.taskStatuses.delete(file.path);
        this.cancelNote(file.path);
      })
    });
  }
  reload() {
    this.taskStatuses.clear();
    this.ready = false;
    this.resolvedSeeded = false;
    this.seedTasks();
  }
  stop() {
    for (const entry of this.refs) {
      entry.offref(entry.ref);
    }
    this.refs = [];
    for (const timer of this.noteTimers.values()) {
      clearTimeout(timer);
    }
    this.noteTimers.clear();
  }
  seedTasks() {
    const folder = normalizeVaultPath(this.config().taskFolder);
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isUnder(file.path, folder) || this.taskStatuses.has(file.path)) {
        continue;
      }
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
      const status = taskStatus(frontmatter);
      if (status) {
        this.taskStatuses.set(file.path, status);
      }
    }
    this.ready = true;
  }
  async handleTask(file) {
    if (!this.ready || !isUnder(file.path, this.config().taskFolder)) {
      return;
    }
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
    const status = taskStatus(frontmatter);
    if (!status) {
      return;
    }
    const previous = this.taskStatuses.get(file.path);
    this.taskStatuses.set(file.path, status);
    if (previous === void 0 || previous === status || wasRecentlyComposed(file.path)) {
      return;
    }
    const done = statusSet(
      this.config().taskDoneStatuses,
      DEFAULT_DONE_STATUSES,
      LEGACY_DONE_STATUSES
    );
    const open = statusSet(
      this.config().taskOpenStatuses,
      DEFAULT_OPEN_STATUSES,
      LEGACY_OPEN_STATUSES
    );
    if (done.has(status) && !done.has(previous)) {
      await this.emit(
        createActivityEvent({
          type: "task",
          origin: "tasks",
          title: `Task completed: ${file.basename}`,
          path: file.path,
          action: "completed",
          meta: { status_before: previous, status_after: status }
        })
      );
      return;
    }
    if (open.has(status) && done.has(previous)) {
      await this.emit(
        createActivityEvent({
          type: "task",
          origin: "tasks",
          title: `Task reopened: ${file.basename}`,
          path: file.path,
          action: "reopened",
          meta: { status_before: previous, status_after: status }
        })
      );
    }
  }
  scheduleNote(file) {
    if (!file.path.endsWith(".md") || wasRecentlyComposed(file.path) || !isUnder(file.path, this.config().noteFolder) || isUnder(file.path, this.config().taskFolder) || isUnder(file.path, this.config().goalFolder)) {
      return;
    }
    this.cancelNote(file.path);
    const delay = this.config().noteDebounceMs ?? DEFAULT_NOTE_DEBOUNCE_MS;
    const timer = setTimeout(() => {
      this.noteTimers.delete(file.path);
      void this.emit(
        createActivityEvent({
          type: "note",
          origin: "core",
          title: `Note edited: ${file.basename}`,
          path: file.path,
          action: "edited"
        })
      );
    }, delay);
    this.noteTimers.set(file.path, timer);
  }
  cancelNote(path) {
    const timer = this.noteTimers.get(path);
    if (timer !== void 0) {
      clearTimeout(timer);
      this.noteTimers.delete(path);
    }
  }
};
function taskStatus(frontmatter) {
  const value = frontmatter?.status;
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function isUnder(path, folder) {
  const prefix = normalizeVaultPath(folder);
  if (!prefix) {
    return false;
  }
  const normalized = normalizeVaultPath(path);
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}

// src/main.ts
init_activity();

// src/adapters/goal-watch.ts
init_goals();
init_activity();
init_compose();
var GoalWatcher = class {
  app;
  emit;
  config;
  snapshots = /* @__PURE__ */ new Map();
  ready = false;
  refs = [];
  constructor(app, emit, config = DEFAULT_GOAL_CONFIG) {
    this.app = app;
    this.emit = emit;
    this.config = typeof config === "function" ? config : () => config;
  }
  start() {
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("resolved", () => this.seed())
    });
    this.refs.push({
      offref: (ref) => this.app.metadataCache.offref(ref),
      ref: this.app.metadataCache.on("changed", (file) => {
        if (!this.ready) {
          return;
        }
        if (!isGoalPath(file.path, this.config().folder)) {
          return;
        }
        void this.handleChange(file);
      })
    });
    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path, this.config().folder)) {
          this.snapshots.delete(file.path);
        }
      })
    });
  }
  stop() {
    for (const entry of this.refs) {
      entry.offref(entry.ref);
    }
    this.refs = [];
  }
  reload() {
    this.snapshots.clear();
    this.ready = false;
    this.seed();
  }
  seed() {
    if (this.ready) {
      return;
    }
    this.ready = true;
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isGoalPath(file.path, this.config().folder)) {
        continue;
      }
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (frontmatter) {
        this.snapshots.set(file.path, { ...frontmatter });
      }
    }
  }
  async handleChange(file) {
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!frontmatter) {
      return;
    }
    const current = { ...frontmatter };
    const previous = this.snapshots.get(file.path);
    const schema = this.config().schema;
    this.snapshots.set(file.path, current);
    if (!previous) {
      if (wasRecentlyComposed(file.path)) {
        return;
      }
      const meta2 = {};
      for (const key of [
        schema.statusField,
        schema.typeField,
        schema.colorField,
        schema.startField,
        schema.endField,
        schema.plannedEndField,
        schema.showOnTimelineField
      ]) {
        const value = current[key];
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          meta2[key] = value;
        }
      }
      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: `Goal created: ${file.basename}`,
          goalPath: file.path,
          action: "created",
          meta: meta2
        })
      );
      return;
    }
    const meta = {};
    let statusChanged = false;
    let datesChanged = false;
    if (previous[schema.statusField] !== current[schema.statusField]) {
      statusChanged = true;
      meta.status_before = String(previous[schema.statusField] ?? "");
      meta.status_after = String(current[schema.statusField] ?? "");
      meta.status_before_normalized = normalizeStatus(
        previous[schema.statusField],
        schema.statusAliases
      );
      meta.status_after_normalized = normalizeStatus(
        current[schema.statusField],
        schema.statusAliases
      );
    }
    if (previous[schema.startField] !== current[schema.startField]) {
      datesChanged = true;
      meta.start_date_before = String(previous[schema.startField] ?? "");
      meta.start_date_after = String(current[schema.startField] ?? "");
    }
    if (previous[schema.endField] !== current[schema.endField]) {
      datesChanged = true;
      meta.end_date_before = String(previous[schema.endField] ?? "");
      meta.end_date_after = String(current[schema.endField] ?? "");
    }
    if (previous[schema.plannedEndField] !== current[schema.plannedEndField]) {
      datesChanged = true;
      meta.plan_ende_before = String(previous[schema.plannedEndField] ?? "");
      meta.plan_ende_after = String(current[schema.plannedEndField] ?? "");
    }
    if (datesChanged && meta.plan_ende_before === void 0) {
      meta.plan_ende_before = String(previous[schema.plannedEndField] ?? "");
      meta.plan_ende_after = String(current[schema.plannedEndField] ?? "");
    }
    if (!statusChanged && !datesChanged) {
      return;
    }
    if (statusChanged) {
      const reached = normalizeStatus(
        current[schema.statusField],
        schema.statusAliases
      ) === "achieved";
      const eventMeta = { ...meta };
      if (reached && current[schema.plannedEndField] && current[schema.endField]) {
        const planned = parseGoalDate(current[schema.plannedEndField]);
        const actual = parseGoalDate(current[schema.endField]);
        if (planned && actual) {
          eventMeta.deviation_days = Math.round(
            (actual.getTime() - planned.getTime()) / 864e5
          );
        }
      }
      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: reached ? `Goal reached: ${file.basename}` : `Goal status changed: ${file.basename}`,
          goalPath: file.path,
          action: reached ? "reached" : "status-changed",
          meta: eventMeta
        })
      );
    }
    if (datesChanged && !statusChanged) {
      await this.emit(
        createActivityEvent({
          type: "note",
          origin: "goal-watch",
          title: `Goal replanned: ${file.basename}`,
          goalPath: file.path,
          action: "replanned",
          meta: { ...meta }
        })
      );
    }
  }
};

// src/plugin/commands.ts
init_compose();
init_strings();
init_definitions();

// src/plugin/views.ts
init_definitions();

// src/views/view-definition.ts
function isTimelineView(view) {
  return typeof view.refresh === "function";
}

// src/plugin/views.ts
async function registerViews(plugin) {
  for (const definition of VIEW_DEFINITIONS) {
    const module2 = await definition.load();
    plugin.registerView(
      definition.type,
      (leaf) => module2.create(leaf, plugin)
    );
    plugin.addRibbonIcon(definition.icon, definition.openLabel, () => {
      void openView(plugin, definition.type);
    });
  }
}
async function openView(plugin, type) {
  const existing = plugin.app.workspace.getLeavesOfType(type)[0];
  const leaf = existing ?? plugin.app.workspace.getLeaf(true);
  await leaf.setViewState({ type, active: true });
  await plugin.app.workspace.revealLeaf(leaf);
}
async function refreshViews(plugin, type, defaultZoom) {
  for (const leaf of plugin.app.workspace.getLeavesOfType(type)) {
    if (isTimelineView(leaf.view)) {
      if (defaultZoom) {
        leaf.view.setDefaultZoom?.(defaultZoom);
      }
      await leaf.view.refresh();
    }
  }
}

// src/plugin/commands.ts
function registerCommands(plugin) {
  for (const definition of VIEW_DEFINITIONS) {
    plugin.addCommand({
      id: definition.openCommandId,
      name: definition.openLabel,
      callback: () => {
        void openView(plugin, definition.type);
      }
    });
    if (definition.refreshCommand) {
      const { id, label } = definition.refreshCommand;
      plugin.addCommand({
        id,
        name: label,
        callback: () => {
          void refreshViews(plugin, definition.type);
        }
      });
    }
  }
  plugin.addCommand({
    id: "create-goal-at-today",
    name: UI_TEXT.commands.createGoal,
    callback: () => {
      void createGoalAtToday(plugin);
    }
  });
  plugin.addCommand({
    id: "create-task-at-today",
    name: UI_TEXT.commands.createTask,
    callback: () => {
      void createTaskAtToday(plugin);
    }
  });
  plugin.addCommand({
    id: "create-note-at-today",
    name: UI_TEXT.commands.createNote,
    callback: () => {
      void createNoteAtToday(plugin);
    }
  });
}
async function createGoalAtToday(plugin) {
  await composeGoal(
    plugin.app,
    /* @__PURE__ */ new Date(),
    plugin.getGoalConfig(),
    (event) => plugin.recordActivity(event)
  );
  await refreshViews(plugin, GOALS_VIEW.type);
}
async function createTaskAtToday(plugin) {
  await composeTask(
    plugin.app,
    /* @__PURE__ */ new Date(),
    plugin.getSettings().taskFolder,
    (event) => plugin.recordActivity(event)
  );
  await refreshViews(plugin, ACTIVITY_VIEW.type);
}
async function createNoteAtToday(plugin) {
  await composeNote(
    plugin.app,
    /* @__PURE__ */ new Date(),
    plugin.getSettings().noteFolder,
    (event) => plugin.recordActivity(event)
  );
  await refreshViews(plugin, ACTIVITY_VIEW.type);
}

// src/plugin/config.ts
init_goals();
init_paths();
init_time_axis();
var DEFAULT_SETTINGS = {
  showEvents: false,
  goalFolder: DEFAULT_GOAL_CONFIG.folder,
  goalTemplate: DEFAULT_GOAL_CONFIG.template,
  taskFolder: "TaskNotes/Tasks",
  noteFolder: "Notes",
  defaultZoom: "year",
  locale: "en-US",
  statusAliases: "",
  taskDoneStatuses: DEFAULT_DONE_STATUSES.join(", "),
  taskOpenStatuses: DEFAULT_OPEN_STATUSES.join(", ")
};
function goalConfigFromSettings(settings) {
  return {
    folder: normalizeVaultPath(settings.goalFolder) || DEFAULT_SETTINGS.goalFolder,
    template: normalizeVaultPath(settings.goalTemplate) || DEFAULT_SETTINGS.goalTemplate,
    schema: {
      ...DEFAULT_GOAL_CONFIG.schema,
      statusAliases: {
        ...DEFAULT_STATUS_ALIASES,
        ...parseStatusAliases(settings.statusAliases)
      }
    }
  };
}
function localeFromSettings(settings) {
  return normalizeLocale(settings.locale);
}
function parseStatusAliases(value) {
  const aliases = /* @__PURE__ */ Object.create(null);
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
function invalidStatusAliases(value) {
  const invalid = [];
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
function normalizeSettings(data) {
  const stored = data ?? {};
  const zoom = typeof stored.defaultZoom === "string" && ZOOM_LEVELS.includes(stored.defaultZoom) ? stored.defaultZoom : DEFAULT_SETTINGS.defaultZoom;
  return {
    showEvents: stored.showEvents === true,
    goalFolder: normalizeVaultPath(String(stored.goalFolder ?? "")) || DEFAULT_SETTINGS.goalFolder,
    goalTemplate: normalizeVaultPath(String(stored.goalTemplate ?? "")) || DEFAULT_SETTINGS.goalTemplate,
    taskFolder: normalizeVaultPath(String(stored.taskFolder ?? "")) || DEFAULT_SETTINGS.taskFolder,
    noteFolder: normalizeVaultPath(String(stored.noteFolder ?? "")) || DEFAULT_SETTINGS.noteFolder,
    defaultZoom: zoom,
    locale: normalizeLocale(String(stored.locale ?? "")),
    statusAliases: typeof stored.statusAliases === "string" ? stored.statusAliases : "",
    taskDoneStatuses: typeof stored.taskDoneStatuses === "string" ? stored.taskDoneStatuses : DEFAULT_SETTINGS.taskDoneStatuses,
    taskOpenStatuses: typeof stored.taskOpenStatuses === "string" ? stored.taskOpenStatuses : DEFAULT_SETTINGS.taskOpenStatuses
  };
}
function applyLegacyVaultDefaults(settings, stored, findPath) {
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
function resolveTimelineSettings(stored, findPath) {
  const normalized = normalizeSettings(stored);
  const cachedPaths = /* @__PURE__ */ new Map();
  const findCachedPath = (path) => {
    const key = path.normalize("NFC").toLowerCase();
    if (!cachedPaths.has(key)) {
      cachedPaths.set(key, findPath(path));
    }
    return cachedPaths.get(key);
  };
  const settings = applyLegacyVaultDefaults(
    normalized,
    stored,
    findCachedPath
  );
  const legacyFolder = stored?.goalFolder ? void 0 : findCachedPath("Ziele");
  const goalsFolder = stored?.goalFolder ? void 0 : findCachedPath("Goals");
  const legacyTemplate = stored?.goalTemplate ? void 0 : findCachedPath("Templates/Ziel Template.md");
  const goalTemplate = stored?.goalTemplate ? void 0 : findCachedPath("Templates/Goal Template.md");
  return {
    settings,
    migrated: settings.goalFolder !== normalized.goalFolder || settings.goalTemplate !== normalized.goalTemplate,
    migratedGoalFolder: settings.goalFolder !== normalized.goalFolder,
    migratedGoalTemplate: settings.goalTemplate !== normalized.goalTemplate,
    ambiguousGoalFolder: Boolean(legacyFolder && goalsFolder),
    ambiguousGoalTemplate: Boolean(legacyTemplate && goalTemplate)
  };
}
function vaultPathFinder(files) {
  const paths = /* @__PURE__ */ new Map();
  for (const file of files) {
    paths.set(file.path.normalize("NFC").toLowerCase(), file.path);
  }
  return (path) => paths.get(path.normalize("NFC").toLowerCase());
}
function normalizeLocale(value) {
  const candidate = value.trim();
  if (!candidate) {
    return DEFAULT_SETTINGS.locale;
  }
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([candidate]).length > 0 ? candidate : DEFAULT_SETTINGS.locale;
  } catch {
    return DEFAULT_SETTINGS.locale;
  }
}

// src/plugin/legacy.ts
var LEGACY_PLUGIN_ID = "obisidian-timeline";
async function migrateLegacyPluginData(app, newDir) {
  if (!newDir) {
    return false;
  }
  const oldDir = `${app.vault.configDir}/plugins/${LEGACY_PLUGIN_ID}`;
  if (oldDir === newDir) {
    return false;
  }
  const adapter = app.vault.adapter;
  if (!await safeExists2(adapter, oldDir)) {
    return false;
  }
  let migrated = false;
  if (await safeExists2(adapter, `${oldDir}/data.json`) && !await safeExists2(adapter, `${newDir}/data.json`)) {
    await ensureDir(adapter, newDir);
    await adapter.write(
      `${newDir}/data.json`,
      await adapter.read(`${oldDir}/data.json`)
    );
    migrated = true;
  }
  let listing;
  try {
    listing = await adapter.list(oldDir);
  } catch {
    return migrated;
  }
  for (const file of listing.files) {
    const name = file.slice(oldDir.length + 1);
    if (!name.startsWith("activity-log") || !name.endsWith(".jsonl")) {
      continue;
    }
    const target = `${newDir}/${name}`;
    if (await safeExists2(adapter, target)) {
      continue;
    }
    await ensureDir(adapter, newDir);
    await adapter.write(target, await adapter.read(file));
    migrated = true;
  }
  return migrated;
}
async function ensureDir(adapter, path) {
  if (!await safeExists2(adapter, path)) {
    await adapter.mkdir(path);
  }
}
async function safeExists2(adapter, path) {
  try {
    return await adapter.exists(path);
  } catch {
    return false;
  }
}

// src/plugin/settings.ts
var import_obsidian3 = require("obsidian");
init_strings();
init_time_axis();
var TimelineSettingTab = class extends import_obsidian3.PluginSettingTab {
  constructor(app, host) {
    super(app, host);
    this.host = host;
  }
  display() {
    const { containerEl } = this;
    const settings = this.host.getSettings();
    containerEl.empty();
    new import_obsidian3.Setting(containerEl).setName("Folders").setHeading();
    this.folderSetting(
      containerEl,
      "Goal folder",
      "Notes in this folder become goals.",
      "goalFolder"
    );
    this.folderSetting(
      containerEl,
      "Goal template",
      "Template note used for new goals.",
      "goalTemplate"
    );
    this.folderSetting(
      containerEl,
      "Task folder",
      "Folder for composed tasks.",
      "taskFolder"
    );
    this.folderSetting(
      containerEl,
      "Note folder",
      "Folder for composed notes.",
      "noteFolder"
    );
    new import_obsidian3.Setting(containerEl).setName("Display").setHeading();
    new import_obsidian3.Setting(containerEl).setName("Goals zoom").setDesc("Default zoom for the Goals view.").addDropdown((dropdown) => {
      for (const zoom of ZOOM_LEVELS) {
        dropdown.addOption(zoom, zoomLabel(zoom));
      }
      dropdown.setValue(settings.defaultZoom).onChange(async (value) => {
        await this.host.updateSettings({ defaultZoom: value });
      });
    });
    new import_obsidian3.Setting(containerEl).setName(UI_TEXT.settings.eventLane).setDesc(UI_TEXT.settings.eventLaneDesc).addToggle(
      (toggle) => toggle.setValue(settings.showEvents).onChange(async (value) => {
        await this.host.updateSettings({ showEvents: value });
      })
    );
    new import_obsidian3.Setting(containerEl).setName("Schema").setHeading();
    new import_obsidian3.Setting(containerEl).setName("Date locale").setDesc("Locale for month and day labels, for example en-US or de-DE.").addText((text) => {
      text.setValue(settings.locale);
      const persist = () => {
        const value = text.getValue().trim();
        const locale = normalizeLocale(value);
        void this.host.updateSettings({ locale });
        return locale;
      };
      text.inputEl.addEventListener(
        "input",
        debounce(() => {
          const value = text.getValue().trim();
          if (!value || normalizeLocale(value) === value) {
            persist();
          }
        })
      );
      text.inputEl.addEventListener("blur", () => {
        const value = text.getValue().trim();
        const locale = persist();
        if (value && locale !== value) {
          new import_obsidian3.Notice(`Unknown locale: ${value}`);
        }
        text.setValue(locale);
      });
    });
    new import_obsidian3.Setting(containerEl).setName("Status aliases").setDesc(
      "Map custom status values to planned, active, achieved, at-risk, or abandoned. One alias per line or comma separated, for example wip=active."
    ).addTextArea((area) => {
      area.setPlaceholder("wip=active, done=achieved").setValue(settings.statusAliases);
      const persist = () => {
        void this.host.updateSettings({ statusAliases: area.getValue() });
      };
      area.inputEl.addEventListener("input", debounce(persist));
      area.inputEl.addEventListener("blur", () => {
        const invalid = invalidStatusAliases(area.getValue());
        if (invalid.length > 0) {
          new import_obsidian3.Notice(`Ignored status aliases: ${invalid.join(", ")}`);
        }
        persist();
      });
    });
    new import_obsidian3.Setting(containerEl).setName("Task done statuses").setDesc(
      "Status values that count as completed, separated by commas. The default list also recognizes erledigt."
    ).addText((text) => {
      text.setValue(settings.taskDoneStatuses);
      const persist = () => {
        void this.host.updateSettings({
          taskDoneStatuses: text.getValue()
        });
      };
      text.inputEl.addEventListener("input", debounce(persist));
      text.inputEl.addEventListener("blur", persist);
    });
    new import_obsidian3.Setting(containerEl).setName("Task open statuses").setDesc(
      "Status values that count as open, separated by commas. The default list also recognizes offen."
    ).addText((text) => {
      text.setValue(settings.taskOpenStatuses);
      const persist = () => {
        void this.host.updateSettings({
          taskOpenStatuses: text.getValue()
        });
      };
      text.inputEl.addEventListener("input", debounce(persist));
      text.inputEl.addEventListener("blur", persist);
    });
  }
  folderSetting(containerEl, name, desc, key, checkExists = true) {
    const setting = new import_obsidian3.Setting(containerEl).setName(name).setDesc(desc);
    setting.addText((text) => {
      text.setValue(this.host.getSettings()[key]);
      const persist = (reloadWatcher = false) => {
        const value = (0, import_obsidian3.normalizePath)(text.getValue().trim());
        if (!value) {
          return "";
        }
        void this.host.updateSettings(
          { [key]: value },
          { reloadWatcher }
        );
        return value;
      };
      const validate = () => {
        const value = persist(true);
        if (!value) {
          new import_obsidian3.Notice(`${name} cannot be empty`);
          text.setValue(this.host.getSettings()[key]);
          return "";
        }
        if (checkExists && !this.app.vault.getAbstractFileByPath(value)) {
          new import_obsidian3.Notice(`Path not found: ${value}`);
        }
        return value;
      };
      text.inputEl.addEventListener(
        "input",
        debounce(() => {
          if (text.getValue().trim()) {
            persist();
          }
        })
      );
      text.inputEl.addEventListener("blur", () => {
        text.setValue(validate());
      });
    });
  }
};
function debounce(action, delay = 300) {
  let timer;
  return () => {
    if (timer !== void 0) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(action, delay);
  };
}

// src/main.ts
init_definitions();
var TimelinePlugin = class extends import_obsidian4.Plugin {
  settings = { ...DEFAULT_SETTINGS };
  goalWatcher = null;
  activityWatcher = null;
  async onload() {
    try {
      const pluginDir = this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
      await migrateLegacyPluginData(this.app, pluginDir);
    } catch (error) {
      console.error(error);
    }
    await this.loadSettings();
    await registerViews(this);
    registerCommands(this);
    this.goalWatcher = this.createWatcher();
    this.goalWatcher.start();
    this.activityWatcher = new ActivityWatcher(
      this.app,
      async (event) => {
        await this.recordActivity(event);
        await refreshViews(this, ACTIVITY_VIEW.type);
      },
      () => ({
        taskFolder: this.settings.taskFolder,
        noteFolder: this.settings.noteFolder,
        goalFolder: this.settings.goalFolder,
        taskDoneStatuses: this.settings.taskDoneStatuses,
        taskOpenStatuses: this.settings.taskOpenStatuses
      })
    );
    this.activityWatcher.start();
    this.addSettingTab(new TimelineSettingTab(this.app, this));
  }
  getSettings() {
    return this.settings;
  }
  getShowEvents() {
    return this.settings.showEvents;
  }
  getGoalZoom() {
    return this.settings.defaultZoom;
  }
  getLocale() {
    return localeFromSettings(this.settings);
  }
  getGoalConfig() {
    return goalConfigFromSettings(this.settings);
  }
  getActivityLogPath() {
    return activityLogPath(this.app, this.manifest.id);
  }
  async recordActivity(input) {
    try {
      await appendActivityEvent(
        this.app,
        input,
        this.getActivityLogPath(),
        (error) => this.reportActivityError(error)
      );
      this.activityErrorShown = false;
    } catch (error) {
      this.reportActivityError(error);
    }
  }
  activityErrorShown = false;
  reportActivityError(error) {
    if (this.activityErrorShown) {
      return;
    }
    this.activityErrorShown = true;
    console.error(error);
    new import_obsidian4.Notice(`Activity log write failed: ${String(error)}`);
  }
  async updateSettings(patch, options = {}) {
    this.settings = normalizeSettings({ ...this.settings, ...patch });
    await this.saveData(this.settings);
    if ("goalFolder" in patch && options.reloadWatcher !== false) {
      this.goalWatcher?.reload();
    }
    if ("taskFolder" in patch && options.reloadWatcher !== false) {
      this.activityWatcher?.reload();
    }
    const zoom = "defaultZoom" in patch ? this.settings.defaultZoom : void 0;
    for (const definition of VIEW_DEFINITIONS) {
      await refreshViews(this, definition.type, zoom);
    }
  }
  async setShowEvents(value) {
    await this.updateSettings({ showEvents: value });
  }
  createWatcher() {
    return new GoalWatcher(
      this.app,
      async (event) => {
        await this.recordActivity(event);
        await refreshViews(this, ACTIVITY_VIEW.type);
      },
      () => this.getGoalConfig()
    );
  }
  async loadSettings() {
    const stored = await this.loadData();
    let finder;
    const resolved = resolveTimelineSettings(stored, (path) => {
      finder ??= vaultPathFinder(this.app.vault.getAllLoadedFiles());
      return finder(path);
    });
    this.settings = resolved.settings;
    if (resolved.migrated && stored && typeof stored === "object") {
      try {
        await this.saveData(resolved.settings);
      } catch (error) {
        console.error(error);
        new import_obsidian4.Notice(
          "Timeliner: could not save the migrated folder or template settings."
        );
      }
    }
    if (resolved.ambiguousGoalFolder) {
      new import_obsidian4.Notice(
        "Timeliner: both Ziele and Goals exist. Using Ziele; set the Goal folder in settings."
      );
    } else if (resolved.migratedGoalFolder) {
      new import_obsidian4.Notice(
        "Timeliner: using the existing Ziele goal folder. Set the Goal folder in settings to change it."
      );
    }
    if (resolved.ambiguousGoalTemplate) {
      new import_obsidian4.Notice(
        "Timeliner: both the Ziele and Goal templates exist. Using the Ziele template; set the Goal template in settings."
      );
    } else if (resolved.migratedGoalTemplate) {
      new import_obsidian4.Notice(
        "Timeliner: using the existing Ziele goal template. Set the Goal template in settings to change it."
      );
    }
  }
  onunload() {
    this.goalWatcher?.stop();
    this.goalWatcher = null;
    this.activityWatcher?.stop();
    this.activityWatcher = null;
  }
};
