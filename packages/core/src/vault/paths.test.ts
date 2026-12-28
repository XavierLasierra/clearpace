import { describe, expect, it } from "vitest";
import {
  joinPath,
  planNotePath,
  safeFileName,
  sessionNotePath,
  slugify,
  uniquePath,
  activityNotePath,
} from "./paths";

const layout = { root: "Areas/Running/ClearPace/" };

describe("paths", () => {
  it("joins without duplicate slashes", () => {
    expect(joinPath("/a//b/", "", "c")).toBe("a/b/c");
  });

  it("slugifies to lowercase ASCII", () => {
    expect(slugify("Media Maratón València 2027!")).toBe("media-maraton-valencia-2027");
  });

  it("strips characters that break file names or links", () => {
    expect(safeFileName('5x1000m @ 3:50 / 90s "jog" #1')).toBe("5x1000m @ 3 50 90s jog 1");
    expect(safeFileName("..hidden")).toBe("hidden");
    expect(safeFileName("../../Half: 2027")).toBe("Half 2027");
    expect(safeFileName("///")).toBe("Untitled");
  });

  it("lays out plans, sessions and activities under the root", () => {
    expect(planNotePath(layout, "half-2027", "Half 2027")).toBe(
      "Areas/Running/ClearPace/Plans/half-2027/Half 2027.md"
    );
    expect(sessionNotePath(layout, "half-2027", "2026-12-15", "Intervals")).toBe(
      "Areas/Running/ClearPace/Plans/half-2027/2026-12-15 Intervals.md"
    );
    expect(activityNotePath(layout, "2026-12-15", "Morning run")).toBe(
      "Areas/Running/ClearPace/Activities/2026/2026-12-15 Morning run.md"
    );
  });

  it("finds the next free path", async () => {
    const taken = new Set(["a/run.md", "a/run 2.md"]);
    await expect(uniquePath("a/run.md", (p) => Promise.resolve(taken.has(p)))).resolves.toBe(
      "a/run 3.md"
    );
    await expect(uniquePath("a/new.md", (p) => Promise.resolve(taken.has(p)))).resolves.toBe(
      "a/new.md"
    );
  });
});
