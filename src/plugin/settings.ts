import { PluginSettingTab, Setting, type App, type Plugin } from "obsidian";
import { UI_TEXT } from "../engine/strings.ts";

export interface TimelineSettings {
  showEvents: boolean;
}

export const DEFAULT_SETTINGS: TimelineSettings = { showEvents: false };

export interface SettingsHost {
  getShowEvents(): boolean;
  setShowEvents(value: boolean): Promise<void>;
}

export class TimelineSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly host: Plugin & SettingsHost,
  ) {
    super(app, host);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(UI_TEXT.settings.eventLane)
      .setDesc(UI_TEXT.settings.eventLaneDesc)
      .addToggle((toggle) =>
        toggle
          .setValue(this.host.getShowEvents())
          .onChange(async (value) => {
            await this.host.setShowEvents(value);
          }),
      );
  }
}
