import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GOAL_SCHEMA,
  DEFAULT_STATUS_ALIASES,
  colorForStatus,
  goalConflicts,
  isGoalPath,
  loadGoalSpans,
  parseGoalDate,
  parseGoalNote,
} from "../src/adapters/goals.ts";

const baseFrontmatter = {
  tags: ["goal", "timeline"],
  "start-date": "2024-10-01",
  "end-date": "2028-03-31",
  color: "blue",
  status: "active",
  type: "range",
  showOnTimeline: true,
  categories: ["[[University]]"],
  voraussetzungen: [],
};

const note = (frontmatter) => ({
  path: "Goals/Studies.md",
  basename: "Studies",
  frontmatter,
});

test("German status aliases map to the English vocabulary", () => {
  const span = parseGoalNote(note({ ...baseFrontmatter, status: "aktiv" }));

  assert.ok(span);
  assert.equal(span.status, "active");
  assert.equal(span.color, "blue");
  assert.equal(span.rawStatus, "aktiv");
});

test("every legacy German status maps to its canonical status and color", () => {
  const cases = [
    ["geplant", "planned", "gray"],
    ["aktiv", "active", "blue"],
    ["erreicht", "achieved", "green"],
    ["gefährdet", "at-risk", "orange"],
    ["verworfen", "abandoned", "gray"],
  ];

  for (const [raw, status, color] of cases) {
    const span = parseGoalNote(note({ ...baseFrontmatter, status: raw }));

    assert.ok(span);
    assert.equal(span.status, status);
    assert.equal(span.color, color);
    assert.equal(span.rawStatus, raw);
  }
});

test("decomposed German status values are normalized", () => {
  const span = parseGoalNote(
    note({ ...baseFrontmatter, status: "gefährdet".normalize("NFD") }),
  );

  assert.ok(span);
  assert.equal(span.status, "at-risk");
  assert.equal(span.color, "orange");
});

test("English status values stay canonical", () => {
  const span = parseGoalNote(note({ ...baseFrontmatter, status: "active" }));

  assert.ok(span);
  assert.equal(span.status, "active");
  assert.equal(span.color, "blue");
  assert.equal(span.rawStatus, "active");
});

test("unknown statuses stay unknown instead of becoming planned", () => {
  const span = parseGoalNote(note({ ...baseFrontmatter, status: "paused" }));

  assert.ok(span);
  assert.equal(span.status, "unknown");
  assert.equal(span.color, "red");
  assert.equal(span.rawStatus, "paused");
});

test("a custom schema changes tags and status aliases", () => {
  const span = parseGoalNote(
    note({ ...baseFrontmatter, tags: ["objective"], status: "paused" }),
    {
      ...DEFAULT_GOAL_SCHEMA,
      tags: ["objective"],
      statusAliases: {
        ...DEFAULT_STATUS_ALIASES,
        paused: "planned",
      },
    },
  );

  assert.ok(span);
  assert.equal(span.status, "planned");
});

test("parses a valid range goal", () => {
  const span = parseGoalNote(note(baseFrontmatter));

  assert.ok(span);
  assert.equal(span.title, "Studies");
  assert.equal(span.kind, "range");
  assert.equal(span.status, "active");
  assert.equal(span.color, "blue");
  assert.equal(span.start.getFullYear(), 2024);
  assert.equal(span.start.getMonth(), 9);
  assert.equal(span.start.getDate(), 1);
  assert.equal(span.end.getFullYear(), 2028);
  assert.equal(span.end.getMonth(), 2);
  assert.equal(span.end.getDate(), 31);
  assert.deepEqual(span.categories, ["[[University]]"]);
});

test("requires both goal and timeline tags", () => {
  assert.equal(
    parseGoalNote(note({ ...baseFrontmatter, tags: ["goal"] })),
    null,
  );
  assert.equal(
    parseGoalNote(note({ ...baseFrontmatter, tags: ["timeline"] })),
    null,
  );
});

test("requires showOnTimeline and a valid start date", () => {
  assert.equal(
    parseGoalNote(note({ ...baseFrontmatter, showOnTimeline: false })),
    null,
  );
  assert.equal(
    parseGoalNote(note({ ...baseFrontmatter, "start-date": "not a date" })),
    null,
  );
  assert.equal(
    parseGoalNote(note({ ...baseFrontmatter, "start-date": undefined })),
    null,
  );
});

test("rejects an end date before the start date", () => {
  assert.equal(
    parseGoalNote(
      note({ ...baseFrontmatter, "end-date": "2023-01-01" }),
    ),
    null,
  );
});

