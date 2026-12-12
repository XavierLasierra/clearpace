/** English strings: the default and the source of every message key. */
export const en = {
  "view.title": "Training",
  "view.loading": "Reading your training notes…",
  "view.empty": "No ClearPace notes yet in {root}.",
  "view.summary": "Plans: {plans} · Sessions: {sessions} · Workouts: {workouts}",
  "view.problem.invalid": "{path}: {issues}",
  "view.problem.unsupported-version":
    "{path}: written by a newer ClearPace (schema {version}). Update the plugin.",
  "command.open-view": "Open training view",
  "command.rebuild-index": "Rebuild training index",
  "notice.index-rebuilt": "Training index rebuilt: {count} notes.",
  "command.import-activities": "Import activity files",
  "import.unknown-format": "Not a FIT, GPX or ZIP file.",
  "import.summary":
    "Activities: {imported} imported, {duplicates} already in the vault, {skipped} not runs, {failed} failed.",
  "import.failed": "Import stopped: {reason}",
  "import.failed-file": "Could not import {file}: {reason}",
  "workout.title": "Run {distance}",
  "workout.laps": "Laps",
  "workout.distance": "Distance",
  "workout.time": "Time",
  "workout.pace": "Pace",
  "workout.hr": "Avg HR",
  "workout.notes": "Notes",
  "settings.root.name": "Root folder",
  "settings.root.desc":
    "Folder where plans, sessions and workouts are stored. Activity files dropped in its Import subfolder are imported automatically.",
  "settings.keep-original.name": "Keep original files",
  "settings.keep-original.desc":
    "Store each imported FIT or GPX file next to its workout note. Turn off to save space.",
} as const;
