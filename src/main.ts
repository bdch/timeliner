import { Plugin, WorkspaceLeaf } from "obsidian";
import { ACTIVITY_VIEW, GOALS_VIEW } from "./views/definitions";
import { ActivityView } from "./views/activity-view";
import { GoalsView } from "./views/goals-view";

export default class TimelinePlugin extends Plugin {
  async onload(): Promise<void> {
    this.registerView(GOALS_VIEW.type, (leaf: WorkspaceLeaf) => new GoalsView(leaf));
    this.registerView(ACTIVITY_VIEW.type, (leaf: WorkspaceLeaf) => new ActivityView(leaf));

    this.addCommand({
      id: "open-goals-timeline",
      name: "Open Lebensziele timeline",
      callback: () => this.openView(GOALS_VIEW.type),
    });

    this.addCommand({
      id: "open-activity-timeline",
      name: "Open Activity timeline",
      callback: () => this.openView(ACTIVITY_VIEW.type),
    });

    this.addRibbonIcon(GOALS_VIEW.icon, "Open Lebensziele timeline", () =>
      this.openView(GOALS_VIEW.type),
    );

    this.addRibbonIcon(ACTIVITY_VIEW.icon, "Open Activity timeline", () =>
      this.openView(ACTIVITY_VIEW.type),
    );
  }

  onunload(): void {
    this.app.workspace.detachLeavesOfType(GOALS_VIEW.type);
    this.app.workspace.detachLeavesOfType(ACTIVITY_VIEW.type);
  }

  private async openView(type: string): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
}
