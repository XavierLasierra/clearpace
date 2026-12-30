import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { session } from "../testing/fixtures";
import {
  createWorkoutNote,
  linkSessionToWorkout,
  updateWorkoutSteps,
  WORKOUT_CARD,
  workoutWithSteps,
} from "./library";
import type { WorkoutItem } from "./workout";

describe("workout library", () => {
  it("saves a workout as a note in the Workouts folder, then changes its steps", async () => {
    const store = new MemoryStore();
    const steps = [{ kind: "run" as const, distance_m: 5000 }];
    const path = await createWorkoutNote(
      store,
      { root: "CP" },
      { name: " Tempo 5 km ", type: "tempo", steps },
      createTranslator()
    );
    expect(path).toBe("CP/Workouts/Tempo 5 km.md");
    expect(store.notes.get(path)?.body).toContain("```" + WORKOUT_CARD.name);
    const index = new NoteIndex(store, "CP");
    await index.rebuild();
    expect(index.workouts()).toEqual([
      [path, { clearpace: 1, kind: "workout", name: "Tempo 5 km", type: "tempo", steps }],
    ]);

    await updateWorkoutSteps(store, path, [{ kind: "run", duration_s: 1200 }]);
    await index.refresh(path);
    expect(index.workouts()[0]?.[1].steps).toEqual([{ kind: "run", duration_s: 1200 }]);
  });

  it("finds the workout with the same steps, whatever the order of their keys", () => {
    const workout = (steps: WorkoutItem[]) =>
      ({ clearpace: 1, kind: "workout", name: "w", type: "tempo", steps }) as const;
    const library = [
      ["CP/Workouts/a.md", workout([{ kind: "run", distance_m: 1000 }])],
      ["CP/Workouts/b.md", workout([{ duration_s: 60, kind: "run" }])],
    ] as const;
    expect(workoutWithSteps(library, [{ kind: "run", duration_s: 60 }])).toBe("CP/Workouts/b.md");
    expect(workoutWithSteps(library, [{ kind: "run", duration_s: 90 }])).toBeUndefined();
  });

  it("links a session to the workout saved from it, only when their steps agree", async () => {
    const steps: WorkoutItem[] = [{ kind: "run", duration_s: 1200 }];
    const store = new MemoryStore().seed("CP/s.md", { ...session, steps });
    await linkSessionToWorkout(store, "CP/s.md", "CP/Workouts/w.md", [{ kind: "run" }]);
    expect(store.notes.get("CP/s.md")?.frontmatter).not.toHaveProperty("workout");
    await linkSessionToWorkout(store, "CP/s.md", "CP/Workouts/w.md", steps);
    expect(store.notes.get("CP/s.md")?.frontmatter).toMatchObject({
      workout: "[[CP/Workouts/w]]",
      authored: session.authored,
    });
  });
});
