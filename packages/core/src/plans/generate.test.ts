import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { ALERTS } from "../tracking/alerts";
import { addDays, daysBetween } from "../tracking/dates";
import { SAMPLE_PLANS, type ReferencePlan } from "../testing/reference-plans";
import { RACE_DISTANCES } from "../vault/schema";
import { generatePlan, planShape } from "./generate";
import {
  BLOCK,
  builtInMethods,
  HARD_SESSION_TYPES,
  LONG_RUN_CAP_KM,
  MethodRegistry,
  polarizedIntensity,
  RUN_CAP_MIN,
} from "./methods";
import { checkPlan, RULES } from "./rules";
import { trainingPaces } from "../paces/vdot";
import { expandSteps } from "../workouts/workout";
import { weekdayOf } from "./week-pattern";
import { type PlanInput, GENERATOR, maxWeeklyVolume_m, planInputIssues } from "./plan-input";

const base: PlanInput = {
  name: "Spring half",
  raceDistance: "half",
  raceDate: "2027-03-14",
  startDate: "2026-12-14",
  vdot: 48,
  weeklyVolume_m: 32_000,
  runningDays: 5,
  hardPerWeek: 2,
  intensity: "polarized",
};

/** Small seeded generator, so a failing case can be replayed. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInput(next: () => number): PlanInput {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
  const between = (min: number, max: number) => min + next() * (max - min);
  const raceDistance = pick(RACE_DISTANCES);
  const weeks = Math.round(between(BLOCK.minWeeks[raceDistance], GENERATOR.maxWeeks));
  const raceDate = addDays("2027-06-06", Math.floor(next() * 7));
  const minKm = GENERATOR.minWeekly_km[raceDistance];
  const runningDays = Math.round(between(3, 7));
  const vdot = between(25, 80);
  const low = Math.max(minKm, runningDays * GENERATOR.minRun_km);
  const most = maxWeeklyVolume_m({ ...base, raceDistance, vdot, runningDays });
  const high = Math.min(GENERATOR.maxWeekly_km, Math.floor(most / 1000));
  // A quarter of the cases sit exactly at the volume limit for the running days.
  const km = next() < 0.25 ? high : between(low, high);
  return {
    name: "Random plan",
    raceDistance,
    raceDate,
    startDate: addDays(raceDate, -(weeks * 7 - 1 + Math.floor(next() * 7))),
    vdot,
    weeklyVolume_m: Math.round(km * 1000),
    runningDays,
    hardPerWeek: Math.round(between(0, 2)),
    intensity: pick(["polarized", "pyramidal"]),
  };
}

describe("generatePlan", () => {
  it("passes every safety rule for random valid inputs", () => {
    const next = random(20261212);
    for (let i = 0; i < 1000; i++) {
      const input = randomInput(next);
      expect(planInputIssues(input)).toEqual([]);
      const plan = generatePlan(input);
      expect({ input, findings: checkPlan(planShape(plan)) }).toEqual({ input, findings: [] });
      // Run as planned, no week may raise the week-to-week ramp alert.
      plan.weeks.forEach((week, w) => {
        const previous = plan.weeks[w - 1]?.distance_m ?? 0;
        if (previous >= ALERTS.rampMinPreviousWeek_m) {
          expect(week.distance_m / previous - 1).toBeLessThanOrEqual(ALERTS.rampLow);
        }
      });
    }
  });

  it("keeps every run within its time limit", () => {
    const next = random(33);
    for (let i = 0; i < 300; i++) {
      const input = randomInput(next);
      const long = input.raceDistance === "marathon" ? RUN_CAP_MIN.marathonLong : RUN_CAP_MIN.long;
      const [slow, fast] = trainingPaces(input.vdot).value.easy_s_per_km;
      for (const s of generatePlan(input).weeks.flatMap((w) => w.sessions)) {
        if (s.type === "race") continue;
        const minutes = ((s.distance_m / 1000) * (slow + fast)) / 2 / 60;
        expect(minutes).toBeLessThanOrEqual((s.type === "long" ? long : RUN_CAP_MIN.other) + 1);
      }
    }
  });

  it("does not build a beginner's marathon plan past what four days can hold", () => {
    const plan = generatePlan({
      ...base,
      raceDistance: "marathon",
      raceDate: "2027-06-06",
      startDate: "2027-02-01",
      vdot: 38,
      weeklyVolume_m: 35_000,
      runningDays: 4,
      hardPerWeek: 1,
    });
    const peak = Math.max(...plan.weeks.map((w) => w.distance_m));
    expect(peak).toBeGreaterThan(60_000);
    expect(peak).toBeLessThan(72_000);
  });

  it("schedules one session a day, inside the plan, ending with the race", () => {
    const next = random(7);
    for (let i = 0; i < 100; i++) {
      const input = randomInput(next);
      const plan = generatePlan(input);
      const sessions = plan.weeks.flatMap((w) => w.sessions);
      const dates = sessions.map((s) => s.date);
      expect(new Set(dates).size).toBe(dates.length);
      expect([...dates].sort()).toEqual(dates);
      expect(dates[0]! >= input.startDate).toBe(true);
      expect(sessions.at(-1)).toMatchObject({ type: "race", date: input.raceDate });
      const raceWeek = plan.weeks.at(-1)?.sessions.filter((s) => s.type !== "race") ?? [];
      const runCap = LONG_RUN_CAP_KM[input.raceDistance] * 1000 * GENERATOR.raceWeekRunShare;
      for (const s of raceWeek) expect(s.distance_m).toBeLessThanOrEqual(runCap + 100);
      expect(raceWeek.filter((s) => HARD_SESSION_TYPES.has(s.type))).toHaveLength(
        Math.min(1, input.hardPerWeek)
      );
      for (const s of sessions) {
        expect(s.day).toBe(daysBetween(plan.startDate, s.date));
        if (s.pace_s_per_km) expect(s.pace_s_per_km[0]).toBeLessThanOrEqual(s.pace_s_per_km[1]);
      }
    }
  });

  it("builds base, build, specific and taper blocks with 3:1 loading", () => {
    const plan = generatePlan(base);
    const phases = plan.weeks.map((w) => w.phase);
    expect(plan.weeks).toHaveLength(13);
    expect(phases.slice(0, 4)).toEqual(["base", "base", "base", "base"]);
    expect(phases.slice(-2)).toEqual(["taper", "taper"]);
    expect(new Set(phases)).toEqual(new Set(["base", "build", "specific", "taper"]));
    const km = plan.weeks.map((w) => Math.round(w.distance_m / 1000));
    expect(km).toMatchInlineSnapshot(`
      [
        32,
        35,
        38,
        32,
        41,
        45,
        49,
        42,
        54,
        59,
        64,
        45,
        26,
      ]
    `);
  });

  it("follows the intensity model", () => {
    const types = (intensity: string) =>
      generatePlan({ ...base, intensity }).weeks[5]?.sessions.map((s) => s.type);
    expect(types("polarized")).toEqual(["easy", "intervals", "repetition", "easy", "long"]);
    expect(types("pyramidal")).toEqual(["easy", "threshold", "intervals", "easy", "long"]);
    expect(generatePlan({ ...base, hardPerWeek: 0 }).weeks[5]?.sessions.map((s) => s.type)).toEqual(
      ["easy", "easy", "easy", "easy", "long"]
    );
  });

  it("trains marathon pace before the taper with one hard day a week", () => {
    for (const intensity of ["polarized", "pyramidal"]) {
      const { weeks } = generatePlan({
        ...base,
        raceDistance: "marathon",
        raceDate: "2027-06-06",
        startDate: "2027-02-01",
        hardPerWeek: 1,
        intensity,
      });
      const specific = weeks.filter((w) => w.phase === "specific");
      expect(specific.length).toBeGreaterThan(0);
      for (const week of specific) {
        expect(week.sessions.map((s) => s.type)).toContain("tempo");
      }
    }
  });

  it("explains every session with paces filled in", () => {
    const t = createTranslator();
    for (const s of generatePlan(base).weeks.flatMap((w) => w.sessions)) {
      for (const text of [t(s.title.key, s.title.vars), ...s.why.map((w) => t(w.key, w.vars))]) {
        expect(text).not.toContain("{");
      }
    }
  });

  it("reports what is wrong with the input", () => {
    const keys = (input: Partial<PlanInput>) =>
      planInputIssues({ ...base, ...input }).map((i) => i.key);
    expect(keys({ name: "!!" })).toEqual(["plan.input.name"]);
    expect(keys({ startDate: "2027-02-01" })).toEqual(["plan.input.weeks-short"]);
    expect(keys({ startDate: "2025-01-01" })).toEqual(["plan.input.weeks-long"]);
    expect(keys({ raceDate: "2027-02-30" })).toEqual(["plan.input.dates"]);
    expect(keys({ raceDate: "" })).toEqual(["plan.input.dates-missing"]);
    expect(keys({ vdot: Number.NaN })).toEqual(["plan.input.vdot"]);
    expect(keys({ weeklyVolume_m: 5000 })).toEqual(["plan.input.volume"]);
    expect(keys({ runningDays: 2 })).toEqual(["plan.input.days"]);
    expect(keys({ runningDays: 3, weeklyVolume_m: 70_000 })).toEqual(["plan.input.volume-days"]);
    expect(keys({ runningDays: 7, weeklyVolume_m: 13_000 })).toEqual(["plan.input.volume-per-run"]);
    expect(keys({ goalTime_s: Number.NaN })).toEqual(["plan.input.goal"]);
    expect(keys({ hardPerWeek: 3 })).toEqual(["plan.input.hard"]);
    expect(keys({ intensity: "norwegian" })).toEqual(["plan.input.method"]);
    expect(() => generatePlan({ ...base, runningDays: 2.5 })).toThrow(RangeError);
  });
});

describe("workout steps", () => {
  it("gives every run steps that add up to its distance, and strength none", () => {
    const next = random(15);
    for (let i = 0; i < 200; i++) {
      const plan = generatePlan({ ...randomInput(next), strengthPerWeek: 1 });
      for (const s of plan.weeks.flatMap((w) => w.sessions)) {
        if (s.type === "strength") {
          expect(s.steps).toBeUndefined();
          continue;
        }
        const total = expandSteps(s.steps ?? []).reduce((sum, st) => sum + (st.distance_m ?? 0), 0);
        expect({ type: s.type, total }).toEqual({ type: s.type, total: s.distance_m });
      }
    }
  });
});

describe("sample plan inputs", () => {
  /** A generated plan for a sample plan's race, length and first week lands near its peak. */
  function compare(reference: ReferencePlan) {
    const weeks = reference.plan.weeks;
    const raceDate = "2027-06-06";
    const plan = generatePlan({
      ...base,
      raceDistance: reference.plan.race_distance,
      raceDate,
      startDate: new Date(Date.parse(`${raceDate}T00:00:00Z`) - (weeks.length * 7 - 1) * 86_400_000)
        .toISOString()
        .slice(0, 10),
      weeklyVolume_m: weeks[0]?.distance_m ?? 0,
      runningDays: reference.runningDays,
      hardPerWeek: reference.hardPerWeek,
    });
    const peak = (distances: number[]) => Math.max(...distances);
    return peak(plan.weeks.map((w) => w.distance_m)) / peak(weeks.map((w) => w.distance_m));
  }

  it.each(SAMPLE_PLANS)("peaks within 25% of $name", (reference) => {
    const ratio = compare(reference);
    expect(ratio).toBeGreaterThan(0.75);
    expect(ratio).toBeLessThan(1.25);
  });
});

