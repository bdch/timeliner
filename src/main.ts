import { Notice, Plugin } from "obsidian";
import { ActivityWatcher } from "./adapters/activity-watch";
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
  resolveTimelineSettings,
  vaultPathFinder,
  type TimelineSettings,
} from "./plugin/config";
import { migrateLegacyPluginData } from "./plugin/legacy";
import { TimelineSettingTab } from "./plugin/settings";
import { refreshViews, registerViews } from "./plugin/views";
import { ACTIVITY_VIEW, VIEW_DEFINITIONS } from "./views/definitions";

export default class TimelinePlugin extends Plugin {
  settings: TimelineSettings = { ...DEFAULT_SETTINGS };
  private goalWatcher: GoalWatcher | null = null;
  private activityWatcher: ActivityWatcher | null = null;

  async onload(): Promise<void> {
    try {
      const pluginDir =
        this.manifest.dir ??
        `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
      await migrateLegacyPluginData(this.app, pluginDir);
    } catch (error) {
      console.error(error);
    }

    await this.loadSettings();

    await registerViews(this);
    registerCommands(this);

    this.goalWatcher = this.createWatcher();
    this.goalWatcher.start();

    this.activityWatcher = new ActivityWatcher(
      this.app,
      async (event) => {
        await this.recordActivity(event);
        await refreshViews(this, ACTIVITY_VIEW.type);
      },
      () => ({
        taskFolder: this.settings.taskFolder,
        noteFolder: this.settings.noteFolder,
        goalFolder: this.settings.goalFolder,
        taskDoneStatuses: this.settings.taskDoneStatuses,
        taskOpenStatuses: this.settings.taskOpenStatuses,
      }),
    );
    this.activityWatcher.start();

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
    try {
      await appendActivityEvent(
        this.app,
        input,
        this.getActivityLogPath(),
        (error) => this.reportActivityError(error),
      );
      this.activityErrorShown = false;
    } catch (error) {
      this.reportActivityError(error);
    }
  }

  private activityErrorShown = false;

  private reportActivityError(error: unknown): void {
    if (this.activityErrorShown) {
      return;
    }

    this.activityErrorShown = true;
    console.error(error);
    new Notice(`Activity log write failed: ${String(error)}`);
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

    if ("taskFolder" in patch && options.reloadWatcher !== false) {
      this.activityWatcher?.reload();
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
    const stored = await this.loadData();
    let finder: ((path: string) => string | undefined) | undefined;
    const resolved = resolveTimelineSettings(stored, (path) => {
      finder ??= vaultPathFinder(this.app.vault.getAllLoadedFiles());
      return finder(path);
    });

    this.settings = resolved.settings;

    if (resolved.migrated && stored && typeof stored === "object") {
      try {
        await this.saveData(resolved.settings);
      } catch (error) {
        console.error(error);
        new Notice(
          "Timeliner: could not save the migrated folder or template settings.",
        );
      }
    }

    if (resolved.ambiguousGoalFolder) {
      new Notice(
        "Timeliner: both Ziele and Goals exist. Using Ziele; set the Goal folder in settings.",
      );
    } else if (resolved.migratedGoalFolder) {
      new Notice(
        "Timeliner: using the existing Ziele goal folder. Set the Goal folder in settings to change it.",
      );
    }

    if (resolved.ambiguousGoalTemplate) {
      new Notice(
        "Timeliner: both the Ziele and Goal templates exist. Using the Ziele template; set the Goal template in settings.",
      );
    } else if (resolved.migratedGoalTemplate) {
      new Notice(
        "Timeliner: using the existing Ziele goal template. Set the Goal template in settings to change it.",
      );
    }
  }

  onunload(): void {
    this.goalWatcher?.stop();
    this.goalWatcher = null;
    this.activityWatcher?.stop();
    this.activityWatcher = null;
  }
}
