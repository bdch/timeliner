import { ItemView, WorkspaceLeaf } from "obsidian";
import { createTimeline } from "../engine/render";
import { zoomLabel } from "../engine/time-axis";
import { ACTIVITY_VIEW } from "./definitions";

export class ActivityView extends ItemView {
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

    const header = this.contentEl.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: ACTIVITY_VIEW.displayText });
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(ACTIVITY_VIEW.defaultZoom),
    });

    const timeline = createTimeline(this.contentEl, {
      emptyText: "No activity recorded yet.",
    });
    timeline.setRows([]);
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }
}
