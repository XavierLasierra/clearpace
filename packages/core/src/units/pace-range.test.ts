import { describe, expect, it } from "vitest";
import { formatPaceRange, isPaceRangeText, parseKm, parsePaceRange } from "./pace-range";

describe("formatPaceRange", () => {
  it("writes the unit once, after the slow end", () => {
    expect(formatPaceRange([250, 260])).toBe("4:10–4:20 /km");
  });

  it("writes one pace when both ends round to the same second", () => {
    expect(formatPaceRange([250.2, 249.8])).toBe("4:10 /km");
  });

  it("leaves the unit out for form fields", () => {
    expect(formatPaceRange([250, 260], { unit: false })).toBe("4:10–4:20");
  });
});

describe("parsePaceRange", () => {
  it("finds every pace in the text, fastest first", () => {
    expect(parsePaceRange("4:10 to 4:05")).toEqual([245, 250]);
    expect(parsePaceRange("6 x 800 m @ 4:15")).toEqual([255, 255]);
  });

  it("is undefined without a pace", () => {
    expect(parsePaceRange("easy")).toBeUndefined();
  });

  it("reads back what formatPaceRange writes", () => {
    expect(parsePaceRange(formatPaceRange([250, 260]))).toEqual([250, 260]);
  });
});

describe("isPaceRangeText", () => {
  it("accepts one pace or a range with a dash or hyphen", () => {
    expect(isPaceRangeText("4:10")).toBe(true);
    expect(isPaceRangeText(" 4:10–4:20 ")).toBe(true);
    expect(isPaceRangeText("4:10-4:20")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isPaceRangeText("4:70")).toBe(false);
    expect(isPaceRangeText("fast")).toBe(false);
    expect(isPaceRangeText("4:10 /km")).toBe(false);
  });
});

describe("parseKm", () => {
  it("reads a point or a comma as the decimal mark", () => {
    expect(parseKm("12.5")).toBe(12_500);
    expect(parseKm(" 12,5 ")).toBe(12_500);
  });

  it("is undefined for anything but a plain number", () => {
    expect(parseKm("")).toBeUndefined();
    expect(parseKm("12 km")).toBeUndefined();
    expect(parseKm("-3")).toBeUndefined();
  });
});
