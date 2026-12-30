import { errorMessage } from "../errors";
import { type NotePatch, patchNote, type Store } from "../vault/store";
import type { PlanNote } from "../vault/schema";
import { type Entry, linkReader, linkTarget, noteLink } from "./links";
import type { MatchInput, MatchResult } from "./match";
import { planLinks } from "./plan-links";

export interface MatchPatch<K extends "session" | "activity"> {
  readonly path: string;
  readonly kind: K;
  readonly changes: NotePatch<K>;
}

export type AnyMatchPatch = MatchPatch<"session"> | MatchPatch<"activity">;

/**
 * Frontmatter changes that bring notes in line with a match: session status, the links between
 * session and activity, and the links to the plan note.
 * A link is written only where none is, and removed only when its note is gone.
 */
export function matchPatches(
  input: MatchInput,
  result: MatchResult,
  plans: readonly Entry<PlanNote>[]
): AnyMatchPatch[] {
  const links = linkReader(input);
  const toPlan = planLinks(input, result, plans);
  const pairedSession = new Map<string, string>();
  const patches: AnyMatchPatch[] = [];

  for (const match of result.sessions) {
    const { session } = match;
    const link = links.activity(session.activity);
    const changes: NotePatch<"session"> = toPlan.session(session);
    if (match.status !== session.status) changes.status = match.status;
    if (
      session.workout !== undefined &&
      input.noteExists?.(linkTarget(session.workout)) === false
    ) {
      changes.workout = undefined;
    }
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
    const changes: NotePatch<"activity"> = toPlan.activity(path, activity);
    if (wanted !== undefined && (link.kind === "none" || link.kind === "gone")) {
      changes.session = noteLink(wanted);
    } else if (wanted === undefined && link.kind === "gone") {
      changes.session = undefined;
    }
    if (Object.keys(changes).length > 0) patches.push({ path, kind: "activity", changes });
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
        reason: errorMessage(error),
      });
    }
  }
  return { updated, failed };
}
