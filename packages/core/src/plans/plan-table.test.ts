import { describe, expect, it } from "vitest";
import { parseDuration, parsePlanTable, sessionType } from "./plan-table";

const NOTE = `# Half 2027

| Easy | HM pace |
|---|---|
| 5:25 | 4:07 |

## Training Schedule

| Wk  | Date       | Day | Session                               | Type      | km  | Done |
| --- | ---------- | --- | ------------------------------------- | --------- | --- | :--: |
| 1   | 2026-11-16 | Mon | Easy                                  | Easy      | 7   |  ✅   |
| 2   | 2026-11-29 | Sun | *(Optional)* Long easy                | Long      | 13  |  10  |
| 3   | 2026-12-01 | Tue | 2×10min @ 4:35, 3min jog              | Tempo     | 10  | 9.7  |
| 4   | 2026-12-08 | Tue | **5K time trial** (3k WU / 2k CD)     | Test      | 10  |      |
| 5   | 2026-12-16 | Wed | 3×3km @ 4:05–4:10 (see [[Paces\\|p]]) | HM pace   | 12  |      |
| 6   | 2026-12-17 | Thu | Swim                                  | Swim      |     |      |
| 7   | Feb 14     | Sun | Race                                  | Race      | 21.1 |     |
`;

describe("parsePlanTable", () => {
  it("reads the table with a Date column and skips others", () => {
    const { rows, errors } = parsePlanTable(NOTE);
    expect(rows.map((r) => [r.date, r.type, r.distance_m])).toEqual([
      ["2026-11-16", "easy", 7000],
      ["2026-11-29", "long", 13000],
      ["2026-12-01", "tempo", 10000],
      ["2026-12-08", "test", 10000],
      ["2026-12-16", "tempo", 12000],
    ]);
    expect(errors).toEqual([
      { line: 16, message: 'Unknown session type "Swim".' },
      { line: 17, message: 'Date "Feb 14" is not YYYY-MM-DD.' },
    ]);
  });

  it("cleans titles and reads paces written after @", () => {
    const { rows } = parsePlanTable(NOTE);
    expect(rows[1]?.title).toBe("(Optional) Long easy");
    expect(rows[2]).toMatchObject({ pace_min_s_per_km: 275, pace_max_s_per_km: 275 });
    expect(rows[3]?.title).toBe("5K time trial (3k WU / 2k CD)");
    expect(rows[3]).not.toHaveProperty("pace_min_s_per_km");
    expect(rows[4]).toMatchObject({
      title: "3×3km @ 4:05–4:10 (see p)",
      pace_min_s_per_km: 245,
      pace_max_s_per_km: 250,
    });
  });

  it("reads CSV with quoted cells and a duration column", () => {
    const csv = 'date,type,session,duration,pace\n2027-01-05,easy,"Easy, relaxed",45,5:40\n';
    expect(parsePlanTable(csv, "csv").rows).toEqual([
      {
        line: 2,
        date: "2027-01-05",
        type: "easy",
        title: "Easy, relaxed",
        duration_s: 2700,
        pace_min_s_per_km: 340,
        pace_max_s_per_km: 340,
      },
    ]);
  });

  it("explains a missing table or column", () => {
    expect(parsePlanTable("no table here").errors[0]?.message).toBe("No table with a Date column.");
    expect(parsePlanTable("| Date |\n|---|\n| 2027-01-01 |").errors[0]?.message).toBe(
      "No Type column."
    );
  });
});

describe("helpers", () => {
  it("maps aliases to session types", () => {
    expect(sessionType("Long run")).toBe("long");
    expect(sessionType("**Intervals**")).toBe("intervals");
    expect(sessionType("Swim")).toBeUndefined();
  });

  it("parses durations", () => {
    expect(parseDuration("45")).toBe(2700);
    expect(parseDuration("1:27:00")).toBe(5220);
    expect(parseDuration("soon")).toBeUndefined();
    expect(parseDuration("25:")).toBeUndefined();
    expect(parseDuration("25:75")).toBeUndefined();
    expect(parseDuration("1:60:00")).toBeUndefined();
    expect(parseDuration("25:5")).toBeUndefined();
  });
});

describe("slot column", () => {
  it("reads AM/PM and morning/afternoon, and leaves other text as any time", () => {
    const { rows } = parsePlanTable(`| Date | Type | Slot |
|---|---|---|
| 2026-12-14 | Easy | AM |
| 2026-12-14 | Easy | afternoon |
| 2026-12-15 | Easy | whenever |
`);
    expect(rows.map((r) => r.slot)).toEqual(["morning", "afternoon", undefined]);
  });
});
