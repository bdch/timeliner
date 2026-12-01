"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TimelinePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/views/definitions.ts
var GOALS_VIEW = {
  type: "ote-goals-view",
  displayText: "Lebensziele",
  icon: "target",
  defaultZoom: "year"
};
var ACTIVITY_VIEW = {
  type: "ote-activity-view",
  displayText: "Activity",
  icon: "activity",
  defaultZoom: "week"
};

// src/views/activity-view.ts
var import_obsidian = require("obsidian");

// src/adapters/activity.ts
var ACTIVITY_TYPES = [
  "note",
  "task",
  "capture",
  "canvas",
  "snippet"
];
var ACTIVITY_TYPE_LABELS = {
  note: "Notes",
  task: "Tasks",
  capture: "Captures",
  canvas: "Canvas & snippets",
  snippet: "Canvas & snippets"
};
function activityLogPath(app, pluginFolder = "obisidian-timeline") {
  return `${app.vault.configDir}/plugins/${pluginFolder}/activity-log.jsonl`;
}
function createActivityEvent(input) {
  const timestamp = input.timestamp ?? Date.now();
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
    reason: input.reason,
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
    reason: typeof record.reason === "string" ? record.reason : void 0,
    meta: record.meta && typeof record.meta === "object" ? record.meta : void 0
  };
}
async function loadActivityEvents(app, pathOverride) {
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  let exists = false;
  try {
    exists = await adapter.exists(path);
  } catch {
    exists = false;
  }
  if (!exists) {
    return [];
  }
  let raw = "";
  try {
    raw = await adapter.read(path);
  } catch {
    return [];
  }
  const events = [];
  const seen = /* @__PURE__ */ new Set();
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
  return events.sort((left, right) => left.timestamp - right.timestamp || left.id.localeCompare(right.id));
}
async function appendActivityEvent(app, input, pathOverride) {
  const event = createActivityEvent(input);
  const path = pathOverride ?? activityLogPath(app);
  const adapter = app.vault.adapter;
  const directory = path.slice(0, path.lastIndexOf("/"));
  if (directory && !await safeExists(adapter, directory)) {
    await adapter.mkdir(directory);
  }
  await adapter.append(path, `${JSON.stringify(event)}
`);
  return event;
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
  rowsEl.setAttribute("role", "list");
  const setRows = (rows) => {
    rowsEl.empty();
    if (rows.length === 0) {
      rowsEl.createDiv({ cls: "ote-empty", text: options.emptyText });
      return;
    }
    for (const row of rows) {
      const rowEl = rowsEl.createDiv({ cls: "ote-row" });
      rowEl.setAttribute("role", "listitem");
      rowEl.dataset.id = row.id;
      rowEl.createDiv({ cls: "ote-row-time", text: row.timeLabel });
      const marker = rowEl.createDiv({ cls: "ote-row-marker" });
      marker.addClass(row.kind === "segment" ? "is-segment" : "is-dot");
      marker.style.setProperty("--ote-lane", String(row.lane ?? 0));
      if (row.color) {
        marker.style.setProperty("--ote-color", row.color);
      }
      const card = rowEl.createDiv({ cls: "ote-card" });
      card.createDiv({ cls: "ote-card-title", text: row.title });
      if (row.subtitle) {
        card.createDiv({ cls: "ote-card-subtitle", text: row.subtitle });
      }
    }
  };
  setRows([]);
  return { root, setRows };
}
var LANE_STEP = 16;
var SPAN_WIDTH = 10;
var SPAN_LEFT = 5;
var CARD_GAP = 4;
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
      const laneLeft = SPAN_LEFT + span.lane * LANE_STEP;
      const startTop = topOf(span.start);
      const endTop = topOf(span.end);
      const segmentTop = isPoint ? startTop - SPAN_WIDTH / 2 : startTop;
      const segmentHeight = isPoint ? SPAN_WIDTH : Math.max(SPAN_WIDTH, endTop - startTop);
      const segment = items.createDiv({ cls: "ote-span" });
      segment.addClass(isPoint ? "is-point" : "is-range");
      segment.style.top = `${segmentTop}px`;
      segment.style.height = `${segmentHeight}px`;
      segment.style.left = `${laneLeft}px`;
      segment.setAttribute("aria-label", span.title);
      segment.setAttribute("title", span.tooltip ?? span.title);
      if (span.conflict) {
        segment.addClass("is-conflict");
        const marker = items.createDiv({ cls: "ote-conflict-marker" });
        marker.style.top = `${isPoint ? startTop - 8 : startTop}px`;
        marker.style.left = `${laneLeft + SPAN_WIDTH + 2}px`;
        marker.setAttribute("aria-label", `Conflict: ${span.conflictWith?.join(", ") ?? "dependency"}`);
        marker.setAttribute("title", `Conflict: starts before ${span.conflictWith?.join(", ")}`);
      }
      if (span.color) {
        segment.style.setProperty("--ote-color", span.color);
      }
      if (span.plannedEnd) {
        const marker = items.createDiv({ cls: "ote-plan-marker" });
        marker.style.top = `${topOf(span.plannedEnd)}px`;
        marker.style.left = `${laneLeft - 3}px`;
        marker.setAttribute("aria-label", span.plannedLabel ?? "plan-ende");
        marker.setAttribute("title", span.plannedLabel ?? "plan-ende");
      }
      const card = items.createDiv({ cls: "ote-span-card" });
      const cardTop = isPoint ? startTop - 8 : startTop;
      card.style.top = `${cardTop}px`;
      card.style.left = `${laneLeft + SPAN_WIDTH + 12}px`;
      card.dataset.id = span.id;
      card.createDiv({ cls: "ote-card-title", text: span.title });
      if (span.subtitle) {
        card.createDiv({ cls: "ote-card-subtitle", text: span.subtitle });
      }
      cards.push({ element: card, top: cardTop });
    }
    placeCards(cards);
  };
  setSpans([]);
  return { root, setSpans };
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
function generateBuckets(from, to, zoom, limit = 500) {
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
      label: formatBucketLabel(cursor, zoom)
    });
    cursor = next;
  }
  return buckets;
}
function formatBucketLabel(date, zoom, locale = "de-DE") {
  const options = zoom === "year" ? { year: "numeric" } : zoom === "month" ? { month: "short", year: "numeric" } : { day: "2-digit", month: "2-digit" };
  return new Intl.DateTimeFormat(locale, options).format(date);
}
function zoomLabel(zoom) {
  return zoom.charAt(0).toUpperCase() + zoom.slice(1);
}

