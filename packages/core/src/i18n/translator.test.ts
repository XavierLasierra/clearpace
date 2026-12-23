import { describe, expect, it } from "vitest";
import { createTranslator, dictionaryFor } from "./translator";

describe("translator", () => {
  it("interpolates variables", () => {
    const t = createTranslator();
    expect(t("view.summary", { plans: 1, sessions: 40, activities: 12 })).toBe(
      "Plans: 1 · Sessions: 40 · Runs: 12"
    );
  });

  it("falls back to English for missing keys and keeps unknown placeholders", () => {
    const t = createTranslator({ "view.title": "Entrenamiento" });
    expect(t("view.title")).toBe("Entrenamiento");
    expect(t("start.runs.text")).toContain("Files dropped into {folder} are");
  });

  it("returns English for untranslated languages", () => {
    expect(createTranslator(dictionaryFor("es-ES"))("view.title")).toBe("Training");
  });
});