describe("methods", () => {
  it("keeps every block taper within the rule's taper length", () => {
    for (const distance of RACE_DISTANCES) {
      const [min, max] = RULES.taperWeeks[distance];
      expect(BLOCK.taper[distance].length).toBeGreaterThanOrEqual(min);
      expect(BLOCK.taper[distance].length).toBeLessThanOrEqual(max);
    }
  });

  it("registers each method once and finds it by kind and id", () => {
    const registry = builtInMethods();
    expect(registry.get("intensity", "polarized")).toBe(polarizedIntensity);
    expect(registry.list("intensity").map((m) => m.id)).toEqual(["polarized", "pyramidal"]);
    expect(registry.get("pace", "polarized")).toBeUndefined();
    expect(() => registry.register(polarizedIntensity)).toThrow();
    expect(new MethodRegistry().list("structure")).toEqual([]);
  });
});

describe("strength sessions", () => {
  const LONG_DAY = 6;
  const withStrength = generatePlan({ ...base, strengthPerWeek: 2 });
  const strengthOf = (week: (typeof withStrength.weeks)[number]) =>
    week.sessions.filter((s) => s.type === "strength");

  it("adds none by default and keeps the method list as it was", () => {
    const plain = generatePlan(base);
    expect(plain.weeks.flatMap((w) => w.sessions).some((s) => s.type === "strength")).toBe(false);
    expect(plain.method).not.toContain("strength");
    expect(withStrength.method).toContain("strength");
  });

  it("shortens strength as the race nears and drops it in race week", () => {
    const minutes = withStrength.weeks.map((w) =>
      strengthOf(w).map((s) => (s.duration_s ?? 0) / 60)
    );
    withStrength.weeks.forEach((week, i) => {
      const raceWeek = i === withStrength.weeks.length - 1;
      if (raceWeek) expect(minutes[i]).toEqual([]);
      else if (week.phase === "taper") expect(minutes[i]).toEqual([20]);
      else if (week.phase === "specific") expect(minutes[i]).toEqual([40, 25]);
      else expect(minutes[i]).toEqual([40, 40]);
    });
  });

  it("puts strength in the afternoon of hard days, never on or before the long run or a hard day", () => {
    for (const week of withStrength.weeks) {
      const hardDays = new Set(
        week.sessions.filter((s) => HARD_SESSION_TYPES.has(s.type)).map((s) => s.day % 7)
      );
      for (const s of strengthOf(week)) {
        const day = s.day % 7;
        expect(day).not.toBe(LONG_DAY);
        expect(day + 1).not.toBe(LONG_DAY);
        if (hardDays.has(day)) expect(s.slot).toBe("afternoon");
        else expect(hardDays.has(day + 1)).toBe(false);
      }
    }
  });

  it("leaves distance and the safety rules as they were", () => {
    const plain = generatePlan(base);
    expect(planShape(withStrength)).toEqual(planShape(plain));
    expect(checkPlan(planShape(withStrength))).toEqual(checkPlan(planShape(plain)));
  });

  it("accepts 0 to 2 a week", () => {
    expect(planInputIssues({ ...base, strengthPerWeek: 3 }).map((i) => i.key)).toEqual([
      "plan.input.strength",
    ]);
    expect(planInputIssues({ ...base, strengthPerWeek: GENERATOR.maxStrengthPerWeek })).toEqual([]);
  });
});

