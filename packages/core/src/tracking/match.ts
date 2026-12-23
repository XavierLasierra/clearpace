import {
  type ActivityNote,
  isRun,
  isStrength,
  type PlanNote,
  type SessionNote,
} from "../vault/schema";
import { activitySlot } from "./slots";
import { doneTotal, minutesBetween, type RunTotal } from "./session-runs";
import { type NotePatch, patchNote, type Store } from "../vault/store";
import { addDays } from "./dates";

/** A note and its vault path, as the note index lists them. */
export type Entry<N> = readonly [path: string, note: N];

/** A session counts as partial when the run covers less than this share of its target. */
export const PARTIAL_SHARE = 0.8;
/** A plan stays active this many days after its race, so a late import still matches. */
export const ACTIVE_PLAN_GRACE_DAYS = 7;
/** A free run this close to a session's main run, before or after, is its warm-up or cool-down. */
export const NEARBY_RUN_MINUTES = 60;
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
  /** The session's main run. */
  readonly activity?: string;
  /** Other runs that count toward the session, such as a warm-up and a cool-down. */
  readonly extras: readonly string[];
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
 * Pairs activities with planned sessions. Links already in the notes win.
 * Otherwise an activity goes to a session on the same date, the closest to its target distance
 * (or duration) first, with a penalty when its laps disagree with the session type. An activity
 * the user unlinked stays out. A run left over within NEARBY_RUN_MINUTES of a session's main run
 * joins that session.
 */
export function matchActivities(input: MatchInput): MatchResult {
  const { planIds, today } = input;
  const sessions = [...input.sessions].sort(byDateThenPath);
  const activities = [...input.activities].sort(byDateThenPath);
  const notes = new Map(activities);
  const links = linkReader(input);
  const inPlan = sessions.filter(([, s]) => planIds.has(s.plan));

  const pairing = readLinks(sessions, activities, links);
  const free = freeByDate(activities, pairing.claimed);
  pairByCost(pairing, inPlan, free);
  joinNearbyRuns(pairing, inPlan, free, notes);

  const results = inPlan.map(([path, session]): SessionMatch => {
    const withoutRun = (status: SessionNote["status"]): SessionMatch => ({
      path,
      session,
      status,
      extras: [],
      explicit: false,
    });
    if (session.skipped_by === "user") return withoutRun("skipped");
    const paired = pairedMatch(pairing, path, session, notes);
    if (paired) return paired;
    if (pairing.held.has(path)) return withoutRun(session.status);
    const lost = links.activity(session.activity).kind === "gone";
    return withoutRun(unmatchedStatus(session, today, lost));
  });

  const unclaimed = activities.filter(([path]) => !pairing.claimed.has(path));
  const first = inPlan[0]?.[1].date;
  const last = inPlan.at(-1)?.[1].date;
  const inRange = (date: string) =>
    first !== undefined && last !== undefined && date >= first && date <= last;
  return {
    sessions: results,
    unplanned: sortedPaths(unclaimed.filter(([, activity]) => inRange(activity.date))),
    unclaimed: sortedPaths(unclaimed),
    missed: results.filter((r) => r.status === "skipped" && !r.activity).map((r) => r.path),
  };
}

/** What the stages of matchActivities have settled so far. Each stage only adds to it. */
interface Pairing {
  /** Main run of each session, by session path. */
  readonly mains: Map<string, { readonly activity: string; readonly explicit: boolean }>;
  /** Other runs of each session, by session path. */
  readonly extras: Map<string, string[]>;
  /** Activities that are taken, or whose own link must be left alone. */
  readonly claimed: Set<string>;
  /** Sessions whose link must be left alone. */
  readonly held: Set<string>;
  /** Sessions that a nearby run joined just now. */
  readonly joined: Set<string>;
}

/** First stage: the pairs the notes already link, from either side. */
function readLinks(
  sessions: readonly Entry<SessionNote>[],
  activities: readonly Entry<ActivityNote>[],
  links: ReturnType<typeof linkReader>
): Pairing {
  const mains: Pairing["mains"] = new Map();
  const extras: Pairing["extras"] = new Map();
  const claimed = new Set<string>();
  const held = new Set<string>();

  for (const [path, session] of sessions) {
    // A session the user skipped on purpose stays out of matching.
    if (session.skipped_by === "user") continue;
    const link = links.activity(session.activity);
    if (link.kind === "found") {
      mains.set(path, { activity: link.path, explicit: true });
      claimed.add(link.path);
    } else if (link.kind === "held") {
      held.add(path);
    }
  }

  const pointing = new Map<string, Array<Entry<ActivityNote>>>();
  for (const entry of activities) {
    const [path, activity] = entry;
    const link = links.session(activity.session);
    if (link.kind === "held") claimed.add(path);
    if (link.kind !== "found" || claimed.has(path)) continue;
    claimed.add(path);
    append(pointing, link.path, entry);
  }
  for (const [sessionPath, runs] of pointing) {
    if (held.has(sessionPath)) continue;
    // Without a main run, the longest run that points at the session becomes it.
    const main = mains.get(sessionPath)?.activity ?? longest(runs);
    if (main === undefined) continue;
    if (!mains.has(sessionPath)) mains.set(sessionPath, { activity: main, explicit: true });
    for (const [path] of runs) if (path !== main) append(extras, sessionPath, path);
  }
  return { mains, extras, claimed, held, joined: new Set() };
}

