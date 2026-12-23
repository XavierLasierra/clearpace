import { describe, expect, it } from "vitest";
import { plan, session, activity } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "./note-index";

const ROOT = "CP";

function seeded(): MemoryStore {
  return new MemoryStore()
    .seed("CP/Plans/half/Half.md", plan)
    .seed("CP/Plans/half/2026-12-15 Intervals.md", session)
    .seed("CP/Plans/half/2026-12-14 Easy.md", { ...session, date: "2026-12-14", type: "easy" })
    .seed("CP/Activities/2026/2026-12-15 Run.md", activity)
    .seed("CP/Readme.md", { type: "note" })
    .seed("CP/Broken.md", { ...activity, source_id: "fit-2", distance_m: "ten" })
    .seed("Elsewhere/Run.md", activity);
}

describe("NoteIndex", () => {
  it("indexes valid notes under the root and reports broken ones", async () => {
    const index = new NoteIndex(seeded(), ROOT);
    await index.rebuild();

    expect(index.size).toBe(4);
    expect(index.plans().map(([, p]) => p.id)).toEqual(["spring-half"]);
    expect(index.sessions("spring-half").map(([, s]) => s.date)).toEqual([
      "2026-12-14",
      "2026-12-15",
    ]);
    expect(index.activities()).toHaveLength(1);
    const problems = index.problems();
    expect(problems.map((p) => [p.path, p.failure.reason])).toEqual([["CP/Broken.md", "invalid"]]);
  });

  it("refreshes, renames and removes single notes", async () => {
    const store = seeded();
    const index = new NoteIndex(store, ROOT);
    await index.rebuild();

    await store.updateFrontmatter("CP/Broken.md", (fm) => {
      fm.distance_m = 10000;
    });
    await index.refresh("CP/Broken.md");
    expect(index.problems()).toEqual([]);
    expect(index.activities()).toHaveLength(2);

    store.notes.set("CP/Moved.md", store.notes.get("CP/Broken.md")!);
    store.notes.delete("CP/Broken.md");
    await index.rename("CP/Broken.md", "CP/Moved.md");
    expect(index.get("CP/Moved.md")?.kind).toBe("activity");
    expect(index.get("CP/Broken.md")).toBeUndefined();

    index.remove("CP/Moved.md");
    expect(index.activities()).toHaveLength(1);
  });

  it("counts a run once when sync left a conflict copy, and says which note is the copy", async () => {
    const run = "CP/Activities/2026/2026-12-15 Run.md";
    const copy = "CP/Activities/2026/2026-12-15 Run.sync-conflict-20261215-101500.md";
    const store = seeded().seed(copy, activity);
    const index = new NoteIndex(store, ROOT);
    await index.rebuild();
    expect(index.activities().map(([path]) => path)).toEqual([run]);
    expect(index.problems()).toContainEqual({
      path: copy,
      failure: { reason: "duplicate", of: run },
    });

    // The note a session is linked to stays, whichever file it is.
    await store.updateFrontmatter(copy, (fm) => {
      fm.session = "[[2026-12-15 Intervals]]";
    });
    await index.refresh(copy);
    expect(index.activities().map(([path]) => path)).toEqual([copy]);

    index.remove(copy);
    expect(index.activities().map(([path]) => path)).toEqual([run]);
  });

  it("ignores paths outside the root, including a similar prefix", async () => {
    const store = seeded().seed("CPX/Run.md", activity);
    const index = new NoteIndex(store, ROOT);
    await index.refresh("CPX/Run.md");
    await index.refresh("Elsewhere/Run.md");
    expect(index.size).toBe(0);
  });

  it("loses nothing when rebuilt from scratch", async () => {
    const store = seeded();
    const first = new NoteIndex(store, ROOT);
    await first.rebuild();
    const second = new NoteIndex(store, ROOT);
    await second.rebuild();
    expect(second.activities()).toEqual(first.activities());
    expect(second.sessions()).toEqual(first.sessions());
  });
});
