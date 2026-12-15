import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { createWorkoutNote, updateWorkoutSteps, WORKOUT_CARD } from "./library";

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
});
