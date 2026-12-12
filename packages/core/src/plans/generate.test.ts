import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { ALERTS } from "../tracking/alerts";
import { addDays, daysBetween } from "../tracking/dates";
import { HIGDON_PLANS, OWNER_HALF_2027, type ReferencePlan } from "../testing/reference-plans";
import { RACE_DISTANCES } from "../vault/schema";
import { GENERATOR, generatePlan, type PlanInput, planInputIssues, planShape } from "./generate";
import {
  BLOCK,
  builtInMethods,
  HARD_SESSION_TYPES,
  LONG_RUN_CAP_KM,
  MethodRegistry,
  polarizedIntensity,
} from "./methods";
import { checkPlan, RULES } from "./rules";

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
  const low = Math.max(minKm, runningDays * GENERATOR.minRun_km);
  const high = Math.min(GENERATOR.maxWeekly_km, runningDays * LONG_RUN_CAP_KM[raceDistance]);
  // A quarter of the cases sit exactly at the volume limit for the running days.
  const km = next() < 0.25 ? high : between(low, high);
  return {
    name: "Random plan",
    raceDistance,
    raceDate,
    startDate: addDays(raceDate, -(weeks * 7 - 1 + Math.floor(next() * 7))),
    vdot: between(25, 80),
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

describe("reference inputs", () => {
  /** A generated plan for a reference plan's race, length and first week lands near its peak. */
  function compare(reference: ReferencePlan, runningDays: number, hardPerWeek: number) {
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
      runningDays,
      hardPerWeek,
    });
    const peak = (distances: number[]) => Math.max(...distances);
    return peak(plan.weeks.map((w) => w.distance_m)) / peak(weeks.map((w) => w.distance_m));
  }

  it.each([
    [HIGDON_PLANS[0]!, 4, 0],
    [HIGDON_PLANS[1]!, 4, 0],
    [HIGDON_PLANS[2]!, 3, 0],
    [HIGDON_PLANS[3]!, 3, 0],
    [OWNER_HALF_2027, 5, 1],
  ])("peaks within 25% of %s", (reference, days, hard) => {
    const ratio = compare(reference, days, hard);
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
