import assert from "node:assert/strict";
import test from "node:test";
import { GoalWatcher } from "../src/adapters/goal-watch.ts";
import {
  DEFAULT_GOAL_CONFIG,
  DEFAULT_STATUS_ALIASES,
} from "../src/adapters/goals.ts";

function makeApp() {
  const files = new Map();
  const listeners = { resolved: [], changed: [], delete: [] };

  const app = {
    vault: {
      configDir: ".obsidian",
      getMarkdownFiles: () =>
        [...files.keys()].map((path) => ({
          path,
          basename: path.split("/").pop().replace(/\.md$/, ""),
        })),
      on(name, callback) {
        if (!listeners[name]) {
          listeners[name] = [];
        }
        listeners[name].push(callback);
        return { id: listeners[name].length };
      },
      offref() {},
      adapter: {
        async exists() {
          return false;
        },
        async read() {
          return "";
        },
        async mkdir() {},
        async append() {},
        offref() {},
      },
      on(name, callback) {
        if (!listeners[name]) {
          listeners[name] = [];
        }
        listeners[name].push(callback);
        return { id: listeners[name].length };
      },
    },
    metadataCache: {
      getFileCache(file) {
        const frontmatter = files.get(file.path);
        return frontmatter ? { frontmatter } : null;
      },
      on(name, callback) {
        if (!listeners[name]) {
          listeners[name] = [];
        }
        listeners[name].push(callback);
        return { id: listeners[name].length };
      },
      offref() {},
    },
  };

  return {
    app,
    files,
    triggerResolved() {
      for (const cb of listeners.resolved) cb();
    },
    triggerChanged(path) {
      const file = { path, basename: path.split("/").pop().replace(/\.md$/, "") };
      for (const cb of listeners.changed) cb(file);
    },
    triggerDelete(path) {
      const file = { path, basename: path.split("/").pop().replace(/\.md$/, "") };
      for (const cb of listeners.delete) cb(file);
    },
  };
}

test("seeds snapshots on resolved without emitting", async () => {
  const { app, files, triggerResolved } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "aktiv",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  assert.equal(emitted.length, 0);
  watcher.stop();
});

test("emits goal-created for a new goal", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "aktiv",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Ziele/Neu.md", {
    tags: ["goal", "timeline"],
    "start-date": "2025-01-01",
    "end-date": "2025-12-31",
    status: "geplant",
    showOnTimeline: true,
  });

  triggerChanged("Ziele/Neu.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "created");
  assert.equal(emitted[0].origin, "goal-watch");
  assert.equal(emitted[0].goalPath, "Ziele/Neu.md");

  watcher.stop();
});

test("emits goal-status-changed when status moves", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "aktiv",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Ziele/Studium.md", {
    ...files.get("Ziele/Studium.md"),
    status: "erreicht",
  });

  triggerChanged("Ziele/Studium.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "reached");
  assert.equal(emitted[0].meta.status_before, "aktiv");
  assert.equal(emitted[0].meta.status_after, "erreicht");

  watcher.stop();
});

test("keeps raw alias values and stores the normalized status", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(
    app,
    async (event) => {
      emitted.push(event);
    },
    {
      ...DEFAULT_GOAL_CONFIG,
      schema: {
        ...DEFAULT_GOAL_CONFIG.schema,
        statusAliases: { ...DEFAULT_STATUS_ALIASES, wip: "aktiv" },
      },
    },
  );

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "wip",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Ziele/Studium.md", {
    ...files.get("Ziele/Studium.md"),
    status: "active",
  });

  triggerChanged("Ziele/Studium.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].meta.status_before, "wip");
  assert.equal(emitted[0].meta.status_after, "active");
  assert.equal(emitted[0].meta.status_before_normalized, "aktiv");
  assert.equal(emitted[0].meta.status_after_normalized, "aktiv");

  watcher.stop();
});

test("emits goal-replanned when end-date changes and preserves plan-ende", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "aktiv",
    "plan-ende": "2029-01-01",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Ziele/Studium.md", {
    ...files.get("Ziele/Studium.md"),
    "end-date": "2026-11-22",
  });

  triggerChanged("Ziele/Studium.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "replanned");
  assert.equal(emitted[0].meta.end_date_before, "2028-03-31");
  assert.equal(emitted[0].meta.end_date_after, "2026-11-22");
  assert.equal(emitted[0].meta.plan_ende_before, "2029-01-01");
  assert.equal(emitted[0].meta.plan_ende_after, "2029-01-01");

  watcher.stop();
});

test("does not emit when nothing changed", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Ziele/Studium.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "aktiv",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  triggerChanged("Ziele/Studium.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 0);

  watcher.stop();
});
