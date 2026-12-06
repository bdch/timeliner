import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const fixturesDir = path.join(root, "test-fixtures", "Goals");
const outDir = path.join(here, "dist");

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const goals = [];

for (const name of (await readdir(fixturesDir)).sort()) {
  if (!name.endsWith(".md")) {
    continue;
  }

  const source = await readFile(path.join(fixturesDir, name), "utf8");
  const basename = name.slice(0, -".md".length);

  goals.push({
    path: `Goals/${name}`,
    basename,
    frontmatter: parseFrontmatter(source, name),
  });
}

await writeFile(
  path.join(outDir, "fixtures.json"),
  `${JSON.stringify(goals, null, 2)}\n`,
);
await cp(path.join(here, "index.html"), path.join(outDir, "index.html"));
await cp(path.join(here, "harness.css"), path.join(outDir, "harness.css"));
await cp(path.join(root, "styles.css"), path.join(outDir, "styles.css"));

await build({
  entryPoints: [path.join(here, "harness.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
  alias: { obsidian: path.join(here, "obsidian-stub.ts") },
  outfile: path.join(outDir, "harness.js"),
  logLevel: "info",
});

console.log(`Built visual harness with ${goals.length} goal fixtures.`);

function parseFrontmatter(source, name) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);

  if (!match?.[1]) {
    throw new Error(`Missing frontmatter in ${name}`);
  }

  const data = {};
  let key = null;

  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trimEnd();

    if (!line.trim() || line.trimStart().startsWith("#")) {
      continue;
    }

    const item = /^\s*-\s+(.*)$/.exec(line);

    if (item && key) {
      const list = Array.isArray(data[key]) ? data[key] : [];
      list.push(parseScalar(item[1]));
      data[key] = list;
      continue;
    }

    const entry = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);

    if (!entry) {
      continue;
    }

    key = entry[1];
    data[key] = entry[2] === "" ? null : parseScalar(entry[2]);
  }

  return data;
}

function parseScalar(value) {
  const trimmed = value.trim();

  if (trimmed === "true") {
    return true;
  }

  if (trimmed === "false") {
    return false;
  }

  if (trimmed === "[]") {
    return [];
  }

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}
