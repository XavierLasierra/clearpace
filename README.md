# ClearPace

A running planner inside Obsidian. ClearPace will build science-based plans for road races from 5K to the marathon, explain every session, and compare the plan with the runs you did. Everything is stored as Markdown notes and FIT files in your vault.

> **Status: early development.** Nothing is ready for use yet. The first milestone is a personal alpha.

## Principles

- **Your files.** Plans, sessions and workouts are plain notes with frontmatter. You can read, edit, query, sync and keep them without ClearPace.
- **Explained, not black-box.** Plans come from published methods (VDOT paces, polarized or pyramidal intensity, block periodization). Each session says why it is there.
- **No telemetry.** ClearPace collects nothing about you or how you use it.

## Network use

ClearPace makes network requests only if you turn on Garmin sync:

- **Garmin Connect Personal API** (`personal.connectapi.garmin.com`). Requests are made only after you add **your own** Personal API key and run **Sync Garmin activities**, or turn on **Sync when Obsidian starts**. ClearPace exchanges the key for a short-lived access token, lists your recent activities, and downloads the original files of your runs. These go straight from Garmin into your vault; ClearPace runs no server, and nothing is sent anywhere else.
- The key is kept in Obsidian's secret storage, never in the plugin's settings file.
- ClearPace is not affiliated with or endorsed by Garmin. Garmin offers the Personal API for personal use; each user brings their own key.

Without a key, ClearPace works fully offline. You can import FIT, GPX or ZIP files by hand.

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
