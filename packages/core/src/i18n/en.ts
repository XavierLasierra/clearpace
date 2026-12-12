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
  "command.sync-garmin": "Sync Garmin activities",
  "garmin.no-key": "Add your Garmin Personal API key in ClearPace settings first.",
  "garmin.syncing": "Syncing Garmin activities…",
  "garmin.key-expiring":
    "Your Garmin API key expires in {days} days. Create a new one in Garmin Connect and update it in ClearPace settings.",
  "garmin.key-expired":
    "Your Garmin API key has expired. Create a new one in Garmin Connect and update it in ClearPace settings.",
  "garmin.error.unauthorized":
    "Garmin rejected the API key. It may have expired or been deleted: create a new one in Garmin Connect and update it in ClearPace settings.",
  "garmin.error.rate-limited": "Garmin is limiting requests. Try again in a while.",
  "garmin.error.network": "Could not reach Garmin ({reason}). Check your connection and try again.",
  "garmin.error.server": "Garmin is having problems. Try again later.",
  "garmin.error.unexpected": "Garmin sync failed: {reason}",
  "settings.garmin.heading": "Garmin",
  "settings.garmin.key.name": "Personal API key",
  "settings.garmin.key.desc":
    "Create a key in Garmin Connect under Personal API. It is stored in Obsidian's secret storage, never in plugin settings. Activities go straight from Garmin to your vault.",
  "settings.garmin.expires.name": "Key expiry date",
  "settings.garmin.expires.desc":
    "When the key expires, as YYYY-MM-DD. ClearPace reminds you a week before.",
  "settings.garmin.expires.invalid": "Use the format YYYY-MM-DD.",
  "settings.garmin.startup.name": "Sync when Obsidian starts",
  "settings.root.name": "Root folder",
  "settings.root.desc":
    "Folder where plans, sessions and workouts are stored. Activity files dropped in its Import subfolder are imported automatically.",
  "settings.keep-original.name": "Keep original files",
  "settings.keep-original.desc":
    "Store each imported FIT or GPX file next to its workout note. Turn off to save space.",
} as const;
