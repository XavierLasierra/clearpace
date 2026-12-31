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
├── Methods/                             # what each training method is, with sources
├── Watch/                               # workouts exported for a Garmin watch
└── Import/                              # drop .fit, .gpx or .zip files here to import them
```

ClearPace uses three words: a **session** is what the plan asks for, an **activity** is a run you did, and a **link** pairs them. Obsidian hides `.fit` and `.gpx` files unless "Detect all file extensions" is on.

If two notes would share a name, the later one gets a " 2", " 3" suffix.

## Frontmatter

Every plan, session, workout and activity note has `clearpace: 1` (the schema version) and a `kind`. The keys are in snake_case, and each unit is a suffix of its key (`_m` for metres, `_s` for seconds, `_s_per_km` for pace, `_bpm` for heart rate). Dates are `YYYY-MM-DD`.

ClearPace writes only its own keys. Any other key (tags, how the run felt, …) belongs to the user and is kept as it is, and so is the note body. When ClearPace changes a note, it writes only the fields that change, so your hand edits to the other fields are kept. A change that would make the note invalid is refused.

| Kind       | Keys                                                                                                                                                                                                                                                                                                                                       |
| :--------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plan`     | `id`, `name`, `race_distance` (`5k`, `10k`, `half`, `marathon`), `race_date`, `goal_time_s`?, `method`, `authored` (`generated`, `user`), `run_days`?, `long_day`?, `hard_days`?, `strength_days`? (weekdays `mon`…`sun`)                                                                                                                  |
| `session`  | `plan` (plan id), `plan_note`?, `date`, `type`, `title`, `slot`? (`morning`, `afternoon`), `target_distance_m`?, `target_duration_s`?, `target_pace_min_s_per_km`?, `target_pace_max_s_per_km`?, `steps`?, `workout`?, `authored`, `status` (`planned`, `done`, `partial`, `skipped`), `skipped_by`? (`user`), `activity`?, `fingerprint`? |
| `workout`  | `name`, `type`, `steps`                                                                                                                                                                                                                                                                                                                    |
| `activity` | `sport`? (`run`, `strength`; absent is a run), `date`, `start`?, `distance_m`, `duration_s`, `pace_s_per_km`?, `hr_avg_bpm`?, `hr_max_bpm`?, `laps`?, `structure`? (`intervals`), `load`?, `origin` (`fit`, `gpx`, `garmin`), `source_id`, `source_file`?, `session`?, `plan_note`?, `unplanned_by`? (`user`)                              |

`?` marks an optional key. Session types: easy, recovery, long, steady, tempo, threshold, intervals, repetition, fartlek, test, race, strength. A strength session sets `target_duration_s`, pairs only with a strength workout (and a run only with a run), and is `done` from 80% of its duration.

A note that has `clearpace:` but fails validation is listed in the training view, along with the reason.

The schemas are the source of truth: `packages/core/src/vault/schema.ts`.

## Activity notes

