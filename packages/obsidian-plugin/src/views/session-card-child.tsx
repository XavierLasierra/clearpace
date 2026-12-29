import {
  type ActivityNote,
  type Entry,
  linkedExtras,
  linkReader,
  type NoteIndex,
  sessionCard,
} from "@clearpace/core";
import type { ReactNode } from "preact/compat";
import { IndexBlock } from "@/preact/mount";
import { SessionCard } from "./SessionCard";

/** Draws the card where a session note has its `clearpace-session` block. */
export class SessionCardChild extends IndexBlock {
  protected content(index: NoteIndex): ReactNode {
    const note = index.get(this.notePath);
    // Copied into another note, or the note is invalid: the training view lists why.
    if (note?.kind !== "session") return null;
    const notes = { sessions: index.sessions(), activities: index.activities() };
    const link = linkReader(notes).activity(note.activity);
    const activityPath = link.kind === "found" ? link.path : undefined;
    const activity = activityPath === undefined ? undefined : index.get(activityPath);
    const runs: Entry<ActivityNote>[] =
      activityPath !== undefined && activity?.kind === "activity"
        ? [[activityPath, activity], ...(linkedExtras(notes).get(this.notePath) ?? [])]
        : [];
    const card = sessionCard(note, runs, this.plugin.t);
    return <SessionCard card={card} path={this.notePath} activityPath={activityPath} />;
  }
}