describe("chosen week", () => {
  // Race on Sunday 14 March; long run Saturday, hard Tuesday and Thursday, gym Wednesday.
  const week = {
    run: ["tue", "thu", "sat", "sun"],
    long: "sat",
    hard: ["tue", "thu"],
    strength: ["wed", "thu"],
  } as const;
  const plan = generatePlan({ ...base, runningDays: 0, hardPerWeek: 0, week });
  const all = plan.weeks.flatMap((w) => w.sessions);

  it("puts each kind of session on its chosen weekdays", () => {
    const daysOf = (types: readonly string[]) =>
      new Set(all.filter((s) => types.includes(s.type)).map((s) => weekdayOf(s.date)));
    expect(daysOf(["long"])).toEqual(new Set(["sat"]));
    for (const day of daysOf([...HARD_SESSION_TYPES].filter((t) => t !== "race"))) {
      expect(["tue", "thu"]).toContain(day);
    }
    expect([...daysOf(["strength"])].every((d) => d === "wed" || d === "thu")).toBe(true);
    const runDays = new Set(all.filter((s) => s.type !== "strength").map((s) => weekdayOf(s.date)));
    expect([...runDays].every((d) => (week.run as readonly string[]).includes(d))).toBe(true);
    expect(plan.week).toEqual(week);
  });

  it("puts strength in the afternoon only when it shares a day with a run", () => {
    for (const s of all.filter((s) => s.type === "strength")) {
      expect(s.slot).toBe(weekdayOf(s.date) === "thu" ? "afternoon" : undefined);
    }
  });

  it("keeps race day for the race and makes the last long-run day easy", () => {
    const raceWeek = plan.weeks.at(-1)?.sessions ?? [];
    expect(raceWeek.filter((s) => s.date === base.raceDate).map((s) => s.type)).toEqual(["race"]);
    expect(raceWeek.some((s) => s.type === "long")).toBe(false);
  });

  it("takes its counts from the chosen days", () => {
    expect(planInputIssues({ ...base, runningDays: 0, hardPerWeek: 9, week })).toEqual([]);
    expect(
      planInputIssues({ ...base, week: { ...week, run: ["sat", "sun"] } }).map((i) => i.key)
    ).toEqual(expect.arrayContaining(["plan.input.days", "plan.input.hard-days"]));
  });
});
