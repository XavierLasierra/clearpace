# Vault format

ClearPace's data is Markdown notes in the user's vault. Everything in this document can be read and edited without ClearPace. The in-memory index is rebuilt from these files, so deleting it loses nothing.

## Layout

The root folder is a setting (default `ClearPace`).

```
<root>/
├── Plans/<plan-id>/
│   ├── <Plan name>.md                   # kind: plan
│   └── <YYYY-MM-DD> <Session title>.md  # kind: session (planned)
├── Activities/<YYYY>/
│   └── <YYYY-MM-DD> <Title>.md          # kind: activity (done), with the FIT or GPX file beside it
├── Workouts/
│   └── <Workout name>.md                # kind: workout (the library)
├── Reviews/<YYYY>/
│   └── <YYYY-MM-DD> Weekly review.md
├── Methods/
└── Import/                              # drop .fit, .gpx or .zip files here to import them
```

ClearPace uses three words: a **session** is what the plan asks for, an **activity** is a run you did, and a **link** pairs them. Obsidian hides `.fit` and `.gpx` files unless "Detect all file extensions" is on.

If two notes would share a name, the later one gets a " 2", " 3" suffix.

## Importing activities

Press **Import runs** in the training view (or run the command of the same name), or drop files into `<root>/Import/`. Runs from a connected service (**Connect a service**, Garmin today) arrive the same way. FIT, GPX and ZIP files (such as Garmin downloads) are accepted.

- Each run becomes an activity note: date, local start time, distance, moving time, average pace, heart rate, and the number of laps. The body starts with a "Summary" card, then a laps table and a "Notes" section that is yours to fill in.
- The note also gets `load` when the runner profile in settings allows it: from heart rate when the run has an average heart rate and the profile has resting and threshold heart rate, otherwise from pace when the profile has a recent race. `load` is the training load on the Training Stress Score scale (100 is one hour at threshold). **Fill in from your runs**, in the profile settings, estimates the fields you left empty from the last 120 days of runs: the highest heart rate seen, the best clearly hard run at a race distance, and 90% of maximum as threshold heart rate (never above the average of a 5K or 10K race) once there is a race effort or a maximum you entered. Runs without a load get one when you close the settings, or when Obsidian starts; a `load` already in a note is never changed. See `docs/plan-rules.md`.
- The original file is copied next to its note, with the same name, unless **Keep original files** is off.
- A strength workout (FIT `training`/`strength_training`, Garmin `strength_training`) becomes an activity note with `sport: strength`, titled "Strength 40 min": date, local start time, moving time and heart rate, with `distance_m: 0` and no pace, laps or `load`. Its card shows time and heart rate only. Strength never counts toward weekly distance, alerts or the running rules.
- Activities that are neither runs nor strength are skipped. A recording that was already imported is skipped as a duplicate. The duplicate check uses the device serial number and creation time inside the FIT file, so a manual export and a Garmin sync of the same run are recognised as one. For GPX, it uses a hash of the file.
- If two devices import the same run before your vault syncs, both write the same file name, so most sync tools end up with one note. When a tool leaves a conflict copy, ClearPace counts the run once, keeping the note linked to a session or else the one with the shorter name, and the training view names the copy so you can delete it.
- Once processed, files in the `Import` folder are moved to the trash. Files that fail stay in the folder, and the notice says why.
- GPX has no laps or moving time, so its duration runs from the first point to the last.

### The summary card

The `clearpace-activity` block under "Summary" draws a card in Obsidian. It shows the session the run is linked to and its status, or **Link to a session** for an unplanned run. Below that come distance, time, pace and average heart rate, with the session's targets. For easy, recovery, long, steady and race sessions, the pace says whether it was on target, within 5 s/km of the range. Intervals, tempo and threshold runs get no average-pace verdict, because warm-ups and recoveries pull the average down. When the original FIT file is kept, a laps chart follows: each bar's width is the lap's distance and its height the lap's speed, and laps inside the shaded target pace are highlighted. For intervals, tempo and threshold runs only the fast laps count against the target ("Fast laps on target: 6 of 6"), so warm-ups and recoveries are not misses; when the laps show no clear fast part, every lap counts. Point at or tap a bar to see that lap's distance and pace. GPX files have no laps, so there is no chart.

