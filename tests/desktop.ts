import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";

const entry = resolve(
  "src-tauri/target/release/bundle/macos/Trackie.app/Contents/Resources/dashboard/server.mjs",
);

void test(
  "desktop servers share work but accept writes only from their own window origin",
  { timeout: 15000 },
  async (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "trackie-desktop-"));
    const db = join(cwd, "tasks.sqlite");
    t.after(() => rmSync(cwd, { force: true, recursive: true }));

    async function launch() {
      const child = spawn(process.execPath, [entry], {
        cwd,
        env: { ...process.env, TRACKIE_DB: db },
        stdio: ["pipe", "pipe", "inherit"],
      });
      t.after(() => {
        if (child.exitCode === null) child.kill();
      });
      const output = createInterface({ input: child.stdout });
      const { value } = await output[Symbol.asyncIterator]().next();
      assert.ok(value, "Dashboard exited before reporting its port");
      assert.match(value, /^\d+$/);
      return {
        origin: "http://127.0.0.1:" + value,
        async quit() {
          const exit = once(child, "exit");
          child.stdin.end();
          assert.deepEqual(await exit, [0, null]);
        },
      };
    }

    const first = await launch();
    const second = await launch();
    assert.notEqual(first.origin, second.origin);
    const html = await (await fetch(first.origin)).text();
    assert.match(html, /My work/);
    const add = (origin: string) =>
      fetch(second.origin + "/api/items", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({
          action: "add",
          title: "Test desktop",
          status: "Saved",
          nextAction: "",
        }),
      });
    assert.equal((await add(first.origin)).status, 403);
    assert.equal((await add(second.origin)).status, 200);
    await second.quit();
    const items = await (await fetch(first.origin + "/api/items")).json();
    assert.deepEqual(
      items.map((item: { title: string }) => item.title),
      ["Test desktop"],
    );
    await first.quit();
  },
);
