import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const config: WebdriverIO.Config = {
  runner: "local",
  framework: "mocha",
  specs: ["./tests/e2e/**/*.e2e.ts"],
  maxInstances: 1,
  capabilities: [
    {
      browserName: "obsidian",
      "wdio:obsidianOptions": {
        appVersion: "latest",
        installerVersion: "latest",
        plugins: ["."],
        vault: "test-fixtures",
      },
    },
  ],
  services: ["obsidian"],
  reporters: ["spec"],
  cacheDir: path.resolve(here, ".obsidian-cache"),
  mochaOpts: {
    ui: "bdd",
    timeout: 120_000,
  },
  logLevel: "warn",
  injectGlobals: false,
};
