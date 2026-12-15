import type { Translate } from "../i18n/translator";
import { type CardBlock, cardSection } from "../vault/card-block";
import { type VaultLayout, workoutNotePath } from "../vault/paths";
import type { SessionNote, WorkoutNote } from "../vault/schema";
import { createNote, patchNote, type Store } from "../vault/store";
import type { WorkoutItem } from "./workout";

/** Name of the fenced code block that shows a library workout at the top of its note. */
export const WORKOUT_CARD: CardBlock = { name: "clearpace-workout", text: "ClearPace workout" };

/** Saves a workout to the library as its own note; returns the note's path. */
export async function createWorkoutNote(
  store: Store,
  layout: VaultLayout,
  workout: { name: string; type: SessionNote["type"]; steps: readonly WorkoutItem[] },
  t: Translate
): Promise<string> {
  const note: WorkoutNote = {
    clearpace: 1,
    kind: "workout",
    name: workout.name.trim(),
    type: workout.type,
    steps: [...workout.steps],
  };
  const body = [
    ...cardSection(WORKOUT_CARD, t("session.workout")),
    `## ${t("session.notes")}`,
    "",
    "",
  ];
  return createNote(store, workoutNotePath(layout, note.name), note, body.join("\n"));
}

/** Changes a library workout's steps; sessions that copied them keep their own. */
export async function updateWorkoutSteps(
  store: Store,
  path: string,
  steps: readonly WorkoutItem[]
): Promise<void> {
  await patchNote(store, path, "workout", { steps: [...steps] });
}
