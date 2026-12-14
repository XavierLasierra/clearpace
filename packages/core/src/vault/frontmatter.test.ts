import { describe, expect, it } from "vitest";
import { plan, session, activity } from "../testing/fixtures";
import { clone } from "../testing/memory-store";
import { applyFrontmatter, parseFrontmatter } from "./frontmatter";

describe("parseFrontmatter", () => {
  it.each([plan, session, activity])("round-trips a $kind note", (note) => {
    const frontmatter = {};
    applyFrontmatter(frontmatter, note);
    expect(parseFrontmatter(clone(frontmatter))).toEqual({ ok: true, note });
  });

  it("ignores notes without the clearpace key", () => {
    expect(parseFrontmatter({ type: "note" })).toEqual({ ok: false, reason: "not-clearpace" });
    expect(parseFrontmatter(null)).toEqual({ ok: false, reason: "not-clearpace" });
  });

  it("rejects unknown schema versions", () => {
    expect(parseFrontmatter({ ...plan, clearpace: 2 })).toEqual({
      ok: false,
      reason: "unsupported-version",
      version: 2,
    });
  });

  it("reports which fields are invalid", () => {
    const result = parseFrontmatter({ ...session, date: "15/12/2026", target_distance_m: -1 });
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === "invalid") {
      expect(result.issues).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^date:/),
          expect.stringMatching(/^target_distance_m:/),
        ])
      );
    }
  });

  it("rejects a pace range with min above max", () => {
    const result = parseFrontmatter({
      ...session,
      target_pace_min_s_per_km: 240,
      target_pace_max_s_per_km: 230,
    });
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("drops user keys from the parsed note but does not fail on them", () => {
    const result = parseFrontmatter({ ...activity, tags: ["running"], feel: "great" });
    expect(result).toEqual({ ok: true, note: activity });
  });
});

describe("applyFrontmatter", () => {
  it("keeps keys the user added and removes owned keys the note dropped", () => {
    const frontmatter: Record<string, unknown> = { tags: ["running"], feel: "heavy legs" };
    applyFrontmatter(frontmatter, session);
    const { target_distance_m: _dropped, ...withoutDistance } = session;
    applyFrontmatter(frontmatter, { ...withoutDistance, status: "done" });
    expect(frontmatter).toMatchObject({ tags: ["running"], feel: "heavy legs", status: "done" });
    expect(frontmatter).not.toHaveProperty("target_distance_m");
  });
});
