import { defineConfig } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.TRACKIE_TEST_DB ??= join(mkdtempSync(join(tmpdir(), "trackie-test-")), "list.sqlite");
const stub = join(mkdtempSync(join(tmpdir(), "trackie-queue-")), "fake-codex");
writeFileSync(
  stub,
  `#!${process.execPath}
require("node:fs").appendFileSync(process.env.TRACKIE_TEST_DB+".calls",JSON.stringify(process.argv.slice(2))+"\\n");
`,
  { mode: 0o700 },
);
export default defineConfig({
  testDir: "tests",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:14317", channel: "chrome", headless: true },
  webServer: {
    command: "npm run preview -- --port 14317 --bypass-lock",
    url: "http://127.0.0.1:14317",
    env: {
      TRACKIE_DB: process.env.TRACKIE_TEST_DB,
      TRACKIE_TEST_CLI: stub,
      TRACKIE_CODEX_BIN: stub,
    },
    reuseExistingServer: false,
  },
});
