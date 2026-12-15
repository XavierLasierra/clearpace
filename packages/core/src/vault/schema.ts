import * as z from "zod/mini";
import en from "zod/v4/locales/en.js";

// zod/mini ships no messages by default; English keeps validation issues readable.
z.config(en());

/**
 * Frontmatter of the notes ClearPace owns (D-002). Keys are snake_case with the unit as a
 * suffix, values in SI units (D-013), so the files read well in Bases and Dataview.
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
] as const;
export const SESSION_STATUSES = ["planned", "done", "partial", "skipped"] as const;
export const AUTHORS = ["generated", "user"] as const;
export const ACTIVITY_ORIGINS = ["fit", "gpx", "garmin"] as const;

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
});

export const sessionSchema = z
  .object({
    ...base,
    kind: z.literal("session"),
    plan: slug,
    date: isoDate,
    type: z.enum(SESSION_TYPES),
    title: text,
    target_distance_m: z.optional(nonNegative),
    target_duration_s: z.optional(nonNegative),
    target_pace_min_s_per_km: z.optional(nonNegative),
    target_pace_max_s_per_km: z.optional(nonNegative),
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
  /** Set when the user unlinked the activity: matching then leaves it out of the plan. */
  unplanned_by: z.optional(z.literal("user")),
});

export const noteSchema = z.discriminatedUnion("kind", [planSchema, sessionSchema, activitySchema]);

export type PlanNote = z.infer<typeof planSchema>;
export type SessionNote = z.infer<typeof sessionSchema>;
export type ActivityNote = z.infer<typeof activitySchema>;
export type ClearPaceNote = z.infer<typeof noteSchema>;
export type NoteKind = ClearPaceNote["kind"];

/** Keys ClearPace writes for each kind; any other frontmatter key belongs to the user. */
export const OWNED_KEYS: Readonly<Record<NoteKind, readonly string[]>> = {
  plan: Object.keys(planSchema.shape),
  session: Object.keys(sessionSchema.shape),
  activity: Object.keys(activitySchema.shape),
};