// src/adapters/compose.ts
var RECENTLY_COMPOSED = /* @__PURE__ */ new Set();
function wasRecentlyComposed(path) {
  return RECENTLY_COMPOSED.has(path);
}
function markComposed(path) {
  RECENTLY_COMPOSED.add(path);
  setTimeout(() => RECENTLY_COMPOSED.delete(path), 2e3);
}
async function composeGoal(app, date, emit = async (event) => {
  await appendActivityEvent(app, event);
}) {
  const folder = "Ziele";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);
  const dateText = formatDate(date);
  const title = `Neues Ziel ${dateText}`;
  const path = `${folder}/${title}.md`;
  let body = "";
  try {
    if (await adapter.exists("Templates/Ziel Template.md")) {
      const raw = await adapter.read("Templates/Ziel Template.md");
      body = stripFrontmatter(raw);
    }
  } catch {
    body = "";
  }
  const frontmatter = [
    "---",
    "tags:",
    "  - goal",
    "  - timeline",
    `start-date: ${dateText}`,
    `end-date: ${dateText}`,
    "color: gray",
    "status: geplant",
    "type: range",
    "showOnTimeline: true",
    "voraussetzungen: []",
    "plan-ende:",
    "progress:",
    "categories: []",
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
      reason: "goal-created",
      meta: {
        "start-date": dateText,
        "end-date": dateText,
        status: "geplant"
      }
    })
  );
  return path;
}
async function composeTask(app, date, emit = async (event) => {
  await appendActivityEvent(app, event);
}) {
  const folder = "TaskNotes/Tasks";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);
  const dateText = formatDate(date);
  const title = `Task ${dateText}`;
  const path = `${folder}/${title}.md`;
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
      reason: "task-created",
      meta: { scheduled: dateText }
    })
  );
  return path;
}
async function composeNote(app, date, emit = async (event) => {
  await appendActivityEvent(app, event);
}) {
  const folder = "Notes";
  const adapter = app.vault.adapter;
  await ensureFolder(app, folder);
  const dateText = formatDate(date);
  const title = `Note ${dateText}`;
  const path = `${folder}/${title}.md`;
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
      reason: "note-created",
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

// src/views/activity-render.ts
function createActivityHeader(parent, displayText, zoom) {
  const header = parent.createDiv({ cls: "ote-header" });
  header.createEl("h2", { text: displayText });
  const zoomEl = header.createSpan({ cls: "ote-zoom", text: zoomLabel(zoom) });
  return zoomEl;
}
function activityRows(events, zoom) {
  return events.map((event) => ({
    id: event.id,
    timeLabel: formatEventTime(event.timestamp, zoom),
    title: event.title,
    subtitle: subtitleFor(event),
    kind: "dot",
    color: activityColor(event.type),
    lane: 0
  }));
}
function renderHeatmap(parent, events) {
  parent.empty();
  parent.createDiv({ cls: "ote-heatmap-title", text: "Last 10 weeks" });
  const grid = parent.createDiv({ cls: "ote-heatmap-grid" });
  const end = events.reduce(
    (max, event) => Math.max(max, event.timestamp),
    Date.now()
  );
  const start = end - 70 * 864e5;
  const counts = /* @__PURE__ */ new Map();
  for (const event of events) {
    if (event.timestamp < start) {
      continue;
    }
    const day = Math.floor((event.timestamp - start) / 864e5);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const maxCount = Math.max(1, ...counts.values());
  for (let day = 0; day < 70; day += 1) {
    const cell = grid.createDiv({ cls: "ote-heat-cell" });
    const count = counts.get(day) ?? 0;
    const intensity = count === 0 ? 0 : Math.min(4, Math.ceil(count / maxCount * 4));
    cell.addClass(`ote-heat-${intensity}`);
    cell.setAttribute("title", `${count} event${count === 1 ? "" : "s"}`);
  }
}
function renderBars(parent, events) {
  parent.empty();
  parent.createDiv({ cls: "ote-bars-title", text: "By type" });
  const counts = /* @__PURE__ */ new Map();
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
    fill.style.width = `${count / maxCount * 100}%`;
  }
}
function subtitleFor(event) {
  const parts = [];
  if (event.path) {
    parts.push(event.path);
  }
  if (event.excerpt) {
    parts.push(event.excerpt);
  }
  return parts.length > 0 ? parts.join(" \xB7 ") : void 0;
}
function formatEventTime(timestamp, zoom) {
  const date = new Date(timestamp);
  if (zoom === "day") {
    return new Intl.DateTimeFormat("de-DE", {
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }
  if (zoom === "week") {
    return new Intl.DateTimeFormat("de-DE", {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }
  if (zoom === "month") {
    return new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}
function activityColor(type) {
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

// src/views/activity-view.ts
var TYPE_CHIPS = [
  { label: "All", value: "all" },
  { label: "Notes", value: "note" },
  { label: "Tasks", value: "task" },
  { label: "Captures", value: "capture" },
  { label: "Canvas & snippets", value: "canvas" }
];
var ZOOM_WINDOW_MS = {
  day: 864e5,
  week: 7 * 864e5,
  month: 30 * 864e5,
  year: 365 * 864e5
};
var ActivityView = class extends import_obsidian.ItemView {
  hostEl = null;
  timeline = null;
  zoomEl = null;
  chipsEl = null;
  zoomChipsEl = null;
  folderInput = null;
  heatmapEl = null;
  barsEl = null;
  events = [];
  selectedChip = "all";
  folderFilter = "";
  zoom = ACTIVITY_VIEW.defaultZoom;
  constructor(leaf) {
    super(leaf);
  }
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
    this.zoomEl = createActivityHeader(this.contentEl, ACTIVITY_VIEW.displayText, this.zoom);
    const controls = this.contentEl.createDiv({ cls: "ote-activity-controls" });
    this.chipsEl = controls.createDiv({ cls: "ote-chips" });
    this.renderChips();
    this.zoomChipsEl = controls.createDiv({ cls: "ote-zoom-chips" });
    this.renderZoomChips();
    const actions = controls.createDiv({ cls: "ote-actions" });
    const noteButton = actions.createEl("button", { text: "New note" });
    noteButton.addEventListener("click", () => {
      void this.createNote();
    });
    const taskButton = actions.createEl("button", { text: "New task" });
    taskButton.addEventListener("click", () => {
      void this.createTask();
    });
    const folderWrap = controls.createDiv({ cls: "ote-folder-filter" });
    folderWrap.createSpan({ cls: "ote-filter-label", text: "Folder" });
    this.folderInput = folderWrap.createEl("input", {
      attr: { type: "text", placeholder: "path prefix" }
    });
    this.folderInput.addEventListener("input", () => {
      this.folderFilter = this.folderInput?.value.trim() ?? "";
      this.refresh();
    });
    this.heatmapEl = this.contentEl.createDiv({ cls: "ote-heatmap" });
    this.barsEl = this.contentEl.createDiv({ cls: "ote-bars" });
    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
    const timeline = createTimeline(this.hostEl, {
      emptyText: "No activity recorded yet."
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
    this.contentEl.empty();
  }
  async refresh() {
    this.events = await loadActivityEvents(this.app);
    if (this.zoomEl) {
      this.zoomEl.textContent = zoomLabel(this.zoom);
    }
    if (this.chipsEl) {
      this.renderChips();
    }
    if (this.zoomChipsEl) {
      this.renderZoomChips();
    }
    const filtered = this.filteredEvents();
    const visible = this.zoomedEvents(filtered);
    if (this.timeline) {
      this.timeline.setRows(activityRows(visible, this.zoom));
    }
    if (this.heatmapEl) {
      renderHeatmap(this.heatmapEl, filtered);
    }
    if (this.barsEl) {
      renderBars(this.barsEl, filtered);
    }
  }
  async createNote() {
    await composeNote(this.app, /* @__PURE__ */ new Date());
    await this.refresh();
  }
  async createTask() {
    await composeTask(this.app, /* @__PURE__ */ new Date());
    await this.refresh();
  }
  filteredEvents() {
    return this.events.filter((event) => {
      if (this.selectedChip !== "all" && this.selectedChip !== "canvas" && event.type !== this.selectedChip) {
        return false;
      }
      if (this.selectedChip === "canvas" && event.type !== "canvas" && event.type !== "snippet") {
        return false;
      }
      if (this.folderFilter && !(event.path ?? "").startsWith(this.folderFilter)) {
        return false;
      }
      return true;
    });
  }
  zoomedEvents(events) {
    if (events.length === 0) {
      return events;
    }
    const newest = events.reduce((max, event) => Math.max(max, event.timestamp), 0);
    const cutoff = newest - ZOOM_WINDOW_MS[this.zoom];
    return events.filter((event) => event.timestamp >= cutoff);
  }
  renderChips() {
    if (!this.chipsEl) {
      return;
    }
    this.chipsEl.empty();
    for (const chip of TYPE_CHIPS) {
      const button = this.chipsEl.createDiv({ cls: "ote-chip" });
      button.setText(chip.label);
      if (chip.value === this.selectedChip) {
        button.addClass("is-active");
      }
      button.addEventListener("click", () => {
        this.selectedChip = chip.value;
        this.refresh();
      });
    }
  }
  renderZoomChips() {
    if (!this.zoomChipsEl) {
      return;
    }
    this.zoomChipsEl.empty();
    for (const zoom of ["day", "week", "month", "year"]) {
      const button = this.zoomChipsEl.createDiv({ cls: "ote-chip" });
      button.setText(zoom.charAt(0).toUpperCase() + zoom.slice(1));
      if (zoom === this.zoom) {
        button.addClass("is-active");
      }
      button.addEventListener("click", () => {
        this.zoom = zoom;
        this.refresh();
      });
    }
  }
};

// src/views/goals-view.ts
var import_obsidian2 = require("obsidian");

// src/adapters/goals.ts
var STATUSES = [
  "geplant",
  "aktiv",
  "erreicht",
  "gef\xE4hrdet",
  "verworfen"
];
function colorForStatus(status) {
  if (status === "aktiv") {
    return "blue";
  }
  if (status === "erreicht") {
    return "green";
  }
  if (status === "gef\xE4hrdet") {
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
function parseGoalNote(note) {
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
  const end = kind === "point" ? start : rawEnd ?? start;
  if (end.getTime() < start.getTime()) {
    return null;
  }
  const status = parseStatus(frontmatter.status);
  return {
    path: note.path,
    title: note.basename,
    start,
    end,
    plannedEnd: parseGoalDate(frontmatter["plan-ende"]) ?? void 0,
    status,
    color: colorForStatus(status),
    kind,
    tags,
    showOnTimeline: true,
    categories: splitList(frontmatter.categories),
    dependsOn: splitList(frontmatter.voraussetzungen),
    precedes: splitList(frontmatter.precedes),
    follows: splitList(frontmatter.follows),
    lane: 0
  };
}
function isGoalPath(path, folder = "Ziele") {
  const prefix = normalizePath(folder).replace(/^\/+|\/+$/g, "");
  if (!prefix) {
    return true;
  }
  const normalized = normalizePath(path).replace(/^\/+/, "");
  return normalized === prefix || normalized.startsWith(`${prefix}/`);
}
function loadGoalSpans(app, folder = "Ziele") {
  const spans = [];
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
      frontmatter
    });
    if (span) {
      spans.push(span);
    }
  }
  return spans.sort(
    (left, right) => left.start.getTime() - right.start.getTime() || left.title.localeCompare(right.title)
  );
}
function parseStatus(value) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return STATUSES.find((status) => status === normalized) ?? "geplant";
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

// src/views/goals-render.ts
var PX_PER_BUCKET = 64;
var MIN_HEIGHT = 240;
var COLOR_VALUES = {
  gray: "var(--text-muted)",
  blue: "var(--color-blue)",
  green: "var(--color-green)",
  orange: "var(--color-orange)"
};
function renderGoals(parent, spans, zoom, eventsByGoal, onAxisClick) {
  parent.empty();
  const { from, to } = goalWindow(spans, zoom);
  const axis = generateBuckets(from, to, zoom);
  const height = Math.max(MIN_HEIGHT, axis.length * PX_PER_BUCKET);
  const timeline = createSpanTimeline(parent, {
    from,
    to,
    axis,
    height,
    emptyText: "No goals on the timeline yet.",
    onAxisClick
  });
  const lanes = assignLanes(spans);
  const conflicts = goalConflicts(spans);
  timeline.setSpans(
    spans.map(
      (span, index) => toRow(span, lanes[index] ?? 0, eventsByGoal?.get(span.path), conflicts.get(span.path))
    )
  );
}
function toRow(span, lane, events, conflictWith) {
  const dates = span.kind === "point" ? formatBucketLabel(span.start, "month") : `${formatBucketLabel(span.start, "month")} - ${formatBucketLabel(span.end, "month")}`;
  const tooltip = events && events.length > 0 ? `${span.title}
${events.map((event) => event.title).join("\n")}` : span.title;
  return {
    id: span.path,
    title: span.title,
    subtitle: `${dates} \xB7 ${span.status}`,
    tooltip,
    start: span.start,
    end: span.end,
    kind: span.kind,
    color: COLOR_VALUES[span.color],
    lane,
    plannedEnd: span.plannedEnd,
    plannedLabel: span.plannedEnd ? `Plan-Ende: ${formatBucketLabel(span.plannedEnd, "month")}` : void 0,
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

// src/views/goals-view.ts
var GoalsView = class extends import_obsidian2.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  hostEl = null;
  eventsEl = null;
  toggleEl = null;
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
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(GOALS_VIEW.defaultZoom)
    });
    this.toggleEl = header.createEl("button", {
      cls: "ote-toggle",
      text: this.toggleLabel()
    });
    this.toggleEl.addEventListener("click", () => {
      void this.toggleEvents();
    });
    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
    this.eventsEl = this.contentEl.createDiv({ cls: "ote-events-host" });
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      })
    );
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.refresh()));
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (isGoalPath(file.path) || isGoalPath(oldPath)) {
          this.refresh();
        }
      })
    );
    await this.refresh();
  }
  async onClose() {
    this.hostEl = null;
    this.eventsEl = null;
    this.toggleEl = null;
    this.contentEl.empty();
  }
  async createGoal(date) {
    await composeGoal(this.app, date);
    await this.refresh();
  }
  async refresh() {
    if (!this.hostEl || !this.eventsEl) {
      return;
    }
    this.hostEl.empty();
    this.eventsEl.empty();
    const spans = loadGoalSpans(this.app);
    const zoom = GOALS_VIEW.defaultZoom;
    const eventsByGoal = this.plugin.getShowEvents() ? await this.loadEventsByGoal(spans) : void 0;
    renderGoals(this.hostEl, spans, zoom, eventsByGoal, (date) => {
      const snapped = startOf(date, zoom);
      void this.createGoal(snapped);
    });
    if (this.toggleEl) {
      this.toggleEl.setText(this.toggleLabel());
    }
    if (this.plugin.getShowEvents()) {
      await this.renderEvents(spans);
    }
  }
  async toggleEvents() {
    await this.plugin.setShowEvents(!this.plugin.getShowEvents());
    await this.refresh();
  }
  toggleLabel() {
    return this.plugin.getShowEvents() ? "Events: on" : "Events: off";
  }
  async loadEventsByGoal(spans) {
    const events = await loadActivityEvents(this.app);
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
    const allEvents = await loadActivityEvents(this.app);
    const goalPaths = new Set(spans.map((span) => span.path));
    const goalEvents = allEvents.filter((event) => event.goalPath && goalPaths.has(event.goalPath)).sort((left, right) => left.timestamp - right.timestamp);
    const timeline = createTimeline(this.eventsEl, {
      emptyText: "No goal events yet."
    });
    timeline.setRows(
      goalEvents.map((event) => ({
        id: event.id,
        timeLabel: new Intl.DateTimeFormat("de-DE", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit"
        }).format(new Date(event.timestamp)),
        title: event.title,
        subtitle: event.excerpt ?? event.path,
        kind: "dot",
        color: "var(--text-muted)",
        lane: 0
      }))
    );
  }
};

