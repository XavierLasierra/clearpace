import { describe, expect, it } from "vitest";
import { hrZones, timeInZones, zoneOf } from "./zones";

describe("hrZones", () => {
  it("cuts five zones at 85, 90, 95 and 100% of threshold", () => {
    expect(hrZones(170)).toEqual([
      [0, 145],
      [145, 153],
      [153, 162],
      [162, 170],
      [170, Infinity],
    ]);
  });

  it("has no zones without a threshold", () => {
    expect(hrZones(undefined)).toBeUndefined();
    expect(hrZones(0)).toBeUndefined();
  });

  it("puts each heart rate in the zone whose range holds it", () => {
    const zones = hrZones(170) ?? [];
    expect([144, 145, 152, 153, 169, 170, 200].map((bpm) => zoneOf(bpm, zones))).toEqual([
      0, 1, 1, 2, 3, 4, 4,
    ]);
  });

  it("adds up the seconds of each zone", () => {
    const zones = hrZones(170) ?? [];
    const seconds = new Map([
      [140, 60],
      [150, 30],
      [175, 10],
    ]);
    expect(timeInZones(seconds, zones)).toEqual([60, 30, 0, 0, 10]);
  });
});
