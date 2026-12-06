import assert from "node:assert/strict";
import test from "node:test";
import { ActivityWatcher } from "../src/adapters/activity-watch.ts";
import { DEFAULT_SETTINGS } from "../src/plugin/config.ts";

function makeApp() {
  const files = new Map();
  const listeners = { resolved: [], changed: [], modify: [], rename: [], delete: [] };

  const on = (name, callback) => {
    listeners[name].push(callback);
    return callback;
  };

  const offref = (ref) => {
    for (const list of Object.values(listeners)) {
      const index = list.indexOf(ref);
      if (index >= 0) {
        list.splice(index, 1);
      }
    }
  };

  const app = {
    vault: {
      getMarkdownFiles: () => [...files.values()],
      on: (name, callback) => on(name, callback),
      offref,
    },
    metadataCache: {
      getFileCache: (file) => {
        const entry = files.get(file.path);
        return entry ? { frontmatter: entry.frontmatter } : null;
      },
      on: (name, callback) => on(name, callback),
      offref,
    },
  };

  return {
    app,
    files,
    trigger(name, file) {
      for (const callback of [...listeners[name]]) {
        if (typeof callback === "function") {
          callback(file);
        }
      }
    },
  };
}

function setFile(files, path, frontmatter) {
  const basename = path.split("/").pop().replace(/\.md$/, "");
  const file = { path, basename };
  files.set(path, { ...file, frontmatter });
  return file;
}

const config = {
  taskFolder: "TaskNotes/Tasks",
  noteFolder: "Notes",
  goalFolder: "Goals",
  taskDoneStatuses: DEFAULT_SETTINGS.taskDoneStatuses,
  taskOpenStatuses: DEFAULT_SETTINGS.taskOpenStatuses,
  noteDebounceMs: 0,
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test("emits completed and reopened for task status changes", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    config,
  );

  const file = setFile(files, "TaskNotes/Tasks/T.md", { status: "open" });

  watcher.start();
  trigger("resolved");

  files.get(file.path).frontmatter = { status: "done" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].type, "task");
  assert.equal(emitted[0].action, "completed");
  assert.equal(emitted[0].title, "Task completed: T");

  files.get(file.path).frontmatter = { status: "open" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 2);
  assert.equal(emitted[1].action, "reopened");
  assert.equal(emitted[1].title, "Task reopened: T");

  watcher.stop();
});

test("accepts legacy German task statuses", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    config,
  );

  const file = setFile(files, "TaskNotes/Tasks/T.md", { status: "offen" });

  watcher.start();
  trigger("resolved");

  files.get(file.path).frontmatter = { status: "erledigt" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "completed");

  files.get(file.path).frontmatter = { status: "offen" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 2);
  assert.equal(emitted[1].action, "reopened");

  watcher.stop();
});

test("custom task statuses replace the legacy aliases", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    {
      ...config,
      taskDoneStatuses: "closed",
      taskOpenStatuses: "open",
    },
  );

  const file = setFile(files, "TaskNotes/Tasks/T.md", {
    status: "erledigt",
  });

  watcher.start();
  trigger("resolved");

  files.get(file.path).frontmatter = { status: "erledigt" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 0);

  files.get(file.path).frontmatter = { status: "closed" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "completed");

  watcher.stop();
});

test("emits one edited event for a note save", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    config,
  );

  const file = setFile(files, "Notes/A.md", {});

  watcher.start();
  trigger("resolved");
  trigger("modify", file);
  await tick();

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].type, "note");
  assert.equal(emitted[0].action, "edited");
  assert.equal(emitted[0].title, "Note edited: A");

  watcher.stop();
});

test("reload seeds tasks after a folder change", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  let current = { ...config };
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    () => current,
  );

  watcher.start();
  trigger("resolved");

  const file = setFile(files, "NewTasks/N.md", { status: "open" });
  current = { ...current, taskFolder: "NewTasks" };
  watcher.reload();

  files.get(file.path).frontmatter = { status: "done" };
  trigger("changed", file);
  await tick();

  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, "completed");

  watcher.stop();
});

test("ignores files outside the configured folders", async () => {
  const { app, files, trigger } = makeApp();
  const emitted = [];
  const watcher = new ActivityWatcher(
    app,
    async (event) => emitted.push(event),
    config,
  );

  const task = setFile(files, "Other/Task.md", { status: "open" });
  const note = setFile(files, "Other/Note.md", {});

  watcher.start();
  trigger("resolved");
  files.get(task.path).frontmatter = { status: "done" };
  trigger("changed", task);
  trigger("modify", note);
  await tick();

  assert.equal(emitted.length, 0);

  watcher.stop();
});
