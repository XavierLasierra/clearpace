import { describe, expect, it } from "vitest";
import { session } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { createNote, updateNote } from "./store";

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
