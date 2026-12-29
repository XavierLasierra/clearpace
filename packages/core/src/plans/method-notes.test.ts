import { describe, expect, it } from "vitest";
import { createTranslator, dictionaryFor } from "../i18n/translator";
import { MemoryStore } from "../testing/memory-store";
import {
  METHOD_NOTE_IDS,
  type MethodNoteId,
  methodNote,
  methodNoteLink,
  methodNotePath,
  writeMethodNotes,
} from "./method-notes";
import { STRENGTH_MIN } from "./generate";
import { BLOCK, builtInMethods, RUN_CAP_MIN } from "./methods";
import { RULES } from "./rules";
import { GENERATOR } from "./plan-input";

const t = createTranslator();
const body = (id: MethodNoteId) => methodNote(id, t).body;
const LANGUAGES = ["en", "es", "ca"];

const percent = (share: number) => `${Math.round(share * 100)}%`;

describe("method notes", () => {
  it.each(LANGUAGES)("have unique titles that are also their file names in %s", (language) => {
    const t = createTranslator(dictionaryFor(language));
    const titles = METHOD_NOTE_IDS.map((id) => methodNote(id, t).title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const id of METHOD_NOTE_IDS) {
      const file = methodNotePath({ root: "CP" }, id, t).split("/").at(-1);
      expect(methodNoteLink(id, t)).toBe(`[[${file?.replace(/\.md$/, "")}]]`);
      if (id !== "disclaimer")
        expect(methodNote(id, t).body).toContain(methodNoteLink("disclaimer", t));
    }
  });

  it.each(["es", "ca"])("state the same numbers and links in %s as in English", (language) => {
    const translated = createTranslator(dictionaryFor(language));
    const facts = (text: string) => (text.match(/https?:\S+|\d+(?:\.\d+)?/g) ?? []).sort();
    for (const id of METHOD_NOTE_IDS) {
      const other = methodNote(id, translated).body;
      expect(other, id).not.toBe(body(id));
      expect(facts(other.replace(/(\d),(\d)/g, "$1.$2")), id).toEqual(
        facts(body(id).replace(/(\d),(\d)/g, "$1$2"))
      );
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
      expect(body(id)).toContain("**Sources.**");
    }
  });

  it("state the numbers the code uses", () => {
    const block = body("block");
    expect(block).toContain(`rises ${percent(BLOCK.growth)} a week`);
    expect(block).toContain(`is ${percent(BLOCK.downCut)} lighter`);
    expect(block).toContain(BLOCK.taper.half.map(percent).join(" then "));
    expect(block).toContain(`(${BLOCK.taper.marathon.map(percent).join(", ")})`);
    expect(block).toContain(
      `stops at ${RUN_CAP_MIN.long} minutes (${RUN_CAP_MIN.marathonLong} for the marathon) and every other run at ${RUN_CAP_MIN.other}`
    );
    const strength = body("strength");
    expect(strength).toContain(`up to ${GENERATOR.maxStrengthPerWeek} **strength days**`);
    expect(strength).toContain(`While building: ${STRENGTH_MIN.full} minutes each`);
    expect(strength).toContain(`one light one of ${STRENGTH_MIN.maintain}`);
    expect(strength).toContain(`one light session of ${STRENGTH_MIN.light} minutes`);
    const safety = body("safety");
    expect(safety).toContain(`more than ${percent(RULES.progressionWarnShare)} and more than 5 km`);
    expect(safety).toContain(`over ${percent(RULES.longRunWarnShare)} of the week`);
    expect(safety).toContain(`(${percent(RULES.longRunWarnShareFewRuns)} in weeks of`);
    expect(safety).toContain(`at least ${percent(RULES.downWeekCut)} below`);
    expect(safety).toContain(`no more than ${RULES.maxWeeksWithoutDown} weeks in a row`);
  });

  it("are copied once, and a note already there is kept", async () => {
    const store = new MemoryStore();
    const layout = { root: "CP" };
    await store.create(methodNotePath(layout, "safety", t), "My own notes");
    expect(await writeMethodNotes(store, layout, t)).toBe(METHOD_NOTE_IDS.length - 1);
    expect(store.notes.get(methodNotePath(layout, "safety", t))?.body).toBe("My own notes");
    expect(store.notes.get(methodNotePath(layout, "fitness-score", t))?.body).toBe(
      body("fitness-score")
    );
    expect(await writeMethodNotes(store, layout, t)).toBe(0);
  });
});
