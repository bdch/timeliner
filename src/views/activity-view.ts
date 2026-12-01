import { DropdownComponent, ItemView, WorkspaceLeaf } from "obsidian";
import {
  loadActivityEvents,
  type ActivityEvent,
} from "../adapters/activity";
import { createTimeline, type TimelineRow } from "../engine/render";
import { zoomLabel, type Zoom } from "../engine/time-axis";
import { ACTIVITY_VIEW } from "./definitions";
import { composeNote, composeTask } from "../adapters/compose";
import {
  activityRows,
  createActivityHeader,
  folderOptions,
  renderBars,
  renderHeatmap,
} from "./activity-render";

const TYPE_CHIPS: { label: string; value: "all" | "note" | "task" | "capture" | "canvas" }[] = [
  { label: "All", value: "all" },
  { label: "Notes", value: "note" },
  { label: "Tasks", value: "task" },
  { label: "Captures", value: "capture" },
  { label: "Canvas & snippets", value: "canvas" },
];

const ZOOM_WINDOW_MS: Record<Zoom, number> = {
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
  year: 365 * 86_400_000,
};

export class ActivityView extends ItemView {
  private hostEl: HTMLElement | null = null;
  private timeline: { setRows(rows: readonly TimelineRow[]): void } | null = null;
  private zoomEl: HTMLElement | null = null;
  private chipsEl: HTMLElement | null = null;
  private zoomChipsEl: HTMLElement | null = null;
  private folderDropdown: DropdownComponent | null = null;
  private heatmapEl: HTMLElement | null = null;
  private barsEl: HTMLElement | null = null;
  private events: ActivityEvent[] = [];
  private selectedChip: "all" | "note" | "task" | "capture" | "canvas" = "all";
  private folderFilter = "";
  private zoom: Zoom = ACTIVITY_VIEW.defaultZoom;

  constructor(leaf: WorkspaceLeaf) {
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

    this.zoomEl = createActivityHeader(main, ACTIVITY_VIEW.displayText, this.zoom);

    const controls = main.createDiv({ cls: "ote-activity-controls" });
    this.chipsEl = controls.createDiv({ cls: "ote-chips" });
    this.renderChips();

    this.zoomChipsEl = controls.createDiv({ cls: "ote-zoom-chips" });
    this.renderZoomChips();

    const actions = controls.createDiv({ cls: "ote-actions" });
    const noteButton = actions.createEl("button", { text: "New note" });
    noteButton.addEventListener("click", () => {
      void this.createNote();
    });
    const taskButton = actions.createEl("button", { text: "New task" });
    taskButton.addEventListener("click", () => {
      void this.createTask();
    });

    this.heatmapEl = sidebar.createDiv({ cls: "ote-heatmap" });
    this.barsEl = sidebar.createDiv({ cls: "ote-bars" });

    const folderWrap = sidebar.createDiv({ cls: "ote-folder-filter" });
    folderWrap.createDiv({ cls: "ote-filter-label", text: "Folder" });
    this.folderDropdown = new DropdownComponent(folderWrap);
    this.folderDropdown.onChange((value) => {
      this.folderFilter = value;
      void this.refresh();
    });

    this.hostEl = main.createDiv({ cls: "ote-timeline-host" });
    const timeline = createTimeline(this.hostEl, {
      emptyText: "No activity recorded yet.",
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
    this.folderDropdown = null;
    this.contentEl.empty();
  }

  async refresh(): Promise<void> {
    this.events = await loadActivityEvents(this.app);
    this.renderFolderOptions();

    if (this.zoomEl) {
      this.zoomEl.textContent = zoomLabel(this.zoom);
    }

    if (this.chipsEl) {
      this.renderChips();
    }

    if (this.zoomChipsEl) {
      this.renderZoomChips();
    }

    const filtered = this.filteredEvents();
    const visible = this.zoomedEvents(filtered);

    if (this.timeline) {
      this.timeline.setRows(activityRows(visible));
    }

    if (this.heatmapEl) {
      renderHeatmap(this.heatmapEl, filtered);
    }

    if (this.barsEl) {
      renderBars(this.barsEl, filtered);
    }
  }

  private async createNote(): Promise<void> {
    await composeNote(this.app, new Date());
    await this.refresh();
  }

  private async createTask(): Promise<void> {
    await composeTask(this.app, new Date());
    await this.refresh();
  }
  private filteredEvents(): ActivityEvent[] {
    return this.events.filter((event) => {
      if (this.selectedChip !== "all" && this.selectedChip !== "canvas" && event.type !== this.selectedChip) {
        return false;
      }

      if (this.selectedChip === "canvas" && event.type !== "canvas" && event.type !== "snippet") {
        return false;
      }

      if (this.folderFilter && !(event.path ?? "").startsWith(this.folderFilter)) {
        return false;
      }

      return true;
    });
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

    this.folderDropdown.selectEl.empty();
    this.folderDropdown.addOption("", "All folders");

    for (const folder of folders) {
      this.folderDropdown.addOption(folder, folder);
    }

    this.folderDropdown.setValue(this.folderFilter);
  }

  private renderChips(): void {
    if (!this.chipsEl) {
      return;
    }

    this.chipsEl.empty();

    for (const chip of TYPE_CHIPS) {
      const button = this.chipsEl.createDiv({ cls: "ote-chip" });
      button.setText(chip.label);
      if (chip.value === this.selectedChip) {
        button.addClass("is-active");
      }

      button.addEventListener("click", () => {
        this.selectedChip = chip.value;
        this.refresh();
      });
    }
  }

  private renderZoomChips(): void {
    if (!this.zoomChipsEl) {
      return;
    }

    this.zoomChipsEl.empty();

    for (const zoom of ["day", "week", "month", "year"] as Zoom[]) {
      const button = this.zoomChipsEl.createDiv({ cls: "ote-chip" });
      button.setText(zoom.charAt(0).toUpperCase() + zoom.slice(1));
      if (zoom === this.zoom) {
        button.addClass("is-active");
      }

      button.addEventListener("click", () => {
        this.zoom = zoom;
        this.refresh();
      });
    }
  }
}
