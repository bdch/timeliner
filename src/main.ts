import { Plugin, WorkspaceLeaf } from "obsidian";
import { ACTIVITY_VIEW, GOALS_VIEW } from "./views/definitions";
import { ActivityView } from "./views/activity-view";
import { GoalsView } from "./views/goals-view";
import { appendActivityEvent } from "./adapters/activity";
import { GoalWatcher } from "./adapters/goal-watch";

export default class TimelinePlugin extends Plugin {
  private goalWatcher: GoalWatcher | null = null;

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

    this.addCommand({
      id: "refresh-activity-timeline",
      name: "Refresh Activity timeline",
      callback: () => {
        void this.refreshActivityViews();
      },
    });

    this.addCommand({
      id: "log-sample-activity-event",
      name: "Log sample activity event",
      callback: () => {
        void this.logSampleActivity();
      },
    });

    this.addRibbonIcon(GOALS_VIEW.icon, "Open Lebensziele timeline", () =>
      this.openView(GOALS_VIEW.type),
    );

    this.addRibbonIcon(ACTIVITY_VIEW.icon, "Open Activity timeline", () =>
      this.openView(ACTIVITY_VIEW.type),
    );

    this.goalWatcher = new GoalWatcher(this.app, async (event) => {
      await appendActivityEvent(this.app, event);
      await this.refreshActivityViews();
    });
    this.goalWatcher.start();
  }

  onunload(): void {
    this.goalWatcher?.stop();
    this.goalWatcher = null;
    this.app.workspace.detachLeavesOfType(GOALS_VIEW.type);
    this.app.workspace.detachLeavesOfType(ACTIVITY_VIEW.type);
  }

  private async openView(type: string): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(type)[0];
    const leaf = existing ?? this.app.workspace.getLeaf(true);
    await leaf.setViewState({ type, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }

  private async refreshActivityViews(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(ACTIVITY_VIEW.type)) {
      const view = leaf.view;

      if (view instanceof ActivityView) {
        await view.refresh();
      }
    }
  }

  private async logSampleActivity(): Promise<void> {
    const samples = [
      {
        type: "note" as const,
        origin: "core",
        title: "Created note: Lebensziele",
        path: "Ziele/Beispielziel - Studium.md",
        excerpt: "New goal note.",
      },
      {
        type: "task" as const,
        origin: "tasks",
        title: "Task completed",
        path: "TaskNotes/Tasks/Beispieltask.md",
      },
      {
        type: "capture" as const,
        origin: "clippings",
        title: "Captured article",
        path: "Clippings/Example.md",
        excerpt: "Saved for later.",
      },
      {
        type: "canvas" as const,
        origin: "core",
        title: "Updated canvas",
        path: "Media/Map.canvas",
      },
    ];

    for (const sample of samples) {
      await appendActivityEvent(this.app, sample);
    }

    await this.refreshActivityViews();
  }
}
