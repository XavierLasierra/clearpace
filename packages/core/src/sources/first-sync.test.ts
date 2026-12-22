import { describe, expect, it } from "vitest";
import { plan, session } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { firstSyncStart, isFirstSyncStart } from "./first-sync";

const TODAY = "2026-12-22";
const PLAN = { ...plan, race_date: "2027-02-14" };

async function start(planNote: object, firstSession: string): Promise<string> {
  const store = new MemoryStore()
    .seed("CP/Plan.md", { ...planNote })
    .seed("CP/First.md", { ...session, date: firstSession })
    .seed("CP/Later.md", { ...session, date: "2027-01-05" });
  const index = new NoteIndex(store, "CP");
  await index.rebuild();
  return firstSyncStart(index, TODAY);
}

describe("firstSyncStart", () => {
  it("reaches the start of an active plan, at most a year back", async () => {
    expect(await start(PLAN, "2026-11-16")).toBe("2026-11-16");
    expect(await start(PLAN, "2025-06-01")).toBe("2025-12-22");
  });

  it("goes 30 days back for a newer plan or a finished one", async () => {
    expect(await start(PLAN, "2026-12-20")).toBe("2026-11-22");
    expect(await start({ ...PLAN, race_date: "2026-09-01" }, "2026-06-01")).toBe("2026-11-22");
  });
});

describe("isFirstSyncStart", () => {
  it("accepts real dates from a year ago to today", () => {
    expect(["2025-12-22", TODAY].every((d) => isFirstSyncStart(d, TODAY))).toBe(true);
    expect(["2025-12-21", "2026-12-23", "", "soon"].some((d) => isFirstSyncStart(d, TODAY))).toBe(
      false
    );
  });
});
