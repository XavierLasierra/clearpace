import { describe, expect, it } from "vitest";
import { planCard } from "../plans/plan-card";
import { activity, plan, session } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import type { ActivityNote, PlanNote, SessionNote } from "../vault/schema";
import { overview } from "./overview";
import { trainingState } from "./training-state";

/** A Wednesday. */
const TODAY = "2026-12-16";
const race = { distance: "5k", time_s: 1146 } as const;

async function state(
  sessions: Array<Partial<SessionNote>>,
  runs: Array<Partial<ActivityNote>>,
  today = TODAY,
  planNote: PlanNote = plan
) {
  const store = new MemoryStore();
  store.seed(`CP/Plans/${plan.id}/Plan.md`, { ...planNote });
  for (const [i, s] of sessions.entries()) {
    store.seed(`CP/Plans/${plan.id}/s${i}.md`, { ...session, ...s });
  }
  for (const [i, r] of runs.entries()) {
    store.seed(`CP/Activities/a${i}.md`, { ...activity, source_id: `r${i}`, ...r });
  }
  const index = new NoteIndex(store, "CP");
  await index.rebuild();
  return trainingState(index, today, { profile: {}, kept: [] });
}

const SESSIONS: Array<Partial<SessionNote>> = [
  { date: "2026-12-01", type: "easy", target_distance_m: 10_000 },
  { date: "2026-12-05", type: "long", target_distance_m: 16_000 },
  { date: "2026-12-08", type: "easy", target_distance_m: 10_000 },
  { date: "2026-12-10", type: "strength", target_distance_m: undefined, target_duration_s: 3000 },
  { date: "2026-12-16", type: "easy", target_distance_m: 8000, title: "Today" },
  { date: "2027-01-24", type: "long", target_distance_m: 20_000 },
  { date: "2027-02-14", type: "race", target_distance_m: 21_100 },
];
const RUNS: Array<Partial<ActivityNote>> = [
  { date: "2026-12-01", distance_m: 10_000 },
  { date: "2026-12-05", distance_m: 9000 },
  { date: "2026-12-14", distance_m: 6000 },
];

describe("planCard", () => {
  it("sums up the race, the weeks and the running sessions", async () => {
    const card = planCard(plan, await state(SESSIONS, RUNS), race);
    expect(card).toMatchObject({
      daysToRace: 60,
      goal: { time_s: 5220 },
      week: 3,
      soFar: { done_m: 19_000, planned_m: 36_000 },
      next: { session: { title: "Today" } },
      counts: { done: 1, partial: 1, missed: 1, skipped: 0, planned: 3 },
      longest: { done_m: 10_000, planned_m: 20_000 },
    });
    expect(card.goal?.pace_s_per_km).toBeCloseTo(247.4, 1);
    expect(card.prediction?.time_s).toBeCloseTo(5258, -1);
    expect(card.weeks).toHaveLength(11);
    expect(card.weeks[2]).toMatchObject({ when: "current", planned_m: 8000, done_m: 6000 });
    expect(card.weeks.at(-1)).toMatchObject({ when: "future", planned_m: 0, race_m: 21_100 });
  });

  it("keeps what a finished plan was, without a prediction", async () => {
    const past = await state(SESSIONS, RUNS, "2027-03-20");
    const card = planCard(plan, past, race);
    expect(card.daysToRace).toBeLessThan(0);
    expect(card).not.toHaveProperty("prediction");
    expect(card).not.toHaveProperty("week");
    expect(card).not.toHaveProperty("next");
    expect(card.weeks.every((w) => w.when === "past")).toBe(true);
  });

  it("shows a plan without sessions as empty", async () => {
    const card = planCard(plan, await state([], RUNS), undefined);
    expect(card.weeks).toEqual([]);
    expect(card.longest).toEqual({ done_m: 0, planned_m: 0 });
    expect(card).not.toHaveProperty("soFar");
  });
});

describe("overview", () => {
  it("shows the weeks from the first run, this one last", async () => {
    const o = overview(await state(SESSIONS, RUNS), race);
    expect(o.weeks.map((w) => [w.week_start, w.done_m])).toEqual([
      ["2026-11-30", 19_000],
      ["2026-12-07", 0],
      ["2026-12-14", 6000],
    ]);
    expect(o.average).toEqual({ weeks: 2, distance_m: 9500 });
    expect(o.plan).toMatchObject({ daysToRace: 60, note: { id: plan.id } });
    expect(o.next?.session.title).toBe("Today");
    expect(o.longest).toMatchObject({ distance_m: 10_000, date: "2026-12-01" });
    expect(o.longest?.upTo_m).toBeCloseTo(11_000);
    expect(o.easyPercent).toBe(100);
  });

  it("works from runs alone", async () => {
    const o = overview(await state([], RUNS), race);
    expect(o).not.toHaveProperty("plan");
    expect(o).not.toHaveProperty("next");
    expect(o.weeks).toHaveLength(3);
  });

  it("leaves old runs out of the 30-day longest run", async () => {
    const o = overview(await state([], [{ date: "2026-10-20", distance_m: 30_000 }]), undefined);
    expect(o).not.toHaveProperty("longest");
    expect(o).not.toHaveProperty("easyPercent");
  });
});
