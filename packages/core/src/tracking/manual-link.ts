import type { SessionNote, ActivityNote } from "../vault/schema";
import { type Entry, linkReader, noteLink } from "./links";
import type { AnyMatchPatch } from "./apply-match";

export interface LinkInput {
  readonly sessions: readonly Entry<SessionNote>[];
  readonly activities: readonly Entry<ActivityNote>[];
}

/**
 * Links an activity to a session by hand, and drops its link to any other session. A session
 * that already has a main run keeps it, and the activity counts next to it. The session
 * goes back to `planned` and loses `skipped_by`; the next match sets its status from the runs.
 */
export function linkPatches(
  input: LinkInput,
  activityPath: string,
  sessionPath: string
): AnyMatchPatch[] {
  const session = input.sessions.find(([path]) => path === sessionPath)?.[1];
  const main = linkReader(input).activity(session?.activity);
  const hasOtherMain = main.kind === "found" && main.path !== activityPath;
  return [
    ...releaseSessions(input, activityPath, sessionPath),
    {
      path: activityPath,
      kind: "activity",
      changes: { session: noteLink(sessionPath), unplanned_by: undefined },
    },
    {
      path: sessionPath,
      kind: "session",
      changes: {
        ...(hasOtherMain ? {} : { activity: noteLink(activityPath) }),
        status: "planned",
        skipped_by: undefined,
      },
    },
  ];
}

/**
 * Unlinks an activity from its session and plan, and keeps it out of matching (`unplanned_by: user`). A
 * session it counted for goes back to `planned`; the next match works out its status from the
 * runs left, or marks it skipped if past.
 */
export function unlinkPatches(input: LinkInput, activityPath: string): AnyMatchPatch[] {
  return [
    ...releaseSessions(input, activityPath),
    {
      path: activityPath,
      kind: "activity",
      changes: { session: undefined, plan_note: undefined, unplanned_by: "user" },
    },
  ];
}

/** Patches for the sessions `activityPath` counted for, apart from `except`. */
function releaseSessions(input: LinkInput, activityPath: string, except?: string): AnyMatchPatch[] {
  const links = linkReader(input);
  const own = links.session(input.activities.find(([path]) => path === activityPath)?.[1].session);
  const patches: AnyMatchPatch[] = [];
  for (const [path, session] of input.sessions) {
    if (path === except) continue;
    const main = links.activity(session.activity);
    if (main.kind === "found" && main.path === activityPath) {
      patches.push({ path, kind: "session", changes: { activity: undefined, status: "planned" } });
    } else if (
      own.kind === "found" &&
      own.path === path &&
      (session.status === "done" || session.status === "partial")
    ) {
      patches.push({ path, kind: "session", changes: { status: "planned" } });
    }
  }
  return patches;
}
