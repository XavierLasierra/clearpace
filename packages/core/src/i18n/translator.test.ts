import { describe, expect, it } from "vitest";
import { createTranslator, dictionaryFor } from "./translator";

describe("translator", () => {
  it("interpolates variables", () => {
    const t = createTranslator();
    expect(t("view.summary", { plans: 1, sessions: 40, workouts: 12 })).toBe(
      "Plans: 1 · Sessions: 40 · Workouts: 12"
    );
  });

  it("falls back to English for missing keys and keeps unknown placeholders", () => {
    const t = createTranslator({ "view.title": "Entrenamiento" });
    expect(t("view.title")).toBe("Entrenamiento");
    expect(t("view.empty")).toContain("drop .fit, .gpx or .zip files into {folder}:");
  });

  it("returns English for untranslated languages", () => {
    expect(createTranslator(dictionaryFor("es-ES"))("view.title")).toBe("Training");
  });
});
