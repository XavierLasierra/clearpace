import { zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import type { ImportContext } from "../activities/import";
import { createTranslator } from "../i18n/translator";
import { garminRun } from "../testing/fit-fixture";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import type { GarminActivity, GarminClient } from "./client";
import { isImportedType, syncGarmin } from "./sync";

const NOW = Date.parse("2026-12-15T08:00:00Z");

function context(): ImportContext {
  const store = new MemoryStore();
  return {
    store,
    layout: { root: "CP" },
    index: new NoteIndex(store, "CP"),
    t: createTranslator(),
    keepOriginal: false,
  };
}

function fakeClient(pages: GarminActivity[][]) {
  const listActivities = vi.fn((query: { start: number }) =>
    Promise.resolve(pages[query.start / 20] ?? [])
  );
  const downloadActivity = vi.fn(() => Promise.resolve(zipSync({ "a.fit": garminRun() })));
  return {
    client: { listActivities, downloadActivity } as unknown as GarminClient,
    listActivities,
    downloadActivity,
  };
}

const page = (n: number, typeKey = "running"): GarminActivity[] =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), typeKey }));

describe("syncGarmin", () => {
  it("looks back 30 days on the first sync and downloads only runs", async () => {
    const fake = fakeClient([
      [
        { id: "1", typeKey: "running" },
        { id: "2", typeKey: "cycling" },
      ],
    ]);
    const result = await syncGarmin(fake.client, context(), undefined, NOW);

    expect(fake.listActivities).toHaveBeenCalledWith({
      startDate: "2026-11-15",
      endDate: "2026-12-15",
      start: 0,
      limit: 20,
    });
    expect(fake.downloadActivity).toHaveBeenCalledTimes(1);
    expect(result.outcomes.map((o) => o.status)).toEqual(["imported"]);
    expect(result.syncedThrough).toBe("2026-12-15");
  });

  it("overlaps the last sync by a week and pages until a short page", async () => {
    const fake = fakeClient([page(20, "cycling"), page(20, "cycling"), page(3, "cycling")]);
    await syncGarmin(fake.client, context(), "2026-12-10", NOW);
    expect(fake.listActivities).toHaveBeenCalledTimes(3);
    expect(fake.listActivities.mock.calls[0]?.[0]).toMatchObject({ startDate: "2026-12-03" });
  });

  it("recognises Garmin's run and strength types", () => {
    expect(
      ["running", "trail_running", "treadmill_running", "track_running"].every(isImportedType)
    ).toBe(true);
    expect(isImportedType("strength_training")).toBe(true);
    expect(isImportedType("cycling")).toBe(false);
  });
});
