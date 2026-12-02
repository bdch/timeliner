import { DropdownComponent, ItemView, WorkspaceLeaf } from "obsidian";
import {
  filterActivityEvents,
  loadActivityEvents,
  type ActivityEvent,
} from "../adapters/activity";
import {
  createTimeline,
  type TimelineHandle,
} from "../engine/render";
import { UI_TEXT } from "../engine/strings.ts";
import { zoomLabel, type Zoom } from "../engine/time-axis";
import { composeNote, composeTask } from "../adapters/compose";
import { ACTIVITY_VIEW } from "./definitions";
import {
  ACTIVITY_TYPE_GROUPS,
  activityGroups,
  createActivityHeader,
  folderOptions,
  renderBars,
  renderHeatmap,
  type ActivityChipId,
} from "./activity-render";
import { createChoiceButton, setChoiceState } from "./controls";
import type TimelinePlugin from "../main";

const TYPE_CHIPS: readonly { label: string; value: ActivityChipId }[] = [
  { label: "All", value: "all" },
  ...(
    Object.keys(ACTIVITY_TYPE_GROUPS) as (keyof typeof ACTIVITY_TYPE_GROUPS)[]
  ).map((id) => ({ label: ACTIVITY_TYPE_GROUPS[id].label, value: id })),
];

const ZOOM_WINDOW_MS: Record<Zoom, number> = {
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
};

