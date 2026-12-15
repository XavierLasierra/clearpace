# Contributing

Thanks for your interest in ClearPace.

- **Licence.** ClearPace is AGPL-3.0. By opening a pull request you agree that your contribution is licensed under AGPL-3.0. There is no contributor licence agreement.
- **Before larger changes,** open an issue so we can agree on the approach.
- **Checks.** `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` must pass. CI runs them on every pull request.
- **Commits.** Use the `type(scope): subject` form, for example `feat(core): add fitness score paces`.
- **Training science.** Rules and thresholds that affect generated plans need a cited source.
- **Privacy.** No telemetry and no analytics. Any network request must be opt-in and listed in the README's "Network use" section.

## Test vault

Run `pnpm dev-vault` to build the plugin and create or refresh a throwaway Obsidian vault at `dev-vault/` with daily notes, sample FIT files in `ClearPace/Import/`, and a `README.md` checklist of manual tests.

- `pnpm dev-vault` refreshes only the built plugin files when the vault already exists, leaving your notes intact.
- `pnpm dev-vault --reset` deletes and recreates the vault (refuses if `.clearpace-dev-vault` is missing, so it cannot wipe a real vault).
- `pnpm dev-vault --out <dir>` targets a different folder, such as an iCloud-synced Obsidian vault folder for testing on a phone.
