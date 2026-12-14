# Trackie

Give Codex a task and follow its progress in **My work**. Trackie shows what Codex is doing, what's next and when it needs your input.

[Build and install the Mac app](#build-and-install-the-mac-app) · [Run in a browser](#run-in-a-browser)

## Connect Codex

Install the Codex CLI and Node.js 26.12 or later in the 26.x series. Run all commands from the repository root.

```sh
npm ci
npm run build:mcp
codex mcp add trackie -- "$(command -v node)" "$PWD/scripts/mcp.ts"
```

This builds the inline widget and connects Codex to Trackie. For manual configuration, replace the last command with the settings in [codex.example.toml](codex.example.toml).

## Enable automatic tracking

Preview the changes to your Codex settings, then install the hooks and skill.

```sh
npm run tracking -- preview codex
npm run tracking -- install codex
```

Open `codex`, run `/hooks` and review the three Trackie commands before trusting them.

## Build and install the Mac app

On macOS 14 or later, install Xcode Command Line Tools and stable Rust. Run `npm ci` if you skipped the Codex setup.

```sh
npm run desktop:build
npm run test:desktop
npm run desktop
```

The last command opens the new build. To install it, quit Trackie and copy `src-tauri/target/release/bundle/macos/Trackie.app` to `~/Applications`. Open it from Finder. Keep Node and the checkout in place.

To update, run `npm ci` and `npm run build:mcp` after pulling changes, then rebuild and replace the installed app.

## Run in a browser

Run `npm run dev` and open [My work](http://127.0.0.1:4317). For a production build, run `npm run build` followed by `npm run preview`. Both dashboards share `data/trackie.sqlite`.

## Check your first task

Start a fresh Codex conversation and try "Review this project's test coverage and suggest three missing tests." Look for the task in **My work** as Codex reports progress. Ordinary questions and trivial edits usually stay off the list.

[Using Trackie](docs/usage.md) · [Tracking and removal](docs/tracking.md) · [Development and tests](docs/development.md)
