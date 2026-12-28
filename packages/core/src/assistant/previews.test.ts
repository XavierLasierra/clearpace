import { describe, expect, it } from "vitest";
import { PREVIEW_LIFETIME_MS, Previews } from "./previews";

describe("Previews", () => {
  it("gives a change back once", () => {
    const previews = new Previews<string>(() => 0);
    const id = previews.add("a");
    expect(previews.take(id)).toBe("a");
    expect(previews.take(id)).toBeUndefined();
    expect(previews.take("change-0-9")).toBeUndefined();
  });

  it("forgets a change after its lifetime", () => {
    let now = 0;
    const previews = new Previews<string>(() => now);
    const id = previews.add("a");
    now = PREVIEW_LIFETIME_MS;
    expect(previews.take(id)).toBeUndefined();
  });

  it("keeps a limited number, dropping the oldest", () => {
    const previews = new Previews<number>(() => 0);
    const ids = Array.from({ length: 21 }, (_, i) => previews.add(i));
    expect(previews.take(ids[0] ?? "")).toBeUndefined();
    expect(previews.take(ids[20] ?? "")).toBe(20);
  });
});
