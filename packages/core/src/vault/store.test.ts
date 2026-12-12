import { describe, expect, it } from "vitest";
import { plan, session } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { createNote, patchNote, updateNote } from "./store";

describe("createNote and updateNote", () => {
  it("creates at a free path and keeps the body and user keys on update", async () => {
    const store = new MemoryStore().seed("CP/Plans/p/run.md", { other: true });
    const path = await createNote(store, "CP/Plans/p/run.md", session, "Why this session.\n");
    expect(path).toBe("CP/Plans/p/run 2.md");

    await store.updateFrontmatter(path, (fm) => {
      fm.feel = "good";
    });
    await updateNote(store, path, { ...session, status: "done" });

    const note = store.notes.get(path);
    expect(note?.body).toBe("Why this session.\n");
    expect(note?.frontmatter).toMatchObject({ feel: "good", status: "done", clearpace: 1 });
  });
});

describe("patchNote", () => {
  it("changes only the given fields and keeps hand edits to the others", async () => {
    const store = new MemoryStore().seed("CP/run.md", { ...session, feel: "ok" }, "Body\n");
    await store.updateFrontmatter("CP/run.md", (fm) => {
      fm.target_distance_m = 12000; // edited by hand
    });

    const note = await patchNote(store, "CP/run.md", "session", {
      status: "done",
      target_pace_max_s_per_km: undefined,
    });

    expect(note.status).toBe("done");
    const saved = store.notes.get("CP/run.md");
    expect(saved?.frontmatter).toMatchObject({
      target_distance_m: 12000,
      feel: "ok",
      status: "done",
    });
    expect(saved?.frontmatter).not.toHaveProperty("target_pace_max_s_per_km");
    expect(saved?.body).toBe("Body\n");
  });

  it("refuses a change that would make the note invalid, and writes nothing", async () => {
    const store = new MemoryStore().seed("CP/run.md", session);
    await expect(
      patchNote(store, "CP/run.md", "session", { target_pace_min_s_per_km: 999 })
    ).rejects.toThrow(/would become invalid/);
    expect(store.notes.get("CP/run.md")?.frontmatter).toEqual(session);
  });

  it("refuses a note of another kind", async () => {
    const store = new MemoryStore().seed("CP/plan.md", plan);
    await expect(patchNote(store, "CP/plan.md", "session", { status: "done" })).rejects.toThrow(
      /is a plan note/
    );
  });
});