// src/adapters/goal-watch.ts
var GoalWatcher = class {
  app;
  emit;
  snapshots = /* @__PURE__ */ new Map();
  ready = false;
  refs = [];
  constructor(app, emit) {
    this.app = app;
    this.emit = emit;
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
        if (!isGoalPath(file.path)) {
          return;
        }
        void this.handleChange(file);
      })
    });
    this.refs.push({
      offref: (ref) => this.app.vault.offref(ref),
      ref: this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path)) {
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
  seed() {
    if (this.ready) {
      return;
    }
    this.ready = true;
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isGoalPath(file.path)) {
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
    this.snapshots.set(file.path, current);
    if (!previous) {
      if (wasRecentlyComposed(file.path)) {
        return;
      }
      const meta2 = {};
      for (const key of ["status", "type", "color", "start-date", "end-date", "plan-ende", "showOnTimeline"]) {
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
          reason: "goal-created",
          meta: meta2
        })
      );
      return;
    }
    const meta = {};
    let statusChanged = false;
    let datesChanged = false;
    if (previous.status !== current.status) {
      statusChanged = true;
      meta.status_before = String(previous.status ?? "");
      meta.status_after = String(current.status ?? "");
    }
    if (previous["start-date"] !== current["start-date"]) {
      datesChanged = true;
      meta.start_date_before = String(previous["start-date"] ?? "");
      meta.start_date_after = String(current["start-date"] ?? "");
    }
    if (previous["end-date"] !== current["end-date"]) {
      datesChanged = true;
      meta.end_date_before = String(previous["end-date"] ?? "");
      meta.end_date_after = String(current["end-date"] ?? "");
    }
    if (previous["plan-ende"] !== current["plan-ende"]) {
      datesChanged = true;
      meta.plan_ende_before = String(previous["plan-ende"] ?? "");
      meta.plan_ende_after = String(current["plan-ende"] ?? "");
    }
    if (datesChanged && meta.plan_ende_before === void 0) {
      meta.plan_ende_before = String(previous["plan-ende"] ?? "");
      meta.plan_ende_after = String(current["plan-ende"] ?? "");
    }
    if (!statusChanged && !datesChanged) {
      return;
    }
    if (statusChanged) {
      const reached = current.status === "erreicht";
      const eventMeta = { ...meta };
      if (reached && current["plan-ende"] && current["end-date"]) {
        const planned = parseGoalDate(current["plan-ende"]);
        const actual = parseGoalDate(current["end-date"]);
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
          reason: reached ? "goal-reached" : "goal-status-changed",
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
          reason: "goal-replanned",
          meta: { ...meta }
        })
      );
    }
  }
};

