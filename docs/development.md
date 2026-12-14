# Development

Run `npm ci` in the repository root. Start the development server with `npm run dev`. To preview a production build, stop the development server, run `npm run build`, then run `npm run preview`. Both servers use [port 4317](http://127.0.0.1:4317). The browser API accepts same-origin writes.

The [Store service](../src/store.ts) uses Effect to manage SQLite connections. The MCP server shares one runtime across tool calls. Each HTTP request and tracking hook owns a scope that closes its connection when the operation finishes. A write transaction runs synchronously. Reply delivery releases the write lock before calling Codex.

Import Effect modules directly, for example `import * as Effect from "effect/Effect"`. Use the shared Zod schemas in [model.ts](../src/model.ts) for the MCP and browser contracts.

`npm run lint` runs type-aware Oxlint. The [local rules](../.oxlintrc.json) adapt [Effect's configuration](https://github.com/Effect-TS/effect/blob/main/.oxlintrc.json) and [shared preset](https://github.com/Effect-TS/effect/blob/main/packages/tools/oxc/oxlintrc.json). Built-in import rules replace the monorepo's private plugin for Effect imports and relative JavaScript extensions. The configuration permits CSS imports and console output in scripts and tests. Run `npm run format` to apply Oxfmt.

## Verify

Install Google Chrome for the browser tests. Build first so the tests can load the dashboard and MCP widget.

```sh
npm run build
npm run typecheck
npm run lint
npm run format:check
npm test
```

The browser test uses installed Google Chrome, starts a separate test UI on port 14317, and uses an isolated SQLite database in a temporary directory. The Playwright tests double as the MCP smoke client and an iframe host for the standard MCP Apps bridge. It initializes the SDK over stdio, lists and calls tools, then checks that the browser and a restarted MCP process read the saved work. The iframe test also verifies the HTML resource, a keyboard status change, Undo, and rejection of a stale Undo. Only fabricated Codex links are used.

The `typescript` package pins the official native compiler at 7.0.2, which runs via `tsc`. TanStack Start serves the same-origin API and builds the React frontend. The project uses the official [shadcn skill](https://ui.shadcn.com/docs/skills) in `.agents/skills/shadcn`, with registry components checked into the repo.