When the kept FIT file has the watch's per-second records, three charts follow on one distance axis: pace, heart rate and elevation, one scale each. Point at, drag along or tap them, or focus them and use the arrow keys, to read the pace, heart rate and altitude at that distance. When the file lists a barometer, the climb is the watch's own total. Otherwise altitude comes from GPS, which drifts by 10 m or more, so spots the run passes more than once get one altitude (later passes count more, because GPS altitude settles as the run goes on), it is smoothed over 500 m, only climbs of at least 3 m count, and the card says "about"; short hills can be missed. With a threshold heart rate in settings, the heart-rate chart is shaded by zone and the card adds time in each of five zones, coloured green to red (Joe Friel's: below 85%, 85–89%, 90–94%, 95–99% and from 100% of threshold). The card also draws the route's shape, with no map. The **Route on the activity card** setting chooses how much of it: by default it leaves out the first and last 200 m, where most runs start and end, so the exact spot is not drawn (a loop still shows a gap near it), and the card notes "Start and end hidden". It can also draw all of the route, or none ("Route shape turned off"). The charts and the shape are worked out when the note opens and are never saved in it; the FIT file next to the note already holds the full GPS track.

Without the plugin, the block is a plain code block; you can move it or delete it. Run notes imported before the card existed don't have the block: **Add the card to older runs** puts it at the top of each one that lacks it, changes only the note body, and leaves notes that already have it alone.

## Generating a plan

Run **New plan**. The form asks for the goal race, a recent race time (it starts from the one in settings), how many kilometres you run a week now, your week and the intensity model (the default is a setting). **Your week** is four rows of day buttons: the days you run, your long-run day, your hard days and your strength days (optional, see `docs/plan-generator.md`). It starts from a suggested week that ends on the race's weekday. Days that can't take a role are disabled: the long run and hard days must be running days, there are at most two hard days and two strength days, and neither hard nor strength goes on the long-run day. Choices that are allowed but risky, such as hard days back to back, show as warnings above the preview. It lists anything missing. Once the input is complete, it previews every week's phase, distance and quality sessions. **Create plan** writes the plan note and one note per session, marked `authored: generated`, and opens the plan. How plans are built is in `docs/plan-generator.md`.

## Session notes and workouts

A session note opens with a `clearpace-session` block under "Workout" that draws a card: the session's type, day, time of day and status, its target distance or time and pace, and, once a run is linked, what was done with a link to the activity. With several runs it shows their total, then each run. When the session has `steps`, the card also draws the workout: one bar per step, as wide as its time and as tall as its speed, then the steps in order ("5 ×" for a repeat) and the total distance and estimated time. Below the card come the text ClearPace wrote and an empty **Notes** section that is yours. **Add the card to older runs and sessions** adds the card to notes written before it existed; it never changes your text.

`steps` is a list of steps and repeats, as a watch runs them:

```yaml
steps:
  - { kind: warmup, distance_m: 2000, pace_min_s_per_km: 330, pace_max_s_per_km: 360 }
  - repeat: 5
    steps:
      - { kind: run, distance_m: 1000, pace_min_s_per_km: 250, pace_max_s_per_km: 260 }
      - { kind: recover, duration_s: 90 }
  - { kind: cooldown }
```

A step's `kind` is `warmup`, `run`, `recover`, `rest` or `cooldown`. Its length is `distance_m` or `duration_s`; with neither, it lasts until the lap button. Its target is a pace range, a heart rate range (`hr_min_bpm`, `hr_max_bpm`) or none, and it may have a `note`. A repeat runs 2 to 99 times and holds steps, not other repeats. Generated sessions get steps that add up to their distance: one step at the session's pace for easy, recovery, long, steady and race runs; a warm-up, the work and a cool-down for the others, with 1 km repeats for intervals, 400 m for repetitions and 500 m for fartlek when two or more fit. Strength sessions have no steps.

**Edit workout** on the card, or in the session's edit form, opens the builder: add steps and repeats, set each one's length and target, move or remove them, and watch the workout's shape and total change. Saving marks the session `authored: user`, and when every step has a distance (or every step a time) the steps set the session's target. **Save to library** keeps a copy as a workout note in `Workouts/`, and **Start from** fills the builder from one. A session copies the library workout's steps, so changing the library note later never changes planned sessions. **New workout** builds a library workout from scratch.

## Workouts for a Garmin watch

**Export workouts for Garmin watch**, a command and a button in the training view, writes the planned runs of the next 14 days to `<root>/Watch/`: one FIT workout per session, named by date and title, and `schedule.fit`, which puts each one on its day in the watch's training calendar. Only active plans and sessions still `planned` are exported, races included. Strength sessions are not.

A session's `steps` become the watch's steps, with their lengths, repeats, pace or heart rate targets and notes. A session without steps becomes one step with its target distance (or time) and pace. A session with none of these is left out, and the notice names it. Each export moves the files of the previous one to the trash; other files in the folder are left alone.

Only Garmin watches are supported for now, by USB cable. Copy every file in the folder to `GARMIN/NewFiles` on the watch. The watch keeps one calendar and replaces it whole, so always copy `schedule.fit` with the workouts. This also replaces a calendar synced from Garmin Connect. Changes to the plan reach the watch with the next export and copy, with nothing to delete by hand: an edited workout replaces the old one, because the watch goes by the identity inside the file and not by its name, and it drops scheduled workouts that are no longer on the calendar. Workouts saved on the watch in other ways stay. The import was checked on a Forerunner 245, which shortens titles to about 30 characters.

## Editing sessions by hand

Every session row in the training view has a pencil button. It moves the session to another date (the note is renamed to match), swaps it with a session up to two weeks away, changes its distance, target pace or time of day, or skips it. The goal race cannot be moved, swapped or skipped. **Edit this session** does the same from an open session note. An edited session is marked `authored: user`, so a later recalculation keeps it. Skipping sets `skipped_by: user`: matching then leaves the session out, so a run that day stays unplanned. After each change, **List** and **Month** show the safety-rule warnings of the plan as it now stands, each with its reason (`docs/plan-rules.md`). Sessions you skipped are left out of the check; sessions missed without being skipped are not. The check uses weeks that end on race day, like generated plans, and each warning shows in the calendar week where its rule week ends. If Obsidian is set not to update links on rename, a moved session loses its activity link until matching pairs them again. Nothing is blocked: the plan is yours.

## Recalculating the remaining weeks

On a plan made with **New plan**, each alert card offers **Recalculate remaining weeks**. ClearPace builds a new plan from tomorrow to the race with the same methods, running days and hard sessions. Its paces come from the recent race in settings, and its first week from the lower of two numbers: the average weekly distance you ran over the last two full weeks, and this week's planned distance. The weeks still line up with race day, so the new plan may start a few days after tomorrow; sessions before its start stay as they are.

A confirmation shows how many sessions are replaced and how many are kept. A session is replaced only when it was generated, is still `planned`, has no activity, was not skipped, and is unchanged since ClearPace wrote it. Each generated session stores a `fingerprint`: a hash of its date, type, title, targets, steps and body, leaving out the card and an empty Notes section. Any edit, in the frontmatter or the text, changes the hash, so the session is kept, and so are sessions edited through **Edit** (`authored: user`). Replaced sessions go to the trash you chose in Obsidian's settings, so they can be restored. A day that keeps a run gets no new run, and a day that keeps a strength session gets no new strength session. The weeks left keep the phases of the first plan. With fewer than three whole weeks left (four for a marathon), ClearPace says to keep the plan instead, because new training no longer helps then.

The plan note's week-by-week overview is not rewritten; the sessions are the plan.

## Daily notes and weekly reviews

When the Daily notes core plugin is on, new activity notes and generated session notes end with a link to that day's daily note (`Day: [[…]]`), using the folder and date format from its settings. When it is off, or its date format would make a broken link, no link is written. Notes written before are not changed. Obsidian has no public API for these settings, so ClearPace reads them from the core plugin directly; if a future Obsidian version moves them, links are simply left out.

**Create weekly review** writes `<root>/Reviews/<YYYY>/<Monday> Weekly review.md` for the current week of the active plan. It contains a table of planned against done for each session (strength in minutes), the week's totals, the alert's level and reasons if there is one (an alert you kept is left out, and the note says so), and an empty "How it felt" section to fill in. Running it again opens the existing note instead of overwriting it.

## Planned versus done

After an import or a Garmin sync, and whenever you run **Match runs to plan**, ClearPace links activities to the sessions of active plans. A plan is active until a week after its race date.

- An activity is linked to a session on the same date. When a day has several sessions or runs, the closest match to the target distance (or, without one, the target duration) wins; a run started in the other half of the day than the session's `slot` counts as a worse match, and the laps break ties: a run whose laps show at least three separate faster bursts (`structure: intervals`) goes to an interval, repetition or fartlek session first, and a steady run to any other type. Runs without laps (GPX) are matched on distance alone.
- A session can have several runs, such as a warm-up, a race and a cool-down recorded separately. The run matched above is the main run. Any run left over that day within 60 minutes of it, before or after, joins the same session; the gap is measured from the end of the earlier run, using its moving time. Runs without a start time, strength workouts and runs you unlinked never join. Only the main run is in the session's `activity`; the others just carry `session` in their own notes. If several runs link to a session without a main run, the longest becomes it.
- Both notes get a link: `activity: "[[…]]"` on the session, `session: "[[…]]"` on the activity. ClearPace only adds a link where there is none, and never rewrites one that points at an existing note, so a link you write by hand always wins. To rematch, open the activity and run **Link this run to a session** (sessions of active plans within a week of the run). A session that already has a run keeps it and counts both; to replace a run, unlink the old one. To take a run out, use **Unlink this run from the plan**. Unlinking sets `unplanned_by: user`, so matching leaves the run out until you link it again; the session it counted for gets its status from the runs left, or goes back to `planned` (`skipped` once its date has passed).
- A link whose note ClearPace cannot pick out (two notes with the same name, say) is left alone, and so is its session.
- The session's `status` becomes `done`, or `partial` when its runs together covered less than 80% of the target distance (or duration). When a run is newly linked, the status is worked out from it; once the link is in the note, a `done` or `partial` status stays as it is, so you can correct it by hand. The one exception: a run that joins later can turn `partial` into `done`. A past session with no activity becomes `skipped`. A status you set by hand on a session without an activity is kept, so you can mark a run you did without a watch as `done`.
- If a linked note is deleted, its link is removed. A session that was `done` or `partial` through its main run goes back to `planned` (or `skipped` once its date has passed), unless another run linked to it takes over. Deleting one of its other runs leaves the saved status as it is, so correct it by hand if needed.
- The training view shows alerts for this week and last week when what you ran drifts from the plan (see `docs/plan-rules.md`). Each alert lists its reasons. **Keep plan** hides it and changes nothing. If the alert later rises to a higher level, it shows again.
- The training view has three modes. **Week** shows one week, a row per day split into **Morning** and **Afternoon**, with the distance run against the distance planned; ‹ › and **This week** move between weeks. A session sits in its `slot`, else in the half of the day its run started, else in the morning; an unplanned run sits where it started (before 12:00 is morning). Without an active plan, it offers **New plan**.
- **List** lists every week of the active plans (Monday to Sunday), each with distance run (every run that week, planned or not) against planned, sessions done, and its safety-rule warnings. Unplanned runs appear in their week. This week starts open, and any row opens its note.
- **Month** is a calendar, one month at a time, past plans included. Each day shows a mark per entry: ○ planned, ✓ done, ◐ partial, ✕ missed, • unplanned run, ⚑ race. Tapping a day lists its sessions and runs below the grid, each with its pencil; a ⚠ beside a week lists that week's safety-rule warnings. The arrow keys move between days.
- List and Month share two filters: **Show** (all, sessions only, or done only: unplanned activities and sessions with one) and, when two or more plans are on screen, one button per plan to hide or show it. Each plan then gets a coloured stripe. Filters hide entries but never change the week totals.

## Frontmatter

Every ClearPace note has `clearpace: 1` (the schema version) and a `kind`. The keys are in snake_case, and each unit is a suffix of its key (`_m` for metres, `_s` for seconds, `_s_per_km` for pace, `_bpm` for heart rate). Dates are `YYYY-MM-DD`.

ClearPace writes only its own keys. Any other key (tags, how the run felt, …) belongs to the user and is kept as it is, and so is the note body. When ClearPace changes a note, it writes only the fields that change, so your hand edits to the other fields are kept. A change that would make the note invalid is refused.

| Kind       | Keys                                                                                                                                                                                                                                                                                                             |
| :--------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plan`     | `id`, `name`, `race_distance` (`5k`, `10k`, `half`, `marathon`), `race_date`, `goal_time_s`?, `method`, `authored` (`generated`, `user`), `run_days`?, `long_day`?, `hard_days`?, `strength_days`? (weekdays `mon`…`sun`)                                                                                        |
| `session`  | `plan` (plan id), `date`, `type`, `title`, `slot`? (`morning`, `afternoon`), `target_distance_m`?, `target_duration_s`?, `target_pace_min_s_per_km`?, `target_pace_max_s_per_km`?, `steps`?, `authored`, `status` (`planned`, `done`, `partial`, `skipped`), `skipped_by`? (`user`), `activity`?, `fingerprint`? |
| `workout`  | `name`, `type`, `steps`                                                                                                                                                                                                                                                                                          |
| `activity` | `sport`? (`run`, `strength`; absent is a run), `date`, `start`?, `distance_m`, `duration_s`, `pace_s_per_km`?, `hr_avg_bpm`?, `hr_max_bpm`?, `laps`?, `structure`? (`intervals`), `load`?, `origin` (`fit`, `gpx`, `garmin`), `source_id`, `source_file`?, `session`?, `unplanned_by`? (`user`)                  |

`?` marks an optional key. Session types: easy, recovery, long, steady, tempo, threshold, intervals, repetition, fartlek, test, race, strength. A strength session sets `target_duration_s`, pairs only with a strength workout (and a run only with a run), and is `done` from 80% of its duration.

A note that has `clearpace:` but fails validation is listed in the training view, along with the reason.

The schemas are the source of truth: `packages/core/src/vault/schema.ts`.
