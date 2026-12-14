import { mkdir, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

const built = await build({
  configFile: false,
  root: fileURLToPath(new URL("../", import.meta.url)),
  resolve: { tsconfigPaths: true },
  plugins: [tailwind(), react()],
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: Infinity,
    rolldownOptions: {
      input: fileURLToPath(new URL("../src/mcp-app/work-list.tsx", import.meta.url)),
    },
  },
});

if (Array.isArray(built) || !("output" in built)) throw new Error("Expected one MCP App bundle.");
const script = built.output.find((part) => part.type === "chunk");
const style = built.output.find((part) => part.type === "asset" && part.fileName.endsWith(".css"));
if (
  built.output.length !== 2 ||
  !script ||
  !style ||
  style.type !== "asset" ||
  typeof style.source !== "string"
)
  throw new Error("Expected one script and one stylesheet for the MCP App.");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Trackie · My work</title>
<style>${style.source.replace(/<\/style/gi, "<\\/style")}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${script.code.replace(/<\/script/gi, "<\\/script")}</script>
</body>
</html>
`;
const directory = new URL("../dist/mcp/", import.meta.url);
const pending = new URL(`work-list.${process.pid}.tmp`, directory);
await mkdir(directory, { recursive: true });
await writeFile(pending, html);
await rename(pending, new URL("work-list.html", directory));
