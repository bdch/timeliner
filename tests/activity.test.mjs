import assert from "node:assert/strict";
import test from "node:test";
import {
  activityLogPath,
  appendActivityEvent,
  createActivityEvent,
  filterActivityEvents,
  loadActivityEvents,
  parseActivityEvent,
} from "../src/adapters/activity.ts";
import { activityCardFields } from "../src/views/activity-render.ts";

function makeApp() {
  const files = new Map();
  const dirs = new Set();

  return {
    vault: {
      configDir: ".obsidian",
      adapter: {
        async exists(path) {
          return files.has(path) || dirs.has(path);
        },
        async read(path) {
          if (!files.has(path)) {
            throw new Error("ENOENT");
          }
          return files.get(path);
        },
        async mkdir(path) {
          dirs.add(path);
        },
        async append(path, data) {
          files.set(path, (files.get(path) ?? "") + data);
        },
      },
    },
  };
}

test("creates an event with a stable id and timestamp", () => {
  const event = createActivityEvent({
    type: "note",
    origin: "core",
    title: "Created note",
  });

  assert.ok(event.id);
  assert.equal(event.type, "note");
  assert.equal(event.title, "Created note");
  assert.ok(Number.isFinite(event.timestamp));
});

test("parses valid events and rejects invalid ones", () => {
  const valid = parseActivityEvent({
    id: "a1",
    timestamp: 1000,
    type: "task",
    origin: "tasks",
    title: "Done",
    path: "TaskNotes/Tasks/x.md",
  });

  assert.ok(valid);
  assert.equal(valid?.type, "task");
  assert.equal(parseActivityEvent({ id: "x", timestamp: 1, type: "nope", origin: "o", title: "t" }), null);
  assert.equal(parseActivityEvent({ id: "x", timestamp: "bad", type: "note", origin: "o", title: "t" }), null);
  assert.equal(parseActivityEvent(null), null);
});

test("loads and sorts events, skipping malformed lines", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "b", timestamp: 20, type: "note", origin: "core", title: "B" })}\n`,
  );
  await app.vault.adapter.append(path, "not json\n");
  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "a", timestamp: 10, type: "task", origin: "tasks", title: "A" })}\n`,
  );

  const events = await loadActivityEvents(app, path);
  assert.deepEqual(
    events.map((event) => event.id),
    ["a", "b"],
  );
});

test("appends an event and creates the directory", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  const event = await appendActivityEvent(
    app,
    { type: "capture", origin: "clippings", title: "Captured" },
    path,
  );

  assert.ok(event.id);
  const raw = await app.vault.adapter.read(path);
  assert.match(raw, /"type":"capture"/);
});

test("filters combine type and folder with AND semantics", () => {
  const events = [
    { id: "1", timestamp: 1, type: "note", origin: "core", title: "N1", path: "Notes/A.md" },
    { id: "2", timestamp: 2, type: "task", origin: "tasks", title: "T1", path: "TaskNotes/Tasks/x.md" },
    { id: "3", timestamp: 3, type: "note", origin: "core", title: "N2", path: "TaskNotes/Tasks/y.md" },
  ];

  const result = filterActivityEvents(events, "note", "TaskNotes");
  assert.deepEqual(result.map((event) => event.id), ["3"]);
});

test("deduplicates identical ids and sorts by timestamp then id", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "b", timestamp: 20, type: "note", origin: "core", title: "B" })}\n`,
  );
  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "a", timestamp: 10, type: "note", origin: "core", title: "A" })}\n`,
  );
  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "b", timestamp: 20, type: "note", origin: "core", title: "B duplicate" })}\n`,
  );

  const events = await loadActivityEvents(app, path);
  assert.deepEqual(
    events.map((event) => event.id),
    ["a", "b"],
  );
  assert.equal(events[1].title, "B");
});

test("new ids are derived from timestamp plus suffix", () => {
  const event = createActivityEvent({
    timestamp: 12345,
    type: "note",
    origin: "core",
    title: "X",
  });

  assert.match(event.id, /^12345-/);
});

test("activityLogPath uses the config dir", () => {
  const app = makeApp();
  assert.equal(
    activityLogPath(app),
    ".obsidian/plugins/obisidian-timeline/activity-log.jsonl",
  );
});

test("card fields expose eyebrow, icon, meta, and excerpt", () => {
  const fields = activityCardFields(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "core",
      title: "Note A",
      path: "Notes/A.md",
      reason: "note-edited",
      changes: 3,
      excerpt: "Changed line",
    }),
  );

  assert.equal(fields.eyebrow, "Note edited");
  assert.equal(fields.icon, "pencil");
  assert.equal(fields.accent, "var(--color-blue)");
  assert.equal(fields.meta, "Notes/A.md \u00b7 3 changes");
  assert.equal(fields.excerpt, "Changed line");
});

test("captures show their origin in the eyebrow", () => {
  const fields = activityCardFields(
    createActivityEvent({
      timestamp: 1,
      type: "capture",
      origin: "clippings",
      title: "Capture",
    }),
  );

  assert.equal(fields.eyebrow, "Captured \u00b7 Clippings");
  assert.equal(fields.icon, "bookmark");
});

test("goal events use the action and the goal path", () => {
  const fields = activityCardFields(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal reached: X",
      goalPath: "Ziele/X.md",
      reason: "goal-reached",
    }),
  );

  assert.equal(fields.eyebrow, "Goal reached");
  assert.equal(fields.icon, "target");
  assert.equal(fields.meta, "Ziele/X.md");
});

test("a free-text reason becomes the excerpt", () => {
  const fields = activityCardFields(
    createActivityEvent({
      timestamp: 1,
      type: "task",
      origin: "tasks",
      title: "Task",
      reason: "not needed anymore",
    }),
  );

  assert.equal(fields.eyebrow, "Task");
  assert.equal(fields.icon, "check-square");
  assert.equal(fields.excerpt, "not needed anymore");
});
