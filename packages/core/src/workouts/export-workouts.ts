import { addDays } from "../tracking/dates";
import type { Entry } from "../tracking/links";
import { activePlanIds } from "../tracking/match";
import { slugify } from "../vault/paths";
import { isStrength, type PlanNote, type SessionNote } from "../vault/schema";
import type { WorkoutItem } from "./workout";
import { encodeScheduleFit, encodeWorkoutFit } from "./workout-fit";

/** Two weeks: a watch holds few workouts, and the plan may still change after that. */
export const EXPORT_DAYS = 14;
const SCHEDULE_FILE = "schedule.fit";
/** Names of the files an export writes, so the next one can clear them. */
const EXPORT_NAME = /^(schedule|\d{4}-\d{2}-\d{2}-.*)\.fit$/;

export const isWorkoutExport = (fileName: string): boolean => EXPORT_NAME.test(fileName);

export interface WorkoutExport {
  /** One file per session and the calendar that dates them; empty without sessions. */
  readonly files: ReadonlyArray<{ readonly name: string; readonly bytes: Uint8Array }>;
  readonly workouts: number;
  /** Titles of sessions left out because they have no steps, distance or time. */
  readonly skipped: readonly string[];
}

/** The planned runs of active plans over the next two weeks, as files a watch imports. */
export function exportWorkouts(
  plans: readonly PlanNote[],
  sessions: ReadonlyArray<Entry<SessionNote>>,
  today: string
): WorkoutExport {
  const active = activePlanIds(plans, today);
  const end = addDays(today, EXPORT_DAYS);
  const upcoming = sessions.filter(
    ([, s]) =>
      active.has(s.plan) &&
      s.status === "planned" &&
      s.date >= today &&
      s.date < end &&
      !isStrength(s)
  );
  const names = new Set<string>();
  const scheduled = upcoming.flatMap(([path, session]) => {
    const steps = stepsOf(session);
    if (!steps) return [];
    const { title: name, date } = session;
    return [{ id: path, name, date, steps, file: freeName(`${date}-${slugify(name)}`, names) }];
  });
  const files = scheduled.map((w) => ({ name: w.file, bytes: encodeWorkoutFit(w) }));
  return {
    files:
      files.length === 0
        ? []
        : [...files, { name: SCHEDULE_FILE, bytes: encodeScheduleFit(scheduled, today) }],
    workouts: files.length,
    skipped: upcoming.flatMap(([, s]) => (stepsOf(s) ? [] : [s.title])),
  };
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
