# Coding rules

1. Avoid `useEffect` when possible. Derive values during render and handle user actions in event handlers. Reserve effects for syncing with external systems like the browser or the MCP host.
2. Avoid deprecated APIs. Run `npm run lint` to catch them.

# React feature pattern

Follow `src/features/overview/` and `src/features/dashboard/` when adding or changing React features.

- Group components, hooks, styles, and helpers by feature under `src/features/<feature>/`. Keep routes thin and MCP host integration in `src/mcp-app/`. Prefer one React component per file.
- For stateful features, use a controller component such as `overview.tsx` to call a hook such as `use-overview.ts` and pass its result to `overview-view.tsx`. Keep state and business logic in the hook. Views render typed props and call callbacks. Simple display components can stand alone.
- Use Zustand for local UI state such as filters, selections, and drafts. Use `useLocalStore` from `src/hooks/use-local-store.ts` to scope state to the mounted feature. Extract related state transitions into a store like `overview-store.ts`.
- Use TanStack React Query for server state. Keep request functions and query keys together, as in `src/features/dashboard/items.ts`. After a mutation, invalidate the affected queries or update the cache with the confirmed result. For snapshots pushed by the MCP host, follow `src/mcp-app/use-work-list.ts`.
- Derive filtered lists and counts from query data and local selections. Avoid copying query results into Zustand. When editing, keep the draft and its starting revision together so a refresh cannot overwrite unsaved work.
- Reuse shadcn components in `src/components/ui/` and check the shadcn registry before building a custom control. Keep related shadcn primitives together in their generated files.

# Learning more about Effect

This repository uses the Effect TypeScript library.

Before writing any Effect code, read `node_modules/effect/AGENTS.md` in full and follow its links as needed.

For APIs and concepts the guide doesn't cover, search the source in `node_modules/effect/src`.
