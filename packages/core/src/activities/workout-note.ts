import type { Translate } from "../i18n/translator";
import { formatDuration, formatKm, formatPace, metres, paceOf, seconds } from "../units/units";
import type { WorkoutNote } from "../vault/schema";
import type { ActivitySummary } from "./activity";
import { lapStructure } from "./structure";

const PACE_PRECISION = 10;

export function workoutTitle(activity: ActivitySummary, t: Translate): string {
  return t("workout.title", { distance: formatKm(metres(activity.distance_m)) });
}

export function toWorkoutNote(activity: ActivitySummary, sourceFile?: string): WorkoutNote {
  const pace = paceOf(metres(activity.distance_m), seconds(activity.duration_s));
  const structure = lapStructure(activity.laps);
  return {
    clearpace: 1,
    kind: "workout",
    date: activity.date,
    start: activity.start,
    distance_m: Math.round(activity.distance_m),
    duration_s: Math.round(activity.duration_s),
    ...(pace === undefined
      ? {}
      : { pace_s_per_km: Math.round(pace * PACE_PRECISION) / PACE_PRECISION }),
    ...(activity.hr_avg_bpm === undefined ? {} : { hr_avg_bpm: activity.hr_avg_bpm }),
    ...(activity.hr_max_bpm === undefined ? {} : { hr_max_bpm: activity.hr_max_bpm }),
    ...(activity.laps.length > 0 ? { laps: activity.laps.length } : {}),
    ...(structure === undefined ? {} : { structure }),
    origin: activity.origin,
    source_id: activity.sourceId,
    ...(sourceFile === undefined ? {} : { source_file: sourceFile }),
  };
}

/** Markdown body: a laps table when there are laps, then a place for the runner's notes. */
export function workoutBody(activity: ActivitySummary, t: Translate): string {
  const sections: string[] = [];
  if (activity.laps.length > 0) {
    const rows = activity.laps.map((lap, i) => {
      const pace = paceOf(metres(lap.distance_m), seconds(lap.duration_s));
      return `| ${i + 1} | ${formatKm(metres(lap.distance_m), 2)} | ${formatDuration(seconds(lap.duration_s))} | ${
        pace === undefined ? "–" : formatPace(pace)
      } | ${lap.hr_avg_bpm ?? "–"} |`;
    });
    sections.push(
      `## ${t("workout.laps")}`,
      "",
      `| # | ${t("workout.distance")} | ${t("workout.time")} | ${t("workout.pace")} | ${t("workout.hr")} |`,
      "| --: | --: | --: | --: | --: |",
      ...rows,
      ""
    );
  }
  sections.push(`## ${t("workout.notes")}`, "", "");
  return sections.join("\n");
}