- Each run becomes an activity note: date, local start time, distance, moving time, average pace, heart rate, and the number of laps. The body starts with a "Summary" card, then a laps table and a "Notes" section that is yours to fill in.
- The note also gets `load` when the runner profile in settings allows it: from heart rate when the run has an average heart rate and the profile has resting and threshold heart rate, otherwise from pace when the profile has a recent race. `load` is the training load on the Training Stress Score scale (100 is one hour at threshold). Runs without a load get one when you close the settings, or when Obsidian starts; a `load` already in a note is never changed. See [how load is worked out](plan-rules.md#training-load).
- **Fill in from your runs**, in the profile settings, estimates empty fields from the last 120 days: the highest heart rate seen, the best clearly hard run at a race distance, and 90% of maximum as threshold heart rate (never above the average of a 5K or 10K race) once there is a race effort or a maximum you entered.
- The original file is copied next to its note, with the same name, unless **Keep original files** is off.
- A strength workout (FIT `training`/`strength_training`, Garmin `strength_training`) becomes an activity note with `sport: strength`, titled "Strength 40 min": date, local start time, moving time and heart rate, with `distance_m: 0` and no pace, laps or `load`. Its card shows time and heart rate only. Strength never counts toward weekly distance, alerts or the running rules.
- Activities that are neither runs nor strength are skipped. A recording that was already imported is skipped as a duplicate. The duplicate check uses the device serial number and creation time inside the FIT file, so a manual export and a Garmin sync of the same run are recognised as one. For GPX, it uses a hash of the file.
- If two devices import the same run before your vault syncs, both write the same file name, so most sync tools end up with one note. When a tool leaves a conflict copy, ClearPace counts the run once, keeping the note linked to a session or else the one with the shorter name, and the training view names the copy so you can delete it.
- GPX has no laps or moving time, so its duration runs from the first point to the last.

## Cards

Four code blocks draw a card in Obsidian: `clearpace-plan`, `clearpace-activity`, `clearpace-session` and `clearpace-workout`. They hold no data. Everything they show comes from the note's frontmatter and the FIT file next to it, and is never saved in the note. The plan card also reads the plan's sessions, your runs and the recent race in settings. Without the plugin they are plain code blocks. You can move or delete them, and **Add the card to older notes** adds them where they are missing.

On the activity card, the climb is the watch's own total when the file lists a barometer. Otherwise altitude comes from GPS, which drifts by 10 m or more, so spots the run passes more than once get one altitude, it is smoothed over 500 m, and only climbs of at least 3 m count; short hills can be missed. Heart-rate zones are Joe Friel's: below 85%, 85–89%, 90–94%, 95–99% and from 100% of threshold.

## Workout steps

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

A step's `kind` is `warmup`, `run`, `recover`, `rest` or `cooldown`. Its length is `distance_m` or `duration_s`; with neither, it lasts until the lap button. Its target is a pace range, a heart rate range (`hr_min_bpm`, `hr_max_bpm`) or none, and it may have a `note`. A repeat runs 2 to 99 times and holds steps, not other repeats. Strength sessions have no steps. [How plans are built](plan-generator.md#weeks-and-sessions) says which steps generated sessions get.

A session copies the steps of a library workout, so changing the library note never changes planned sessions. When the steps you save are those of a library workout, the session links to it with `workout: "[[…]]"`. The link goes away when the steps change or the workout is deleted. When every step has a distance (or every step a time), saving in the workout builder sets the session's target from the steps.

## Edited and generated sessions

New plans write sessions with `authored: generated` and a `fingerprint`: a hash of the session's date, type, title, targets, steps and body, leaving out the card and an empty Notes section. Editing a session with ClearPace sets `authored: user`.

Recalculating replaces a session only when it was generated, is still `planned`, has no activity, was not skipped, and still matches its fingerprint. Any edit, in the frontmatter or the text, changes the hash, so the session is kept. The plan note is not rewritten; its card reads the sessions, so it shows the new weeks.

Skipping a session sets `skipped_by: user`, and matching then leaves it out.

## Links and status

After an import or a sync, and whenever you run **Match runs to plan**, ClearPace links activities to the sessions of active plans. A plan is active until a week after its race date.

### Which session a run goes to

- A run is linked to a session on the same date.
- When a day has several sessions or runs, the closest match to the target distance wins, or to the target duration when there is no distance. A run started in the other half of the day than the session's `slot` counts as a worse match.
- Laps break ties. A run whose laps show at least three separate faster bursts (`structure: intervals`) goes first to an interval, repetition or fartlek session, and a steady run to any other type. Runs without laps (GPX) are matched on distance alone.

### Several runs in one session

- A session can have several runs, such as a warm-up, a race and a cool-down recorded separately. The run matched above is the main run.
- Any run left over that day joins the same session when it is within 60 minutes of the main run, before or after. The gap is measured from the end of the earlier run, using its moving time.
- Runs without a start time, strength workouts and runs you unlinked never join.
- Only the main run is in the session's `activity`; the others just carry `session` in their own notes. If several runs link to a session without a main run, the longest becomes it.

### Links

- Both notes get a link: `activity: "[[…]]"` on the session, `session: "[[…]]"` on the activity.
- Sessions also link to the note of their plan: `plan_note: "[[…]]"`. An activity that no session claims gets the same link when its date is between the first session and the race of an active plan (the one that races first, if several fit). It means "done during this plan", and it stays if the activity is matched later. The link is for the graph and backlinks; `plan` is what says which plan a session belongs to.
- ClearPace only adds a link where there is none, and never rewrites one that points at an existing note, so a link you write by hand always wins.
- **Link this run to a session** rematches a run, to a session of an active plan within a week of it. A session that already has a run keeps it and counts both; to replace a run, unlink the old one.
- **Unlink this run from the plan** takes a run out. It sets `unplanned_by: user` and removes `plan_note`, so matching leaves the run out until you link it again. The session gets its status from the runs left, or goes back to `planned` (`skipped` once its date has passed).
- A link whose note ClearPace cannot pick out (two notes with the same name, say) is left alone, and so is its session.
- If a linked note is deleted, its link is removed. A session's `plan_note` is written again when its plan has another note.

### Status

- A session becomes `done`, or `partial` when its runs together covered less than 80% of the target distance (or duration). A past session with no activity becomes `skipped`.
- The status is worked out when a run is newly linked. After that, a `done` or `partial` status stays as it is, so you can correct it by hand. The one exception: a run that joins later can turn `partial` into `done`.
- A status you set by hand on a session without an activity is kept, so you can mark a run you did without a watch as `done`.
- When the main run's note is deleted, a `done` or `partial` session goes back to `planned` (or `skipped` once its date has passed), unless another run linked to it takes over. Deleting one of its other runs leaves the status as it is, so correct it by hand if needed.

## Daily notes and weekly reviews

When the Daily notes core plugin is on, new activity and generated session notes end with a link to that day's daily note (`Day: [[…]]`), using the folder and date format from its settings. When it is off, or its date format would make a broken link, no link is written. Obsidian has no public API for these settings, so ClearPace reads them from the core plugin directly; if a future version moves them, links are left out.

A weekly review is a plain note without frontmatter. ClearPace never overwrites one.

## Watch files

`<root>/Watch/` holds one FIT workout per planned run in the time you chose to export, and `schedule.fit`, which puts each on its day in the watch's calendar. A session's `steps` become the watch's steps; a session without steps becomes one step with its target distance or time and pace; a session with none of these is left out. Each export moves the files of the previous one to the trash and leaves other files alone. The watch recognises an edited workout by the identity inside the file, not by its name.
