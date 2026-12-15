import { describe, expect, it } from "vitest";
import {
  addRepeat,
  addStep,
  moveAt,
  NEW_REPEAT_STEPS,
  NEW_STEP,
  removeAt,
  setRepeatCount,
  updateStep,
} from "./edit";
import { MAX_REPEAT, MIN_REPEAT, type WorkoutItem } from "./workout";

const START: WorkoutItem[] = [
  { kind: "warmup", distance_m: 2000 },
  {
    repeat: 4,
    steps: [
      { kind: "run", distance_m: 400 },
      { kind: "recover", duration_s: 90 },
    ],
  },
  { kind: "cooldown" },
];

describe("workout edits", () => {
  it("adds a step at the end, or at the end of a repeat", () => {
    expect(addStep(START, NEW_STEP).at(-1)).toEqual({ kind: "run" });
    expect(addStep(START, { kind: "rest" }, 1)[1]).toMatchObject({
      steps: [{ kind: "run" }, { kind: "recover" }, { kind: "rest" }],
    });
  });

  it("adds a repeat of a run and a recovery", () => {
    expect(addRepeat([], NEW_REPEAT_STEPS).at(0)).toEqual({
      repeat: MIN_REPEAT,
      steps: [{ kind: "run" }, { kind: "recover" }],
    });
  });

  it("updates a step at the top level or inside a repeat", () => {
    expect(updateStep(START, [0], { kind: "warmup", duration_s: 600 })[0]).toEqual({
      kind: "warmup",
      duration_s: 600,
    });
    expect(updateStep(START, [1, 0], { kind: "run", distance_m: 800 })[1]).toMatchObject({
      steps: [{ distance_m: 800 }, { kind: "recover" }],
    });
  });

  it("keeps the repeat count within what a watch takes", () => {
    expect(setRepeatCount(START, 1, 0)[1]).toMatchObject({ repeat: MIN_REPEAT });
    expect(setRepeatCount(START, 1, 500)[1]).toMatchObject({ repeat: MAX_REPEAT });
    expect(setRepeatCount(START, 1, 6.4)[1]).toMatchObject({ repeat: 6 });
  });

  it("removes a step, and a repeat once its last step goes", () => {
    expect(removeAt(START, [0])).toHaveLength(2);
    const one = removeAt(START, [1, 1]);
    expect(one[1]).toMatchObject({ steps: [{ kind: "run" }] });
    expect(removeAt(one, [1, 0])).toEqual([START[0], START[2]]);
  });

  it("moves within its own list and ignores moves past either end", () => {
    expect(moveAt(START, [2], -1).map((i) => ("repeat" in i ? "repeat" : i.kind))).toEqual([
      "warmup",
      "cooldown",
      "repeat",
    ]);
    expect(moveAt(START, [1, 0], 1)[1]).toMatchObject({
      steps: [{ kind: "recover" }, { kind: "run" }],
    });
    expect(moveAt(START, [0], -1)).toEqual(START);
  });

  it("never changes the list it was given", () => {
    const copy = JSON.parse(JSON.stringify(START)) as WorkoutItem[];
    removeAt(updateStep(addStep(START, NEW_STEP, 1), [1, 0], { kind: "rest" }), [0]);
    expect(START).toEqual(copy);
  });
});
