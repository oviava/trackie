import { cp } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

// Bundle the production server and its dependencies so Finder can launch
// the app without the checkout's node_modules or a running Vite process.
await build({
  configFile: false,
  define: {
    __DEFAULT_DATABASE__: JSON.stringify(resolve(process.env.TRACKIE_DB ?? "data/trackie.sqlite")),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  ssr: { noExternal: true },
  build: {
    ssr: "scripts/desktop-server.mjs",
    target: "node26",
    outDir: "dist/desktop",
    rolldownOptions: {
      checks: { moduleLevelDirective: false },
      output: { entryFileNames: "server.mjs" },
    },
  },
});
await cp("dist/client", "dist/desktop/client", { recursive: true });
