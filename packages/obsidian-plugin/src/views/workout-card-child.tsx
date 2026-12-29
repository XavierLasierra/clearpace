import { type NoteIndex, workoutView } from "@clearpace/core";
import type { ReactNode } from "preact/compat";
import { IndexBlock } from "@/preact/mount";
import { useView } from "@/preact/view-context";
import { WorkoutView } from "./WorkoutView";

/** Draws a library workout where its note has the `clearpace-workout` block. */
export class WorkoutCardChild extends IndexBlock {
  protected content(index: NoteIndex): ReactNode {
    const note = index.get(this.notePath);
    if (note?.kind !== "workout") return null;
    return (
      <WorkoutCard
        typeLabel={this.plugin.t(`session-type.${note.type}`)}
        workout={workoutView(note.steps, undefined, this.plugin.t)}
        onEdit={() => void this.plugin.workouts.editLibraryWorkout(this.notePath)}
      />
    );
  }
}

function WorkoutCard({
  typeLabel,
  workout,
  onEdit,
}: {
  typeLabel: string;
  workout: ReturnType<typeof workoutView>;
  onEdit: () => void;
}) {
  const { t } = useView();
  return (
    <div className="clearpace-card">
      <div className="clearpace-card__plan">
        <span className="clearpace-card__label">{typeLabel}</span>
        <span className="clearpace-card__spacer" />
        <button type="button" onClick={onEdit}>
          {t("session-card.edit-workout")}
        </button>
      </div>
      <WorkoutView workout={workout} />
    </div>
  );
}
