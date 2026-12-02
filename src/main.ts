import { Plugin } from "obsidian";
import { appendActivityEvent } from "./adapters/activity";
import { GoalWatcher } from "./adapters/goal-watch";
import { registerCommands } from "./plugin/commands";
import {
  DEFAULT_SETTINGS,
  TimelineSettingTab,
  type TimelineSettings,
} from "./plugin/settings";
import { refreshViews, registerViews } from "./plugin/views";
import { ACTIVITY_VIEW, GOALS_VIEW, VIEW_DEFINITIONS } from "./views/definitions";

export default class TimelinePlugin extends Plugin {
  settings: TimelineSettings = { ...DEFAULT_SETTINGS };
  private goalWatcher: GoalWatcher | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    await registerViews(this);
    registerCommands(this);

    this.goalWatcher = new GoalWatcher(this.app, async (event) => {
      await appendActivityEvent(this.app, event);
      await refreshViews(this, ACTIVITY_VIEW.type);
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
    await refreshViews(this, GOALS_VIEW.type);
  }

  private async loadSettings(): Promise<void> {
    const data = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
  }

  onunload(): void {
    this.goalWatcher?.stop();
    this.goalWatcher = null;

    for (const definition of VIEW_DEFINITIONS) {
      this.app.workspace.detachLeavesOfType(definition.type);
    }
  }
}
