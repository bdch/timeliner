import { ItemView, WorkspaceLeaf } from "obsidian";
import { isGoalPath, loadGoalSpans } from "../adapters/goals";
import { GOALS_VIEW } from "./definitions";
import { createGoalsHeader, renderGoals } from "./goals-render";

export class GoalsView extends ItemView {
  private hostEl: HTMLElement | null = null;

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

    createGoalsHeader(
      this.contentEl,
      GOALS_VIEW.displayText,
      GOALS_VIEW.defaultZoom,
    );

    this.hostEl = this.contentEl.createDiv({ cls: "ote-timeline-host" });

    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(this.app.metadataCache.on("resolved", () => this.refresh()));

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (isGoalPath(file.path)) {
          this.refresh();
        }
      }),
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (isGoalPath(file.path) || isGoalPath(oldPath)) {
          this.refresh();
        }
      }),
    );

    this.refresh();
  }

  async onClose(): Promise<void> {
    this.hostEl = null;
    this.contentEl.empty();
  }

  private refresh(): void {
    if (!this.hostEl) {
      return;
    }

    renderGoals(this.hostEl, loadGoalSpans(this.app), GOALS_VIEW.defaultZoom);
  }
}