// src/main.ts
var DEFAULT_SETTINGS = { showEvents: false };
var TimelinePlugin = class extends import_obsidian3.Plugin {
  settings = { ...DEFAULT_SETTINGS };
  goalWatcher = null;
  async onload() {
    await this.loadSettings();
    this.registerView(GOALS_VIEW.type, (leaf) => new GoalsView(leaf, this));
    this.registerView(ACTIVITY_VIEW.type, (leaf) => new ActivityView(leaf));
    this.addCommand({
      id: "open-goals-timeline",
      name: "Open Lebensziele timeline",
      callback: () => this.openView(GOALS_VIEW.type)
    });
    this.addCommand({
      id: "open-activity-timeline",
      name: "Open Activity timeline",
      callback: () => this.openView(ACTIVITY_VIEW.type)
    });
    this.addCommand({
      id: "refresh-activity-timeline",
      name: "Refresh Activity timeline",
      callback: () => {
        void this.refreshActivityViews();
      }
    });
    this.addCommand({
      id: "create-goal-at-today",
      name: "Create goal at today",
      callback: () => {
        void this.createGoalAtToday();
      }
    });
    this.addCommand({
      id: "create-task-at-today",
      name: "Create task at today",
      callback: () => {
        void this.createTaskAtToday();
      }
    });
    this.addCommand({
      id: "create-note-at-today",
      name: "Create note at today",
      callback: () => {
        void this.createNoteAtToday();
      }
    });
    this.addCommand({
      id: "log-sample-activity-event",
      name: "Log sample activity event",
      callback: () => {
        void this.logSampleActivity();
      }
    });
    this.addRibbonIcon(
      GOALS_VIEW.icon,
      "Open Lebensziele timeline",
      () => this.openView(GOALS_VIEW.type)
    );
    this.addRibbonIcon(
      ACTIVITY_VIEW.icon,
      "Open Activity timeline",
      () => this.openView(ACTIVITY_VIEW.type)
    );
    this.goalWatcher = new GoalWatcher(this.app, async (event) => {
      await appendActivityEvent(this.app, event);
      await this.refreshActivityViews();
    });
    this.goalWatcher.start();
    this.addSettingTab(new TimelineSettingTab(this.app, this));
  }
  getShowEvents() {
    return this.settings.showEvents;
  }
  async setShowEvents(value) {
    this.settings.showEvents = value;
    await this.saveData(this.settings);
    await this.refreshGoalViews();
  }
  async refreshGoalViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(GOALS_VIEW.type)) {
      const view = leaf.view;
      if (view instanceof GoalsView) {
        await view.refresh();
      }
    }
  }
  async loadSettings() {
    const data = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
  }
  onunload() {
    this.goalWatcher?.stop();
    this.goalWatcher = null;
    this.app.workspace.detachLeavesOfType(GOALS_VIEW.type);
    this.app.workspace.detachLeavesOfType(ACTIVITY_VIEW.type);
  }
  async openView(type) {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
  async refreshActivityViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(ACTIVITY_VIEW.type)) {
      const view = leaf.view;
      if (view instanceof ActivityView) {
        await view.refresh();
      }
    }
  }
  async createGoalAtToday() {
    await composeGoal(this.app, /* @__PURE__ */ new Date());
    await this.refreshGoalViews();
  }
  async createTaskAtToday() {
    await composeTask(this.app, /* @__PURE__ */ new Date());
    await this.refreshActivityViews();
  }
  async createNoteAtToday() {
    await composeNote(this.app, /* @__PURE__ */ new Date());
    await this.refreshActivityViews();
  }
  async logSampleActivity() {
    const samples = [
      {
        type: "note",
        origin: "core",
        title: "Created note: Lebensziele",
        path: "Ziele/Beispielziel - Studium.md",
        excerpt: "New goal note."
      },
      {
        type: "task",
        origin: "tasks",
        title: "Task completed",
        path: "TaskNotes/Tasks/Beispieltask.md"
      },
      {
        type: "capture",
        origin: "clippings",
        title: "Captured article",
        path: "Clippings/Example.md",
        excerpt: "Saved for later."
      },
      {
        type: "canvas",
        origin: "core",
        title: "Updated canvas",
        path: "Media/Map.canvas"
      }
    ];
    for (const sample of samples) {
      await appendActivityEvent(this.app, sample);
    }
    await this.refreshActivityViews();
  }
};
var TimelineSettingTab = class extends import_obsidian3.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian3.Setting(containerEl).setName("Show event lane in Lebensziele").setDesc("Render goal-related events as points below the spans.").addToggle(
      (toggle) => toggle.setValue(this.plugin.getShowEvents()).onChange(async (value) => {
        await this.plugin.setShowEvents(value);
      })
    );
  }
};
