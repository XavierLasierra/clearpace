import { describe, expect, it } from "vitest";
import { parseDuration } from "./duration";

describe("parseDuration", () => {
  it("reads minutes, m:ss and h:mm:ss", () => {
    expect(parseDuration("45")).toBe(2700);
    expect(parseDuration(" 45:30 ")).toBe(2730);
    expect(parseDuration("1:27:00")).toBe(5220);
  });

  it("refuses anything else", () => {
    for (const text of ["soon", "25:", "25:75", "1:60:00", "25:5", ""]) {
      expect(parseDuration(text)).toBeUndefined();
    }
  });
});
