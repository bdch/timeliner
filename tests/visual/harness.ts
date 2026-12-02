import {
  parseGoalNote,
  type TimelineSpan,
} from "../../src/adapters/goals";
import { createActivityEvent } from "../../src/adapters/activity";
import { renderGoals } from "../../src/views/goals-render";
import { createGoalsControls } from "../../src/views/goals-controls";
import {
  activityGroups,
  createActivityHeader,
  renderBars,
  renderHeatmap,
} from "../../src/views/activity-render";
import { GOALS_VIEW, ACTIVITY_VIEW } from "../../src/views/definitions";
import { createTimeline } from "../../src/engine/render";
import { installObsidianDom } from "./dom";

interface FixtureGoal {
  readonly path: string;
  readonly basename: string;
  readonly frontmatter: Record<string, unknown>;
}

installObsidianDom();

async function main(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) {
    throw new Error("Missing #app element");
  }

  const state = new URLSearchParams(location.search).get("state") ?? "goals";

  if (state === "activity") {
    app.addClass("ote-view", "ote-activity-view");

    const layout = app.createDiv({ cls: "ote-activity-layout" });
    const main = layout.createDiv({ cls: "ote-activity-main" });
    const sidebar = layout.createDiv({ cls: "ote-activity-sidebar" });

    createActivityHeader(main, ACTIVITY_VIEW.displayText);

    const controls = main.createDiv({ cls: "ote-activity-controls" });
    const chips = controls.createDiv({ cls: "ote-chips" });
    for (const label of ["All", "Notes", "Tasks", "Captures", "Canvas & snippets"]) {
      const chip = chips.createEl("button", { cls: "ote-chip", text: label });
      chip.setAttribute("type", "button");
      chip.setAttribute("aria-pressed", String(label === "All"));
      if (label === "All") {
        chip.addClass("is-active");
      }
    }

    const zoomControl = controls.createDiv({ cls: "ote-segmented" });
    zoomControl.setAttribute("role", "group");
    zoomControl.setAttribute("aria-label", "Zoom");
    for (const label of ["Day", "Week", "Month", "Year"]) {
      const segment = zoomControl.createEl("button", {
        cls: "ote-segment",
        text: label,
      });
      segment.setAttribute("type", "button");
      segment.setAttribute("aria-pressed", String(label === "Week"));
      if (label === "Week") {
        segment.addClass("is-active");
      }
    }

    const heatmapEl = sidebar.createDiv({ cls: "ote-heatmap" });
    const barsEl = sidebar.createDiv({ cls: "ote-bars" });

    const folderWrap = sidebar.createDiv({ cls: "ote-folder-filter" });
    folderWrap.createDiv({ cls: "ote-filter-label", text: "Folder" });
    const folderSelect = folderWrap.createEl("select", { cls: "dropdown" });
    folderSelect.createEl("option", { text: "All folders", attr: { value: "" } });
    for (const folder of ["Clippings", "Media", "Notes", "TaskNotes"]) {
      folderSelect.createEl("option", { text: folder, attr: { value: folder } });
    }

    const host = main.createDiv({ cls: "ote-timeline-host" });

    const now = Date.now();
    const events = [
      createActivityEvent({
        type: "note",
        origin: "core",
        title: "Note A",
        path: "Notes/A.md",
        timestamp: now - 1000,
        action: "edited",
        changes: 3,
        excerpt:
          "The first line of the edited section shows here, with the changed text visible in context.",
      }),
      createActivityEvent({
        type: "task",
        origin: "tasks",
        title: "Task B",
        path: "TaskNotes/Tasks/B.md",
        timestamp: now - 2000,
        action: "completed",
      }),
      createActivityEvent({
        type: "capture",
        origin: "clippings",
        title: "Capture C",
        path: "Clippings/C.md",
        timestamp: now - 3000,
        excerpt:
          "Highlighted excerpt from the page: the opening sentence of the clipped passage appears here as it was saved.",
      }),
      createActivityEvent({
        type: "canvas",
        origin: "core",
        title: "Canvas D",
        path: "Media/Map.canvas",
        timestamp: now - 4000,
      }),
    ];

    renderHeatmap(heatmapEl, events);
    renderBars(barsEl, events);

    const timeline = createTimeline(host, { emptyText: "No activity recorded yet." });
    timeline.setGroups(activityGroups(events));

    document.body.dataset.spans = String(events.length);
  } else {
    app.addClass("ote-view", "ote-goals-view");

    let spans = state === "empty" ? [] : await loadFixtureSpans();

    if (state === "point") {
      spans = spans.filter((span) => span.kind === "point");
    }

    const header = app.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: GOALS_VIEW.displayText });

    const categories = [
      ...new Set(spans.flatMap((span) => span.categories)),
    ].sort((left, right) => left.localeCompare(right));

    createGoalsControls(
      app,
      {
        zoom: GOALS_VIEW.defaultZoom,
        status: "all",
        color: "all",
        category: "all",
        categories,
        eventsOn: false,
      },
      {
        onZoom: () => {},
        onStatus: () => {},
        onColor: () => {},
        onCategory: () => {},
        onToggleEvents: () => {},
      },
    );

    const host = app.createDiv({ cls: "ote-timeline-host" });
    renderGoals(host, spans, GOALS_VIEW.defaultZoom);
    document.body.dataset.spans = String(spans.length);
  }

  document.body.dataset.ready = "true";
}

async function loadFixtureSpans(): Promise<TimelineSpan[]> {
  const response = await fetch("/fixtures.json");

  if (!response.ok) {
    throw new Error(`Unable to load fixtures: ${response.status}`);
  }

  const goals = (await response.json()) as FixtureGoal[];

  return goals
    .map((goal) => parseGoalNote(goal))
    .filter((span): span is TimelineSpan => span !== null)
    .sort(
      (left, right) =>
        left.start.getTime() - right.start.getTime() ||
        left.title.localeCompare(right.title),
    );
}

void main();
