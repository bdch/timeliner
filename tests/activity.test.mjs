import assert from "node:assert/strict";
import test from "node:test";
import {
  activityEventPath,
  activityLogPath,
  appendActivityEvent,
  createActivityEvent,
  eventMatchesFolder,
  filterActivityEvents,
  loadActivityEvents,
  parseActivityEvent,
  rotateActivityLog,
} from "../src/adapters/activity.ts";
import {
  activityGroups,
  barRows,
  folderOptions,
  heatmapCells,
} from "../src/views/activity-render.ts";
import { activityCardContent } from "../src/views/event-card.ts";

function makeApp() {
  const files = new Map();
  const dirs = new Set();

  return {
    files,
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
        async stat(path) {
          if (!files.has(path)) {
            throw new Error("ENOENT");
          }
          return { size: files.get(path).length };
        },
        async rename(oldPath, newPath) {
          files.set(newPath, files.get(oldPath));
          files.delete(oldPath);
        },
        async remove(path) {
          files.delete(path);
        },
        async list(directory) {
          return {
            files: [...files.keys()].filter((path) =>
              path.startsWith(`${directory}/`),
            ),
            folders: [],
          };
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

  const result = filterActivityEvents(events, ["note"], "TaskNotes");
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

test("rotates the log when it exceeds the size limit", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  await app.vault.adapter.append(path, "x".repeat(20));
  const archive = await rotateActivityLog(app, path, 10);

  assert.ok(archive?.includes("activity-log."));
  assert.equal(await app.vault.adapter.exists(path), false);
  assert.equal(await app.vault.adapter.exists(archive), true);
});

test("concurrent rotations keep a single archive", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  await app.vault.adapter.append(path, "x".repeat(20));
  const archives = await Promise.all([
    rotateActivityLog(app, path, 10),
    rotateActivityLog(app, path, 10),
  ]);

  assert.equal(archives.filter(Boolean).length, 1);
  assert.equal(
    [...app.files.keys()].filter((file) =>
      file.includes("activity-log."),
    ).length,
    1,
  );
});

test("keeps only the newest archives after rotation", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  for (const stamp of [1, 2, 3, 4]) {
    await app.vault.adapter.append(
      path.replace(/\.jsonl$/, `.${stamp}.jsonl`),
      "old\n",
    );
  }

  await app.vault.adapter.append(path, "x".repeat(20));
  await rotateActivityLog(app, path, 10);

  const archives = [...app.files.keys()].filter((file) =>
    /activity-log\.\d+(-[0-9]+)?\.jsonl$/.test(file),
  );
  assert.equal(archives.length, 3);
});

test("loads events from rotated logs", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";
  const archive = path.replace(/\.jsonl$/, ".1000.jsonl");

  await app.vault.adapter.append(
    archive,
    `${JSON.stringify({ id: "old", timestamp: 1, type: "note", origin: "core", title: "Old" })}\n`,
  );
  await app.vault.adapter.append(
    path,
    `${JSON.stringify({ id: "new", timestamp: 2, type: "note", origin: "core", title: "New" })}\n`,
  );

  const events = await loadActivityEvents(app, path);
  assert.deepEqual(
    events.map((event) => event.id),
    ["old", "new"],
  );
});

test("appends after a truncated line without merging", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  await app.vault.adapter.append(path, '{"id":"broken"');
  const event = await appendActivityEvent(
    app,
    { type: "note", origin: "core", title: "Recovered" },
    path,
  );

  const raw = await app.vault.adapter.read(path);
  assert.equal(raw.split(/\r?\n/).filter(Boolean).length, 2);

  const events = await loadActivityEvents(app, path);
  assert.deepEqual(
    events.map((loaded) => loaded.id),
    [event.id],
  );
});

