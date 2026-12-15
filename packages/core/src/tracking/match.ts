import {
  type ActivityNote,
  isRun,
  isStrength,
  type PlanNote,
  type SessionNote,
} from "../vault/schema";
import { activitySlot } from "./slots";
import { type NotePatch, patchNote, type Store } from "../vault/store";
import { addDays } from "./dates";

/** A note and its vault path, as the note index lists them. */
export type Entry<N> = readonly [path: string, note: N];

/** A session counts as partial when the run covers less than this share of its target. */
export const PARTIAL_SHARE = 0.8;
/** A plan stays active this many days after its race, so a late import still matches. */
export const ACTIVE_PLAN_GRACE_DAYS = 7;
/** Cost of pairing with a session that has no target: worse than a close match, better than a far one. */
const NO_TARGET_COST = 0.5;
/**
 * Added when the laps disagree with the session type (an interval run against an easy run, or
 * the reverse), so on a day with two sessions the laps decide.
 */
const TYPE_MISMATCH_COST = 0.3;
/** A run started in the other half of the day than the session's slot. */
const SLOT_MISMATCH_COST = 0.2;
const INTERVAL_TYPES: ReadonlySet<SessionNote["type"]> = new Set([
  "intervals",
  "repetition",
  "fartlek",
]);
const MARKDOWN = ".md";

/** Ids of plans whose race is today, ahead, or within the grace period. */
export function activePlanIds(plans: readonly PlanNote[], today: string): Set<string> {
  const cutoff = addDays(today, -ACTIVE_PLAN_GRACE_DAYS);
  return new Set(plans.filter((plan) => plan.race_date >= cutoff).map((plan) => plan.id));
}

/** Frontmatter link to a note by its full path, which Obsidian keeps up to date on rename. */
export function noteLink(path: string): string {
  return `[[${stripMarkdown(path)}]]`;
}

/** The note a link points to, as a path without ".md": "[[A/B|alias]]" reads "A/B". */
export function linkTarget(link: string): string {
  const inner = link.trim().replace(/^\[\[/, "").replace(/\]\]$/, "");
  const target = inner.split("|")[0]?.split("#")[0]?.trim() ?? "";
  return stripMarkdown(target);
}

export interface SessionMatch {
  readonly path: string;
  readonly session: SessionNote;
  /** The status the session should have now. */
  readonly status: SessionNote["status"];
  readonly activity?: string;
  /** True when the notes already link the pair (by hand or an earlier match); never overridden. */
  readonly explicit: boolean;
}

export interface MatchResult {
  /** Every session of the plans considered, in date order. */
  readonly sessions: readonly SessionMatch[];
  /** Activities in the plans' date range that no session claims. */
  readonly unplanned: readonly string[];
  /** Every activity no session claims, at any date. */
  readonly unclaimed: readonly string[];
  /** Past sessions with no activity. */
  readonly missed: readonly string[];
}

export interface MatchInput {
  /** Every session in the vault; links to sessions of other plans still count as links. */
  readonly sessions: readonly Entry<SessionNote>[];
  readonly activities: readonly Entry<ActivityNote>[];
  /** Only sessions of these plans are matched and given a status. */
  readonly planIds: ReadonlySet<string>;
  /** Local date, YYYY-MM-DD: sessions before it without an activity are missed. */
  readonly today: string;
  /**
   * Whether any note in the vault answers to a link target (see linkTarget). A link counts as
   * gone, and is removed, only when this says no. Without it, no link is ever removed.
   */
  readonly noteExists?: (target: string) => boolean;
}

/**
 * How a link on a note reads: "found" names the note; "held" means the note exists but is not
 * one the index knows (ambiguous name, not indexed yet, not valid), so it is left alone;
 * "gone" means no note answers to it. Links are only added or removed, never rewritten.
 */
type LinkState =
  | { readonly kind: "none" }
  | { readonly kind: "found"; readonly path: string }
  | { readonly kind: "held" }
  | { readonly kind: "gone" };

/**
 * Pairs activities with planned sessions (TSK-009). Links already in the notes win.
 * Otherwise an activity goes to a session on the same date, the closest to its target distance
 * (or duration) first, with a penalty when its laps disagree with the session type. An activity
 * the user unlinked stays out.
 */
