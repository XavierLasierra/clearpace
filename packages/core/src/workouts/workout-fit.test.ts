import FitParser from "fit-file-parser";
import { describe, expect, it } from "vitest";
import type { WorkoutItem } from "./workout";
import { encodeScheduleFit, encodeWorkoutFit } from "./workout-fit";

const STEPS: WorkoutItem[] = [
  { kind: "warmup", distance_m: 2000 },
  {
    repeat: 3,
    steps: [
      { kind: "run", duration_s: 600, pace_min_s_per_km: 250, pace_max_s_per_km: 255 },
      { kind: "recover", duration_s: 120, note: "Jog" },
    ],
  },
  { kind: "run", distance_m: 1000, hr_min_bpm: 150, hr_max_bpm: 165 },
  { kind: "cooldown" },
];
const WORKOUT = { name: "12-29 3×10min", id: "Plans/a.md", date: "2026-12-29", steps: STEPS };

/** The parsed messages, with each step's index left out: the parser wraps it in an object. */
async function decode(bytes: Uint8Array) {
  const fit = await new FitParser({ mode: "list" }).parseAsync(bytes.slice().buffer);
  const { messages } = fit as unknown as {
    messages: Record<string, Array<Record<string, unknown>>>;
  };
  return {
    file: messages.file_id?.[0],
    workout: messages.workout?.[0],
    steps: messages.workout_step ?? [],
    schedule: messages.schedule ?? [],
  };
}

describe("encodeWorkoutFit", () => {
  // Units and the repeat step follow workouts a Forerunner 245 recorded in its own files.
  it("writes lengths, targets and repeats as a Garmin watch does", async () => {
    const { file, workout, steps } = await decode(encodeWorkoutFit(WORKOUT));
    expect(file).toMatchObject({ type: "workout" });
    expect(workout).toMatchObject({
      sport: "running",
      num_valid_steps: 6,
      wkt_name: "12-29 3×10min",
    });
    expect(steps).toMatchObject([
      { duration_type: "distance", duration_value: 200_000, intensity: "warmup" },
      {
        duration_type: "time",
        duration_value: 600_000,
        target_type: "speed",
        custom_target_value_low: 3922,
        custom_target_value_high: 4000,
        intensity: "active",
      },
      { duration_type: "time", duration_value: 120_000, intensity: "recovery", notes: "Jog" },
      { duration_type: "repeat_until_steps_cmplt", duration_value: 1, target_value: 3 },
      {
        duration_type: "distance",
        target_type: "heart_rate",
        custom_target_value_low: 250,
        custom_target_value_high: 265,
      },
      { duration_type: "open", target_type: "open", intensity: "cooldown" },
    ]);
  });

  it("keeps a session's file identity when its steps change", async () => {
    const before = await decode(encodeWorkoutFit(WORKOUT));
    const after = await decode(encodeWorkoutFit({ ...WORKOUT, steps: STEPS.slice(0, 1) }));
    const other = await decode(encodeWorkoutFit({ ...WORKOUT, id: "Plans/b.md" }));
    expect(after.file).toEqual(before.file);
    expect(other.file?.serial_number).not.toBe(before.file?.serial_number);
  });

  it("cuts a long name between characters", async () => {
    const { workout } = await decode(encodeWorkoutFit({ ...WORKOUT, name: "🎄".repeat(100) }));
    expect(workout?.wkt_name).toBe("🎄".repeat(63));
  });

  it("schedules each workout on its day by the identity of its file", async () => {
    const workouts = [WORKOUT, { ...WORKOUT, id: "Plans/b.md", date: "2026-12-31" }];
    const { file, schedule } = await decode(encodeScheduleFit(workouts, "2026-12-22"));
    expect(file).toMatchObject({ type: "schedules" });
    const files = await Promise.all(workouts.map((w) => decode(encodeWorkoutFit(w))));
    expect(schedule.map((s) => [s.serial_number, s.time_created])).toEqual(
      files.map((f) => [f.file?.serial_number, f.file?.time_created])
    );
    expect(schedule.map((s) => JSON.stringify(s.scheduled_time))).toEqual([
      '"2026-12-29T12:00:00.000Z"',
      '"2026-12-31T12:00:00.000Z"',
    ]);
  });
});
