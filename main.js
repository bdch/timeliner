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

// src/engine/time-axis.ts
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
var GoalsView = class extends import_obsidian2.ItemView {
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
    const header = this.contentEl.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: GOALS_VIEW.displayText });
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(GOALS_VIEW.defaultZoom)
    });
    const timeline = createTimeline(this.contentEl, {
      emptyText: "No goals on the timeline yet."
    });
    timeline.setRows([]);
  }
  async onClose() {
    this.contentEl.empty();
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
