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
import {
  activityCardFields,
  activityRows,
  barRows,
  folderOptions,
  heatmapCells,
} from "../src/views/activity-render.ts";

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

test("activity rows sort chronologically before grouping", () => {
  const rows = activityRows([
    createActivityEvent({
      timestamp: new Date(2026, 0, 6, 12, 0).getTime(),
      type: "note",
      origin: "core",
      title: "Newer",
    }),
    createActivityEvent({
      timestamp: new Date(2026, 0, 5, 12, 0).getTime(),
      type: "note",
      origin: "core",
      title: "Older",
    }),
  ]);

  assert.deepEqual(
    rows.map((row) => row.title),
    ["Older", "Newer"],
  );
});

test("activity rows carry month and day headers with counts", () => {
  const rows = activityRows([
    createActivityEvent({
      timestamp: new Date(2026, 0, 5, 9, 0).getTime(),
      type: "note",
      origin: "core",
      title: "A",
    }),
    createActivityEvent({
      timestamp: new Date(2026, 0, 5, 17, 0).getTime(),
      type: "task",
      origin: "tasks",
      title: "B",
    }),
    createActivityEvent({
      timestamp: new Date(2026, 1, 2, 8, 0).getTime(),
      type: "note",
      origin: "core",
      title: "C",
    }),
  ]);

  assert.equal(rows[0].month.label, "Januar 2026");
  assert.equal(rows[0].day.label, "Mo., 5. Jan.");
  assert.equal(rows[0].day.meta, "2 events");
  assert.equal(rows[1].month.id, rows[0].month.id);
  assert.equal(rows[1].day.id, rows[0].day.id);
  assert.equal(rows[1].day.meta, "2 events");
  assert.equal(rows[2].month.label, "Februar 2026");
  assert.notEqual(rows[2].month.id, rows[0].month.id);
  assert.equal(rows[2].day.meta, "1 event");
});

test("folder options list unique top-level folders", () => {
  const folders = folderOptions([
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "core",
      title: "A",
      path: "Notes/A.md",
    }),
    createActivityEvent({
      timestamp: 2,
      type: "note",
      origin: "core",
      title: "B",
      path: "Notes/B.md",
    }),
    createActivityEvent({
      timestamp: 3,
      type: "task",
      origin: "tasks",
      title: "C",
      path: "TaskNotes/Tasks/C.md",
    }),
    createActivityEvent({
      timestamp: 4,
      type: "capture",
      origin: "clippings",
      title: "D",
      path: "Clippings/D.md",
    }),
    createActivityEvent({
      timestamp: 5,
      type: "note",
      origin: "goal-watch",
      title: "E",
      goalPath: "Ziele/E.md",
    }),
    createActivityEvent({
      timestamp: 6,
      type: "note",
      origin: "manual",
      title: "No path",
    }),
  ]);

  assert.deepEqual(folders, ["Clippings", "Notes", "TaskNotes", "Ziele"]);
});

test("heatmap cells are week aligned with counts and future flags", () => {
  const now = new Date(2026, 0, 7, 12, 0);
  const cells = heatmapCells(
    [
      createActivityEvent({
        timestamp: new Date(2026, 0, 6, 9, 0).getTime(),
        type: "note",
        origin: "core",
        title: "A",
      }),
      createActivityEvent({
        timestamp: new Date(2026, 0, 6, 18, 0).getTime(),
        type: "task",
        origin: "tasks",
        title: "B",
      }),
      createActivityEvent({
        timestamp: new Date(2025, 9, 1, 12, 0).getTime(),
        type: "note",
        origin: "core",
        title: "Outside the window",
      }),
    ],
    now,
  );

  assert.equal(cells.length, 70);
  assert.equal(cells[0].date.getTime(), new Date(2025, 10, 3).getTime());
  assert.equal(cells[69].date.getTime(), new Date(2026, 0, 11).getTime());
  assert.equal(cells.filter((cell) => cell.future).length, 4);

  const januarySixth = cells.find(
    (cell) => cell.date.getTime() === new Date(2026, 0, 6).getTime(),
  );
  assert.ok(januarySixth);
  assert.equal(januarySixth.count, 2);
  assert.equal(januarySixth.intensity, 4);
});

test("bar rows keep one row per type with its own color", () => {
  const rows = barRows([
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "core",
      title: "Note A",
    }),
    createActivityEvent({
      timestamp: 2,
      type: "note",
      origin: "core",
      title: "Note B",
    }),
    createActivityEvent({
      timestamp: 3,
      type: "task",
      origin: "tasks",
      title: "Task",
    }),
    createActivityEvent({
      timestamp: 4,
      type: "capture",
      origin: "clippings",
      title: "Capture",
    }),
    createActivityEvent({
      timestamp: 5,
      type: "canvas",
      origin: "core",
      title: "Canvas",
    }),
    createActivityEvent({
      timestamp: 6,
      type: "snippet",
      origin: "core",
      title: "Snippet",
    }),
  ]);

  assert.deepEqual(
    rows.map((row) => [row.type, row.count]),
    [
      ["note", 2],
      ["task", 1],
      ["capture", 1],
      ["canvas", 1],
      ["snippet", 1],
    ],
  );
  assert.deepEqual(
    rows.map((row) => row.color),
    [
      "var(--color-blue)",
      "var(--color-green)",
      "var(--color-orange)",
      "var(--color-purple)",
      "var(--color-pink)",
    ],
  );
});

test("the current day is labelled Today", () => {
  const rows = activityRows([
    createActivityEvent({
      timestamp: Date.now(),
      type: "note",
      origin: "core",
      title: "Now",
    }),
  ]);

  assert.equal(rows[0].day.meta, "Today");
});
