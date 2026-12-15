import { linkReader, type NoteIndex, sessionCard } from "@clearpace/core";
import type { ReactNode } from "react";
import { IndexBlock } from "@/react/mount";
import { SessionCard } from "./SessionCard";

/** Draws the card where a session note has its `clearpace-session` block. */
export class SessionCardChild extends IndexBlock {
  protected content(index: NoteIndex): ReactNode {
    const note = index.get(this.notePath);
    // Copied into another note, or the note is invalid: the training view lists why.
    if (note?.kind !== "session") return null;
    const link = linkReader({
      sessions: index.sessions(),
      activities: index.activities(),
    }).activity(note.activity);
    const activityPath = link.kind === "found" ? link.path : undefined;
    const activity = activityPath === undefined ? undefined : index.get(activityPath);
    const card = sessionCard(
      note,
      activity?.kind === "activity" ? activity : undefined,
      this.plugin.t
    );
    return <SessionCard card={card} path={this.notePath} activityPath={activityPath} />;
  }
}
