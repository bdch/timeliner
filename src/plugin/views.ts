import type TimelinePlugin from "../main";
import type { Zoom } from "../engine/time-axis";
import { VIEW_DEFINITIONS } from "../views/definitions";
import { isTimelineView } from "../views/view-definition";

export async function registerViews(plugin: TimelinePlugin): Promise<void> {
  for (const definition of VIEW_DEFINITIONS) {
    const module = await definition.load();

    plugin.registerView(definition.type, (leaf) =>
      module.create(leaf, plugin),
    );

    plugin.addRibbonIcon(definition.icon, definition.openLabel, () => {
      void openView(plugin, definition.type);
    });
  }
}

export async function openView(
  plugin: TimelinePlugin,
  type: string,
): Promise<void> {
  const existing = plugin.app.workspace.getLeavesOfType(type)[0];
  const leaf = existing ?? plugin.app.workspace.getLeaf(true);
  await leaf.setViewState({ type, active: true });
  await plugin.app.workspace.revealLeaf(leaf);
}

export async function refreshViews(
  plugin: TimelinePlugin,
  type: string,
  defaultZoom?: Zoom,
): Promise<void> {
  for (const leaf of plugin.app.workspace.getLeavesOfType(type)) {
    if (isTimelineView(leaf.view)) {
      if (defaultZoom) {
        leaf.view.setDefaultZoom?.(defaultZoom);
      }

      await leaf.view.refresh();
    }
  }
}