/** Activities open to matching, by date: not claimed, and not unlinked by the user. */
function freeByDate(
  activities: readonly Entry<ActivityNote>[],
  claimed: ReadonlySet<string>
): Map<string, Array<Entry<ActivityNote>>> {
  const free = new Map<string, Array<Entry<ActivityNote>>>();
  for (const entry of activities) {
    if (claimed.has(entry[0]) || entry[1].unplanned_by === "user") continue;
    append(free, entry[1].date, entry);
  }
  return free;
}

/** Second stage: open sessions take a free activity of the same day, the best fit first. */
function pairByCost(
  { mains, claimed, held }: Pairing,
  inPlan: readonly Entry<SessionNote>[],
  free: ReadonlyMap<string, readonly Entry<ActivityNote>[]>
): void {
  const candidates: Array<{ session: string; activity: string; cost: number }> = [];
  for (const [sessionPath, session] of inPlan) {
    if (mains.has(sessionPath) || held.has(sessionPath) || session.skipped_by === "user") continue;
    for (const [activityPath, activity] of free.get(session.date) ?? []) {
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
    if (mains.has(session) || claimed.has(activity)) continue;
    mains.set(session, { activity, explicit: false });
    claimed.add(activity);
  }
}

/** Third stage: runs left over join the session whose main run is nearest in time. */
function joinNearbyRuns(
  { mains, extras, claimed, joined }: Pairing,
  inPlan: readonly Entry<SessionNote>[],
  free: ReadonlyMap<string, readonly Entry<ActivityNote>[]>,
  notes: ReadonlyMap<string, ActivityNote>
): void {
  const mainRuns = new Map<string, Array<Entry<ActivityNote>>>();
  for (const [path, session] of inPlan) {
    const main = notes.get(mains.get(path)?.activity ?? "");
    if (!main || !isRun(main) || isStrength(session) || session.skipped_by) continue;
    append(mainRuns, main.date, [path, main]);
  }
  for (const [date, runs] of free) {
    for (const [path, run] of runs) {
      if (claimed.has(path) || !isRun(run)) continue;
      const nearest = (mainRuns.get(date) ?? [])
        .map(([session, main]) => ({ session, gap: minutesBetween(main, run) }))
        .filter(({ gap }) => gap <= NEARBY_RUN_MINUTES)
        .sort((a, b) => a.gap - b.gap)[0];
      if (nearest === undefined) continue;
      claimed.add(path);
      joined.add(nearest.session);
      append(extras, nearest.session, path);
    }
  }
}

/** Last stage: a session with its runs and status; undefined without a main run. */
function pairedMatch(
  pairing: Pairing,
  path: string,
  session: SessionNote,
  notes: ReadonlyMap<string, ActivityNote>
): SessionMatch | undefined {
  const main = pairing.mains.get(path);
  const activity = main && notes.get(main.activity);
  if (!main || !activity) return undefined;
  const extras = pairing.extras.get(path) ?? [];
  const total = doneTotal({ activity, extras: extras.flatMap((extra) => notes.get(extra) ?? []) });
  return {
    path,
    session,
    status: pairedStatus(session, total ?? activity, main.explicit, pairing.joined.has(path)),
    activity: main.activity,
    extras,
    explicit: main.explicit,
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
    for (const extra of match.extras) pairedSession.set(extra, match.path);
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
 * survives; otherwise the status follows how much of the target the runs covered. A run that
 * just joined can complete a partial session, but never lowers a status.
 */
function pairedStatus(
  session: SessionNote,
  total: RunTotal,
  explicit: boolean,
  runJoined: boolean
): SessionNote["status"] {
  const share = targetShare(session, total);
  const covered = share !== undefined && share < PARTIAL_SHARE ? "partial" : "done";
  if (explicit && session.status === "done") return "done";
  if (explicit && session.status === "partial" && !runJoined) return "partial";
  return covered;
}

/** Share of the target that was covered: distance when the session has one, else duration. */
function targetShare(session: SessionNote, done: RunTotal): number | undefined {
  if (session.target_distance_m) return done.distance_m / session.target_distance_m;
  if (session.target_duration_s) return done.duration_s / session.target_duration_s;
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

/** Path of the longest run; the first one listed wins a tie. */
function longest(runs: readonly Entry<ActivityNote>[]): string | undefined {
  return [...runs].sort(
    ([, a], [, b]) => b.distance_m - a.distance_m || b.duration_s - a.duration_s
  )[0]?.[0];
}

/**
 * Runs whose notes link to a session without being any session's main run, by session path.
 * They count toward the session next to its main run.
 */
export function linkedExtras(
  input: Pick<MatchInput, "sessions" | "activities">
): Map<string, Array<Entry<ActivityNote>>> {
  const links = linkReader(input);
  const mains = new Set(
    input.sessions.flatMap(([, session]) => {
      const link = links.activity(session.activity);
      return link.kind === "found" ? [link.path] : [];
    })
  );
  const extras = new Map<string, Array<Entry<ActivityNote>>>();
  for (const entry of input.activities) {
    const link = links.session(entry[1].session);
    if (link.kind !== "found" || mains.has(entry[0])) continue;
    append(extras, link.path, entry);
  }
  return extras;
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

function sortedPaths(entries: readonly Entry<unknown>[]): string[] {
  return entries.map(([path]) => path).sort();
}

function append<V>(lists: Map<string, V[]>, key: string, value: V): void {
  const list = lists.get(key);
  if (list) list.push(value);
  else lists.set(key, [value]);
}

/** A vault path without its ".md", as links write it. */
export function stripMarkdown(path: string): string {
  return path.endsWith(MARKDOWN) ? path.slice(0, -MARKDOWN.length) : path;
}
