import type { SessionNote, ActivityNote } from "../vault/schema";
import { type AnyMatchPatch, type Entry, linkReader, noteLink } from "./match";

export interface LinkInput {
  readonly sessions: readonly Entry<SessionNote>[];
  readonly activities: readonly Entry<ActivityNote>[];
}

/**
 * Links an activity to a session by hand. Any other link of either note is cleared, so no
 * session or activity keeps pointing at a partner it lost. The session goes back to `planned`
 * and loses `skipped_by`; the next match sets its status from the run.
 */
export function linkPatches(
  input: LinkInput,
  activityPath: string,
  sessionPath: string
): AnyMatchPatch[] {
  const patches = new Map<string, AnyMatchPatch>();
  for (const patch of clearLinks(input, activityPath, sessionPath)) patches.set(patch.path, patch);
  patches.set(activityPath, {
    path: activityPath,
    kind: "activity",
    changes: { session: noteLink(sessionPath), unplanned_by: undefined },
  });
  patches.set(sessionPath, {
    path: sessionPath,
    kind: "session",
    changes: { activity: noteLink(activityPath), status: "planned", skipped_by: undefined },
  });
  return [...patches.values()];
}

/**
 * Unlinks an activity from its session and keeps it out of matching (`unplanned_by: user`). A
 * session it counted for goes back to `planned`; the next match marks it skipped if past.
 */
export function unlinkPatches(input: LinkInput, activityPath: string): AnyMatchPatch[] {
  return [
    ...clearLinks(input, activityPath),
    {
      path: activityPath,
      kind: "activity",
      changes: { session: undefined, unplanned_by: "user" },
    },
  ];
}

/**
 * Patches that remove every link between `activityPath` and its sessions, and between
 * `sessionPath` (when given) and its activities, apart from the notes themselves.
 */
function clearLinks(input: LinkInput, activityPath: string, sessionPath?: string): AnyMatchPatch[] {
  const links = linkReader(input);
  const pointsAt = (link: string | undefined, reader: typeof links.session, path: string) => {
    const state = reader(link);
    return state.kind === "found" && state.path === path;
  };
  const patches: AnyMatchPatch[] = [];
  for (const [path, session] of input.sessions) {
    if (path === sessionPath) continue;
    if (pointsAt(session.activity, links.activity, activityPath)) {
      patches.push({ path, kind: "session", changes: { activity: undefined, status: "planned" } });
    }
  }
  if (sessionPath !== undefined) {
    for (const [path, activity] of input.activities) {
      if (path === activityPath) continue;
      if (pointsAt(activity.session, links.session, sessionPath)) {
        patches.push({ path, kind: "activity", changes: { session: undefined } });
      }
    }
  }
  return patches;
}
