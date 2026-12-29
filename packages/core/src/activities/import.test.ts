import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { createTranslator } from "../i18n/translator";
import { encodeFit, garminRun, garminStrength, MANUFACTURER, SPORT } from "../testing/fit-fixture";
import { MemoryStore } from "../testing/memory-store";
import { NoteIndex } from "../vault/note-index";
import { parseFrontmatter } from "../vault/frontmatter";
import { importActivityFiles, type ImportContext, unfinishedFiles } from "./import";

const ROOT = "CP";
const t = createTranslator();

function context(keepOriginal = true): ImportContext & { store: MemoryStore } {
  const store = new MemoryStore();
  return { store, layout: { root: ROOT }, index: new NoteIndex(store, ROOT), t, keepOriginal };
}

const ride = () =>
  encodeFit({
    manufacturer: MANUFACTURER.garmin,
    serial: 9,
    sport: SPORT.cycling,
    startUtc: new Date("2026-12-17T10:00:00Z"),
    laps: [{ distance_m: 20000, duration_s: 2400 }],
  });

describe("importActivityFiles", () => {
  it("writes a valid activity note with the card, a laps table and the original beside it", async () => {
    const ctx = context();
    const [outcome] = await importActivityFiles(ctx, [{ name: "run.fit", bytes: garminRun() }]);

    const path = "CP/Activities/2026/2026-12-15 Run 3.0 km.md";
    expect(outcome).toEqual({ status: "imported", file: "run.fit", path });
    const note = ctx.store.notes.get(path);
    expect(parseFrontmatter(note?.frontmatter)).toMatchObject({
      ok: true,
      note: {
        kind: "activity",
        distance_m: 3000,
        pace_s_per_km: 300,
        laps: 3,
        source_file: "2026-12-15 Run 3.0 km.fit",
      },
    });
    expect(note?.body).toContain("| 2 | 1.00 km | 3:50 | 3:50 /km | 170 |");
    expect(
      note?.body.startsWith("## Summary\n\n```clearpace-activity\nClearPace activity card\n```\n")
    ).toBe(true);
    expect(note?.body).toContain("## Notes");
    expect(ctx.store.binaries.has("CP/Activities/2026/2026-12-15 Run 3.0 km.fit")).toBe(true);
  });

  it("writes the same note and file on two devices, whatever their time zone or file name", async () => {
    const shared = {
      profile: { vdot: 50, hr_rest_bpm: 50, hr_threshold_bpm: 170 },
      dailyNote: (date: string) => `Daily/${date}`,
    };
    const desktop = { ...context(), ...shared, offsetAt: () => 60 };
    const phone = { ...context(), ...shared, offsetAt: () => -300 };
    await importActivityFiles(desktop, [{ name: "garmin-1.fit", bytes: garminRun() }]);
    await importActivityFiles(phone, [
      { name: "run.zip", bytes: zipSync({ "1_ACTIVITY.fit": garminRun() }) },
    ]);

    // Compared as text, because key order also decides the bytes of a note.
    const bytes = ({ store }: { store: MemoryStore }) =>
      JSON.stringify([
        [...store.notes],
        [...store.binaries].map(([path, data]) => [path, [...data]]),
      ]);
    expect(desktop.store.notes.size).toBe(1);
    expect(bytes(phone)).toBe(bytes(desktop));
  });

  it("writes the training load when a profile allows it, and none without", async () => {
    const daily = { ...context(), dailyNote: (date: string) => `Daily/${date}` };
    await importActivityFiles(daily, [{ name: "run.fit", bytes: garminRun() }]);
    expect([...daily.store.notes.values()][0]?.body).toMatch(
      /\n\nDay: \[\[Daily\/\d{4}-\d{2}-\d{2}\]\]\n$/
    );

    const withProfile = { ...context(), profile: { vdot: 50 } };
    await importActivityFiles(withProfile, [{ name: "run.fit", bytes: garminRun() }]);
    const [note] = [...withProfile.store.notes.values()];
    expect(parseFrontmatter(note?.frontmatter)).toMatchObject({
      ok: true,
      note: { load: expect.any(Number) as number },
    });
    expect(note?.frontmatter?.load).toBeGreaterThan(0);

    const hr = { ...context(), profile: { hr_rest_bpm: 50, hr_threshold_bpm: 170 } };
    await importActivityFiles(hr, [{ name: "run.fit", bytes: garminRun() }]);
    expect([...hr.store.notes.values()][0]?.frontmatter?.load).toBeGreaterThan(0);

    const without = context();
    await importActivityFiles(without, [{ name: "run.fit", bytes: garminRun() }]);
    expect([...without.store.notes.values()][0]?.frontmatter).not.toHaveProperty("load");
  });

  it("imports a strength workout as a strength note without load or laps", async () => {
    const ctx = { ...context(), profile: { hr_rest_bpm: 50, hr_threshold_bpm: 170 } };
    const [outcome] = await importActivityFiles(ctx, [
      { name: "lift.fit", bytes: garminStrength() },
    ]);
    const path = "CP/Activities/2026/2026-12-15 Strength 40 min.md";
    expect(outcome).toEqual({ status: "imported", file: "lift.fit", path });
    const note = ctx.store.notes.get(path);
    expect(parseFrontmatter(note?.frontmatter)).toMatchObject({
      ok: true,
      note: { kind: "activity", sport: "strength", distance_m: 0, duration_s: 2400 },
    });
    expect(note?.frontmatter).not.toHaveProperty("load");
    expect(note?.frontmatter).not.toHaveProperty("pace_s_per_km");
    expect(note?.body).not.toContain("| # |");
  });

  it("drops the original when asked", async () => {
    const ctx = context(false);
    await importActivityFiles(ctx, [{ name: "run.fit", bytes: garminRun() }]);
    expect(ctx.store.binaries.size).toBe(0);
    const [note] = [...ctx.store.notes.values()];
    expect(note?.frontmatter).not.toHaveProperty("source_file");
  });

  it("skips duplicates in the vault and in the same batch", async () => {
    const ctx = context();
    await importActivityFiles(ctx, [{ name: "a.fit", bytes: garminRun() }]);
    await ctx.index.rebuild();

    const outcomes = await importActivityFiles(ctx, [
      { name: "again.fit", bytes: garminRun() },
      {
        name: "other.fit",
        bytes: encodeFit({
          manufacturer: MANUFACTURER.garmin,
          serial: 5,
          sport: SPORT.running,
          startUtc: new Date("2026-12-15T17:00:00Z"),
          offsetMinutes: 60,
          laps: [{ distance_m: 3000, duration_s: 900 }],
        }),
      },
      {
        name: "other-copy.fit",
        bytes: encodeFit({
          manufacturer: MANUFACTURER.garmin,
          serial: 5,
          sport: SPORT.running,
          startUtc: new Date("2026-12-15T17:00:00Z"),
          offsetMinutes: 60,
          laps: [{ distance_m: 3000, duration_s: 900 }],
        }),
      },
    ]);
    expect(outcomes.map((o) => o.status)).toEqual(["duplicate", "imported", "duplicate"]);
    // Same date and title as the first run: the second gets a suffix, and so does its original.
    const second = outcomes[1];
    expect(second).toMatchObject({ path: "CP/Activities/2026/2026-12-15 Run 3.0 km 2.md" });
    expect(
      ctx.store.notes.get("CP/Activities/2026/2026-12-15 Run 3.0 km 2.md")?.frontmatter
    ).toMatchObject({
      source_file: "2026-12-15 Run 3.0 km 2.fit",
    });
    expect(ctx.store.binaries.has("CP/Activities/2026/2026-12-15 Run 3.0 km 2.fit")).toBe(true);
  });

  it("skips other sports and reports unreadable files", async () => {
    const outcomes = await importActivityFiles(context(), [
      { name: "ride.fit", bytes: ride() },
      { name: "notes.txt", bytes: strToU8("hello") },
      { name: "broken.fit", bytes: new Uint8Array([1, 2, 3, 4]) },
    ]);
    expect(outcomes).toEqual([
      { status: "not-running", file: "ride.fit", sport: "cycling" },
      { status: "failed", file: "notes.txt", reason: "Not a FIT, GPX or ZIP file." },
      expect.objectContaining({ status: "failed", file: "broken.fit" }),
    ]);
  });

  it("unpacks ZIP downloads such as Garmin's", async () => {
    const zip = zipSync({ "123456_ACTIVITY.fit": garminRun(), "readme.txt": strToU8("x") });
    const outcomes = await importActivityFiles(context(), [{ name: "123456.zip", bytes: zip }]);
    expect(outcomes).toEqual([
      expect.objectContaining({ status: "imported", file: "123456_ACTIVITY.fit" }),
    ]);
  });

  it("fails only the ZIP that cannot be read, not the files beside it", async () => {
    const zip = zipSync({ "a.fit": garminRun() });
    const outcomes = await importActivityFiles(context(), [
      { name: "broken.zip", bytes: zip.slice(0, 40) },
      { name: "run.fit", bytes: garminRun() },
    ]);
    expect(outcomes).toEqual([
      expect.objectContaining({ status: "failed", file: "broken.zip" }),
      expect.objectContaining({ status: "imported", file: "run.fit" }),
    ]);
    expect(unfinishedFiles(outcomes)).toEqual(new Set(["broken.zip"]));
  });

  it("keeps a ZIP when a file inside it failed or it holds no activity", async () => {
    const outcomes = await importActivityFiles(context(), [
      {
        name: "mixed.zip",
        bytes: zipSync({ "a.fit": garminRun(), "bad.fit": new Uint8Array([1, 2, 3, 4]) }),
      },
      { name: "photos.zip", bytes: zipSync({ "readme.txt": strToU8("x") }) },
      { name: "good.zip", bytes: zipSync({ "again.fit": garminRun() }) },
    ]);
    expect(outcomes).toEqual([
      expect.objectContaining({ status: "imported", file: "a.fit" }),
      expect.objectContaining({ status: "failed", file: "bad.fit", archive: "mixed.zip" }),
      { status: "empty", file: "photos.zip" },
      expect.objectContaining({ status: "duplicate", file: "again.fit" }),
    ]);
    expect(unfinishedFiles(outcomes)).toEqual(new Set(["mixed.zip", "photos.zip"]));
  });

  it("leaves no note when the original cannot be saved, so a retry imports the run", async () => {
    const ctx = context();
    const file = { name: "run.fit", bytes: garminRun() };
    vi.spyOn(ctx.store, "writeBinary").mockRejectedValueOnce(new Error("disk full"));

    expect(await importActivityFiles(ctx, [file])).toEqual([
      { status: "failed", file: "run.fit", reason: "disk full" },
    ]);
    expect(ctx.store.notes.size).toBe(0);
    await ctx.index.rebuild();
    expect(await importActivityFiles(ctx, [file])).toEqual([
      expect.objectContaining({ status: "imported" }),
    ]);
  });
});
