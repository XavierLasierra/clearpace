import type { SessionNote, WorkoutNote } from "../vault/schema";
import { type AnyMatchPatch, type Entry, linkReader, noteLink } from "./match";

export interface LinkInput {
  readonly sessions: readonly Entry<SessionNote>[];
  readonly workouts: readonly Entry<WorkoutNote>[];
}

/**
 * Links a workout to a session by hand. Any other link of either note is cleared, so no
 * session or workout keeps pointing at a partner it lost. The session goes back to `planned`
 * and loses `skipped_by`; the next match sets its status from the run.
 */
export function linkPatches(
  input: LinkInput,
  workoutPath: string,
  sessionPath: string
): AnyMatchPatch[] {
  const patches = new Map<string, AnyMatchPatch>();
  for (const patch of clearLinks(input, workoutPath, sessionPath)) patches.set(patch.path, patch);
  patches.set(workoutPath, {
    path: workoutPath,
    kind: "workout",
    changes: { session: noteLink(sessionPath), unplanned_by: undefined },
  });
  patches.set(sessionPath, {
    path: sessionPath,
    kind: "session",
    changes: { workout: noteLink(workoutPath), status: "planned", skipped_by: undefined },
  });
  return [...patches.values()];
}

/**
 * Unlinks a workout from its session and keeps it out of matching (`unplanned_by: user`). A
 * session it counted for goes back to `planned`; the next match marks it skipped if past.
 */
export function unlinkPatches(input: LinkInput, workoutPath: string): AnyMatchPatch[] {
  return [
    ...clearLinks(input, workoutPath),
    {
      path: workoutPath,
      kind: "workout",
      changes: { session: undefined, unplanned_by: "user" },
    },
  ];
}

/**
 * Patches that remove every link between `workoutPath` and its sessions, and between
 * `sessionPath` (when given) and its workouts, apart from the notes themselves.
 */
function clearLinks(input: LinkInput, workoutPath: string, sessionPath?: string): AnyMatchPatch[] {
  const links = linkReader(input);
  const pointsAt = (link: string | undefined, reader: typeof links.session, path: string) => {
    const state = reader(link);
    return state.kind === "found" && state.path === path;
  };
  const patches: AnyMatchPatch[] = [];
  for (const [path, session] of input.sessions) {
    if (path === sessionPath) continue;
    if (pointsAt(session.workout, links.workout, workoutPath)) {
      patches.push({ path, kind: "session", changes: { workout: undefined, status: "planned" } });
    }
  }
  if (sessionPath !== undefined) {
    for (const [path, workout] of input.workouts) {
      if (path === workoutPath) continue;
      if (pointsAt(workout.session, links.session, sessionPath)) {
        patches.push({ path, kind: "workout", changes: { session: undefined } });
      }
    }
  }
  return patches;
}
