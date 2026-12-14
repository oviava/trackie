import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runHook } from "../src/tracking-hooks.ts";

try {
  const host = process.argv[2];
  if (host === "codex" || host === "claude") {
    const path = process.env.TRACKIE_DB ?? resolve(import.meta.dirname, "../data/trackie.sqlite");
    const result = runHook(path, host, JSON.parse(readFileSync(0, "utf8")));
    if (result) process.stdout.write(JSON.stringify(result));
  }
} catch {
  // Missing, busy or incompatible local storage must never stop the user's task.
}
