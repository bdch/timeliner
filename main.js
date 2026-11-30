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
      segment.setAttribute("title", span.title);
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

// src/views/activity-view.ts
var ActivityView = class extends import_obsidian.ItemView {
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
    const header = this.contentEl.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: ACTIVITY_VIEW.displayText });
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(ACTIVITY_VIEW.defaultZoom)
    });
    const timeline = createTimeline(this.contentEl, {
      emptyText: "No activity recorded yet."
    });
    timeline.setRows([]);
  }
  async onClose() {
    this.contentEl.empty();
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
function createGoalsHeader(parent, displayText, zoom) {
  const header = parent.createDiv({ cls: "ote-header" });
  header.createEl("h2", { text: displayText });
  header.createSpan({ cls: "ote-zoom", text: zoomLabel(zoom) });
}
function renderGoals(parent, spans, zoom) {
  parent.empty();
  const { from, to } = goalWindow(spans, zoom);
  const axis = generateBuckets(from, to, zoom);
  const height = Math.max(MIN_HEIGHT, axis.length * PX_PER_BUCKET);
  const timeline = createSpanTimeline(parent, {
    from,
    to,
    axis,
    height,
    emptyText: "No goals on the timeline yet."
  });
  const lanes = assignLanes(spans);
  timeline.setSpans(spans.map((span, index) => toRow(span, lanes[index] ?? 0)));
}
function toRow(span, lane) {
  const dates = span.kind === "point" ? formatBucketLabel(span.start, "month") : `${formatBucketLabel(span.start, "month")} - ${formatBucketLabel(span.end, "month")}`;
  return {
    id: span.path,
    title: span.title,
    subtitle: `${dates} \xB7 ${span.status}`,
    start: span.start,
    end: span.end,
    kind: span.kind,
    color: COLOR_VALUES[span.color],
    lane,
    plannedEnd: span.plannedEnd,
    plannedLabel: span.plannedEnd ? `Plan-Ende: ${formatBucketLabel(span.plannedEnd, "month")}` : void 0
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
  hostEl = null;
  constructor(leaf) {
    super(leaf);
  }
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
    createGoalsHeader(
      this.contentEl,
      GOALS_VIEW.displayText,
      GOALS_VIEW.defaultZoom
    );
    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });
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
    this.refresh();
  }
  async onClose() {
    this.hostEl = null;
    this.contentEl.empty();
  }
  refresh() {
    if (!this.hostEl) {
      return;
    }
    renderGoals(this.hostEl, loadGoalSpans(this.app), GOALS_VIEW.defaultZoom);
  }
};

// src/main.ts
var TimelinePlugin = class extends import_obsidian3.Plugin {
  async onload() {
    this.registerView(GOALS_VIEW.type, (leaf) => new GoalsView(leaf));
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
  }
  onunload() {
    this.app.workspace.detachLeavesOfType(GOALS_VIEW.type);
    this.app.workspace.detachLeavesOfType(ACTIVITY_VIEW.type);
  }
  async openView(type) {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
};
