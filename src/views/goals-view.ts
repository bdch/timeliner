import { ItemView, WorkspaceLeaf } from "obsidian";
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
    this.contentEl.createEl("h2", { text: GOALS_VIEW.displayText });
    this.contentEl.createEl("p", {
      text: "Goal spans render here.",
      cls: "ote-placeholder",
    });
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }
}