export function matchActivities(input: MatchInput): MatchResult {
  const { planIds, today } = input;
  const sessions = [...input.sessions].sort(byDateThenPath);
  const activities = [...input.activities].sort(byDateThenPath);
  const links = linkReader(input);
  const inPlan = sessions.filter(([, s]) => planIds.has(s.plan));

  const pairs = new Map<string, { activity: string; explicit: boolean }>();
  const held = new Set<string>();
  const claimed = new Set<string>();

  for (const [path, session] of sessions) {
    // A session the user skipped on purpose stays out of matching.
    if (session.skipped_by === "user") continue;
    const link = links.activity(session.activity);
    if (link.kind === "found") {
      pairs.set(path, { activity: link.path, explicit: true });
      claimed.add(link.path);
    } else if (link.kind === "held") {
      held.add(path);
    }
  }
  for (const [path, activity] of activities) {
    const link = links.session(activity.session);
    if (link.kind === "held") claimed.add(path);
    if (link.kind !== "found" || claimed.has(path)) continue;
    // An activity that points at a session already paired keeps its link and stays out of matching.
    claimed.add(path);
    if (!pairs.has(link.path) && !held.has(link.path)) {
      pairs.set(link.path, { activity: path, explicit: true });
    }
  }

  const candidates: Array<{ session: string; activity: string; cost: number }> = [];
  const freeByDate = new Map<string, Array<Entry<ActivityNote>>>();
  for (const entry of activities) {
    if (claimed.has(entry[0]) || entry[1].unplanned_by === "user") continue;
    const day = freeByDate.get(entry[1].date);
    if (day) day.push(entry);
    else freeByDate.set(entry[1].date, [entry]);
  }
  for (const [sessionPath, session] of inPlan) {
    if (pairs.has(sessionPath) || held.has(sessionPath) || session.skipped_by === "user") continue;
    for (const [activityPath, activity] of freeByDate.get(session.date) ?? []) {
      // Strength pairs with strength and runs with runs; a hand-written link may cross.
      if (isStrength(session) === isRun(activity)) continue;
      candidates.push({
        session: sessionPath,
        activity: activityPath,
        cost: cost(session, activity),
      });
    }
  }
  candidates.sort(
    (a, b) =>
      a.cost - b.cost || a.session.localeCompare(b.session) || a.activity.localeCompare(b.activity)
  );
  for (const { session, activity } of candidates) {
    if (pairs.has(session) || claimed.has(activity)) continue;
    pairs.set(session, { activity, explicit: false });
    claimed.add(activity);
  }

  const activityNotes = new Map(activities);
  const results = inPlan.map(([path, session]): SessionMatch => {
    if (session.skipped_by === "user") return { path, session, status: "skipped", explicit: false };
    const pair = pairs.get(path);
    const activity = pair && activityNotes.get(pair.activity);
    if (pair && activity) {
      return {
        path,
        session,
        status: pairedStatus(session, activity, pair.explicit),
        activity: pair.activity,
        explicit: pair.explicit,
      };
    }
    if (held.has(path)) return { path, session, status: session.status, explicit: false };
    const gone = links.activity(session.activity).kind === "gone";
    return { path, session, status: unmatchedStatus(session, today, gone), explicit: false };
  });

  const first = inPlan[0]?.[1].date;
  const last = inPlan.at(-1)?.[1].date;
  const inRange = (date: string) =>
    first !== undefined && last !== undefined && date >= first && date <= last;
  return {
    sessions: results,
    unplanned: activities
      .filter(([path, w]) => !claimed.has(path) && inRange(w.date))
      .map(([path]) => path)
      .sort(),
    unclaimed: activities
      .filter(([path]) => !claimed.has(path))
      .map(([path]) => path)
      .sort(),
    missed: results.filter((r) => r.status === "skipped" && !r.activity).map((r) => r.path),
  };
}

export interface MatchPatch<K extends "session" | "activity"> {
  readonly path: string;
  readonly kind: K;
  readonly changes: NotePatch<K>;
}

export type AnyMatchPatch = MatchPatch<"session"> | MatchPatch<"activity">;

/**
 * Frontmatter changes that bring notes in line with a match: session status and both links.
 * A link is written only where none is, and removed only when its note is gone.
 */
export function matchPatches(input: MatchInput, result: MatchResult): AnyMatchPatch[] {
  const links = linkReader(input);
  const pairedSession = new Map<string, string>();
  const patches: AnyMatchPatch[] = [];

  for (const match of result.sessions) {
    const { session } = match;
    const link = links.activity(session.activity);
    const changes: NotePatch<"session"> = {};
    if (match.status !== session.status) changes.status = match.status;
    if (match.activity !== undefined && !pairedSession.has(match.activity)) {
      pairedSession.set(match.activity, match.path);
    }
    if (match.activity !== undefined && (link.kind === "none" || link.kind === "gone")) {
      changes.activity = noteLink(match.activity);
    } else if (match.activity === undefined && link.kind === "gone") {
      changes.activity = undefined;
    }
    if (Object.keys(changes).length > 0) {
      patches.push({ path: match.path, kind: "session", changes });
    }
  }

  for (const [path, activity] of input.activities) {
    const wanted = pairedSession.get(path);
    const link = links.session(activity.session);
    if (wanted !== undefined && (link.kind === "none" || link.kind === "gone")) {
      patches.push({ path, kind: "activity", changes: { session: noteLink(wanted) } });
    } else if (wanted === undefined && link.kind === "gone") {
      patches.push({ path, kind: "activity", changes: { session: undefined } });
    }
  }
  return patches;
}

