# ClearPace

A running planner inside Obsidian. ClearPace builds science-based plans for road races from 5K to the marathon, explains every session, and compares the plan with the runs you did. Everything is stored as Markdown notes and activity files in your vault.

> **Status: alpha.** ClearPace works end to end, but it is still being tested over a full training block. Expect changes to the note format before 1.0.

![The training view: a week of sessions, with the distance run against the distance planned](docs/images/week.png)

## Principles

- **Your files.** Plans, sessions and activities are plain notes with frontmatter. You can read, edit, query, sync and keep them without ClearPace.
- **Explained, not black-box.** Plans come from published methods (fitness score paces, polarized or pyramidal intensity, phased periodization). Each session says why it is there.
- **No telemetry.** ClearPace collects nothing about you or how you use it.

VDOT is a trademark of The Run SMART Project. ClearPace is not affiliated with it; its fitness score uses the equations Daniels and Gilbert published in 1979 (_Oxygen Power_).

## Install

ClearPace needs Obsidian 1.13.0 or later, on desktop or mobile.

1. In Obsidian, open **Settings → Community plugins** and select **Browse**.
2. Search for **ClearPace**, install it and enable it.

If it is not listed there yet, install it by hand: download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/XavierLasierra/clearpace/releases), put them in `.obsidian/plugins/clearpace/` inside your vault, restart Obsidian, and enable ClearPace under **Settings → Community plugins**.

## Quick start

Open the training view from the footprints icon and follow **Get started**:

1. **Add your runs:** import FIT, GPX or ZIP files, or connect Garmin.
2. **Fill in your profile:** a recent race sets your training paces.
3. **Make your plan:** pick your race and the days you run.

## Guides

- [Getting started](docs/getting-started.md)
- [Garmin](docs/garmin.md): get your runs, and put workouts on your watch
- [Everyday use](docs/everyday-use.md): follow, change and review your training
- [Privacy](docs/privacy.md)
- [Troubleshooting](docs/troubleshooting.md)

Reference: [how plans are built](docs/plan-generator.md), [safety rules and alerts](docs/plan-rules.md) and [note format](docs/vault-format.md).

## Disclaimer

ClearPace is written and reviewed by its author, a runner, not a certified coach or a medical professional. Its plans follow published training research, cited in the method notes it writes into your vault, but they are general guidance and not advice for you in particular. ClearPace is not designed for runners under 18. Check with a doctor before starting a training plan, especially after an injury or a long break, and stop if something hurts.

## Network use

ClearPace makes no network requests unless you connect a service. Garmin is the only one today:

- With your own Personal API key, ClearPace contacts `personal.connectapi.garmin.com` to check the key and download your runs and strength workouts: when you connect, when you press **Sync**, and when Obsidian starts if you turn that on.
- The key is kept in Obsidian's secret storage on the device where you entered it, never in your notes or the plugin's settings file, and is sent only to Garmin.
- ClearPace has no server, account or telemetry.

Syncing or sharing your vault carries your notes and the original activity files, which hold full GPS tracks. More in [Privacy](docs/privacy.md). ClearPace is not affiliated with or endorsed by Garmin.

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

To try it, run `pnpm dev-vault`, which makes a test vault with sample runs in `dev-vault/`. Open that folder in Obsidian and enable ClearPace under **Settings → Community plugins**.

[CONTRIBUTING.md](CONTRIBUTING.md) explains where things are and how to make common changes. The rules for the code are in [AGENTS.md](AGENTS.md), and the note format is in [docs/vault-format.md](docs/vault-format.md).

## Support

ClearPace is free. If it helps you, a star on [GitHub](https://github.com/XavierLasierra/clearpace) is the best way to say so. Bugs and ideas are welcome as issues.

Made by [Xavier Lasierra](https://lasierra.app).

## Third-party code

- [fit-file-parser](https://github.com/jimmykane/fit-parser) (MIT) reads FIT files. Garmin's official FIT SDK is not used, because its licence forbids distribution under copyleft licences such as the AGPL.
- [fflate](https://github.com/101arrowz/fflate) (MIT) unpacks ZIP files.
- [React](https://react.dev) (MIT) renders the views, and [zod](https://zod.dev) (MIT) validates note frontmatter.

## Licence

[AGPL-3.0](LICENSE). Contributions are welcome under the same licence, with no CLA. See [CONTRIBUTING.md](CONTRIBUTING.md).
