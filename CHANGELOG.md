# Changelog

Versions follow [Semantic Versioning](https://semver.org). Until 1.0, the note format may change between versions.

## 0.3.0 (2026-12-31)

- **Export more of your plan to your watch.** Choose the next 2 weeks, the next 4 weeks or the rest of the plan. ClearPace remembers your choice.
- **Reminder to export again.** The training view tells you when your plan has changed since the last export, and when the exported workouts are about to end. You can dismiss it until the next export.

## 0.2.0 (2026-12-30)

- **Plan card.** A plan's note opens with a card that keeps itself up to date: the race, your goal, a predicted time, this week, the next session, and distance run and planned for every week. It replaces the fixed list of weeks in new plans, which also get a Notes section. **Add the card to older notes** adds it to existing plan notes.
- **Overview tab.** The training view opens on it. It shows this week, your last 12 weeks, your longest recent run, your share of easy running, a race prediction and a fitness trend.
- The fitness trend waits for six weeks of runs and says when it is an early estimate. [How it works](docs/plan-rules.md#fitness-trend).

## 0.1.4 (2026-12-30)

- Sessions link to the note of their plan, and so do runs and strength workouts done during a plan that match no session. The plan is now the centre of its notes in Obsidian's graph, and its backlinks list them. The next match adds the link to the notes of active plans, once.
- A session whose steps come from the workout library, or are saved to it, links to that workout.

## 0.1.3 (2026-12-29)

- ClearPace works better on several devices that share a vault. Each device keeps its own last sync and its own **Sync when Obsidian starts**, and your current settings move over by themselves.
- A sync at startup now waits until your vault has been quiet for 15 seconds, so that runs your other device imported can arrive first. **Sync** still starts at once.
- Two devices that import the same run write the same files, also when you did two equal runs on one day.
- New guide: [Several devices](docs/several-devices.md), with Git and Obsidian Sync.

## 0.1.2 (2026-12-29)

- A run left open when Obsidian closes shows its charts again when it reopens.
- The views are now drawn with Preact instead of React. Obsidian's plugin review rejected code inside React that ClearPace never used. Nothing changes in how the plugin works, and it is smaller.

## 0.1.0 (2026-12-29)

The first public version. It needs Obsidian 1.13.0 or later and works on desktop and mobile.

### Plan

- Create a plan for a 5K, 10K, half marathon or marathon from your race date, a recent race time and your current weekly distance.
- Choose the weekdays you run, run long, run hard and do strength training.
- Pick the style of your hard days: polarized or pyramidal. Every session says why it is there and links to notes on the method, with sources.
- Move, swap, skip or change any session. ClearPace warns you when a change breaks a safety rule, and never blocks it.
- Build workouts step by step and keep the ones you reuse in a library.

### Runs

- Import FIT, GPX and ZIP files, or connect Garmin with your own Personal API key.
- See pace, heart rate, elevation, laps and route shape on each activity note. Charts need the original FIT file.
- Export planned runs to a Garmin watch over USB.

### Plan against reality

- Runs are matched to planned sessions, and you can link or unlink them by hand.
- Week, List and Month views show what was planned and what was done.
- See how much of each week was easy running, and which easy runs were harder than planned.
- Alerts explain when training drifts from the plan. You choose whether to keep the plan or recalculate the remaining weeks.
- Weekly review notes, and links to your daily notes.

### AI apps

- Connect AI apps on your computer, such as Claude, ChatGPT or Gemini CLI, to read, change and create plans. Off by default.
- Every change has a preview with its safety warnings before it is written. You can also let apps only read.
- Choose whether to share completed runs and heart rate. Routes, original files and note text are never shared.

### Known limits

- Distances are in kilometres only.
- ClearPace is in English, Spanish and Catalan, following Obsidian's language. The guides are in English.
- Garmin is the only service that syncs, and workouts export to Garmin watches only. Runs from other watches can be imported by hand.
- Plans are for healthy runners who already run. They do not cover trail races, ultras, or coming back from an injury.