test("orders same-stamp archives by suffix", async () => {
  const app = makeApp();
  const path = ".obsidian/plugins/obisidian-timeline/activity-log.jsonl";

  for (const suffix of ["", "-1", "-2", "-3"]) {
    await app.vault.adapter.append(
      path.replace(/\.jsonl$/, `.100${suffix}.jsonl`),
      "old\n",
    );
  }

  await app.vault.adapter.append(path, "x".repeat(20));
  await rotateActivityLog(app, path, 10);

  const archives = [...app.files.keys()].filter((file) =>
    /activity-log\.\d+(-[0-9]+)?\.jsonl$/.test(file),
  );
  assert.equal(archives.length, 3);
  assert.ok(!archives.some((file) => file.endsWith("100.jsonl")));
  assert.ok(!archives.some((file) => file.endsWith("100-1.jsonl")));
  assert.ok(archives.some((file) => file.endsWith("100-3.jsonl")));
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
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "core",
      title: "Note A",
      path: "Notes/A.md",
      action: "edited",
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

test("pathless events fall back to the origin in the meta line", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "manual",
      title: "No path",
    }),
  );

  assert.equal(fields.meta, "Manual");
});

test("day and month headers get distinct ids on the first of the month", () => {
  const groups = activityGroups([
    createActivityEvent({
      timestamp: new Date(2026, 1, 1, 9, 0).getTime(),
      type: "note",
      origin: "core",
      title: "First",
    }),
  ]);

  assert.notEqual(groups[0].day.id, groups[0].month.id);
});

test("captures show their origin in the eyebrow", () => {
  const fields = activityCardContent(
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
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal reached: X",
      goalPath: "Goals/X.md",
      action: "reached",
    }),
  );

  assert.equal(fields.eyebrow, "Goal reached");
  assert.equal(fields.icon, "target");
  assert.equal(fields.meta, "Goals/X.md");
});

test("a free-text reason becomes the excerpt", () => {
  const fields = activityCardContent(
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

test("legacy reason codes become actions", () => {
  const event = createActivityEvent({
    timestamp: 1,
    type: "task",
    origin: "tasks",
    title: "Task",
    reason: "task-completed",
  });

  assert.equal(event.action, "completed");
  assert.equal(event.reason, undefined);

  const fields = activityCardContent(event);
  assert.equal(fields.eyebrow, "Task completed");
  assert.equal(fields.icon, "check");
  assert.equal(fields.excerpt, undefined);
});

test("reopened tasks normalize and render", () => {
  const event = createActivityEvent({
    timestamp: 1,
    type: "task",
    origin: "tasks",
    title: "Task reopened",
    reason: "task-reopened",
  });

  assert.equal(event.action, "reopened");
  assert.equal(event.reason, undefined);

  const fields = activityCardContent(event);
  assert.equal(fields.eyebrow, "Task reopened");
  assert.equal(fields.icon, "refresh-cw");
});

test("parsing keeps an explicit reopened action", () => {
  const event = parseActivityEvent({
    id: "x",
    timestamp: 1,
    type: "task",
    origin: "tasks",
    title: "Task",
    action: "reopened",
  });

  assert.equal(event?.action, "reopened");
});

test("parsing maps legacy reasons and keeps free text", () => {
  const legacy = parseActivityEvent({
    id: "x",
    timestamp: 1,
    type: "note",
    origin: "core",
    title: "Note",
    reason: "note-edited",
  });

  assert.equal(legacy.action, "edited");
  assert.equal(legacy.reason, undefined);

  const freeText = parseActivityEvent({
    id: "y",
    timestamp: 1,
    type: "task",
    origin: "tasks",
    title: "Task",
    action: "killed",
    reason: "not needed anymore",
  });

  assert.equal(freeText.action, "killed");
  assert.equal(freeText.reason, "not needed anymore");
  assert.equal(activityCardContent(freeText).excerpt, "not needed anymore");
});

test("an action drops a legacy reason code but keeps free text", () => {
  const legacy = createActivityEvent({
    timestamp: 1,
    type: "note",
    origin: "goal-watch",
    title: "Goal",
    goalPath: "Goals/X.md",
    action: "created",
    reason: "goal-created",
  });

  assert.equal(legacy.action, "created");
  assert.equal(legacy.reason, undefined);

  const freeText = createActivityEvent({
    timestamp: 1,
    type: "task",
    origin: "tasks",
    title: "Task",
    action: "killed",
    reason: "not needed anymore",
  });

  assert.equal(freeText.reason, "not needed anymore");
});

test("folder matching uses goalPath when path is missing", () => {
  const event = createActivityEvent({
    timestamp: 1,
    type: "note",
    origin: "goal-watch",
    title: "Goal created: X",
    goalPath: "Goals/X.md",
    action: "created",
  });

  assert.equal(activityEventPath(event), "Goals/X.md");
  assert.equal(eventMatchesFolder(event, "Goals"), true);
  assert.equal(eventMatchesFolder(event, "Notes"), false);
  assert.deepEqual(folderOptions([event]), ["Goals"]);
  assert.equal(filterActivityEvents([event], "all", "Goals").length, 1);
  assert.equal(filterActivityEvents([event], "all", "Notes").length, 0);
});

test("folder filter does not match sibling folder prefixes", () => {
  const event = createActivityEvent({
    timestamp: 1,
    type: "note",
    origin: "core",
    title: "Archived",
    path: "Notes Archive/A.md",
  });

  assert.equal(eventMatchesFolder(event, "Notes"), false);
  assert.equal(eventMatchesFolder(event, "Notes Archive"), true);
});

test("parsing drops unknown actions", () => {
  const event = parseActivityEvent({
    id: "z",
    timestamp: 1,
    type: "note",
    origin: "core",
    title: "Note",
    action: "archived",
  });

  assert.equal(event.action, undefined);
});

test("goal status changes render a transition in the meta line", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal status changed: X",
      goalPath: "Goals/X.md",
      action: "status-changed",
      meta: { status_before: "active", status_after: "achieved" },
    }),
  );

  assert.equal(fields.meta, "Goals/X.md \u00b7 Active \u2192 Achieved");
});