export class ActivityView extends ItemView {
  private hostEl: HTMLElement | null = null;
  private timeline: TimelineHandle | null = null;
  private chipsEl: HTMLElement | null = null;
  private zoomControlEl: HTMLElement | null = null;
  private chipButtons = new Map<ActivityChipId, HTMLButtonElement>();
  private zoomButtons = new Map<Zoom, HTMLButtonElement>();
  private folderDropdown: DropdownComponent | null = null;
  private heatmapEl: HTMLElement | null = null;
  private barsEl: HTMLElement | null = null;
  private events: ActivityEvent[] = [];
  private selectedChip: ActivityChipId = "all";
  private folderFilter = "";
  private folderOptionsCache: string[] = [];
  private zoom: Zoom = ACTIVITY_VIEW.defaultZoom;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: TimelinePlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return ACTIVITY_VIEW.type;
  }

  getDisplayText(): string {
    return ACTIVITY_VIEW.displayText;
  }

  getIcon(): string {
    return ACTIVITY_VIEW.icon;
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("ote-view", "ote-activity-view");

    const layout = this.contentEl.createDiv({ cls: "ote-activity-layout" });
    const main = layout.createDiv({ cls: "ote-activity-main" });
    const sidebar = layout.createDiv({ cls: "ote-activity-sidebar" });

    createActivityHeader(main, ACTIVITY_VIEW.displayText);

    const controls = main.createDiv({ cls: "ote-activity-controls" });
    this.chipsEl = controls.createDiv({ cls: "ote-chips" });
    this.chipsEl.setAttribute("role", "group");
    this.chipsEl.setAttribute("aria-label", "Type");
    this.createChips();

    this.zoomControlEl = controls.createDiv({ cls: "ote-segmented" });
    this.zoomControlEl.setAttribute("role", "group");
    this.zoomControlEl.setAttribute("aria-label", "Zoom");
    this.createZoomControl();

    const actions = controls.createDiv({ cls: "ote-actions" });
    const noteButton = actions.createEl("button", {
      text: UI_TEXT.activity.newNote,
    });
    noteButton.addEventListener("click", () => {
      void this.createNote();
    });
    const taskButton = actions.createEl("button", {
      text: UI_TEXT.activity.newTask,
    });
    taskButton.addEventListener("click", () => {
      void this.createTask();
    });

    this.heatmapEl = sidebar.createDiv({ cls: "ote-heatmap" });
    this.barsEl = sidebar.createDiv({ cls: "ote-bars" });

    const folderWrap = sidebar.createDiv({ cls: "ote-folder-filter" });
    folderWrap.createDiv({
      cls: "ote-filter-label",
      text: UI_TEXT.activity.folder,
    });
    this.folderDropdown = new DropdownComponent(folderWrap);
    this.folderDropdown.selectEl.setAttribute(
      "aria-label",
      UI_TEXT.activity.folder,
    );
    this.folderDropdown.onChange((value) => {
      this.folderFilter = value;
      void this.refresh();
    });

    this.hostEl = main.createDiv({ cls: "ote-timeline-host" });
    const timeline = createTimeline(this.hostEl, {
      emptyText: UI_TEXT.activity.empty,
    });
    this.timeline = timeline;

    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file.path.endsWith("activity-log.jsonl")) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file.path.endsWith("activity-log.jsonl")) {
          this.refresh();
        }
      }),
    );

    await this.refresh();
  }

  async onClose(): Promise<void> {
    this.hostEl = null;
    this.timeline = null;
    this.chipsEl = null;
    this.zoomControlEl = null;
    this.chipButtons.clear();
    this.zoomButtons.clear();
    this.folderDropdown = null;
    this.folderOptionsCache = [];
    this.contentEl.empty();
  }

  async refresh(): Promise<void> {
    this.events = await loadActivityEvents(
      this.app,
      this.plugin.getActivityLogPath(),
    );
    this.renderFolderOptions();
    this.syncChips();
    this.syncZoomControl();

    const filtered = this.filteredEvents();
    const visible = this.zoomedEvents(filtered);
    const sidebarEvents = filterActivityEvents(
      this.events,
      "all",
      this.folderFilter,
    );
    const now = new Date();
    const locale = this.plugin.getLocale();

    if (this.timeline) {
      this.timeline.setGroups(activityGroups(visible, now, locale));
    }

    if (this.heatmapEl) {
      renderHeatmap(this.heatmapEl, sidebarEvents, now, locale);
    }

    if (this.barsEl) {
      renderBars(this.barsEl, sidebarEvents);
    }
  }

  private async createNote(): Promise<void> {
    await composeNote(
      this.app,
      new Date(),
      this.plugin.getSettings().noteFolder,
      (event) => this.plugin.recordActivity(event),
    );
    await this.refresh();
  }

  private async createTask(): Promise<void> {
    await composeTask(
      this.app,
      new Date(),
      this.plugin.getSettings().taskFolder,
      (event) => this.plugin.recordActivity(event),
    );
    await this.refresh();
  }

  private filteredEvents(): ActivityEvent[] {
    if (this.selectedChip === "all") {
      return filterActivityEvents(this.events, "all", this.folderFilter);
    }

    return filterActivityEvents(
      this.events,
      ACTIVITY_TYPE_GROUPS[this.selectedChip].types,
      this.folderFilter,
    );
  }

  private zoomedEvents(events: ActivityEvent[]): ActivityEvent[] {
    if (events.length === 0) {
      return events;
    }

    const newest = events.reduce((max, event) => Math.max(max, event.timestamp), 0);
    const cutoff = newest - ZOOM_WINDOW_MS[this.zoom];
    return events.filter((event) => event.timestamp >= cutoff);
  }

  private renderFolderOptions(): void {
    if (!this.folderDropdown) {
      return;
    }

    const folders = folderOptions(this.events);

    if (this.folderFilter && !folders.includes(this.folderFilter)) {
      this.folderFilter = "";
    }

    if (sameStrings(folders, this.folderOptionsCache)) {
      this.folderDropdown.setValue(this.folderFilter);
      return;
    }

    this.folderOptionsCache = folders;
    this.folderDropdown.selectEl.empty();
    this.folderDropdown.addOption("", UI_TEXT.activity.allFolders);

    for (const folder of folders) {
      this.folderDropdown.addOption(folder, folder);
    }

    this.folderDropdown.setValue(this.folderFilter);
  }

  private createChips(): void {
    if (!this.chipsEl) {
      return;
    }

    this.chipButtons.clear();

    for (const chip of TYPE_CHIPS) {
      this.chipButtons.set(
        chip.value,
        createChoiceButton(this.chipsEl, "ote-chip", chip.label, () => {
          this.selectedChip = chip.value;
          void this.refresh();
        }),
      );
    }

    this.syncChips();
  }

  private syncChips(): void {
    for (const [value, button] of this.chipButtons) {
      setChoiceState(button, value === this.selectedChip);
    }
  }

  private createZoomControl(): void {
    if (!this.zoomControlEl) {
      return;
    }

    this.zoomButtons.clear();

    for (const zoom of ["day", "week", "month", "year"] as Zoom[]) {
      this.zoomButtons.set(
        zoom,
        createChoiceButton(
          this.zoomControlEl,
          "ote-segment",
          zoomLabel(zoom),
          () => {
            this.zoom = zoom;
            void this.refresh();
          },
        ),
      );
    }

    this.syncZoomControl();
  }

  private syncZoomControl(): void {
    for (const [zoom, button] of this.zoomButtons) {
      setChoiceState(button, zoom === this.zoom);
    }
  }
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function create(
  leaf: WorkspaceLeaf,
  plugin: TimelinePlugin,
): ActivityView {
  return new ActivityView(leaf, plugin);
}
