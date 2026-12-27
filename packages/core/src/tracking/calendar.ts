import {
  type ActivityNote,
  isRun,
  type PlanNote,
  type SessionNote,
  type SessionSlot,
} from "../vault/schema";
import type { WeekSession } from "./current-week";
import { addDays, DAYS_PER_WEEK } from "./dates";
import { harderThanPlanned, type IntensityLimits, isHardRun } from "./intensity";
import {
  type Entry,
  linkedExtras,
  linkTarget,
  type MatchInput,
  type MatchResult,
  stripMarkdown,
} from "./match";
import { activitySlot } from "./slots";
import { weeklyVolume, weekStart, type WeekVolume } from "./weekly";

/** A longer span means a mistyped date; views stop there instead of listing years. */
const MAX_CALENDAR_WEEKS = 60;

/** A plan as the views list it; `color` is its place in race-date order, so it stays stable. */
export interface CalendarPlan {
  readonly path: string;
  readonly id: string;
  readonly name: string;
  readonly race_date: string;
  readonly active: boolean;
  readonly color: number;
}

export type SessionEntry = { readonly kind: "session"; readonly date: string } & WeekSession;

export interface RunEntry {
  readonly kind: "run";
  readonly date: string;
  readonly path: string;
  readonly activity: ActivityNote;
  /** True for a run at threshold effort or harder. */
  readonly hard?: boolean;
}

export type CalendarEntry = SessionEntry | RunEntry;

/** What the views show: everything, only sessions, or only what was done. */
export type CalendarShow = "all" | "sessions" | "runs";

export function isSession(entry: CalendarEntry): entry is SessionEntry {
  return entry.kind === "session";
}

export interface CalendarWeek<T = CalendarEntry> {
  readonly volume: WeekVolume;
  readonly entries: readonly T[];
}

/** Every plan, oldest race first, with whether matching still follows it. */
export function calendarPlans(
  plans: readonly Entry<PlanNote>[],
  planIds: ReadonlySet<string>
): CalendarPlan[] {
  return [...plans]
    .sort(([, a], [, b]) => a.race_date.localeCompare(b.race_date) || a.id.localeCompare(b.id))
    .map(([path, plan], color) => ({
      path,
      id: plan.id,
      name: plan.name,
      race_date: plan.race_date,
      active: planIds.has(plan.id),
      color,
    }));
}

/**
 * Every session and every run no session claims, by date. Sessions of active plans carry the
 * status and run from matching; sessions of past plans carry what their notes say.
 */
export function calendarEntries(
  input: MatchInput,
  match: MatchResult,
  limits: IntensityLimits = {}
): CalendarEntry[] {
  const activities = new Map(input.activities);
  const byLink = new Map(input.activities.map(([path]) => [stripMarkdown(path), path]));
  const matched = new Map(match.sessions.map((m) => [m.path, m]));
  const stored = linkedExtras(input);
  const entries: CalendarEntry[] = [];
  for (const [path, session] of input.sessions) {
    const m = matched.get(path);
    const activityPath = m ? m.activity : storedActivity(session, byLink);
    const activity = activityPath === undefined ? undefined : activities.get(activityPath);
    const extras = m
      ? m.extras.flatMap((extra) => activities.get(extra) ?? [])
      : (stored.get(path) ?? []).map(([, extra]) => extra);
    entries.push({
      kind: "session",
      date: session.date,
      path,
      session,
      status: m ? m.status : session.status,
      ...(activity
        ? { activity, extras, harder: harderThanPlanned(session, activity, limits) }
        : {}),
    });
  }
  for (const path of match.unclaimed) {
    const activity = activities.get(path);
    if (activity) {
      const hard = isRun(activity) && isHardRun(activity, limits);
      entries.push({ kind: "run", date: activity.date, path, activity, hard });
    }
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path));
}

/**
 * The half of the day an entry shows in: the session's slot, else when its run started, else
 * the morning. An unplanned activity goes by its start time.
 */
export function entrySlot(entry: CalendarEntry): SessionSlot {
  if (isSession(entry)) {
    return entry.session.slot ?? (entry.activity && activitySlot(entry.activity)) ?? "morning";
  }
  return activitySlot(entry.activity) ?? "morning";
}

/**
 * The entries a view shows. "runs" is what was done: activities no session claims, and sessions
 * that have one.
 * A hidden plan hides its sessions; runs belong to no plan, so they stay.
 */
export function visibleEntries(
  entries: readonly CalendarEntry[],
  show: CalendarShow,
  hiddenPlans: ReadonlySet<string>
): CalendarEntry[] {
  return entries.filter((e) => {
    if (!isSession(e)) return show !== "sessions";
    if (hiddenPlans.has(e.session.plan)) return false;
    return show !== "runs" || e.activity !== undefined;
  });
}

/**
 * Monday weeks from `from` to `to` (both YYYY-MM-DD, inclusive), gaps included, each with its
 * entries and volume. Planned distance counts the sessions given; actual counts every run.
 */
export function calendarWeeks<T extends { readonly date: string }>(
  entries: readonly T[],
  sessions: readonly SessionNote[],
  activities: readonly ActivityNote[],
  from: string,
  to: string
): CalendarWeek<T>[] {
  const first = weekStart(from);
  const end = addDays(weekStart(to), DAYS_PER_WEEK);
  const inRange = <N extends { readonly date: string }>(n: N) => n.date >= first && n.date < end;
  const volumes = new Map(
    weeklyVolume(sessions.filter(inRange), activities.filter(inRange)).map((v) => [v.week_start, v])
  );
  const byWeek = new Map<string, T[]>();
  for (const entry of entries.filter(inRange)) {
    const key = weekStart(entry.date);
    byWeek.set(key, [...(byWeek.get(key) ?? []), entry]);
  }
  const weeks: CalendarWeek<T>[] = [];
  for (
    let start = first;
    start < end && weeks.length < MAX_CALENDAR_WEEKS;
    start = addDays(start, DAYS_PER_WEEK)
  ) {
    weeks.push({
      volume: volumes.get(start) ?? emptyWeek(start),
      entries: byWeek.get(start) ?? [],
    });
  }
  return weeks;
}

export function emptyWeek(start: string): WeekVolume {
  return {
    week_start: start,
    planned_distance_m: 0,
    planned_duration_s: 0,
    actual_distance_m: 0,
    actual_duration_s: 0,
    sessions: { planned: 0, done: 0, partial: 0, skipped: 0 },
    activities: 0,
  };
}

function storedActivity(session: SessionNote, byLink: Map<string, string>): string | undefined {
  return session.activity === undefined ? undefined : byLink.get(linkTarget(session.activity));
}