test("renders point goals without collapsing the original plan horizon", () => {
  const span = parseGoalNote(
    note({
      ...baseFrontmatter,
      "start-date": "2026-11-22",
      "end-date": "2026-11-22",
      type: "point",
      status: "achieved",
      "plan-ende": "2026-12-31",
    }),
  );

  assert.ok(span);
  assert.equal(span.kind, "point");
  assert.equal(span.end.getTime(), span.start.getTime());
  assert.equal(span.plannedEnd?.getFullYear(), 2026);
  assert.equal(span.plannedEnd?.getMonth(), 11);
  assert.equal(span.plannedEnd?.getDate(), 31);
});

test("achieved goals keep their full original period", () => {
  const span = parseGoalNote(
    note({
      ...baseFrontmatter,
      status: "achieved",
      "start-date": "2020-01-01",
      "end-date": "2024-06-30",
      "plan-ende": "2026-01-01",
    }),
  );

  assert.ok(span);
  assert.equal(span.end.getFullYear(), 2024);
  assert.equal(span.end.getMonth(), 5);
  assert.equal(span.end.getDate(), 30);
});

test("maps every status to the contract color", () => {
  assert.equal(colorForStatus("planned"), "gray");
  assert.equal(colorForStatus("active"), "blue");
  assert.equal(colorForStatus("achieved"), "green");
  assert.equal(colorForStatus("at-risk"), "orange");
  assert.equal(colorForStatus("abandoned"), "gray");
  assert.equal(colorForStatus("unknown"), "red");
});

test("accepts a string tag list and ignores the hash prefix", () => {
  const span = parseGoalNote(
    note({ ...baseFrontmatter, tags: "#goal, #timeline" }),
  );

  assert.ok(span);
  assert.deepEqual(span.tags, ["goal", "timeline"]);
});

test("parses date-only strings as local dates", () => {
  const date = parseGoalDate("2026-11-30");

  assert.ok(date);
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 10);
  assert.equal(date.getDate(), 30);
  assert.equal(date.getHours(), 0);
});

test("detects a conflict when a dependent starts before its prerequisite ends", () => {
  const spans = [
    {
      path: "Goals/Studies.md",
      title: "Studies",
      start: new Date(2024, 9, 1),
      end: new Date(2028, 2, 31),
      status: "active",
      color: "blue",
      kind: "range",
      tags: ["goal", "timeline"],
      showOnTimeline: true,
      categories: [],
      dependsOn: [],
      precedes: [],
      follows: [],
      lane: 0,
    },
    {
      path: "Goals/Side job.md",
      title: "Side job",
      start: new Date(2027, 0, 1),
      end: new Date(2027, 11, 31),
      status: "at-risk",
      color: "orange",
      kind: "range",
      tags: ["goal", "timeline"],
      showOnTimeline: true,
      categories: [],
      dependsOn: ["[[Studies]]"],
      precedes: [],
      follows: [],
      lane: 0,
    },
  ];

  const conflicts = goalConflicts(spans);
  assert.deepEqual([...conflicts.keys()], ["Goals/Side job.md"]);
  assert.deepEqual(conflicts.get("Goals/Side job.md"), ["Studies"]);
});

test("goal paths stay inside the configured folder", () => {
  assert.equal(isGoalPath("Goals/Studies.md"), true);
  assert.equal(isGoalPath("goals/Studies.md"), true);
  assert.equal(isGoalPath("Goals/Sub/Studies.md"), true);
  assert.equal(isGoalPath("GoalsArchive/Studies.md"), false);
  assert.equal(isGoalPath("Notes/Studies.md"), false);
  assert.equal(isGoalPath("Ziele/Studies.md", "Ziele"), true);
});

test("loads and sorts only valid goals from the goal folder", () => {
  const goalFile = { path: "Goals/Studies.md", basename: "Studies" };
  const secondFile = { path: "Goals/Emigrate.md", basename: "Emigrate" };
  const ignoredFile = { path: "Notes/Idea.md", basename: "Idea" };
  const caches = new Map([
    [
      goalFile,
      {
        frontmatter: {
          ...baseFrontmatter,
          "start-date": "2030-01-01",
          "end-date": "2033-12-31",
        },
      },
    ],
    [
      secondFile,
      {
        frontmatter: {
          ...baseFrontmatter,
          "start-date": "2024-01-01",
          "end-date": "2026-12-31",
        },
      },
    ],
    [
      ignoredFile,
      {
        frontmatter: {
          ...baseFrontmatter,
          "start-date": "2024-01-01",
        },
      },
    ],
  ]);

  const app = {
    vault: {
      getMarkdownFiles: () => [goalFile, ignoredFile, secondFile],
    },
    metadataCache: {
      getFileCache: (file) => caches.get(file),
    },
  };

  const spans = loadGoalSpans(app);

  assert.deepEqual(
    spans.map((span) => span.title),
    ["Emigrate", "Studies"],
  );
});
