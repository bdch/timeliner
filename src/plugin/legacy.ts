import type { App } from "obsidian";

export const LEGACY_PLUGIN_ID = "obisidian-timeline";

interface AdapterLike {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
  mkdir(path: string): Promise<void>;
}

export async function migrateLegacyPluginData(
  app: App,
  newDir: string | undefined,
): Promise<boolean> {
  if (!newDir) {
    return false;
  }

  const oldDir = `${app.vault.configDir}/plugins/${LEGACY_PLUGIN_ID}`;

  if (oldDir === newDir) {
    return false;
  }

  const adapter = app.vault.adapter as unknown as AdapterLike;

  if (!(await safeExists(adapter, oldDir))) {
    return false;
  }

  let migrated = false;

  if (
    (await safeExists(adapter, `${oldDir}/data.json`)) &&
    !(await safeExists(adapter, `${newDir}/data.json`))
  ) {
    await ensureDir(adapter, newDir);
    await adapter.write(
      `${newDir}/data.json`,
      await adapter.read(`${oldDir}/data.json`),
    );
    migrated = true;
  }

  let listing: { files: string[] };

  try {
    listing = await adapter.list(oldDir);
  } catch {
    return migrated;
  }

  for (const file of listing.files) {
    const name = file.slice(oldDir.length + 1);

    if (!name.startsWith("activity-log") || !name.endsWith(".jsonl")) {
      continue;
    }

    const target = `${newDir}/${name}`;

    if (await safeExists(adapter, target)) {
      continue;
    }

    await ensureDir(adapter, newDir);
    await adapter.write(target, await adapter.read(file));
    migrated = true;
  }

  return migrated;
}

async function ensureDir(adapter: AdapterLike, path: string): Promise<void> {
  if (!(await safeExists(adapter, path))) {
    await adapter.mkdir(path);
  }
}

async function safeExists(adapter: AdapterLike, path: string): Promise<boolean> {
  try {
    return await adapter.exists(path);
  } catch {
    return false;
  }
}
