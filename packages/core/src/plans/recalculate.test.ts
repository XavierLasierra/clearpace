import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { activity } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { parseFrontmatter } from "../vault/frontmatter";
import { NoteIndex } from "../vault/note-index";
import type { PlanNote, SessionNote, ActivityNote } from "../vault/schema";
import { generatePlan } from "./generate";
import { applyRecalculation, checkFingerprints, planRecalculation } from "./recalculate";
import { sessionFingerprint, writeGeneratedPlan } from "./write-plan";
import type { Entry } from "../tracking/links";

const ROOT = "CP";
const TODAY = "2027-02-17";
const PLAN_PATH = "CP/Plans/spring-10k/Spring 10K.md";
const t = createTranslator();

async function setup(strengthPerWeek = 0) {
  const generated = generatePlan({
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
  const store = new MemoryStore();
  const index = new NoteIndex(store, ROOT);
  await writeGeneratedPlan(store, { root: ROOT }, index, generated, t);
  await index.rebuild();
  const plan = index.plans()[0]?.[1] as PlanNote;
  return { store, index, plan };
}

const runs = (km: number): Entry<ActivityNote>[] =>
  ["2027-02-02", "2027-02-04", "2027-02-09", "2027-02-11"].map((date) => [
    `CP/Activities/${date}.md`,
    { ...activity, date, distance_m: km * 1000 },
  ]);

describe("sessionFingerprint", () => {
  it("changes when a field or the body changes, not with whitespace around the body", async () => {
    const { index, store } = await setup();
    const [path, session] = index.sessions()[0] as Entry<SessionNote>;
    const body = (await store.readBody(path)) ?? "";
    expect(sessionFingerprint(session, body)).toBe(session.fingerprint);
    expect(sessionFingerprint(session, `\n${body}\n\n`)).toBe(session.fingerprint);
    expect(sessionFingerprint(session, `${body}Felt heavy.`)).not.toBe(session.fingerprint);
    expect(sessionFingerprint({ ...session, target_distance_m: 1 }, body)).not.toBe(
      session.fingerprint
    );
  });
});

describe("planRecalculation", () => {
  it("restarts from the lower of recent running and this week's plan", async () => {
    const { index, plan } = await setup();
    const result = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: runs(4),
      today: TODAY,
      vdot: 46,
    });
    if (!result.ok) throw new Error(result.issues.map((i) => i.key).join());
    const { generated, candidates, kept } = result.value;
    expect(generated.id).toBe(plan.id);
    expect(generated.method).toBe(plan.method);
    expect(generated.startDate > TODAY).toBe(true);
    // Two 4 km runs a week for two weeks: 8 km a week, below this week's plan.
    expect(generated.input.weeklyVolume_m).toBe(8000);
    expect(generated.input.runningDays).toBe(4);
    expect(generated.week).toEqual({
      run: plan.run_days,
      long: plan.long_day,
      hard: plan.hard_days,
      strength: plan.strength_days,
    });
    expect(candidates.length).toBeGreaterThan(0);
    expect(kept).toEqual([]);
    expect(candidates.every(([, s]) => s.date >= generated.startDate)).toBe(true);
  });

  it("keeps the strength sessions a week of the plan", async () => {
    const generated = generatePlan({
      name: "Strong 10K",
      raceDistance: "10k",
      raceDate: "2027-04-11",
      startDate: "2027-02-01",
      vdot: 45,
      weeklyVolume_m: 25_000,
      runningDays: 4,
      hardPerWeek: 1,
      strengthPerWeek: 2,
      intensity: "pyramidal",
    });
    const store = new MemoryStore();
    const index = new NoteIndex(store, ROOT);
    await writeGeneratedPlan(store, { root: ROOT }, index, generated, t);
    await index.rebuild();
    const plan = index.plans()[0]?.[1] as PlanNote;
    const strength = index.sessions(plan.id).filter(([, s]) => s.type === "strength");
    expect(strength[0]?.[1]).toMatchObject({ target_duration_s: 2400 });
    expect(strength[0]?.[1].target_distance_m).toBeUndefined();
    const result = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: runs(4),
      today: TODAY,
      vdot: 46,
    });
    if (!result.ok) throw new Error(result.issues.map((i) => i.key).join());
    expect(result.value.generated.input.strengthPerWeek).toBe(2);
    expect(result.value.generated.input.runningDays).toBe(4);
  });

  it("works until the week before the taper and keeps the plan's phases", async () => {
    const { index, plan } = await setup();
    const at = (today: string) =>
      planRecalculation({
        plan,
        sessions: index.sessions(plan.id),
        activities: [],
        today,
        vdot: 46,
      });
    const late = at("2027-03-21");
    if (!late.ok) throw new Error(late.issues.map((i) => i.key).join());
    expect(late.value.generated.weeks.map((w) => w.phase)).toEqual(["specific", "taper", "taper"]);
    expect(at("2027-03-22")).toEqual({ ok: false, issues: [{ key: "recalc.taper", vars: {} }] });
  });

  it("says so when recent running is too little to build on", async () => {
    const { index, plan } = await setup();
    const result = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: runs(2),
      today: TODAY,
      vdot: 46,
    });
    expect(result).toEqual({
      ok: false,
      issues: [{ key: "recalc.volume", vars: { km: 4, min: 8 } }],
    });
  });

  it("refuses a plan that was not generated", async () => {
    const { index, plan } = await setup();
    const result = planRecalculation({
      plan: { ...plan, authored: "user" },
      sessions: index.sessions(plan.id),
      activities: [],
      today: TODAY,
      vdot: 46,
    });
    expect(result).toEqual({ ok: false, issues: [{ key: "recalc.not-generated", vars: {} }] });
  });

  it("reports generator issues, such as too few weeks left", async () => {
    const { index, plan } = await setup();
    const result = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: [],
      today: "2027-04-08",
      vdot: 46,
    });
    expect(result.ok).toBe(false);
  });
});

