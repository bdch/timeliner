import {
  parseGoalNote,
  type TimelineSpan,
} from "../../src/adapters/goals";
import { createGoalsHeader, renderGoals } from "../../src/views/goals-render";
import { GOALS_VIEW } from "../../src/views/definitions";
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

  app.addClass("ote-view", "ote-goals-view");
  createGoalsHeader(app, GOALS_VIEW.displayText, GOALS_VIEW.defaultZoom);

  const host = app.createDiv({ cls: "ote-timeline-host" });
  const state = new URLSearchParams(location.search).get("state") ?? "goals";
  let spans = state === "empty" ? [] : await loadFixtureSpans();

  if (state === "point") {
    spans = spans.filter((span) => span.kind === "point");
  }

  renderGoals(host, spans, GOALS_VIEW.defaultZoom);

  document.body.dataset.spans = String(spans.length);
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
