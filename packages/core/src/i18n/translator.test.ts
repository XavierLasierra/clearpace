import { describe, expect, it } from "vitest";
import { ca } from "./ca";
import { en } from "./en";
import { es } from "./es";
import { createTranslator, dictionaryFor, type MessageKey } from "./translator";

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
    expect(createTranslator(dictionaryFor("fr-FR"))("view.title")).toBe("Training");
  });

  it("finds a translation by language, with or without a region", () => {
    expect(createTranslator(dictionaryFor("ca"))("view.import")).toBe("Importa activitats");
    expect(createTranslator(dictionaryFor("es-ES"))("view.import")).toBe("Importar actividades");
  });

  it.each(Object.entries({ es, ca }))("keeps the placeholders of every text in %s", (_, texts) => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [key, text] of Object.entries(texts)) {
      expect(placeholders(text), key).toEqual(placeholders(en[key as MessageKey]));
    }
  });
});
