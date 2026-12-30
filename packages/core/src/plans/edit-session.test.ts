import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import { addDays } from "../tracking/dates";
import { parseFrontmatter } from "../vault/frontmatter";
import { NoteIndex } from "../vault/note-index";
import type { PlanNote, SessionNote } from "../vault/schema";
import { checkPlanNotes, editSession, planShapeFromNotes, swapSessions } from "./edit-session";
import { generatePlan, planShape } from "./generate";
import { writeGeneratedPlan } from "./write-plan";

const layout = { root: "CP" };

async function setup(strengthPerWeek = 0) {
  const store = new MemoryStore();
  const index = new NoteIndex(store, "CP");
  const plan = generatePlan({
    name: "Spring 10K",
    raceDistance: "10k",
    raceDate: "2027-04-11",
    startDate: "2027-02-01",
    vdot: 45,
    weeklyVolume_m: 25_000,
    runningDays: 4,
    hardPerWeek: 1,
    strengthPerWeek,
    intensity: "pyramidal",
  });
  await writeGeneratedPlan(store, layout, index, plan, createTranslator());
  await index.rebuild();
  const sessions = index.sessions("spring-10k");
  const [planEntry] = index.plans();
  return { store, index, plan, sessions, planNote: planEntry?.[1] as PlanNote };
}
const note = (store: MemoryStore, path: string) => {
  const parsed = parseFrontmatter(store.notes.get(path)?.frontmatter);
  if (!parsed.ok || parsed.note.kind !== "session") throw new Error(`no session at ${path}`);
  return parsed.note;
};

describe("editSession", () => {
  it("sets steps and the distance they add up to, and clears them", async () => {
    const { store, sessions } = await setup();
    const [path] = sessions[0] as [string, SessionNote];
    const steps = [
      { kind: "warmup" as const, distance_m: 2000 },
      {
        repeat: 5,
        steps: [
          { kind: "run" as const, distance_m: 1000 },
          { kind: "recover" as const, distance_m: 400 },
        ],
      },
      { kind: "cooldown" as const, distance_m: 1000 },
    ];
    await editSession(store, layout, path, { steps });
    expect(note(store, path)).toMatchObject({ steps, target_distance_m: 10_000, authored: "user" });
    await editSession(store, layout, path, { steps: [{ kind: "run", duration_s: 1800 }] });
    expect(note(store, path)).toMatchObject({ target_duration_s: 1800 });
    expect(note(store, path).target_distance_m).toBeUndefined();
    await editSession(store, layout, path, { steps: null });
    expect(note(store, path).steps).toBeUndefined();
  });

  it("links the library workout the steps came from, until the steps change", async () => {
    const { store, sessions } = await setup();
    const [path] = sessions[0] as [string, SessionNote];
    const steps = [{ kind: "run" as const, duration_s: 1200 }];
    await editSession(store, layout, path, { steps, workoutPath: "CP/Workouts/Tempo.md" });
    expect(note(store, path).workout).toBe("[[CP/Workouts/Tempo]]");
    await editSession(store, layout, path, { slot: "morning" });
    expect(note(store, path).workout).toBe("[[CP/Workouts/Tempo]]");
    await editSession(store, layout, path, { steps: [{ kind: "run", duration_s: 1500 }] });
    expect(note(store, path).workout).toBeUndefined();
  });

  it("leaves the target alone when the steps do not measure it exactly", async () => {
    const { store, sessions } = await setup();
    const [path, session] = sessions[0] as [string, SessionNote];
    await editSession(store, layout, path, {
      steps: [
        { kind: "warmup", duration_s: 600 },
        { kind: "run", distance_m: 5000 },
      ],
    });
    expect(note(store, path).target_distance_m).toBe(session.target_distance_m);
  });

  it("writes generated steps into the session notes", async () => {
    const { sessions } = await setup();
    expect(sessions.every(([, s]) => s.type === "strength" || s.steps !== undefined)).toBe(true);
  });

  it("moves a session, renames its note and marks it hand-edited", async () => {
    const { store, sessions } = await setup();
    const [path, session] = sessions[0] as [string, SessionNote];
    const moved = await editSession(store, layout, path, { date: "2027-02-04" });
    expect(moved).toBe(`CP/Plans/spring-10k/2027-02-04 ${session.title}.md`);
    expect(store.notes.has(path)).toBe(false);
    expect(note(store, moved)).toMatchObject({ date: "2027-02-04", authored: "user" });
  });

  it("changes distance and pace, or clears the pace, without renaming", async () => {
    const { store, sessions } = await setup();
    const [path] = sessions[0] as [string, SessionNote];
    expect(
      await editSession(store, layout, path, { target_distance_m: 9000, pace_s_per_km: [300, 320] })
    ).toBe(path);
    expect(note(store, path)).toMatchObject({
      target_distance_m: 9000,
      target_pace_min_s_per_km: 300,
      target_pace_max_s_per_km: 320,
    });
    await editSession(store, layout, path, { pace_s_per_km: null, status: "skipped" });
    expect(note(store, path).target_pace_min_s_per_km).toBeUndefined();
    expect(note(store, path)).toMatchObject({ status: "skipped", skipped_by: "user" });
    await editSession(store, layout, path, { status: "planned" });
    expect(note(store, path).skipped_by).toBeUndefined();
  });

  it("sets and clears the time of day", async () => {
    const { store, sessions } = await setup();
    const [path] = sessions[0] as [string, SessionNote];
    await editSession(store, layout, path, { slot: "afternoon" });
    expect(note(store, path)).toMatchObject({ slot: "afternoon", authored: "user" });
    await editSession(store, layout, path, { slot: null });
    expect(note(store, path).slot).toBeUndefined();
  });

  it("rejects an edit that would make the note invalid", async () => {
    const { store, sessions } = await setup();
    const [path] = sessions[0] as [string, SessionNote];
    await expect(editSession(store, layout, path, { pace_s_per_km: [330, 300] })).rejects.toThrow();
  });

  it("swaps two sessions with the same title without renaming either to a copy", async () => {
    const store = new MemoryStore();
    const base: SessionNote = {
      clearpace: 1,
      kind: "session",
      plan: "p",
      date: "2027-01-05",
      type: "easy",
      title: "Easy run",
      authored: "generated",
      status: "planned",
    };
    const a: [string, SessionNote] = ["CP/Plans/p/2027-01-05 Easy run.md", base];
    const b: [string, SessionNote] = [
      "CP/Plans/p/2027-01-07 Easy run.md",
      { ...base, date: "2027-01-07" },
    ];
    store.seed(a[0], { ...a[1] }).seed(b[0], { ...b[1] });
    const [newA, newB] = await swapSessions(store, layout, a, b);
    expect([newA, newB]).toEqual([b[0], a[0]]);
    expect(note(store, newA).date).toBe("2027-01-07");
    expect(note(store, newB).date).toBe("2027-01-05");
    expect(store.notes.size).toBe(2);
  });

  it("swaps two sessions' dates", async () => {
    const { store, sessions } = await setup();
    const a = sessions[0] as [string, SessionNote];
    const b = sessions[1] as [string, SessionNote];
    const [newA, newB] = await swapSessions(store, layout, a, b);
    expect(note(store, newA).date).toBe(b[1].date);
    expect(note(store, newB).date).toBe(a[1].date);
  });
});

