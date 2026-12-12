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
  "settings.root.name": "Root folder",
  "settings.root.desc": "Folder where plans, sessions and workouts are stored.",
} as const;
