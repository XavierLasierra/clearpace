import type { Translate } from "../i18n/translator";
import {
  formatDuration,
  formatKm,
  formatPace,
  metres,
  paceOf,
  seconds,
  SECONDS_PER_MINUTE,
} from "../units/units";
import type { ActivityNote } from "../vault/schema";
import type { ActivitySummary } from "./activity";
import { cardSection, withCardSection } from "../vault/card-block";
import { ACTIVITY_CARD } from "./activity-card";
import { lapStructure } from "./structure";

const PACE_PRECISION = 10;

export function activityTitle(activity: ActivitySummary, t: Translate): string {
  if (activity.type === "strength") {
    // Minutes, not h:mm: the title is also the file name, where ":" is not allowed.
    return t("activity.title-strength", {
      minutes: Math.round(activity.duration_s / SECONDS_PER_MINUTE),
    });
  }
  return t("activity.title", { distance: formatKm(metres(activity.distance_m)) });
}

export function toActivityNote(activity: ActivitySummary, sourceFile?: string): ActivityNote {
  const strength = activity.type === "strength";
  const pace = strength
    ? undefined
    : paceOf(metres(activity.distance_m), seconds(activity.duration_s));
  const structure = lapStructure(activity.laps);
  return {
    clearpace: 1,
    kind: "activity",
    ...(strength ? { sport: "strength" as const } : {}),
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

/** Puts the activity card at the top of an older note's body; see withCardSection. */
export function withActivityCard(body: string, t: Translate): string | undefined {
  return withCardSection(body, ACTIVITY_CARD, t("activity.summary"));
}

/** Markdown body: the ClearPace card, a laps table when there are laps, then the runner's notes. */
export function activityBody(activity: ActivitySummary, t: Translate): string {
  const sections = cardSection(ACTIVITY_CARD, t("activity.summary"));
  if (activity.laps.length > 0) {
    const rows = activity.laps.map((lap, i) => {
      const pace = paceOf(metres(lap.distance_m), seconds(lap.duration_s));
      return `| ${i + 1} | ${formatKm(metres(lap.distance_m), 2)} | ${formatDuration(seconds(lap.duration_s))} | ${
        pace === undefined ? "–" : formatPace(pace)
      } | ${lap.hr_avg_bpm ?? "–"} |`;
    });
    sections.push(
      `## ${t("activity.laps")}`,
      "",
      `| # | ${t("activity.distance")} | ${t("activity.time")} | ${t("activity.pace")} | ${t("activity.hr")} |`,
      "| --: | --: | --: | --: | --: |",
      ...rows,
      ""
    );
  }
  sections.push(`## ${t("activity.notes")}`, "", "");
  return sections.join("\n");
}
