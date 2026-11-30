import { defineConfig } from "@playwright/test";
import {
  tameworkProjects,
  tameworkSnapshotPathTemplate,
} from "@bdch/tamework";

export default defineConfig({
  testDir: "./tests/visual",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  fullyParallel: true,
  // Never rewrite a baseline during a normal run.
  updateSnapshots: "none",
  snapshotPathTemplate: tameworkSnapshotPathTemplate,
  reporter: [["list"], ["html", { open: "never" }]],
  projects: tameworkProjects([
    { width: 1280, height: 900, name: "desktop" },
  ]),
  use: {
    baseURL: "http://127.0.0.1:4173",
    colorScheme: "light",
    reducedMotion: "reduce",
  },
  webServer: {
    command: "node tests/visual/server.mjs",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
  },
});
