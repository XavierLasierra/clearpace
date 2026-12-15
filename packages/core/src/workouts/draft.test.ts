import { describe, expect, it } from "vitest";
import { fromDraft, fromDrafts, type StepDraft, toDraft, toDrafts } from "./draft";
import type { WorkoutItem } from "./workout";

const blank: StepDraft = {
  kind: "run",
  length: "open",
  lengthText: "",
  target: "none",
  targetText: "",
  note: "",
};

describe("step drafts", () => {
  it("reads distance in km, time as m:ss or minutes, and a lap-button step", () => {
    expect(fromDraft({ ...blank, length: "distance", lengthText: "0,8" })).toEqual({
      kind: "run",
      distance_m: 800,
    });
    expect(fromDraft({ ...blank, length: "time", lengthText: "1:30" })).toEqual({
      kind: "run",
      duration_s: 90,
    });
    expect(fromDraft({ ...blank, length: "time", lengthText: "10" })).toEqual({
      kind: "run",
      duration_s: 600,
    });
    expect(fromDraft(blank)).toEqual({ kind: "run" });
  });

  it("reads pace and heart rate targets, and keeps a note", () => {
    expect(
      fromDraft({ ...blank, target: "pace", targetText: "4:20-4:10", note: " relaxed " })
    ).toEqual({ kind: "run", pace_min_s_per_km: 250, pace_max_s_per_km: 260, note: "relaxed" });
    expect(fromDraft({ ...blank, target: "hr", targetText: "150–160" })).toMatchObject({
      hr_min_bpm: 150,
      hr_max_bpm: 160,
    });
    expect(fromDraft({ ...blank, target: "hr", targetText: "155" })).toMatchObject({
      hr_min_bpm: 155,
      hr_max_bpm: 155,
    });
  });

  it("says what is wrong", () => {
    expect(fromDraft({ ...blank, length: "distance", lengthText: "far" })).toBe(
      "workout.error.distance"
    );
    expect(fromDraft({ ...blank, length: "time", lengthText: "0" })).toBe("workout.error.time");
    expect(fromDraft({ ...blank, target: "pace", targetText: "fast" })).toBe("workout.error.pace");
    expect(fromDraft({ ...blank, target: "hr", targetText: "high" })).toBe("workout.error.hr");
  });

  it("round-trips a workout through the form", () => {
    const steps: WorkoutItem[] = [
      { kind: "warmup", distance_m: 2000, pace_min_s_per_km: 330, pace_max_s_per_km: 360 },
      {
        repeat: 6,
        steps: [
          { kind: "run", distance_m: 800, hr_min_bpm: 165, hr_max_bpm: 175 },
          { kind: "recover", duration_s: 90, note: "jog" },
        ],
      },
      { kind: "cooldown" },
    ];
    expect(fromDrafts(toDrafts(steps))).toEqual({ ok: true, steps });
    expect(toDraft({ kind: "run", distance_m: 800 })).toMatchObject({ lengthText: "0.8" });
  });

  it("lists every invalid step with where it is, and refuses an empty workout", () => {
    const result = fromDrafts([
      { ...blank, length: "distance", lengthText: "x" },
      { repeat: 2, steps: [blank, { ...blank, target: "hr", targetText: "?" }] },
    ]);
    expect(result).toEqual({
      ok: false,
      errors: [
        { at: [0], error: "workout.error.distance" },
        { at: [1, 1], error: "workout.error.hr" },
      ],
    });
    expect(fromDrafts([])).toMatchObject({ ok: false });
  });
});
