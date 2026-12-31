import * as z from "zod/mini";
import { daysBetween, isIsoDate } from "../tracking/dates";
import type { Entry } from "../tracking/links";
import type { PlanNote, SessionNote } from "../vault/schema";
import { type ExportRecord, plannedRuns, workoutOf } from "./export-workouts";
import { encodeWorkoutFit, hash32, serialFrom } from "./workout-fit";

/** Enough notice to find the cable before the last exported run. */
const NOTICE_DAYS = 3;

/** Why the workouts on the watch need a new export. */
export interface ExportReminder {
  /** The export is over, no longer matches the plan, or is over within days. */
  readonly kind: "ended" | "changed" | "ending";
  /** Day of the last run in the export. */
  readonly lastRun: string;
}

const isoDate = z.string().check(z.refine(isIsoDate));
const recordSchema = z.object({
  until: isoDate,
  workouts: z
    .array(z.object({ serial: z.number(), date: isoDate, content: z.number() }))
    .check(z.minLength(1)),
});

/** Reads a saved record; null when there is none, it is empty or it is damaged. */
export function readExportRecord(raw: unknown): ExportRecord | null {
  const parsed = recordSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Compares the last export with the plan as it is today. Runs done or skipped since then are not
 * a change: the watch has nothing wrong for the days ahead.
 */
export function exportReminder(
  record: ExportRecord,
  plans: readonly PlanNote[],
  sessions: ReadonlyArray<Entry<SessionNote>>,
  today: string
): ExportReminder | undefined {
  const planned = plannedRuns(plans, sessions, today).flatMap((entry) => workoutOf(entry) ?? []);
  const { until } = record;
  const more = planned.some((w) => w.date >= until);
  const lastRun = record.workouts.reduce((last, { date }) => (date > last ? date : last), "");
  const reminder = (kind: ExportReminder["kind"]) => ({ kind, lastRun });

  if (until <= today) return more ? reminder("ended") : undefined;

  const exported = new Map(record.workouts.map((w) => [w.serial, w.content]));
  const edited = planned.some(
    (w) => w.date < until && exported.get(serialFrom(w.id)) !== hash32(encodeWorkoutFit(w))
  );
  const known = new Set(sessions.map(([path]) => serialFrom(path)));
  const removed = record.workouts.some((w) => w.date >= today && !known.has(w.serial));
  // A run moved past the end of the export is still on its old day on the watch.
  const movedOut = planned.some((w) => w.date >= until && exported.has(serialFrom(w.id)));
  if (edited || removed || movedOut) return reminder("changed");

  return more && daysBetween(today, until) <= NOTICE_DAYS ? reminder("ending") : undefined;
}
