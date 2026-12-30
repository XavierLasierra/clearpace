import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import { parseFrontmatter } from "../vault/frontmatter";
import { NoteIndex } from "../vault/note-index";
import { generatePlan } from "./generate";
import { PlanExistsError, writeGeneratedPlan } from "./write-plan";

const plan = generatePlan({
  name: "Spring 10K",
  raceDistance: "10k",
  raceDate: "2027-04-11",
  startDate: "2027-02-01",
  vdot: 45,
  weeklyVolume_m: 25_000,
  runningDays: 4,
  hardPerWeek: 1,
  intensity: "pyramidal",
});

describe("writeGeneratedPlan", () => {
  it("writes a generated plan note and one valid session note per session", async () => {
    const store = new MemoryStore();
    const index = new NoteIndex(store, "CP");
    const t = createTranslator();
    const { planPath, created } = await writeGeneratedPlan(store, { root: "CP" }, index, plan, t);

    const sessions = plan.weeks.flatMap((w) => w.sessions);
    expect(created).toBe(sessions.length);
    expect(store.notes.size).toBe(sessions.length + 1);
    expect(planPath).toBe("CP/Plans/spring-10k/Spring 10K.md");
    expect(parseFrontmatter(store.notes.get(planPath)?.frontmatter)).toMatchObject({
      ok: true,
      note: {
        kind: "plan",
        id: "spring-10k",
        method: "block, pyramidal, fitness-score",
        authored: "generated",
      },
    });
    expect(store.notes.get(planPath)?.body).toMatch(
      /^## Overview\n\n```clearpace-plan\n[^\n]+\n```\n\nMade by ClearPace\.[^]+\n\n## Notes\n\n$/
    );

    for (const [path, note] of store.notes) {
      const parsed = parseFrontmatter(note.frontmatter);
      expect(parsed.ok, path).toBe(true);
    }
    const race = [...store.notes.entries()].find(([, n]) => n.frontmatter?.type === "race");
    expect(race?.[0]).toBe("CP/Plans/spring-10k/2027-04-11 Race 10.0 km.md");
    expect(race?.[1].frontmatter).toMatchObject({
      authored: "generated",
      status: "planned",
      plan_note: "[[CP/Plans/spring-10k/Spring 10K]]",
    });
    expect(race?.[1].body).toMatch(
      /^## Workout\n\n```clearpace-session\n[^\n]*\n```\n\nRace day\. The predicted pace is \d:\d\d \/km/
    );
    expect(race?.[1].body.trimEnd().endsWith("## Notes")).toBe(true);
    expect(race?.[1].body).toContain(
      "How this works: [[ClearPace - Phased periodization]] · [[ClearPace - Pyramidal training]] · [[ClearPace - Fitness score paces]]"
    );
    expect(store.notes.get(planPath)?.body).toContain("[[ClearPace - Not medical advice]]");
  });

  it("links each session to its daily note when daily notes are on", async () => {
    const store = new MemoryStore();
    const index = new NoteIndex(store, "CP");
    await writeGeneratedPlan(
      store,
      { root: "CP" },
      index,
      plan,
      createTranslator(),
      (date) => `Journal/${date}`
    );
    const race = [...store.notes.values()].find((n) => n.frontmatter?.type === "race");
    expect(race?.body).toContain("Day: [[Journal/2027-04-11]]\n\n## Notes");
  });

  it("never overwrites a plan with the same id", async () => {
    const store = new MemoryStore();
    const index = new NoteIndex(store, "CP");
    const t = createTranslator();
    await writeGeneratedPlan(store, { root: "CP" }, index, plan, t);
    await index.rebuild();
    const before = store.notes.size;
    await expect(writeGeneratedPlan(store, { root: "CP" }, index, plan, t)).rejects.toBeInstanceOf(
      PlanExistsError
    );
    expect(store.notes.size).toBe(before);
  });
});
