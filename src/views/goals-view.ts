import { ItemView, WorkspaceLeaf } from "obsidian";
import { createTimeline } from "../engine/render";
import { zoomLabel } from "../engine/time-axis";
import { GOALS_VIEW } from "./definitions";

export class GoalsView extends ItemView {
  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType(): string {
    return GOALS_VIEW.type;
  }

  getDisplayText(): string {
    return GOALS_VIEW.displayText;
  }

  getIcon(): string {
    return GOALS_VIEW.icon;
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("ote-view", "ote-goals-view");

    const header = this.contentEl.createDiv({ cls: "ote-header" });
    header.createEl("h2", { text: GOALS_VIEW.displayText });
    header.createSpan({
      cls: "ote-zoom",
      text: zoomLabel(GOALS_VIEW.defaultZoom),
    });

    const timeline = createTimeline(this.contentEl, {
      emptyText: "No goals on the timeline yet.",
    });
    timeline.setRows([]);
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }
}
