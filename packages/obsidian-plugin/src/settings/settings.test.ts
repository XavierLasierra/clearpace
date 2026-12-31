import { describe, expect, it } from "vitest";
import { readSettings } from "./settings";

const LAST_EXPORT = {
  until: "2027-01-14",
  workouts: [{ serial: 7, date: "2027-01-12", content: 9 }],
};

describe("readSettings", () => {
  it("starts with a two-week export and no reminder, also for data saved before 0.3.0", () => {
    expect(readSettings({ root: "Running" })).toMatchObject({
      root: "Running",
      exportRange: "two-weeks",
      lastExport: null,
    });
  });

  it("keeps the export range and the last export through data.json", () => {
    const saved = readSettings({ exportRange: "plan", lastExport: LAST_EXPORT });
    expect(saved).toMatchObject({ exportRange: "plan", lastExport: LAST_EXPORT });
    expect(readSettings(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("falls back when the export settings are damaged", () => {
    expect(readSettings({ exportRange: "forever", lastExport: { until: 3 } })).toMatchObject({
      exportRange: "two-weeks",
      lastExport: null,
    });
  });
});
