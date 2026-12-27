# Contributing

Thanks for your interest in ClearPace.

- **Licence.** ClearPace is AGPL-3.0. By opening a pull request you agree that your contribution is licensed under AGPL-3.0. There is no contributor licence agreement.
- **Before larger changes,** open an issue so we can agree on the approach.
- **Checks.** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build` must pass. CI runs them on every pull request.
- **Commits.** Use the `type(scope): subject` form, for example `feat(core): add fitness score paces`.
- **Training science.** Rules and thresholds that affect generated plans need a cited source.
- **Privacy.** No telemetry and no analytics. Any network request must be opt-in and listed in the README's "Network use" section.

## Where things are

`packages/core` holds every decision and is tested without Obsidian. `packages/obsidian-plugin` reads and writes the vault, and draws the result. When you add logic to the plugin, check first whether it belongs in core.

| Folder in `packages/core/src` | What it does                                                                  |
| :---------------------------- | :---------------------------------------------------------------------------- |
| `vault`                       | Note schema, frontmatter, paths, the note index and the `Store` interface     |
| `activities`                  | Reads FIT, GPX and ZIP files and turns runs into activity notes               |
| `sources`, `garmin`           | Services that runs are downloaded from                                        |
| `paces`                       | Fitness score, training paces and training load                               |
| `plans`                       | Plan input, generator, training methods, safety rules, recalculation, editing |
| `workouts`                    | Workout steps, the library and export for the watch                           |
| `tracking`                    | Links and matches runs to sessions, weekly totals, alerts, weekly review      |
| `i18n`                        | Every text the user reads                                                     |
| `testing`                     | Fixtures and the in-memory `Store` that tests share                           |

In the plugin, a `*-service.ts` file does the work behind a command, `views/` has the training view and the cards inside notes, and `styles/` has one stylesheet per part of the UI. `main.ts` connects them.

## Common changes

- **A text.** Add the key to `i18n/en.ts` and read it with `t()`. A misspelled key fails the typecheck.
- **A language.** Add a dictionary next to `en.ts` and list it in `i18n/translator.ts`. Missing keys fall back to English.
- **A command.** Add a `command.<id>` text, then register the id in the plugin's `commands.ts`.
- **A service to download runs from.** Implement `ActivitySource` (`sources/source.ts`) and add it to `SOURCES` in `sources/registry.ts`. The connect form, sync and settings pick it up from there. List its network use in the README and `docs/privacy.md`.
- **A training method.** Add it to `builtInMethods()` in `plans/methods.ts` and write its note, with sources, in `plans/method-notes.ts`. An intensity model also needs its id and labels in the plugin's `settings/settings.ts`.
- **A safety rule or alert.** Change `plans/rules.ts` or `tracking/alerts.ts` together with `docs/plan-rules.md` and the tests.
- **A note field.** Change `vault/schema.ts` and `docs/vault-format.md`. A breaking change also needs a new `SCHEMA_VERSION` and a migration; [AGENTS.md](AGENTS.md) says which changes are breaking.

## Test vault

Run `pnpm dev-vault` to build the plugin and create or refresh a throwaway Obsidian vault at `dev-vault/` with daily notes, sample FIT files in `ClearPace/Import/`, and a `README.md` checklist of manual tests.

- `pnpm dev-vault` refreshes only the built plugin files when the vault already exists, leaving your notes intact.
- `pnpm dev-vault --reset` deletes and recreates the vault (refuses if `.clearpace-dev-vault` is missing, so it cannot wipe a real vault).
- `pnpm dev-vault --out <dir>` targets a different folder, such as an iCloud-synced Obsidian vault folder for testing on a phone.
