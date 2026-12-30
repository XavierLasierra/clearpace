import * as z from "zod/mini";
import en from "zod/v4/locales/en.js";
import { stepsSchema } from "../workouts/workout";

// zod/mini ships no messages by default; English keeps validation issues readable.
z.config(en());

/**
 * Frontmatter of the notes ClearPace owns. Keys are snake_case with the unit as a
 * suffix, values in SI units, so the files read well in Bases and Dataview.
 */
export const SCHEMA_VERSION = 1;

export const RACE_DISTANCES = ["5k", "10k", "half", "marathon"] as const;
export const SESSION_TYPES = [
  "easy",
  "recovery",
  "long",
  "steady",
  "tempo",
  "threshold",
  "intervals",
  "repetition",
  "fartlek",
  "test",
  "race",
  "strength",
] as const;
/** Morning is before 12:00 local time, afternoon from 12:00. */
export const SESSION_SLOTS = ["morning", "afternoon"] as const;
export const SESSION_STATUSES = ["planned", "done", "partial", "skipped"] as const;
export const AUTHORS = ["generated", "user"] as const;
export const ACTIVITY_ORIGINS = ["fit", "gpx", "garmin"] as const;
export const ACTIVITY_SPORTS = ["run", "strength"] as const;
/** Days of the week, Monday first, as stored in plan notes. */
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const isoDate = z.iso.date();
const nonNegative = z.number().check(z.minimum(0));
const positiveInt = z.int().check(z.positive());
const slug = z
  .string()
  .check(z.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "expected a lowercase ASCII slug"));
const text = z.string().check(z.minLength(1));

const base = { clearpace: z.literal(SCHEMA_VERSION) };

export const planSchema = z.object({
  ...base,
  kind: z.literal("plan"),
  id: slug,
  name: text,
  race_distance: z.enum(RACE_DISTANCES),
  race_date: isoDate,
  goal_time_s: z.optional(nonNegative),
  method: text,
  authored: z.enum(AUTHORS),
  /** The week the runner chose: run, long-run, hard and strength days. */
  run_days: z.optional(z.array(z.enum(WEEKDAYS))),
  long_day: z.optional(z.enum(WEEKDAYS)),
  hard_days: z.optional(z.array(z.enum(WEEKDAYS))),
  strength_days: z.optional(z.array(z.enum(WEEKDAYS))),
});

export const sessionSchema = z
  .object({
    ...base,
    kind: z.literal("session"),
    plan: slug,
    /** Link to the plan's note, for the graph and backlinks; `plan` says which plan it is. */
    plan_note: z.optional(text),
    date: isoDate,
    type: z.enum(SESSION_TYPES),
    title: text,
    /** Time of day the session is meant for; absent means any time. */
    slot: z.optional(z.enum(SESSION_SLOTS)),
    target_distance_m: z.optional(nonNegative),
    target_duration_s: z.optional(nonNegative),
    target_pace_min_s_per_km: z.optional(nonNegative),
    target_pace_max_s_per_km: z.optional(nonNegative),
    /** The workout as a watch runs it; absent runs the targets above as one effort. */
    steps: z.optional(stepsSchema),
    /** Link to the library workout the steps came from; dropped when they change. */
    workout: z.optional(text),
    authored: z.enum(AUTHORS),
    status: z.enum(SESSION_STATUSES),
    /** Set when the user skipped the session on purpose, as opposed to missing it. */
    skipped_by: z.optional(z.literal("user")),
    activity: z.optional(text),
    /** Hash of a generated session as written; a recalculation replaces it only if unchanged. */
    fingerprint: z.optional(text),
  })
  .check(
    z.refine(
      (s) =>
        s.target_pace_min_s_per_km === undefined ||
        s.target_pace_max_s_per_km === undefined ||
        s.target_pace_min_s_per_km <= s.target_pace_max_s_per_km,
      { error: "target pace min must not exceed max", path: ["target_pace_min_s_per_km"] }
    )
  );

export const activitySchema = z.object({
  ...base,
  kind: z.literal("activity"),
  /** Absent means a run, so notes written before strength stay runs. */
  sport: z.optional(z.enum(ACTIVITY_SPORTS)),
  date: isoDate,
  start: z.optional(z.iso.datetime({ offset: true })),
  distance_m: nonNegative,
  duration_s: nonNegative,
  pace_s_per_km: z.optional(nonNegative),
  hr_avg_bpm: z.optional(positiveInt),
  hr_max_bpm: z.optional(positiveInt),
  laps: z.optional(z.int().check(z.minimum(0))),
  /** "intervals" when the laps show repeated faster bursts; absent for steady runs. */
  structure: z.optional(z.literal("intervals")),
  load: z.optional(nonNegative),
  origin: z.enum(ACTIVITY_ORIGINS),
  source_id: text,
  source_file: z.optional(text),
  session: z.optional(text),
  /** Link to the note of the plan it was done during, when no session claimed it. */
  plan_note: z.optional(text),
  /** Set when the user unlinked the activity: matching then leaves it out of the plan. */
  unplanned_by: z.optional(z.literal("user")),
});

/** A reusable workout in the library: a session copies its steps, so later edits never reach it. */
export const workoutSchema = z.object({
  ...base,
  kind: z.literal("workout"),
  name: text,
  type: z.enum(SESSION_TYPES),
  steps: stepsSchema,
});

export const noteSchema = z.discriminatedUnion("kind", [
  planSchema,
  sessionSchema,
  activitySchema,
  workoutSchema,
]);

export type PlanNote = z.infer<typeof planSchema>;
export type SessionNote = z.infer<typeof sessionSchema>;
export type ActivityNote = z.infer<typeof activitySchema>;
export type WorkoutNote = z.infer<typeof workoutSchema>;
export type ActivitySport = (typeof ACTIVITY_SPORTS)[number];
export type SessionSlot = (typeof SESSION_SLOTS)[number];
export type ClearPaceNote = z.infer<typeof noteSchema>;
export type NoteKind = ClearPaceNote["kind"];

/** Strength sits beside running: it never counts toward distance, load or the running rules. */
export const isRun = (activity: ActivityNote): boolean => activity.sport !== "strength";
export const isStrength = (session: Pick<SessionNote, "type">): boolean =>
  session.type === "strength";

/** Keys ClearPace writes for each kind; any other frontmatter key belongs to the user. */
export const OWNED_KEYS: Readonly<Record<NoteKind, readonly string[]>> = {
  plan: Object.keys(planSchema.shape),
  session: Object.keys(sessionSchema.shape),
  activity: Object.keys(activitySchema.shape),
  workout: Object.keys(workoutSchema.shape),
};
