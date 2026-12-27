import { describe, expect, it } from "vitest";
import { MemoryStore } from "../testing/memory-store";
import {
  METHOD_NOTE_IDS,
  METHOD_NOTES,
  methodNoteLink,
  methodNotePath,
  writeMethodNotes,
} from "./method-notes";
import { STRENGTH_MIN } from "./generate";
import { BLOCK, builtInMethods, RUN_CAP_MIN } from "./methods";
import { RULES } from "./rules";
import { GENERATOR } from "./plan-input";

const percent = (share: number) => `${Math.round(share * 100)}%`;

describe("method notes", () => {
  it("have unique titles that are also their file names", () => {
    const titles = METHOD_NOTE_IDS.map((id) => METHOD_NOTES[id].title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const id of METHOD_NOTE_IDS) {
      const file = methodNotePath({ root: "CP" }, id).split("/").at(-1);
      expect(methodNoteLink(id)).toBe(`[[${file?.replace(/\.md$/, "")}]]`);
      if (id !== "disclaimer")
        expect(METHOD_NOTES[id].body).toContain(methodNoteLink("disclaimer"));
    }
  });

  it("exist for every built-in method", () => {
    const registry = builtInMethods();
    const ids = [
      ...registry.list("pace"),
      ...registry.list("intensity"),
      ...registry.list("structure"),
    ].map((m) => m.id);
    for (const id of ids) expect(METHOD_NOTE_IDS as readonly string[]).toContain(id);
  });

  it("cite sources wherever they make claims", () => {
    for (const id of [
      "fitness-score",
      "polarized",
      "pyramidal",
      "block",
      "strength",
      "safety",
    ] as const) {
      expect(METHOD_NOTES[id].body).toContain("**Sources.**");
    }
  });

  it("state the numbers the code uses", () => {
    const block = METHOD_NOTES.block.body;
    expect(block).toContain(`rises ${percent(BLOCK.growth)} a week`);
    expect(block).toContain(`is ${percent(BLOCK.downCut)} lighter`);
    expect(block).toContain(BLOCK.taper.half.map(percent).join(" then "));
    expect(block).toContain(`(${BLOCK.taper.marathon.map(percent).join(", ")})`);
    expect(block).toContain(
      `stops at ${RUN_CAP_MIN.long} minutes (${RUN_CAP_MIN.marathonLong} for the marathon) and every other run at ${RUN_CAP_MIN.other}`
    );
    const strength = METHOD_NOTES.strength.body;
    expect(strength).toContain(`up to ${GENERATOR.maxStrengthPerWeek} **strength days**`);
    expect(strength).toContain(`While building: ${STRENGTH_MIN.full} minutes each`);
    expect(strength).toContain(`one light one of ${STRENGTH_MIN.maintain}`);
    expect(strength).toContain(`one light session of ${STRENGTH_MIN.light} minutes`);
    const safety = METHOD_NOTES.safety.body;
    expect(safety).toContain(`more than ${percent(RULES.progressionWarnShare)} and more than 5 km`);
    expect(safety).toContain(`over ${percent(RULES.longRunWarnShare)} of the week`);
    expect(safety).toContain(`(${percent(RULES.longRunWarnShareFewRuns)} in weeks of`);
    expect(safety).toContain(`at least ${percent(RULES.downWeekCut)} below`);
    expect(safety).toContain(`no more than ${RULES.maxWeeksWithoutDown} weeks in a row`);
  });

  it("are copied once, and a note already there is kept", async () => {
    const store = new MemoryStore();
    const layout = { root: "CP" };
    await store.create(methodNotePath(layout, "safety"), "My own notes");
    expect(await writeMethodNotes(store, layout)).toBe(METHOD_NOTE_IDS.length - 1);
    expect(store.notes.get(methodNotePath(layout, "safety"))?.body).toBe("My own notes");
    expect(store.notes.get(methodNotePath(layout, "fitness-score"))?.body).toBe(
      METHOD_NOTES["fitness-score"].body
    );
    expect(await writeMethodNotes(store, layout)).toBe(0);
  });
});
