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

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "active",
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

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "active",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Goals/New goal.md", {
    tags: ["goal", "timeline"],
    "start-date": "2025-01-01",
    "end-date": "2025-12-31",
    status: "planned",
    showOnTimeline: true,
  });

  triggerChanged("Goals/New goal.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "created");
  assert.equal(emitted[0].origin, "goal-watch");
  assert.equal(emitted[0].goalPath, "Goals/New goal.md");

  watcher.stop();
});

test("emits goal-status-changed when status moves", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "active",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Goals/Studies.md", {
    ...files.get("Goals/Studies.md"),
    status: "achieved",
  });

  triggerChanged("Goals/Studies.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "reached");
  assert.equal(emitted[0].meta.status_before, "active");
  assert.equal(emitted[0].meta.status_after, "achieved");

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
        statusAliases: { ...DEFAULT_STATUS_ALIASES, wip: "active" },
      },
    },
  );

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "wip",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Goals/Studies.md", {
    ...files.get("Goals/Studies.md"),
    status: "active",
  });

  triggerChanged("Goals/Studies.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].meta.status_before, "wip");
  assert.equal(emitted[0].meta.status_after, "active");
  assert.equal(emitted[0].meta.status_before_normalized, "active");
  assert.equal(emitted[0].meta.status_after_normalized, "active");

  watcher.stop();
});

test("emits goal-replanned when end-date changes and preserves plan-ende", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "active",
    "plan-ende": "2029-01-01",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Goals/Studies.md", {
    ...files.get("Goals/Studies.md"),
    "end-date": "2026-11-22",
  });

  triggerChanged("Goals/Studies.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "replanned");
  assert.equal(emitted[0].meta.end_date_before, "2028-03-31");
  assert.equal(emitted[0].meta.end_date_after, "2026-11-22");
  assert.equal(emitted[0].meta.plan_ende_before, "2029-01-01");
  assert.equal(emitted[0].meta.plan_ende_after, "2029-01-01");

  watcher.stop();
});

test("normalizes legacy German statuses in emitted meta", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "geplant",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  files.set("Goals/Studies.md", {
    ...files.get("Goals/Studies.md"),
    status: "erreicht",
  });

  triggerChanged("Goals/Studies.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "reached");
  assert.equal(emitted[0].meta.status_before_normalized, "planned");
  assert.equal(emitted[0].meta.status_after_normalized, "achieved");

  watcher.stop();
});

test("does not emit when nothing changed", async () => {
  const { app, files, triggerResolved, triggerChanged } = makeApp();
  const emitted = [];
  const watcher = new GoalWatcher(app, async (event) => {
    emitted.push(event);
  });

  files.set("Goals/Studies.md", {
    tags: ["goal", "timeline"],
    "start-date": "2024-10-01",
    "end-date": "2028-03-31",
    status: "active",
    showOnTimeline: true,
  });

  watcher.start();
  triggerResolved();

  triggerChanged("Goals/Studies.md");
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(emitted.length, 0);

  watcher.stop();
});
