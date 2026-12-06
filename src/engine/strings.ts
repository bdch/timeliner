export const UI_TEXT = {
  goalsView: "Goals",
  activityView: "Activity",
  commands: {
    openGoals: "Open Goals timeline",
    openActivity: "Open Activity timeline",
    refreshActivity: "Refresh Activity timeline",
    createGoal: "Create goal at today",
    createTask: "Create task at today",
    createNote: "Create note at today",
    logSample: "Log sample activity event",
  },
  settings: {
    eventLane: "Show event lane in Goals",
    eventLaneDesc: "Render goal-related events as points below the spans.",
  },
  goals: {
    eventsOn: "Events: on",
    eventsOff: "Events: off",
    empty: "No goals on the timeline yet.",
    emptyEvents: "No goal events yet.",
    plannedEnd: "Planned end",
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
    "gefährdet": "At risk",
    abandoned: "Abandoned",
    verworfen: "Abandoned",
    unknown: "Unknown",
  } as Record<string, string>,
  colors: {
    gray: "Gray",
    blue: "Blue",
    green: "Green",
    orange: "Orange",
    red: "Red",
  } as Record<string, string>,
  filters: {
    status: "Status",
    color: "Color",
    category: "Category",
    allStatuses: "All statuses",
    allColors: "All colors",
    allCategories: "All categories",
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
    heatmapTitle: (weeks: number): string => `Activity \u00b7 last ${weeks} weeks`,
  },
  conflicts: {
    marker: (names: string): string => `Conflict: ${names}`,
    startsBefore: (names: string): string => `Conflict: starts before ${names}`,
  },
} as const;

export function goalStatusLabel(status: string): string {
  const normalized = status.normalize("NFC").trim().toLowerCase();

  return Object.hasOwn(UI_TEXT.statusLabels, normalized)
    ? (UI_TEXT.statusLabels[normalized] ?? status)
    : status;
}
