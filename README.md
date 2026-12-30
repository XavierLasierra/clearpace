<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/XavierLasierra/clearpace/HEAD/docs/images/logo-dark.svg" />
    <img src="docs/images/logo-light.svg" alt="ClearPace" width="320" />
  </picture>
</h1>

A running planner inside [Obsidian](https://obsidian.md). ClearPace builds a plan for your road race, from 5K to the marathon, explains every session, and compares the plan with the runs you did. Everything stays in your vault as notes and files you can read without ClearPace.

See it in pictures at [clearpace.lasierra.app](https://clearpace.lasierra.app), in English, Spanish and Catalan.

> **Alpha.** ClearPace works end to end, but it has not been tested over a full training block yet. The note format may change before 1.0.

![The training view: a week of sessions, with the distance run against the distance planned](docs/images/week.png)

![The list view: every week of the plan, with the distance run and planned and the sessions done](docs/images/list.png)

## Install

You need Obsidian 1.13.0 or later, on a computer or phone. ClearPace follows Obsidian's language: English, Spanish or Catalan. These guides are in English.

ClearPace is in [Obsidian's plugin directory](https://community.obsidian.md/plugins/clearpace). To install it from the app:

1. In Obsidian, open **Settings → Community plugins**. Turn community plugins on if they are off.
2. Select **Browse**, search for **ClearPace**, install it and enable it.

<details>
<summary>Prefer to install it by hand?</summary>

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/XavierLasierra/clearpace/releases).
2. Put them in `.obsidian/plugins/clearpace/` inside your vault. Create the folder if it does not exist; `.obsidian` is hidden on most systems.
3. Restart Obsidian and enable ClearPace under **Settings → Community plugins**.

</details>

## Make your first plan

1. Select the footprints icon to open the training view.
2. Press **New plan**. Enter your race, a recent race time, the kilometres you run a week and the days you run.
3. Check the preview and press **Create plan**.

Add your runs from files or [Garmin](docs/garmin.md), and ClearPace matches them to the plan.

## Ask your AI app

On a computer, Claude, ChatGPT and other AI apps can read your training and change your plan. It is off until you turn it on. Each change comes with a preview first, but an app may apply it without waiting for you, so keep that app's own approval on. [Set it up](docs/ai.md).

![A conversation: the runner asks for a 26 km long run, sees the safety warnings in the preview, and settles for 19 km](docs/images/ai.png)

## Guides

- [Getting started](docs/getting-started.md)
- [Garmin](docs/garmin.md): get your runs, and put workouts on your watch
- [Several devices](docs/several-devices.md): sync your vault between a computer and a phone
- [Everyday use](docs/everyday-use.md): follow, change and review your training
- [AI apps](docs/ai.md): ask Claude, ChatGPT and others about your training, and let them change plans
- [Troubleshooting](docs/troubleshooting.md)
- [Privacy](docs/privacy.md)

Reference: [how plans are built](docs/plan-generator.md), [safety rules and alerts](docs/plan-rules.md) and [note format](docs/vault-format.md).

## Not medical advice

ClearPace is written by a runner, not a certified coach or a medical professional. Its plans follow published research, but they are general guidance. ClearPace is not designed for runners under 18. Check with a doctor before starting a plan, especially after an injury or a long break, and stop if something hurts.

## Privacy and network use

ClearPace has no account, telemetry or server of its own online. It goes online only if you connect Garmin with your own key, and then contacts only `personal.connectapi.garmin.com`, to check the key and download your runs and strength workouts. The key stays in Obsidian's secret storage on your device.

If you turn on **Connect AI apps**, off by default and only on computers, ClearPace opens a port that only programs on your computer with a secret token can use. ClearPace never edits files outside your vault: you paste the setup into your AI app yourself. The AI app you connect sends what it reads, such as plans, runs and heart rate, to the company behind it. You choose [what is shared](docs/ai.md#what-is-shared).

If you sync or share your vault, your notes and activity files, with their GPS tracks, go with it. More in [Privacy](docs/privacy.md).

## Help and contribute

Report bugs and ideas as [issues](https://github.com/XavierLasierra/clearpace/issues). To work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md). If ClearPace helps you, a star on GitHub is the best way to say so.

## Licence and credits

[AGPL-3.0](LICENSE). Made by [Xavier Lasierra](https://lasierra.app).

ClearPace uses [fit-file-parser](https://github.com/jimmykane/fit-parser), [fflate](https://github.com/101arrowz/fflate), [Preact](https://preactjs.com) and [zod](https://zod.dev), all under the MIT licence, and the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk), under Apache-2.0. It is not affiliated with or endorsed by Garmin. VDOT is a trademark of The Run SMART Project, which is not affiliated with ClearPace; the fitness score uses the equations Daniels and Gilbert published in 1979.