export interface ApplyResult {
  readonly updated: number;
  /** Notes that could not be changed, with the reason; the others are still written. */
  readonly failed: ReadonlyArray<{ readonly path: string; readonly reason: string }>;
}

/** Writes the patches one note at a time; a note that refuses the change does not stop the rest. */
export async function applyMatchPatches(
  store: Store,
  patches: readonly AnyMatchPatch[]
): Promise<ApplyResult> {
  let updated = 0;
  const failed: Array<{ path: string; reason: string }> = [];
  for (const patch of patches) {
    try {
      if (patch.kind === "session") await patchNote(store, patch.path, "session", patch.changes);
      else await patchNote(store, patch.path, "activity", patch.changes);
      updated++;
    } catch (error) {
      failed.push({
        path: patch.path,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { updated, failed };
}

/**
 * A linked pair already marked done or partial keeps that status, so a hand-set "partial"
 * survives; otherwise the status follows how much of the target the run covered.
 */
function pairedStatus(
  session: SessionNote,
  activity: ActivityNote,
  explicit: boolean
): SessionNote["status"] {
  if (explicit && (session.status === "done" || session.status === "partial")) {
    return session.status;
  }
  const share = targetShare(session, activity);
  return share !== undefined && share < PARTIAL_SHARE ? "partial" : "done";
}

/** Share of the target the run covered: distance when the session has one, else duration. */
function targetShare(session: SessionNote, activity: ActivityNote): number | undefined {
  if (session.target_distance_m) return activity.distance_m / session.target_distance_m;
  if (session.target_duration_s) return activity.duration_s / session.target_duration_s;
  return undefined;
}

/**
 * A session without an activity: past and still planned means missed. A status set by hand
 * (done without a watch, say) stays, unless it came from an activity that is now gone.
 */
function unmatchedStatus(
  session: SessionNote,
  today: string,
  lostActivity: boolean
): SessionNote["status"] {
  const fromLostActivity =
    lostActivity && (session.status === "done" || session.status === "partial");
  const status = fromLostActivity ? "planned" : session.status;
  return status === "planned" && session.date < today ? "skipped" : status;
}

function cost(session: SessionNote, activity: ActivityNote): number {
  const share = targetShare(session, activity);
  const distance = share === undefined ? NO_TARGET_COST : Math.abs(1 - share);
  const ranAt = activitySlot(activity);
  const slot = session.slot && ranAt && session.slot !== ranAt ? SLOT_MISMATCH_COST : 0;
  // Without laps (GPX, or a watch that records none) the structure is unknown: no penalty.
  if (activity.laps === undefined) return distance + slot;
  const intervalRun = activity.structure === "intervals";
  return intervalRun === INTERVAL_TYPES.has(session.type)
    ? distance + slot
    : distance + slot + TYPE_MISMATCH_COST;
}

/** Reads note links against the indexed sessions and activities. */
export function linkReader(input: Pick<MatchInput, "sessions" | "activities" | "noteExists">) {
  const exists = input.noteExists ?? (() => true);
  const read = <N>(entries: readonly Entry<N>[]) => {
    const find = resolver(entries);
    return (link: string | undefined): LinkState => {
      if (link === undefined) return { kind: "none" };
      const path = find(link);
      if (path !== undefined) return { kind: "found", path };
      return exists(linkTarget(link)) ? { kind: "held" } : { kind: "gone" };
    };
  };
  return { session: read(input.sessions), activity: read(input.activities) };
}

/** Finds the indexed note a link points to: by full path, or by file name when that is unique. */
function resolver<N>(entries: readonly Entry<N>[]): (link: string) => string | undefined {
  const byPath = new Map<string, string>();
  const byName = new Map<string, string | null>();
  for (const [path] of entries) {
    const stem = stripMarkdown(path);
    byPath.set(stem, path);
    const name = stem.slice(stem.lastIndexOf("/") + 1);
    byName.set(name, byName.has(name) ? null : path);
  }
  return (link) => {
    const target = linkTarget(link);
    return (
      byPath.get(target) ?? (target.includes("/") ? undefined : (byName.get(target) ?? undefined))
    );
  };
}

function byDateThenPath<N extends { readonly date: string }>(a: Entry<N>, b: Entry<N>): number {
  return a[1].date.localeCompare(b[1].date) || a[0].localeCompare(b[0]);
}

/** A vault path without its ".md", as links write it. */
export function stripMarkdown(path: string): string {
  return path.endsWith(MARKDOWN) ? path.slice(0, -MARKDOWN.length) : path;
}
