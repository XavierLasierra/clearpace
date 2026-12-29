# AGENTS.md

## Repository overview

ClearPace is an Obsidian community plugin, for desktop and mobile, that plans road races from 5K to the marathon and compares the plan with completed runs. All data lives in the user's vault as Markdown notes and FIT files.

## Tech stack

- **Workspace:** pnpm, with packages under `packages/`.
- **`packages/core`** (`@clearpace/core`): domain logic in pure TypeScript, with zod/mini schemas and Vitest tests. It has no Obsidian, DOM, Preact or Node imports, and ESLint enforces that. It is consumed as source, so it has no build step. Inside core, import with relative paths. The package's public API is `src/index.ts`.
- **`packages/obsidian-plugin`**: a thin adapter. It provides the views (Preact in an `ItemView`, imported from `preact/compat`), commands, settings, and a `Store` implementation over the Vault API. esbuild bundles it to `dist/`. Imports use `@/*` → `src/*`.
- **`packages/claude-desktop`**: the `.mcpb` extension for Claude Desktop, a dependency-free Node script that passes MCP messages from stdio to the plugin's local server.
- **Repo root:** `manifest.json` and `versions.json` are the plugin's release metadata. The build copies them into `dist/`.
- **Language:** every UI string goes through `t()` (`core/src/i18n`). Values are stored in SI units (metres, seconds) and shown in km.

## Standard commands

- Dev build (watch): `pnpm dev`
- Tests: `pnpm test`
- Lint: `pnpm lint`. It runs from the root, because it checks `manifest.json` and `package.json` too.
- Typecheck: `pnpm typecheck`
- Format: `pnpm format`
- Release: bump `manifest.json`, `versions.json` and the plugin's `package.json`, then push a tag equal to the version (no `v`). The workflow creates a draft release.

## Plugin rules

Follow Obsidian's [plugin guidelines](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines). In short:

- Use the Vault API, never `vault.adapter`. Write frontmatter with `processFrontMatter`. Normalise paths with `normalizePath`.
- Make network calls only with `requestUrl`.
- Keep no references to views. Clean up through `register*`.
- Write UI text in sentence case. Style with Obsidian CSS variables only.
- Secrets go in `app.secretStorage`.
- `data.json` syncs with the vault, so it holds only what every device shares. What belongs to one device, such as its last sync, goes in `app.saveLocalStorage`.
- Real vaults hold ClearPace notes. Every breaking change to the note schema (a renamed, removed or newly required key, or a changed meaning) bumps `SCHEMA_VERSION` and ships with a migration that upgrades notes by their `clearpace` version. A new optional key needs neither.
- Do not add `react-dom`: it creates script elements, which Obsidian's automated review rejects. The production build fails if `main.js` can create one.
- Every dependency must allow distribution under AGPL-3.0. Garmin's FIT SDK (`@garmin/fitsdk`) does not, so never add it. Use `fit-file-parser` instead.
- Only `src/mcp` may use Node: it loads `node:http` with a dynamic `import()`, on desktop, when the runner turns on AI apps. Nothing else may need Node at runtime. The production build fails if `main.js` requires anything other than `obsidian`, `@codemirror/*`, `@lezer/*` or `node:http`.
- What an AI app reads is built field by field in core's `assistant/share.ts`. Never pass a note, a path or an error message to it from anywhere else.

## Docs

`CONTRIBUTING.md` maps the folders and lists the steps for common changes. Update it when a step changes.

This repo keeps only the code and lasting docs (`docs/`). Execution plans are not committed.