describe("checkPlanNotes", () => {
  it("rebuilds a generated plan's shape from its notes, so it passes the rules", async () => {
    const { plan, sessions, planNote } = await setup();
    const shape = planShapeFromNotes(
      planNote,
      sessions.map(([, s]) => s)
    );
    expect(shape?.weeks.map((w) => w.distance_m)).toEqual(
      planShape(plan).weeks.map((w) => w.distance_m)
    );
    expect(
      checkPlanNotes(
        planNote,
        sessions.map(([, s]) => s)
      )
    ).toEqual([]);
  });

  it("leaves strength out of the run count, so the long run keeps its larger share", async () => {
    const { plan, sessions, planNote } = await setup(2);
    const notes = sessions.map(([, s]) => s);
    expect(notes.some((s) => s.type === "strength")).toBe(true);
    expect(planShapeFromNotes(planNote, notes)?.weeks.map((w) => w.runs)).toEqual(
      planShape(plan).weeks.map((w) => w.runs)
    );
    expect(checkPlanNotes(planNote, notes)).toEqual([]);
  });

  it("finds nothing in an untouched generated plan, whatever the race weekday", () => {
    for (let offset = 0; offset < 7; offset++) {
      const raceDate = addDays("2027-06-06", offset);
      const plan = generatePlan({
        name: "Any day",
        raceDistance: "half",
        raceDate,
        startDate: addDays(raceDate, -16 * 7),
        vdot: 50,
        weeklyVolume_m: 40_000,
        runningDays: 5,
        hardPerWeek: 2,
        intensity: "polarized",
      });
      const planNote: PlanNote = {
        clearpace: 1,
        kind: "plan",
        id: "any-day",
        name: "Any day",
        race_distance: "half",
        race_date: raceDate,
        method: plan.method,
        authored: "generated",
      };
      const notes: SessionNote[] = plan.weeks
        .flatMap((w) => w.sessions)
        .map((s) => ({
          clearpace: 1,
          kind: "session",
          plan: "any-day",
          date: s.date,
          type: s.type,
          title: s.type,
          target_distance_m: s.distance_m,
          authored: "generated",
          status: "planned",
        }));
      expect(checkPlanNotes(planNote, notes)).toEqual([]);
    }
  });

  it("warns, with the week, when a hand edit breaks a rule", async () => {
    const { store, index, sessions, planNote } = await setup();
    const hard = sessions.filter(([, s]) => s.type === "intervals" || s.type === "threshold");
    const [, previous] = hard[1] as [string, SessionNote];
    const [path] = hard[2] as [string, SessionNote];
    // Move a hard session onto the day after another one: a spacing warning.
    await editSession(store, layout, path, { date: addOne(previous.date) });
    await index.rebuild();
    const findings = checkPlanNotes(
      planNote,
      index.sessions("spring-10k").map(([, s]) => s)
    );
    expect(findings.map((f) => f.rule)).toContain("hard-spacing");
    expect(findings[0]?.week_start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

function addOne(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
