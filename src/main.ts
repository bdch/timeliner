import { Plugin, PluginSettingTab, Setting, WorkspaceLeaf } from "obsidian";
import { ACTIVITY_VIEW, GOALS_VIEW } from "./views/definitions";
import { ActivityView } from "./views/activity-view";
import { GoalsView } from "./views/goals-view";
import { appendActivityEvent } from "./adapters/activity";
import { composeGoal, composeNote, composeTask } from "./adapters/compose";
import { GoalWatcher } from "./adapters/goal-watch";
import { UI_TEXT } from "./engine/strings.ts";

export interface TimelineSettings {
  showEvents: boolean;
}

const DEFAULT_SETTINGS: TimelineSettings = { showEvents: false };

export default class TimelinePlugin extends Plugin {
  settings: TimelineSettings = { ...DEFAULT_SETTINGS };
  private goalWatcher: GoalWatcher | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(GOALS_VIEW.type, (leaf: WorkspaceLeaf) => new GoalsView(leaf, this));
    this.registerView(ACTIVITY_VIEW.type, (leaf: WorkspaceLeaf) => new ActivityView(leaf));

    this.addCommand({
      id: "open-goals-timeline",
      name: UI_TEXT.commands.openGoals,
      callback: () => this.openView(GOALS_VIEW.type),
    });

    this.addCommand({
      id: "open-activity-timeline",
      name: UI_TEXT.commands.openActivity,
      callback: () => this.openView(ACTIVITY_VIEW.type),
    });

    this.addCommand({
      id: "refresh-activity-timeline",
      name: UI_TEXT.commands.refreshActivity,
      callback: () => {
        void this.refreshActivityViews();
      },
    });

    this.addCommand({
      id: "create-goal-at-today",
      name: UI_TEXT.commands.createGoal,
      callback: () => {
        void this.createGoalAtToday();
      },
    });

    this.addCommand({
      id: "create-task-at-today",
      name: UI_TEXT.commands.createTask,
      callback: () => {
        void this.createTaskAtToday();
      },
    });

    this.addCommand({
      id: "create-note-at-today",
      name: UI_TEXT.commands.createNote,
      callback: () => {
        void this.createNoteAtToday();
      },
    });

    this.addCommand({
      id: "log-sample-activity-event",
      name: UI_TEXT.commands.logSample,
      callback: () => {
        void this.logSampleActivity();
      },
    });

    this.addRibbonIcon(GOALS_VIEW.icon, UI_TEXT.commands.openGoals, () =>
      this.openView(GOALS_VIEW.type),
    );

    this.addRibbonIcon(ACTIVITY_VIEW.icon, UI_TEXT.commands.openActivity, () =>
      this.openView(ACTIVITY_VIEW.type),
    );

    this.goalWatcher = new GoalWatcher(this.app, async (event) => {
      await appendActivityEvent(this.app, event);
      await this.refreshActivityViews();
    });
    this.goalWatcher.start();

    this.addSettingTab(new TimelineSettingTab(this.app, this));
  }

  getShowEvents(): boolean {
    return this.settings.showEvents;
  }

  async setShowEvents(value: boolean): Promise<void> {
    this.settings.showEvents = value;
    await this.saveData(this.settings);
    await this.refreshGoalViews();
  }

  private async refreshGoalViews(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(GOALS_VIEW.type)) {
      const view = leaf.view;
      if (view instanceof GoalsView) {
        await view.refresh();
      }
    }
  }

  private async loadSettings(): Promise<void> {
    const data = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
  }

  onunload(): void {
    this.goalWatcher?.stop();
    this.goalWatcher = null;
    this.app.workspace.detachLeavesOfType(GOALS_VIEW.type);
    this.app.workspace.detachLeavesOfType(ACTIVITY_VIEW.type);
  }

  private async openView(type: string): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }

  private async refreshActivityViews(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(ACTIVITY_VIEW.type)) {
      const view = leaf.view;

      if (view instanceof ActivityView) {
        await view.refresh();
      }
    }
  }

  private async createGoalAtToday(): Promise<void> {
    await composeGoal(this.app, new Date());
    await this.refreshGoalViews();
  }

  private async createTaskAtToday(): Promise<void> {
    await composeTask(this.app, new Date());
    await this.refreshActivityViews();
  }

  private async createNoteAtToday(): Promise<void> {
    await composeNote(this.app, new Date());
    await this.refreshActivityViews();
  }

  private async logSampleActivity(): Promise<void> {
    const samples = [
      {
        type: "note" as const,
        origin: "core",
        title: "Created note: Goals",
        path: "Goals/Example goal - Studies.md",
        excerpt: "New goal note.",
        action: "created" as const,
      },
      {
        type: "task" as const,
        origin: "tasks",
        title: "Task completed",
        path: "TaskNotes/Tasks/Example task.md",
        action: "completed" as const,
      },
      {
        type: "capture" as const,
        origin: "clippings",
        title: "Captured article",
        path: "Clippings/Example.md",
        excerpt: "Saved for later.",
        action: "captured" as const,
      },
      {
        type: "canvas" as const,
        origin: "core",
        title: "Updated canvas",
        path: "Media/Map.canvas",
        action: "edited" as const,
      },
    ];

    for (const sample of samples) {
      await appendActivityEvent(this.app, sample);
    }

    await this.refreshActivityViews();
  }
}

class TimelineSettingTab extends PluginSettingTab {
  constructor(app: any, private readonly plugin: TimelinePlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(UI_TEXT.settings.eventLane)
      .setDesc(UI_TEXT.settings.eventLaneDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.getShowEvents())
          .onChange(async (value) => {
            await this.plugin.setShowEvents(value);
          }),
      );
  }
}
