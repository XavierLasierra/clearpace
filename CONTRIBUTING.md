# Contributing

Thanks for your interest in ClearPace. You don't need to code to help:

- **Report a bug or suggest an idea.** [Open an issue](https://github.com/XavierLasierra/clearpace/issues/new/choose). For a security problem, follow [SECURITY.md](SECURITY.md) instead.
- **Improve the docs.** Open the file on GitHub and select the pencil. GitHub makes a copy for you and opens a pull request.
- **Change the code.** Follow the steps below.

## Send a change

1. For anything larger than a small fix, open an issue first so we can agree on the approach.
2. [Fork the repository](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/fork-a-repo), clone your fork and create a branch.
3. [Set up](#set-up) the project and make your change. Add or update tests when behaviour changes.
4. Run the [checks](#rules).
5. Push the branch and [open a pull request](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request-from-a-fork) to `main`. Say what changed and why, with a screenshot if it changes the UI.

New to pull requests? GitHub's [guide to contributing](https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project) walks through one.

## Set up

You need Node 22.13 or later and pnpm 11 (`corepack enable`).

```sh
pnpm install
pnpm dev-vault   # builds the plugin and makes a test vault in dev-vault/
```

Open `dev-vault/` in Obsidian as a vault and trust the plugin. It has sample runs and a `README.md` with manual tests. Run `pnpm dev-vault` again to update the plugin there; your notes stay. Add `--reset` to start over, or `--out <dir>` to use another folder, such as one that syncs to your phone.

`pnpm dev` rebuilds `packages/obsidian-plugin/dist` as you edit.

## Rules

- **Licence.** ClearPace is AGPL-3.0. By opening a pull request you agree that your contribution is licensed under AGPL-3.0. There is no contributor licence agreement.
- **Checks.** `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` and `pnpm build` must pass. CI runs them on every pull request.
- **Code.** [AGENTS.md](AGENTS.md) has the rules for the plugin and the note format.
- **Commits.** Use the `type(scope): subject` form, for example `feat(core): add fitness score paces`.
- **Training science.** Rules and thresholds that affect generated plans need a cited source.
- **Privacy.** No telemetry and no analytics. Any network request must be opt-in and listed in the README's "Privacy and network use" section.

## Where things are

`packages/core` holds every decision and is tested without Obsidian. `packages/obsidian-plugin` reads and writes the vault, and draws the result. When you add logic to the plugin, check first whether it belongs in core.

| Folder in `packages/core/src` | What it does                                                                       |
| :---------------------------- | :--------------------------------------------------------------------------------- |
| `vault`                       | Note schema, frontmatter, paths, the note index and the `Store` interface          |
| `activities`                  | Reads FIT, GPX and ZIP files and turns runs into activity notes                    |
| `sources`, `garmin`           | Services that runs are downloaded from                                             |
| `paces`                       | Fitness score, training paces, race prediction and training load                   |
| `plans`                       | Plan input, generator, training methods, safety rules, recalculation, editing      |
| `workouts`                    | Workout steps, the library and export for the watch                                |
| `tracking`                    | Links and matches runs to sessions, weekly totals, alerts, overview, weekly review |
| `assistant`                   | The tools AI apps use, their previews, and the filter on what they can read        |
| `i18n`                        | Every text the user reads                                                          |
| `testing`                     | Fixtures and the in-memory `Store` that tests share                                |

In the plugin, a `*-service.ts` file does the work behind a command, `views/` has the training view and the cards inside notes, `styles/` has one stylesheet per part of the UI, and `mcp/` is the local server for AI apps, the only code that uses Node. `main.ts` connects them. `packages/claude-desktop` is the extension that connects Claude Desktop to that server.

## Common changes

- **A text.** Add the key to `i18n/en.ts` and read it with `t()`. A misspelled key fails the typecheck. Add it to `es.ts` and `ca.ts` too if you can; a missing text shows in English.
- **A language.** Add a dictionary next to `en.ts` and list it in `i18n/translator.ts`. Keep the `{placeholders}`; a test checks them.
- **A command.** Add a `command.<id>` text, then register the id in the plugin's `commands.ts`.
- **A service to download runs from.** Implement `ActivitySource` (`sources/source.ts`) and add it to `SOURCES` in `sources/registry.ts`. The connect form, sync and settings pick it up from there. List its network use in the README and `docs/privacy.md`.
- **A training method.** Add it to `builtInMethods()` in `plans/methods.ts` and add its id in `plans/method-notes.ts` and write its note, with sources, in `i18n/method-notes/`. An intensity model also needs its id and labels in the plugin's `settings/settings.ts`.
- **A safety rule or alert.** Change `plans/rules.ts` or `tracking/alerts.ts` together with `docs/plan-rules.md` and the tests.
- **An AI tool.** Add its schema and text in `assistant/tools.ts`. Build its output in `assistant/share.ts` and extend the privacy tests in `tools.test.ts`. A tool that writes needs a preview.
- **An AI app's setup.** Add it to `AI_APPS` in `assistant/setup.ts`, in the format its documentation gives, and to `docs/ai.md`.
- **A note field.** Change `vault/schema.ts` and `docs/vault-format.md`. A breaking change also needs a new `SCHEMA_VERSION` and a migration; [AGENTS.md](AGENTS.md) says which changes are breaking.
