import type TimelinePlugin from "../main";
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


