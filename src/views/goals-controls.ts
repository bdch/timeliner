import {
  GOAL_COLORS,
  GOAL_STATUSES,
  type GoalColor,
  type GoalStatus,
} from "../adapters/goals";
import { UI_TEXT, goalStatusLabel } from "../engine/strings.ts";
import { ZOOM_LEVELS, zoomLabel, type Zoom } from "../engine/time-axis";
import {
  createChoiceButton,
  createFilterSelect,
  fillSelect,
  setChoiceState,
  type SelectOption,
} from "./controls";

const FILTER_STATUSES: readonly GoalStatus[] = [...GOAL_STATUSES, "unknown"];

export interface GoalsControlsState {
  readonly zoom: Zoom;
  readonly status: GoalStatus | "all";
  readonly color: GoalColor | "all";
  readonly category: string;
  readonly categories: readonly string[];
  readonly eventsOn: boolean;
}

export interface GoalsControlsHandlers {
  onZoom(zoom: Zoom): void;
  onStatus(status: GoalStatus | "all"): void;
  onColor(color: GoalColor | "all"): void;
  onCategory(category: string): void;
  onToggleEvents(): void;
}

export interface GoalsControlsHandle {
  update(state: GoalsControlsState): void;
}

export function createGoalsControls(
  parent: HTMLElement,
  initial: GoalsControlsState,
  handlers: GoalsControlsHandlers,
): GoalsControlsHandle {
  const bar = parent.createDiv({ cls: "ote-goals-controls" });

  const statusSelect = createFilterSelect(
    bar,
    "status",
    UI_TEXT.filters.status,
    [
      { value: "all", label: UI_TEXT.filters.allStatuses },
      ...FILTER_STATUSES.map((status) => ({
        value: status,
        label: goalStatusLabel(status),
      })),
    ],
    initial.status,
    (value) =>
      handlers.onStatus(value === "all" ? "all" : (value as GoalStatus)),
  );

  const colorSelect = createFilterSelect(
    bar,
    "color",
    UI_TEXT.filters.color,
    [
      { value: "all", label: UI_TEXT.filters.allColors },
      ...GOAL_COLORS.map((color) => ({
        value: color,
        label: UI_TEXT.colors[color] ?? color,
      })),
    ],
    initial.color,
    (value) => handlers.onColor(value === "all" ? "all" : (value as GoalColor)),
  );

  let categories = initial.categories;
  const categorySelect = createFilterSelect(
    bar,
    "category",
    UI_TEXT.filters.category,
    categoryOptions(categories),
    initial.category,
    handlers.onCategory,
  );

  const zoomGroup = bar.createDiv({ cls: "ote-segmented" });
  zoomGroup.setAttribute("role", "group");
  zoomGroup.setAttribute("aria-label", UI_TEXT.zoom);
  const zoomButtons = new Map<Zoom, HTMLButtonElement>();

  for (const zoom of ZOOM_LEVELS) {
    zoomButtons.set(
      zoom,
      createChoiceButton(zoomGroup, "ote-segment", zoomLabel(zoom), () =>
        handlers.onZoom(zoom),
      ),
    );
  }

  const eventsButton = bar.createEl("button", { cls: "ote-toggle" });
  eventsButton.addEventListener("click", handlers.onToggleEvents);

  const update = (state: GoalsControlsState): void => {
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

    eventsButton.textContent = state.eventsOn
      ? UI_TEXT.goals.eventsOn
      : UI_TEXT.goals.eventsOff;
  };

  update(initial);

  return { update };
}

function categoryOptions(categories: readonly string[]): SelectOption[] {
  return [
    { value: "all", label: UI_TEXT.filters.allCategories },
    ...categories.map((category) => ({
      value: category,
      label: categoryLabel(category),
    })),
  ];
}

function categoryLabel(category: string): string {
  return category.replace(/^\[\[/, "").replace(/\]\]$/, "");
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}
