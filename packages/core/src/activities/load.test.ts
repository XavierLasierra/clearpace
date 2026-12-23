import { describe, expect, it } from "vitest";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { fillMissingLoads } from "./load";

const PROFILE = { hr_rest_bpm: 50, hr_threshold_bpm: 170 };
const run = (extra: Record<string, unknown> = {}) => ({
  clearpace: 1,
  kind: "activity",
  date: "2026-12-15",
  distance_m: 10_000,
  duration_s: 3600,
  hr_avg_bpm: 170,
  origin: "fit",
  source_id: "fit-1",
  ...extra,
});

async function indexed(store: MemoryStore): Promise<NoteIndex> {
  const index = new NoteIndex(store, "CP");
  await index.rebuild();
  return index;
}

describe("fillMissingLoads", () => {
  it("fills runs without a load and leaves everything else alone", async () => {
    const store = new MemoryStore()
      .seed("CP/a.md", run({ mood: "good" }), "My notes")
      .seed("CP/b.md", run({ load: 42 }))
      .seed("CP/c.md", run({ sport: "strength", distance_m: 0 }));
    expect(await fillMissingLoads(store, await indexed(store), PROFILE)).toBe(1);
    expect(store.notes.get("CP/a.md")).toMatchObject({
      frontmatter: { load: 100, mood: "good" },
      body: "My notes",
    });
    expect(store.notes.get("CP/b.md")?.frontmatter?.load).toBe(42);
    expect(store.notes.get("CP/c.md")?.frontmatter).not.toHaveProperty("load");
    expect(await fillMissingLoads(store, await indexed(store), PROFILE)).toBe(0);
  });

  it("writes nothing without a usable profile", async () => {
    const store = new MemoryStore().seed("CP/a.md", run());
    expect(await fillMissingLoads(store, await indexed(store), {})).toBe(0);
    expect(store.notes.get("CP/a.md")?.frontmatter).not.toHaveProperty("load");
  });

  it("skips a note it cannot write and fills the rest", async () => {
    const store = new MemoryStore()
      .seed("CP/a.md", run())
      .seed("CP/b.md", { ...run(), source_id: "fit-other" });
    const index = await indexed(store);
    await store.trash("CP/a.md");
    expect(await fillMissingLoads(store, index, PROFILE)).toBe(1);
  });
});
