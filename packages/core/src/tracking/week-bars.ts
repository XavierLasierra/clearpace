import { sum } from "../numbers";
import type { ActivityNote, SessionNote } from "../vault/schema";
import { calendarWeeks } from "./calendar";
import { addDays, DAYS_PER_WEEK, weekStart } from "./dates";

/** One week of the distance chart. */
export interface WeekBar {
  /** Monday, YYYY-MM-DD. */
  readonly week_start: string;
  /** Planned distance without the race itself. */
  readonly planned_m: number;
  readonly race_m: number;
  readonly done_m: number;
  readonly when: "past" | "current" | "future";
}

/** Every week from `from` to `to`, with the distance planned in `sessions` and run in `runs`. */
export function weekBars(
  sessions: readonly SessionNote[],
  runs: readonly ActivityNote[],
  from: string,
  to: string,
  today: string
): WeekBar[] {
  const current = weekStart(today);
  return calendarWeeks(sessions, sessions, runs, from, to).map(({ volume, entries }) => {
    const race_m = sum(
      entries.filter((s) => s.type === "race").map((s) => s.target_distance_m ?? 0)
    );
    const { week_start } = volume;
    return {
      week_start,
      planned_m: volume.planned_distance_m - race_m,
      race_m,
      done_m: volume.actual_distance_m,
      when: week_start < current ? "past" : week_start === current ? "current" : "future",
    };
  });
}

export const plannedTotal = (bar: WeekBar): number => bar.planned_m + bar.race_m;

/** The last day the bars cover. */
export const lastDay = (bars: readonly WeekBar[]): string | undefined => {
  const last = bars.at(-1);
  return last && addDays(last.week_start, DAYS_PER_WEEK - 1);
};

/** Mean weekly distance of the last full weeks, at most `weeks`; undefined without one. */
export function averageDistance(
  bars: readonly WeekBar[],
  weeks: number
): { readonly weeks: number; readonly distance_m: number } | undefined {
  const full = bars.filter((b) => b.when === "past").slice(-weeks);
  if (full.length === 0) return undefined;
  return { weeks: full.length, distance_m: sum(full.map((b) => b.done_m)) / full.length };
}
