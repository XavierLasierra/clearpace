# ClearPace

A running planner inside Obsidian. ClearPace builds science-based plans for road races from 5K to the marathon, explains every session, and compares the plan with the runs you did. Everything is stored as Markdown notes and activity files in your vault.

> **Status: alpha.** ClearPace works end to end, but it is still being tested over a full training block. Expect changes to the note format before 1.0.

## Principles

- **Your files.** Plans, sessions and activities are plain notes with frontmatter. You can read, edit, query, sync and keep them without ClearPace.
- **Explained, not black-box.** Plans come from published methods (fitness score paces, polarized or pyramidal intensity, phased periodization). Each session says why it is there.
- **No telemetry.** ClearPace collects nothing about you or how you use it.

VDOT is a trademark of The Run SMART Project. ClearPace is not affiliated with it; its fitness score uses the equations Daniels and Gilbert published in 1979 (_Oxygen Power_).

## How to use it

1. **Set your profile.** Under **Settings → ClearPace**, enter a recent race and its time, which set your training paces, and optionally your heart rates. **Fill in from your runs** estimates the ones you leave empty, except resting heart rate.
2. **Make a plan.** Run **New plan** from the command palette or the training view. Pick the race, its date, your days per week, your current weekly volume and, if you like, strength sessions, check the preview, and create it. ClearPace writes a plan note and one note per session, each saying why it is there.
3. **Add your runs.** Press **Import runs** at the top of the training view, or drop FIT, GPX or ZIP files into the `ClearPace/Import` folder (they are imported automatically). To pull runs from your watch, press **Connect a service**, follow the steps to get your Garmin Personal API key, and paste it; after that, **Sync** fetches new runs and strength workouts. Each one becomes an activity note.
4. **Follow along.** Open the training view: **Week** shows the week day by day, split into morning and afternoon, **List** shows every week of your active plans with its volume, and **Month** is a calendar of sessions and runs, past plans included. List and Month can show everything, only sessions or only runs, and with several plans each gets a colour you can hide. ClearPace pairs your runs with sessions on its own, and warns you when training drifts from the plan.
5. **Adjust.** Use **Edit** on a session to move, swap, skip or change it. ClearPace tells you if the change breaks a safety rule, with the reason, but never stops you.
6. **Reflect.** **Create weekly review** writes a note with planned against done and room for how the week felt. With the Daily notes core plugin on, sessions and activities link to their day.

How plans are built is in [docs/plan-generator.md](docs/plan-generator.md), and the safety rules are in [docs/plan-rules.md](docs/plan-rules.md).

## Workouts on your Garmin watch

Only Garmin watches are supported for now, and only by USB cable: Garmin does not let apps send workouts to Garmin Connect without its approval.

1. Press **Export workouts for Garmin watch** in the training view, or run it from the command palette. The next two weeks of planned runs go to `ClearPace/Watch`.
2. Connect the watch to a computer with its USB cable.
3. Copy every file in `ClearPace/Watch`, `schedule.fit` included, to `GARMIN/NewFiles` on the watch.
4. Eject the watch, unplug it and wait a moment.
5. On the watch, press **START**, choose **Run**, hold **UP**, then open **Training** and the training calendar. Each workout is on its day.

When your plan changes, export and copy again. Edited workouts are replaced, and so is the whole calendar on the watch, including one synced from Garmin Connect. If the watch does not appear as a drive, set **System > USB mode** to mass storage on the watch. Nothing is sent over the network. Tested on a Forerunner 245; menus may differ on other models.

## Disclaimer

ClearPace is written and reviewed by its author, a runner, not a certified coach or a medical professional. Its plans follow published training research, cited in the method notes it writes into your vault, but they are general guidance and not advice for you in particular. ClearPace is not designed for runners under 18. Check with a doctor before starting a training plan, especially after an injury or a long break, and stop if something hurts.

## Network use

ClearPace makes network requests only if you connect a service. Garmin is the only one today:

- **Garmin Connect Personal API** (`personal.connectapi.garmin.com`). Requests are made only after you connect Garmin with **your own** Personal API key (**Connect a service**), and then when you press **Sync** or turn on **Sync when Obsidian starts**. When you connect, ClearPace checks the key with Garmin before saving it. It exchanges the key for a short-lived access token, lists your activities since the start date you choose (up to a year back) or since the last sync, and downloads the original files of your runs and strength workouts. These go straight from Garmin into your vault. ClearPace has no server, account or telemetry.
- The key is kept in Obsidian's secret storage on the device where you entered it, never in your notes or the plugin's settings file, and is sent only to Garmin.
- **Several devices.** Connect Garmin on each device you want to sync on; the others get your runs through your vault. **Disconnect** removes the key from that device only. To cut off every device at once, delete the key in Garmin Connect.
- **Syncing or sharing your vault** carries your notes and, with **Keep original files** on, the original FIT and GPX files, which hold the full GPS track.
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

## Support

ClearPace is free. If it helps you, a star on [GitHub](https://github.com/XavierLasierra/clearpace) is the best way to say so. Bugs and ideas are welcome as issues.

Made by [Xavier Lasierra](https://lasierra.app).

## Third-party code

- [fit-file-parser](https://github.com/jimmykane/fit-parser) (MIT) reads FIT files. Garmin's official FIT SDK is not used, because its licence forbids distribution under copyleft licences such as the AGPL.
- [fflate](https://github.com/101arrowz/fflate) (MIT) unpacks ZIP files.
- [React](https://react.dev) (MIT) renders the views, and [zod](https://zod.dev) (MIT) validates note frontmatter.

## Licence

[AGPL-3.0](LICENSE). Contributions are welcome under the same licence, with no CLA. See [CONTRIBUTING.md](CONTRIBUTING.md).
