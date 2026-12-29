import { activityCard, linkReader, type NoteIndex, withoutTargets } from "@clearpace/core";
import type { ReactNode } from "preact/compat";
import type { FitDetail } from "@/activities/fit-reader";
import { IndexBlock } from "@/preact/mount";
import { ActivityCard } from "./ActivityCard";

/** Draws the card where an activity note has its `clearpace-activity` block. */
export class ActivityCardChild extends IndexBlock {
  private detail: FitDetail = {};

  onload(): void {
    super.onload();
    void this.loadDetail();
  }

  /** Laps and per-second records come from the FIT file, read once, then the card redraws. */
  private async loadDetail(): Promise<void> {
    const index = await this.plugin.readyIndex();
    const note = index.get(this.notePath);
    if (note?.kind !== "activity") return;
    this.detail = await this.plugin.fitReader.detail(this.notePath, note);
    await this.update();
  }

  protected content(index: NoteIndex): ReactNode {
    const { plugin, notePath } = this;
    const note = index.get(notePath);
    // Copied into another note, or the note is invalid: the training view lists why.
    if (note?.kind !== "activity") return null;
    const links = linkReader({ sessions: index.sessions(), activities: index.activities() });
    const link = links.session(note.session);
    const sessionPath = link.kind === "found" ? link.path : undefined;
    const linked = sessionPath === undefined ? undefined : index.get(sessionPath);
    const session = linked?.kind === "session" ? linked : undefined;
    const main = links.activity(session?.activity);
    const isExtra = main.kind === "found" && main.path !== notePath;
    const { hrThresholdBpm, routeShape } = plugin.settings;
    const card = activityCard(
      note,
      this.detail.laps,
      session && isExtra ? withoutTargets(session) : session,
      {
        streams: this.detail.streams,
        route: routeShape,
        ...(hrThresholdBpm > 0 ? { thresholdHr: hrThresholdBpm } : {}),
      }
    );
    return (
      <ActivityCard
        card={card}
        t={plugin.t}
        onOpenSession={
          sessionPath === undefined
            ? undefined
            : () => void plugin.app.workspace.openLinkText(sessionPath, notePath, false)
        }
        onLink={() => plugin.linkActivity(notePath)}
      />
    );
  }
}
