import {
  Notice,
  PluginSettingTab,
  Setting,
  normalizePath,
  type App,
  type Plugin,
} from "obsidian";
import { UI_TEXT } from "../engine/strings.ts";
import { ZOOM_LEVELS, zoomLabel, type Zoom } from "../engine/time-axis";
import { normalizeLocale, type TimelineSettings } from "./config";
import { invalidStatusAliases } from "./config";

export interface SettingsHost {
  getSettings(): TimelineSettings;
  updateSettings(
    patch: Partial<TimelineSettings>,
    options?: { reloadWatcher?: boolean },
  ): Promise<void>;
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
    const settings = this.host.getSettings();
    containerEl.empty();

    new Setting(containerEl).setName("Folders").setHeading();

    this.folderSetting(
      containerEl,
      "Goal folder",
      "Notes in this folder become goals.",
      "goalFolder",
    );
    this.folderSetting(
      containerEl,
      "Goal template",
      "Template note used for new goals.",
      "goalTemplate",
    );
    this.folderSetting(
      containerEl,
      "Task folder",
      "Folder for composed tasks.",
      "taskFolder",
    );
    this.folderSetting(
      containerEl,
      "Note folder",
      "Folder for composed notes.",
      "noteFolder",
    );

    new Setting(containerEl).setName("Display").setHeading();

    new Setting(containerEl)
      .setName("Goals zoom")
      .setDesc("Default zoom for the Goals view.")
      .addDropdown((dropdown) => {
        for (const zoom of ZOOM_LEVELS) {
          dropdown.addOption(zoom, zoomLabel(zoom));
        }

        dropdown.setValue(settings.defaultZoom).onChange(async (value) => {
          await this.host.updateSettings({ defaultZoom: value as Zoom });
        });
      });

    new Setting(containerEl)
      .setName(UI_TEXT.settings.eventLane)
      .setDesc(UI_TEXT.settings.eventLaneDesc)
      .addToggle((toggle) =>
        toggle.setValue(settings.showEvents).onChange(async (value) => {
          await this.host.updateSettings({ showEvents: value });
        }),
      );

    new Setting(containerEl).setName("Schema").setHeading();

    new Setting(containerEl)
      .setName("Date locale")
      .setDesc("Locale for month and day labels, for example en-US or de-DE.")
      .addText((text) => {
        text.setValue(settings.locale);

        const persist = (): string => {
          const value = text.getValue().trim();
          const locale = normalizeLocale(value);

          void this.host.updateSettings({ locale });
          return locale;
        };

        text.inputEl.addEventListener(
          "input",
          debounce(() => {
            const value = text.getValue().trim();

            if (!value || normalizeLocale(value) === value) {
              persist();
            }
          }),
        );
        text.inputEl.addEventListener("blur", () => {
          const value = text.getValue().trim();
          const locale = persist();

          if (value && locale !== value) {
            new Notice(`Unknown locale: ${value}`);
          }

          text.setValue(locale);
        });
      });

    new Setting(containerEl)
      .setName("Status aliases")
      .setDesc(
        "Map custom status values to planned, active, achieved, at-risk, or abandoned. One alias per line or comma separated, for example wip=active.",
      )
      .addTextArea((area) => {
        area
          .setPlaceholder("wip=active, done=achieved")
          .setValue(settings.statusAliases);

        const persist = (): void => {
          void this.host.updateSettings({ statusAliases: area.getValue() });
        };

        area.inputEl.addEventListener("input", debounce(persist));
        area.inputEl.addEventListener("blur", () => {
          const invalid = invalidStatusAliases(area.getValue());

          if (invalid.length > 0) {
            new Notice(`Ignored status aliases: ${invalid.join(", ")}`);
          }

          persist();
        });
      });

    new Setting(containerEl)
      .setName("Task done statuses")
      .setDesc(
        "Status values that count as completed, separated by commas. The default list also recognizes erledigt.",
      )
      .addText((text) => {
        text.setValue(settings.taskDoneStatuses);

        const persist = (): void => {
          void this.host.updateSettings({
            taskDoneStatuses: text.getValue(),
          });
        };

        text.inputEl.addEventListener("input", debounce(persist));
        text.inputEl.addEventListener("blur", persist);
      });

    new Setting(containerEl)
      .setName("Task open statuses")
      .setDesc(
        "Status values that count as open, separated by commas. The default list also recognizes offen.",
      )
      .addText((text) => {
        text.setValue(settings.taskOpenStatuses);

        const persist = (): void => {
          void this.host.updateSettings({
            taskOpenStatuses: text.getValue(),
          });
        };

        text.inputEl.addEventListener("input", debounce(persist));
        text.inputEl.addEventListener("blur", persist);
      });
  }

  private folderSetting(
    containerEl: HTMLElement,
    name: string,
    desc: string,
    key: "goalFolder" | "goalTemplate" | "taskFolder" | "noteFolder",
    checkExists = true,
  ): void {
    const setting = new Setting(containerEl).setName(name).setDesc(desc);

    setting.addText((text) => {
      text.setValue(this.host.getSettings()[key]);

      const persist = (reloadWatcher = false): string => {
        const value = normalizePath(text.getValue().trim());

        if (!value) {
          return "";
        }

        void this.host.updateSettings(
          { [key]: value },
          { reloadWatcher },
        );
        return value;
      };

      const validate = (): string => {
        const value = persist(true);

        if (!value) {
          new Notice(`${name} cannot be empty`);
          text.setValue(this.host.getSettings()[key]);
          return "";
        }

        if (checkExists && !this.app.vault.getAbstractFileByPath(value)) {
          new Notice(`Path not found: ${value}`);
        }

        return value;
      };

      text.inputEl.addEventListener(
        "input",
        debounce(() => {
          if (text.getValue().trim()) {
            persist();
          }
        }),
      );
      text.inputEl.addEventListener("blur", () => {
        text.setValue(validate());
      });
    });
  }
}

function debounce(action: () => void, delay = 300): () => void {
  let timer: number | undefined;

  return () => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }

    timer = window.setTimeout(action, delay);
  };
}