test("legacy German status transitions render English labels", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal status changed: X",
      goalPath: "Goals/X.md",
      action: "status-changed",
      meta: { status_before: "aktiv", status_after: "erreicht" },
    }),
  );

  assert.equal(fields.meta, "Goals/X.md \u00b7 Active \u2192 Achieved");
});

test("status labels are case-insensitive", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal status changed: X",
      goalPath: "Goals/X.md",
      action: "status-changed",
      meta: { status_before: "Aktiv", status_after: "Erreicht" },
    }),
  );

  assert.equal(fields.meta, "Goals/X.md \u00b7 Active \u2192 Achieved");
});

test("replanned goals render the plan-ende transition", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal replanned: X",
      goalPath: "Goals/X.md",
      action: "replanned",
      meta: {
        plan_ende_before: "2026-12-31",
        plan_ende_after: "2027-06-30",
      },
    }),
  );

  assert.equal(
    fields.meta,
    "Goals/X.md \u00b7 2026-12-31 \u2192 2027-06-30",
  );
});

test("transitions with an empty side fall back to the path", () => {
  const fields = activityCardContent(
    createActivityEvent({
      timestamp: 1,
      type: "note",
      origin: "goal-watch",
      title: "Goal replanned: X",
      goalPath: "Goals/X.md",
      action: "replanned",
      meta: { plan_ende_before: "", plan_ende_after: "2027-06-30" },
    }),
  );

  assert.equal(fields.meta, "Goals/X.md");
});

test("activity groups sort newest first", () => {
  const groups = activityGroups([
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
    groups.flatMap((group) => group.rows.map((row) => row.title)),
    ["Newer", "Older"],
  );
});

test("activity groups carry month and day headers with counts", () => {
  const groups = activityGroups([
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

  assert.equal(groups[0].month.label, "February 2026");
  assert.equal(groups[0].day.meta, "1 event");
  assert.equal(groups[1].month.label, "January 2026");
  assert.equal(groups[1].day.label, "Mon, Jan 5");
  assert.equal(groups[1].day.meta, "2 events");
  assert.equal(groups[1].rows.length, 2);
  assert.notEqual(groups[1].month.id, groups[0].month.id);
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
      goalPath: "Goals/E.md",
    }),
    createActivityEvent({
      timestamp: 6,
      type: "note",
      origin: "manual",
      title: "No path",
    }),
  ]);

  assert.deepEqual(folders, ["Clippings", "Goals", "Notes", "TaskNotes"]);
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
  const groups = activityGroups([
    createActivityEvent({
      timestamp: Date.now(),
      type: "note",
      origin: "core",
      title: "Now",
    }),
  ]);

  assert.equal(groups[0].day.meta, "Today");
});
