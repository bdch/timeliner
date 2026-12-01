import {
  parseGoalNote,
  type TimelineSpan,
} from "../../src/adapters/goals";
import { createActivityEvent } from "../../src/adapters/activity";
import { createGoalsHeader, renderGoals } from "../../src/views/goals-render";
import {
  activityRows,
  createActivityHeader,
  renderBars,
  renderHeatmap,
} from "../../src/views/activity-render";
import { GOALS_VIEW, ACTIVITY_VIEW } from "../../src/views/definitions";
import { createTimeline } from "../../src/engine/render";
import { zoomLabel } from "../../src/engine/time-axis";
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

    createActivityHeader(main, ACTIVITY_VIEW.displayText, ACTIVITY_VIEW.defaultZoom);

    const controls = main.createDiv({ cls: "ote-activity-controls" });
    const chips = controls.createDiv({ cls: "ote-chips" });
    for (const label of ["All", "Notes", "Tasks", "Captures", "Canvas & snippets"]) {
      const chip = chips.createDiv({ cls: "ote-chip" });
      chip.textContent = label;
      if (label === "All") {
        chip.addClass("is-active");
      }
    }

    const zoomChips = controls.createDiv({ cls: "ote-zoom-chips" });
    for (const label of ["Day", "Week", "Month", "Year"]) {
      const chip = zoomChips.createDiv({ cls: "ote-chip" });
      chip.textContent = label;
      if (label === "Week") {
        chip.addClass("is-active");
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
        reason: "note-edited",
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
        reason: "task-completed",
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
    timeline.setRows(activityRows(events));

    document.body.dataset.spans = String(events.length);
  } else {
    app.addClass("ote-view", "ote-goals-view");
    createGoalsHeader(app, GOALS_VIEW.displayText, GOALS_VIEW.defaultZoom);

    const host = app.createDiv({ cls: "ote-timeline-host" });
    let spans = state === "empty" ? [] : await loadFixtureSpans();

    if (state === "point") {
      spans = spans.filter((span) => span.kind === "point");
    }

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
