import { Plugin } from "obsidian";
import {
  activityLogPath,
  appendActivityEvent,
  type ActivityEventInput,
} from "./adapters/activity";
import { GoalWatcher } from "./adapters/goal-watch";
import type { GoalConfig } from "./adapters/goals";
import type { Zoom } from "./engine/time-axis";
import { registerCommands } from "./plugin/commands";
import {
  DEFAULT_SETTINGS,
  goalConfigFromSettings,
  localeFromSettings,
  normalizeSettings,
  type TimelineSettings,
} from "./plugin/config";
import { TimelineSettingTab } from "./plugin/settings";
import { refreshViews, registerViews } from "./plugin/views";
import { ACTIVITY_VIEW, VIEW_DEFINITIONS } from "./views/definitions";

export default class TimelinePlugin extends Plugin {
  settings: TimelineSettings = { ...DEFAULT_SETTINGS };
  private goalWatcher: GoalWatcher | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    await registerViews(this);
    registerCommands(this);

    this.goalWatcher = this.createWatcher();
    this.goalWatcher.start();

    this.addSettingTab(new TimelineSettingTab(this.app, this));
  }

  getSettings(): TimelineSettings {
    return this.settings;
  }

  getShowEvents(): boolean {
    return this.settings.showEvents;
  }

  getGoalZoom(): Zoom {
    return this.settings.defaultZoom;
  }

  getLocale(): string {
    return localeFromSettings(this.settings);
  }

  getGoalConfig(): GoalConfig {
    return goalConfigFromSettings(this.settings);
  }

  getActivityLogPath(): string {
    return activityLogPath(this.app, this.manifest.id);
  }

  async recordActivity(input: ActivityEventInput): Promise<void> {
    await appendActivityEvent(this.app, input, this.getActivityLogPath());
  }

  async updateSettings(
    patch: Partial<TimelineSettings>,
    options: { reloadWatcher?: boolean } = {},
  ): Promise<void> {
    this.settings = normalizeSettings({ ...this.settings, ...patch });
    await this.saveData(this.settings);

    if ("goalFolder" in patch && options.reloadWatcher !== false) {
      this.goalWatcher?.reload();
    }

    const zoom =
      "defaultZoom" in patch ? this.settings.defaultZoom : undefined;

    for (const definition of VIEW_DEFINITIONS) {
      await refreshViews(this, definition.type, zoom);
    }
  }

  async setShowEvents(value: boolean): Promise<void> {
    await this.updateSettings({ showEvents: value });
  }

  private createWatcher(): GoalWatcher {
    return new GoalWatcher(
      this.app,
      async (event) => {
        await this.recordActivity(event);
        await refreshViews(this, ACTIVITY_VIEW.type);
      },
      () => this.getGoalConfig(),
    );
  }

  private async loadSettings(): Promise<void> {
    this.settings = normalizeSettings(await this.loadData());
  }

  onunload(): void {
    this.goalWatcher?.stop();
    this.goalWatcher = null;

    for (const definition of VIEW_DEFINITIONS) {
      this.app.workspace.detachLeavesOfType(definition.type);
    }
  }
}
