import { zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import type { ImportContext } from "../activities/import";
import { createTranslator } from "../i18n/translator";
import { SourceError } from "../sources/source";
import { encodeFit, garminRun, MANUFACTURER, SPORT } from "../testing/fit-fixture";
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
    offsetAt: () => 0,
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
    const result = await syncGarmin(fake.client, context(), {}, NOW);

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

  it("ends on the runner's own date, ahead of UTC", async () => {
    const fake = fakeClient([[]]);
    const sydney = { ...context(), offsetAt: () => 11 * 60 };
    const lateUtc = Date.parse("2026-12-15T20:00:00Z");
    const result = await syncGarmin(fake.client, sydney, {}, lateUtc);
    expect(fake.listActivities.mock.calls[0]?.[0]).toMatchObject({ endDate: "2026-12-16" });
    expect(result.syncedThrough).toBe("2026-12-16");
  });

  it("overlaps the last sync by a week and pages until a short page", async () => {
    const fake = fakeClient([page(20, "cycling"), page(20, "cycling"), page(3, "cycling")]);
    await syncGarmin(fake.client, context(), { lastSync: "2026-12-10" }, NOW);
    expect(fake.listActivities).toHaveBeenCalledTimes(3);
    expect(fake.listActivities.mock.calls[0]?.[0]).toMatchObject({ startDate: "2026-12-03" });
  });

  it("goes month by month from the chosen start", async () => {
    const fake = fakeClient([[]]);
    const result = await syncGarmin(fake.client, context(), { from: "2026-10-01" }, NOW);
    expect(fake.listActivities.mock.calls.map(([query]) => query)).toMatchObject([
      { startDate: "2026-10-01", endDate: "2026-10-31" },
      { startDate: "2026-11-01", endDate: "2026-12-01" },
      { startDate: "2026-12-02", endDate: "2026-12-15" },
    ]);
    expect(result).toEqual({ outcomes: [], syncedThrough: "2026-12-15" });
  });

  it("keeps the months done when Garmin stops a long sync, and fails when none is", async () => {
    const limited = new SourceError("rate-limited", "Too many requests", 429);
    const fake = fakeClient([[]]);
    fake.listActivities.mockResolvedValueOnce([]).mockRejectedValueOnce(limited);
    const from = { from: "2026-10-01" };
    expect(await syncGarmin(fake.client, context(), from, NOW)).toEqual({
      outcomes: [],
      syncedThrough: "2026-10-31",
      error: limited,
    });
    fake.listActivities.mockRejectedValueOnce(limited);
    await expect(syncGarmin(fake.client, context(), from, NOW)).rejects.toBe(limited);
  });

  it("says nothing about an activity without a recording", async () => {
    const fake = fakeClient([page(1)]);
    fake.downloadActivity.mockResolvedValueOnce(zipSync({ "readme.txt": new Uint8Array([1]) }));
    expect((await syncGarmin(fake.client, context(), {}, NOW)).outcomes).toEqual([]);
  });

  /** Two runs of the same length on one day, so both want the same note name. */
  const twins: Record<string, Uint8Array> = Object.fromEntries(
    [
      ["101", "2026-12-14T07:00:00Z"],
      ["102", "2026-12-14T18:00:00Z"],
    ].map(([id = "", start = ""]) => [
      id,
      zipSync({
        "a.fit": encodeFit({
          manufacturer: MANUFACTURER.garmin,
          serial: 9,
          sport: SPORT.running,
          startUtc: new Date(start),
          laps: [{ distance_m: 3000, duration_s: 900 }],
        }),
      }),
    ])
  );

  function twinClient(ids: string[], broken?: string) {
    return {
      listActivities: () => Promise.resolve(ids.map((id) => ({ id, typeKey: "running" }))),
      downloadActivity: (id: string) =>
        id === broken
          ? Promise.reject(new SourceError("server", "Garmin server error 500.", 500))
          : Promise.resolve(twins[id]),
    } as unknown as GarminClient;
  }

  it("names equal runs alike on a device that syncs after each and one that syncs both", async () => {
    const each = context();
    await syncGarmin(twinClient(["101"]), each, {}, NOW);
    await each.index.rebuild();
    await syncGarmin(twinClient(["102", "101"]), each, {}, NOW);
    const both = context();
    await syncGarmin(twinClient(["102", "101"]), both, {}, NOW);

    const notes = (ctx: ImportContext) => (ctx.store as MemoryStore).notes;
    expect(notes(both).size).toBe(2);
    expect(notes(both)).toEqual(notes(each));
  });

  it("still imports newer runs when an older one cannot be downloaded", async () => {
    const ctx = context();
    await expect(syncGarmin(twinClient(["102", "101"], "101"), ctx, {}, NOW)).rejects.toThrow();
    expect((ctx.store as MemoryStore).notes.size).toBe(1);
  });

  it("recognises Garmin's run and strength types", () => {
    expect(
      ["running", "trail_running", "treadmill_running", "track_running"].every(isImportedType)
    ).toBe(true);
    expect(isImportedType("strength_training")).toBe(true);
    expect(isImportedType("cycling")).toBe(false);
  });
});
