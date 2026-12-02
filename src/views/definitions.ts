import { UI_TEXT } from "../engine/strings.ts";
import type { ViewDefinition } from "./view-definition";

export const GOALS_VIEW: ViewDefinition = {
  type: "ote-goals-view",
  displayText: UI_TEXT.goalsView,
  icon: "target",
  defaultZoom: "year",
  openLabel: UI_TEXT.commands.openGoals,
  openCommandId: "open-goals-timeline",
  load: () => import("./goals-view"),
};

export const ACTIVITY_VIEW: ViewDefinition = {
  type: "ote-activity-view",
  displayText: UI_TEXT.activityView,
  icon: "activity",
  defaultZoom: "week",
  openLabel: UI_TEXT.commands.openActivity,
  openCommandId: "open-activity-timeline",
  refreshCommand: {
    id: "refresh-activity-timeline",
    label: UI_TEXT.commands.refreshActivity,
  },
  load: () => import("./activity-view"),
};

export const VIEW_DEFINITIONS: readonly ViewDefinition[] = [
  GOALS_VIEW,
  ACTIVITY_VIEW,
];

export type { ViewDefinition } from "./view-definition";
