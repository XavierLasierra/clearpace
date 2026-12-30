import type { ActivityNote, PlanNote, SessionNote } from "../vault/schema";
import { type Entry, linkTarget, noteLink } from "./links";
import type { MatchInput, MatchResult } from "./match";

/** The change to a note's link to its plan; empty when the link stays as it is. */
type PlanNoteChange = { plan_note?: string | undefined };

/** The path of each plan's note, by plan id. Of two notes with one id, the shortest path wins. */
export function planPaths(plans: readonly Entry<PlanNote>[]): Map<string, string> {
  const paths = new Map<string, string>();
  for (const [path, plan] of [...plans].sort(byPathLength)) {
    if (!paths.has(plan.id)) paths.set(plan.id, path);
  }
  return paths;
}

/**
 * Links sessions to the note of their plan, and activities no session claims to the plan they
 * were done during: the one that races first when several fit. An activity the user unlinked
 * gets none. A link is written only where none is or its note is gone.
 */
export function planLinks(
  input: MatchInput,
  result: MatchResult,
  plans: readonly Entry<PlanNote>[]
) {
  const paths = planPaths(plans);
  const unclaimed = new Set(result.unclaimed);
  const starts = new Map<string, string>();
  for (const { session } of result.sessions) {
    const start = starts.get(session.plan);
    if (start === undefined || session.date < start) starts.set(session.plan, session.date);
  }
  const byRace = plans
    .filter(([path, plan]) => paths.get(plan.id) === path)
    .sort(([, a], [, b]) => a.race_date.localeCompare(b.race_date) || a.id.localeCompare(b.id));
  const planOn = (date: string): string | undefined =>
    byRace.find(([, plan]) => {
      const start = starts.get(plan.id);
      return start !== undefined && date >= start && date <= plan.race_date;
    })?.[0];

  const change = (link: string | undefined, planPath: string | undefined): PlanNoteChange => {
    if (link !== undefined && (input.noteExists?.(linkTarget(link)) ?? true)) return {};
    if (planPath !== undefined) return { plan_note: noteLink(planPath) };
    return link === undefined ? {} : { plan_note: undefined };
  };
  return {
    session: (session: SessionNote) => change(session.plan_note, paths.get(session.plan)),
    activity: (path: string, activity: ActivityNote) =>
      change(
        activity.plan_note,
        unclaimed.has(path) && activity.unplanned_by !== "user" ? planOn(activity.date) : undefined
      ),
  };
}

function byPathLength([a]: Entry<PlanNote>, [b]: Entry<PlanNote>): number {
  return a.length - b.length || a.localeCompare(b);
}