describe("checkFingerprints and applyRecalculation", () => {
  it.each(["strength", "run"])(
    "keeps both sessions of a day when its %s is edited",
    async (kind) => {
      const { store, index, plan } = await setup(2);
      const later = index.sessions(plan.id).filter(([, s]) => s.date > "2027-02-28");
      const isKind = (s: SessionNote) => (s.type === "strength") === (kind === "strength");
      const [path, { date }] = later.find(
        ([, s]) => isKind(s) && later.some(([, o]) => o.date === s.date && !isKind(o))
      ) as Entry<SessionNote>;
      const note = store.notes.get(path);
      if (note) note.body += "\nMy own words.";
      const result = planRecalculation({
        plan,
        sessions: index.sessions(plan.id),
        activities: runs(5),
        today: TODAY,
        vdot: 46,
      });
      if (!result.ok) throw new Error("no recalculation");
      const checked = await checkFingerprints(store, result.value);
      await applyRecalculation(store, { root: ROOT }, result.value, checked, PLAN_PATH, t);
      await index.rebuild();
      const day = index.sessions(plan.id).filter(([, s]) => s.date === date);
      expect(day.map(([, s]) => s.type === "strength").sort()).toEqual([false, true]);
      expect(day.some(([p]) => p === path)).toBe(true);
    }
  );

  it("replaces unchanged sessions and keeps edited, run or user sessions and their days", async () => {
    const { store, index, plan } = await setup();
    const first = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: runs(5),
      today: TODAY,
      vdot: 46,
    });
    if (!first.ok) throw new Error("no recalculation");
    const [edited, run, user] = first.value.candidates;
    if (!edited || !run || !user) throw new Error("too few sessions");
    // A body note, a run linked by matching, and a session the user edited through ClearPace.
    const editedNote = store.notes.get(edited[0]);
    if (editedNote) editedNote.body += "\nFelt heavy.";
    await store.updateFrontmatter(run[0], (fm) => {
      fm.status = "done";
      fm.activity = "[[run]]";
    });
    await store.updateFrontmatter(user[0], (fm) => {
      fm.authored = "user";
    });
    await index.rebuild();

    const result = planRecalculation({
      plan,
      sessions: index.sessions(plan.id),
      activities: runs(5),
      today: TODAY,
      vdot: 46,
    });
    if (!result.ok) throw new Error("no recalculation");
    const checked = await checkFingerprints(store, result.value);
    const keptPaths = checked.kept.map(([path]) => path).sort();
    expect(keptPaths).toEqual([edited[0], run[0], user[0]].sort());

    const before = store.notes.size;
    const done = await applyRecalculation(
      store,
      { root: ROOT },
      result.value,
      checked,
      PLAN_PATH,
      t
    );
    expect(done.removed).toBe(checked.replace.length);
    expect(store.notes.size).toBe(before - done.removed + done.created);
    for (const [path] of checked.kept) expect(store.notes.has(path)).toBe(true);

    await index.rebuild();
    const byDate = new Map<string, number>();
    for (const [, s] of index.sessions(plan.id)) {
      if (s.date >= result.value.generated.startDate) {
        byDate.set(s.date, (byDate.get(s.date) ?? 0) + 1);
      }
    }
    expect([...byDate.values()].every((count) => count === 1)).toBe(true);
    // Written with the link to the plan, which is not part of the fingerprint.
    const written = index.sessions(plan.id);
    expect(new Set(written.map(([, s]) => s.plan_note))).toEqual(
      new Set(["[[CP/Plans/spring-10k/Spring 10K]]"])
    );
    for (const [path, note] of store.notes)
      expect(parseFrontmatter(note.frontmatter).ok, path).toBe(true);
  });
});
