import { addDays } from "../tracking/dates";
import type { Entry } from "../tracking/links";
import { activePlanIds } from "../tracking/match";
import { slugify } from "../vault/paths";
import { isStrength, type PlanNote, type SessionNote } from "../vault/schema";
import type { WorkoutItem } from "./workout";
import {
  encodeScheduleFit,
  encodeWorkoutFit,
  type FitWorkout,
  hash32,
  serialFrom,
} from "./workout-fit";

/** How far ahead an export reaches. A plan often changes, so the shortest comes first. */
export const EXPORT_RANGES = ["two-weeks", "four-weeks", "plan"] as const;
export type ExportRange = (typeof EXPORT_RANGES)[number];
const RANGE_DAYS: Record<Exclude<ExportRange, "plan">, number> = {
  "two-weeks": 14,
  "four-weeks": 28,
};
const SCHEDULE_FILE = "schedule.fit";
/** Names of the files an export writes, so the next one can clear them. */
const EXPORT_NAME = /^(schedule|\d{4}-\d{2}-\d{2}-.*)\.fit$/;

export const isWorkoutExport = (fileName: string): boolean => EXPORT_NAME.test(fileName);

/** What an export held, kept to tell later whether the watch is out of date. */
export interface ExportRecord {
  /** First day the export does not cover. */
  readonly until: string;
  readonly workouts: ReadonlyArray<{
    /** The session, as the watch knows it. */
    readonly serial: number;
    readonly date: string;
    /** Hash of the workout file. */
    readonly content: number;
  }>;
}

export interface WorkoutExport {
  /** One file per session and the calendar that dates them; empty without sessions. */
  readonly files: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>;
  readonly workouts: number;
  /** Day of the last run exported; undefined without sessions. */
  readonly lastDate: string | undefined;
  /** Titles of sessions left out because they have no steps, distance or time. */
  readonly skipped: readonly string[];
  readonly record: ExportRecord;
}

type Sessions = ReadonlyArray<Entry<SessionNote>>;

/** The planned runs of active plans within the range, as files a watch imports. */
export function exportWorkouts(
  plans: readonly PlanNote[],
  sessions: Sessions,
  today: string,
  range: ExportRange
): WorkoutExport {
  const planned = plannedRuns(plans, sessions, today);
  const until =
    range === "plan"
      ? addDays(
          planned.reduce((last, [, s]) => (s.date > last ? s.date : last), today),
          1
        )
      : addDays(today, RANGE_DAYS[range]);
  const upcoming = planned.filter(([, s]) => s.date < until);
  const names = new Set<string>();
  const scheduled = upcoming.flatMap((entry) => {
    const workout = workoutOf(entry);
    if (!workout) return [];
    const file = freeName(`${workout.date}-${slugify(workout.name)}`, names);
    return [{ ...workout, file, bytes: encodeWorkoutFit(workout) }];
  });
  return {
    files:
      scheduled.length === 0
        ? []
        : [
            ...scheduled.map(({ file: name, bytes }) => ({ name, bytes })),
            { name: SCHEDULE_FILE, bytes: encodeScheduleFit(scheduled, today) },
          ],
    workouts: scheduled.length,
    lastDate: scheduled
      .map((w) => w.date)
      .sort()
      .at(-1),
    skipped: upcoming.flatMap(([, s]) => (stepsOf(s) ? [] : [s.title])),
    record: {
      until,
      workouts: scheduled.map(({ id, date, bytes }) => ({
        serial: serialFrom(id),
        date,
        content: hash32(bytes),
      })),
    },
  };
}

/** Runs of active plans still to do, from today on. */
export function plannedRuns(
  plans: readonly PlanNote[],
  sessions: Sessions,
  today: string
): Sessions {
  const active = activePlanIds(plans, today);
  return sessions.filter(
    ([, s]) => active.has(s.plan) && s.status === "planned" && s.date >= today && !isStrength(s)
  );
}

/** The session as a workout file holds it; undefined when it has nothing to run. */
export function workoutOf([id, session]: Entry<SessionNote>): FitWorkout | undefined {
  const steps = stepsOf(session);
  return steps && { id, name: session.title, date: session.date, steps };
}

/** The session's steps, or its targets as one step; undefined when it has neither. */
function stepsOf(session: SessionNote): readonly WorkoutItem[] | undefined {
  if (session.steps) return session.steps;
  const {
    target_distance_m: distance_m,
    target_duration_s: duration_s,
    target_pace_min_s_per_km: fast,
    target_pace_max_s_per_km: slow,
  } = session;
  const length = distance_m ? { distance_m } : duration_s ? { duration_s } : undefined;
  if (!length) return undefined;
  const pace = fast && slow ? { pace_min_s_per_km: fast, pace_max_s_per_km: slow } : {};
  return [{ kind: "run", ...length, ...pace }];
}

function freeName(stem: string, taken: Set<string>): string {
  let name = `${stem}.fit`;
  for (let n = 2; taken.has(name); n++) name = `${stem}-${n}.fit`;
  taken.add(name);
  return name;
}
