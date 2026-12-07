import assert from "node:assert/strict";
import test from "node:test";
import {
  LEGACY_PLUGIN_ID,
  migrateLegacyPluginData,
} from "../src/plugin/legacy.ts";

class FakeAdapter {
  files = new Map();
  dirs = new Set();

  async exists(path) {
    return this.files.has(path) || this.dirs.has(path);
  }

  async read(path) {
    const value = this.files.get(path);

    if (value === undefined) {
      throw new Error(`Missing file: ${path}`);
    }

    return value;
  }

  async write(path, data) {
    this.files.set(path, data);
  }

  async mkdir(path) {
    this.dirs.add(path);
  }

  async list(path) {
    if (!this.dirs.has(path)) {
      throw new Error(`Missing folder: ${path}`);
    }

    const prefix = `${path}/`;
    const files = [...this.files.keys()].filter(
      (file) => file.startsWith(prefix) && !file.slice(prefix.length).includes("/"),
    );

    return { files, folders: [] };
  }
}

function makeApp() {
  const adapter = new FakeAdapter();
  const app = {
    vault: {
      configDir: ".obsidian",
      adapter,
    },
  };

  return { app, adapter };
}

const oldDir = `.obsidian/plugins/${LEGACY_PLUGIN_ID}`;
const newDir = ".obsidian/plugins/timeliner";

test("copies legacy settings and activity logs once", async () => {
  const { app, adapter } = makeApp();
  adapter.dirs.add(oldDir);
  adapter.dirs.add(newDir);
  adapter.files.set(`${oldDir}/data.json`, '{"goalFolder":"Ziele"}');
  adapter.files.set(`${oldDir}/activity-log.jsonl`, "old event\n");
  adapter.files.set(`${oldDir}/activity-log.123.jsonl`, "archive\n");
  adapter.files.set(`${oldDir}/notes.txt`, "keep out");

  assert.equal(await migrateLegacyPluginData(app, newDir), true);
  assert.equal(
    adapter.files.get(`${newDir}/data.json`),
    '{"goalFolder":"Ziele"}',
  );
  assert.equal(adapter.files.get(`${newDir}/activity-log.jsonl`), "old event\n");
  assert.equal(adapter.files.get(`${newDir}/activity-log.123.jsonl`), "archive\n");
  assert.equal(adapter.files.has(`${newDir}/notes.txt`), false);
  assert.equal(adapter.files.get(`${oldDir}/data.json`), '{"goalFolder":"Ziele"}');
});

test("keeps existing new settings and fills missing logs", async () => {
  const { app, adapter } = makeApp();
  adapter.dirs.add(oldDir);
  adapter.dirs.add(newDir);
  adapter.files.set(`${oldDir}/data.json`, '{"goalFolder":"Ziele"}');
  adapter.files.set(`${oldDir}/activity-log.jsonl`, "old event\n");
  adapter.files.set(`${newDir}/data.json`, '{"goalFolder":"Goals"}');

  assert.equal(await migrateLegacyPluginData(app, newDir), true);
  assert.equal(
    adapter.files.get(`${newDir}/data.json`),
    '{"goalFolder":"Goals"}',
  );
  assert.equal(adapter.files.get(`${newDir}/activity-log.jsonl`), "old event\n");
});

test("does nothing when the legacy folder is absent", async () => {
  const { app, adapter } = makeApp();
  adapter.dirs.add(newDir);

  assert.equal(await migrateLegacyPluginData(app, newDir), false);
});

test("creates the new plugin folder when needed", async () => {
  const { app, adapter } = makeApp();
  adapter.dirs.add(oldDir);
  adapter.files.set(`${oldDir}/data.json`, "{}");

  assert.equal(await migrateLegacyPluginData(app, newDir), true);
  assert.equal(adapter.dirs.has(newDir), true);
  assert.equal(adapter.files.get(`${newDir}/data.json`), "{}");
});
