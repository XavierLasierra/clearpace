# ClearPace

A running planner inside Obsidian. ClearPace will build science-based plans for road races from 5K to the marathon, explain every session, and compare the plan with the runs you did. Everything is stored as Markdown notes and FIT files in your vault.

> **Status: early development.** Nothing is ready for use yet. The first milestone is a personal alpha.

## Principles

- **Your files.** Plans, sessions and workouts are plain notes with frontmatter. You can read, edit, query, sync and keep them without ClearPace.
- **Explained, not black-box.** Plans come from published methods (VDOT paces, polarized or pyramidal intensity, block periodization). Each session says why it is there.
- **No telemetry.** ClearPace collects nothing about you or how you use it.

## Network use

The current version makes no network requests.

Planned and optional: syncing activities from the Garmin Connect Personal API with **your own** API key. When you turn it on, requests go straight from Obsidian to Garmin and the data is written to your vault. ClearPace runs no server, and the key is kept in Obsidian's secret storage, never in plugin settings. ClearPace is not affiliated with Garmin. This section will be updated before any network feature ships.

## Development

Requirements: Node 22.13+ and pnpm 11 (`corepack enable`).

```sh
pnpm install
pnpm dev         # rebuilds packages/obsidian-plugin/dist on change
pnpm test        # Vitest
pnpm lint        # ESLint, including eslint-plugin-obsidianmd
pnpm typecheck
pnpm build
```

To try it, link the build output into a test vault:

```sh
ln -s "$PWD/packages/obsidian-plugin/dist" /path/to/vault/.obsidian/plugins/clearpace
```

Then enable ClearPace under **Settings → Community plugins**. Use a test vault, not your real notes.

The layout and rules are in [AGENTS.md](AGENTS.md), and the note format is in [docs/vault-format.md](docs/vault-format.md).

## Third-party code

- [fit-file-parser](https://github.com/jimmykane/fit-parser) (MIT) reads FIT files. Garmin's official FIT SDK is not used, because its licence forbids distribution under copyleft licences such as the AGPL.
- [fflate](https://github.com/101arrowz/fflate) (MIT) unpacks ZIP files.
- [React](https://react.dev) (MIT) renders the views, and [zod](https://zod.dev) (MIT) validates note frontmatter.

## Licence

[AGPL-3.0](LICENSE). Contributions are welcome under the same licence, with no CLA. See [CONTRIBUTING.md](CONTRIBUTING.md).
