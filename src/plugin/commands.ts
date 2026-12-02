import type TimelinePlugin from "../main";
import { appendActivityEvent } from "../adapters/activity";
import { composeGoal, composeNote, composeTask } from "../adapters/compose";
import { UI_TEXT } from "../engine/strings.ts";
import { ACTIVITY_VIEW, GOALS_VIEW, VIEW_DEFINITIONS } from "../views/definitions";
import { openView, refreshViews } from "./views";

export function registerCommands(plugin: TimelinePlugin): void {
  for (const definition of VIEW_DEFINITIONS) {
    plugin.addCommand({
      id: definition.openCommandId,
      name: definition.openLabel,
      callback: () => {
        void openView(plugin, definition.type);
      },
    });

    if (definition.refreshCommand) {
      const { id, label } = definition.refreshCommand;
      plugin.addCommand({
        id,
        name: label,
        callback: () => {
          void refreshViews(plugin, definition.type);
        },
      });
    }
  }

  plugin.addCommand({
    id: "create-goal-at-today",
    name: UI_TEXT.commands.createGoal,
    callback: () => {
      void createGoalAtToday(plugin);
    },
  });

  plugin.addCommand({
    id: "create-task-at-today",
    name: UI_TEXT.commands.createTask,
    callback: () => {
      void createTaskAtToday(plugin);
    },
  });

  plugin.addCommand({
    id: "create-note-at-today",
    name: UI_TEXT.commands.createNote,
    callback: () => {
      void createNoteAtToday(plugin);
    },
  });

  plugin.addCommand({
    id: "log-sample-activity-event",
    name: UI_TEXT.commands.logSample,
    callback: () => {
      void logSampleActivity(plugin);
    },
  });
}

async function createGoalAtToday(plugin: TimelinePlugin): Promise<void> {
  await composeGoal(
    plugin.app,
    new Date(),
    plugin.getGoalConfig(),
    (event) => plugin.recordActivity(event),
  );
  await refreshViews(plugin, GOALS_VIEW.type);
}

async function createTaskAtToday(plugin: TimelinePlugin): Promise<void> {
  await composeTask(
    plugin.app,
    new Date(),
    plugin.getSettings().taskFolder,
    (event) => plugin.recordActivity(event),
  );
  await refreshViews(plugin, ACTIVITY_VIEW.type);
}

async function createNoteAtToday(plugin: TimelinePlugin): Promise<void> {
  await composeNote(
    plugin.app,
    new Date(),
    plugin.getSettings().noteFolder,
    (event) => plugin.recordActivity(event),
  );
  await refreshViews(plugin, ACTIVITY_VIEW.type);
}

async function logSampleActivity(plugin: TimelinePlugin): Promise<void> {
  const settings = plugin.getSettings();
  const samples = [
    {
      type: "note" as const,
      origin: "core",
      title: "Created note: Goals",
      path: `${settings.goalFolder}/Example goal - Studies.md`,
      excerpt: "New goal note.",
      action: "created" as const,
    },
    {
      type: "task" as const,
      origin: "tasks",
      title: "Task completed",
      path: `${settings.taskFolder}/Example task.md`,
      action: "completed" as const,
    },
    {
      type: "capture" as const,
      origin: "clippings",
      title: "Captured article",
      path: `${settings.noteFolder}/Example capture.md`,
      excerpt: "Saved for later.",
      action: "captured" as const,
    },
    {
      type: "canvas" as const,
      origin: "core",
      title: "Updated canvas",
      path: `${settings.noteFolder}/Example canvas.canvas`,
      action: "edited" as const,
    },
  ];

  for (const sample of samples) {
    await appendActivityEvent(
      plugin.app,
      sample,
      plugin.getActivityLogPath(),
    );
  }

  await refreshViews(plugin, ACTIVITY_VIEW.type);
}
