import { join } from "node:path";
import { serve } from "srvx/node";
import { staticMiddleware } from "srvx/static";
import dashboard from "../dist/server/server";

process.env.TRACKIE_DB ??= __DEFAULT_DATABASE__;

function listen(port) {
  return serve({
    hostname: "127.0.0.1",
    port,
    silent: true,
    gracefulShutdown: false,
    middleware: [staticMiddleware({ dir: join(import.meta.dirname, "client") })],
    fetch: dashboard.fetch,
  }).ready();
}

// Keep the widget's browser links working unless another server owns 4317.
const server = await listen(4317).catch((error) => {
  if (error.code !== "EADDRINUSE") throw error;
  return listen(0);
});
const port = new URL(server.url).port;
process.env.TRACKIE_DESKTOP_PORT = port;
process.stdout.write(port + "\n");

// Tauri owns the other end of the pipe. EOF covers quits and crashes.
process.stdin.once("end", () => server.close(true));
process.stdin.resume();
