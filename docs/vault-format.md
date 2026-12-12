# Vault format

ClearPace's data is Markdown notes in the user's vault (vault decision D-002). Everything in this document can be read and edited without ClearPace. The in-memory index is rebuilt from these files, so deleting it loses nothing.

## Layout

The root folder is a setting (default `ClearPace`).

```
<root>/
├── Plans/<plan-id>/
│   ├── <Plan name>.md                 # kind: plan
│   └── <YYYY-MM-DD> <Session title>.md  # kind: session
└── Workouts/<YYYY>/
    └── <YYYY-MM-DD> <Title>.md        # kind: workout, with the FIT file beside it
```

If two notes would share a name, the later one gets a " 2", " 3" suffix.

## Frontmatter

Every ClearPace note has `clearpace: 1` (the schema version) and a `kind`. The keys are in snake_case, and each unit is a suffix of its key (`_m` for metres, `_s` for seconds, `_s_per_km` for pace, `_bpm` for heart rate). Dates are `YYYY-MM-DD`.

ClearPace writes only its own keys. Any other key (tags, how the run felt, …) belongs to the user and is kept as it is, and so is the note body. When ClearPace changes a note, it writes only the fields that change, so your hand edits to the other fields are kept. A change that would make the note invalid is refused.

| Kind      | Keys                                                                                                                                                                                                                        |
| :-------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plan`    | `id`, `name`, `race_distance` (`5k`, `10k`, `half`, `marathon`), `race_date`, `goal_time_s`?, `method`, `authored` (`generated`, `user`)                                                                                    |
| `session` | `plan` (plan id), `date`, `type`, `title`, `target_distance_m`?, `target_duration_s`?, `target_pace_min_s_per_km`?, `target_pace_max_s_per_km`?, `authored`, `status` (`planned`, `done`, `partial`, `skipped`), `workout`? |
| `workout` | `date`, `start`?, `distance_m`, `duration_s`, `pace_s_per_km`?, `hr_avg_bpm`?, `hr_max_bpm`?, `laps`?, `load`?, `origin` (`fit`, `gpx`, `garmin`), `source_id`, `source_file`?, `session`?                                  |

`?` marks an optional key. Session types: easy, recovery, long, steady, tempo, threshold, intervals, repetition, fartlek, test, race.

A note that has `clearpace:` but fails validation is listed in the training view, along with the reason.

The schemas are the source of truth: `packages/core/src/vault/schema.ts`.
