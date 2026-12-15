import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import { parseFrontmatter } from "../vault/frontmatter";
import { NoteIndex } from "../vault/note-index";
import { importPlan } from "./import-plan";
import type { PlanRow } from "./plan-table";

const t = createTranslator();
const rows: PlanRow[] = [
  {
    line: 3,
    date: "2026-12-15",
    type: "intervals",
    title: "5×1000m @ 3:50",
    distance_m: 10000,
    pace_min_s_per_km: 230,
    pace_max_s_per_km: 230,
  },
  { line: 4, date: "2026-12-17", type: "easy", title: "Easy", distance_m: 7000 },
];
const details = {
  name: "Half Marathon 2027",
  raceDistance: "half",
  raceDate: "2027-02-14",
  goalTime_s: 5220,
  source: "Half Marathon 2027",
} as const;

describe("importPlan", () => {
  it("creates a user-authored plan and sessions with valid frontmatter", async () => {
    const store = new MemoryStore();
    const index = new NoteIndex(store, "CP");
    const result = await importPlan(store, { root: "CP" }, index, details, rows, t);

    expect(result).toEqual({
      planId: "half-marathon-2027",
      planPath: "CP/Plans/half-marathon-2027/Half Marathon 2027.md",
      created: 2,
      existing: 0,
    });
    expect(store.notes.get(result.planPath)?.body).toBe("Imported from [[Half Marathon 2027]].\n");
    const session = store.notes.get("CP/Plans/half-marathon-2027/2026-12-15 5×1000m @ 3 50.md");
    expect(parseFrontmatter(session?.frontmatter)).toMatchObject({
      ok: true,
      note: { kind: "session", authored: "user", status: "planned", target_pace_min_s_per_km: 230 },
    });
  });

  it("adds only new sessions when imported again", async () => {
    const store = new MemoryStore();
    const index = new NoteIndex(store, "CP");
    await importPlan(store, { root: "CP" }, index, details, rows, t);
    await index.rebuild();

    const more: PlanRow[] = [
      ...rows,
      { line: 5, date: "2026-12-20", type: "long", title: "Long", distance_m: 16000 },
    ];
    const result = await importPlan(store, { root: "CP" }, index, details, more, t);
    expect(result).toMatchObject({ created: 1, existing: 2 });
    expect([...store.notes.keys()].filter((p) => p.endsWith("Half Marathon 2027.md"))).toHaveLength(
      1
    );
  });

  it("refuses a name without letters or digits", async () => {
    const store = new MemoryStore();
    await expect(
      importPlan(
        store,
        { root: "CP" },
        new NoteIndex(store, "CP"),
        { ...details, name: "!!!" },
        rows,
        t
      )
    ).rejects.toThrow(/needs a name/);
  });
});
