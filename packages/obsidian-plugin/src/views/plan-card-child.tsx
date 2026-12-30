import { type NoteIndex, planCard } from "@clearpace/core";
import type { ReactNode } from "preact/compat";
import { IndexBlock } from "@/preact/mount";
import { profileRace } from "@/settings/settings";
import { PlanCard } from "./PlanCard";

/** Draws the card where a plan note has its `clearpace-plan` block. */
export class PlanCardChild extends IndexBlock {
  protected content(index: NoteIndex): ReactNode {
    const note = index.get(this.notePath);
    const state = this.plugin.indexState.getSnapshot();
    // Copied into another note, or the note is invalid: the training view lists why.
    if (note?.kind !== "plan" || state.status !== "ready") return null;
    return <PlanCard card={planCard(note, state, profileRace(this.plugin.settings))} />;
  }
}
