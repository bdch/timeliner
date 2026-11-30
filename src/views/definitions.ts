import type { Zoom } from "../engine/time-axis";

export interface ViewDefinition {
  readonly type: string;
  readonly displayText: string;
  readonly icon: string;
  readonly defaultZoom: Zoom;
}

export const GOALS_VIEW: ViewDefinition = {
  type: "ote-goals-view",
  displayText: "Lebensziele",
  icon: "target",
  defaultZoom: "year",
};

export const ACTIVITY_VIEW: ViewDefinition = {
  type: "ote-activity-view",
  displayText: "Activity",
  icon: "activity",
  defaultZoom: "week",
};

export const VIEW_DEFINITIONS: readonly ViewDefinition[] = [GOALS_VIEW, ACTIVITY_VIEW];
