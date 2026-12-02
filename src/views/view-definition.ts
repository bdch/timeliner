import type { ItemView, WorkspaceLeaf } from "obsidian";
import type { Zoom } from "../engine/time-axis";
import type TimelinePlugin from "../main";

export interface ViewFactory {
  readonly create: (leaf: WorkspaceLeaf, plugin: TimelinePlugin) => ItemView;
}

export interface ViewDefinition {
  readonly type: string;
  readonly displayText: string;
  readonly icon: string;
  readonly defaultZoom: Zoom;
  readonly openLabel: string;
  readonly openCommandId: string;
  readonly refreshCommand?: {
    readonly id: string;
    readonly label: string;
  };
  readonly load: () => Promise<ViewFactory>;
}

export interface TimelineView extends ItemView {
  refresh(): Promise<void>;
  setDefaultZoom?(zoom: Zoom): void;
}

export function isTimelineView(view: unknown): view is TimelineView {
  return typeof (view as Partial<TimelineView>).refresh === "function";
}
