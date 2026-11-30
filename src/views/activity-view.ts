import { ItemView, WorkspaceLeaf } from "obsidian";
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
    this.contentEl.createEl("h2", { text: ACTIVITY_VIEW.displayText });
    this.contentEl.createEl("p", {
      text: "Activity events render here.",
      cls: "ote-placeholder",
    });
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }
}
