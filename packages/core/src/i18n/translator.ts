import { ca } from "./ca";
import { en } from "./en";
import { es } from "./es";

export type MessageKey = keyof typeof en;
export type Dictionary = Partial<Record<MessageKey, string>>;
export type Vars = Readonly<Record<string, string | number>>;
export type Translate = (key: MessageKey, vars?: Vars) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

/** English fills any key the dictionary lacks; unknown placeholders stay visible. */
export function createTranslator(dictionary: Dictionary = {}): Translate {
  return (key, vars = {}) => {
    const template = dictionary[key] ?? en[key];
    return template.replace(PLACEHOLDER, (match, name: string) => {
      const value = vars[name];
      return value === undefined ? match : String(value);
    });
  };
}

const dictionaries: Readonly<Record<string, Dictionary>> = { en, es, ca };

/** Dictionary for a language code such as "en" or "es-ES"; English when not translated. */
export function dictionaryFor(language: string): Dictionary {
  const base = language.toLowerCase().split("-")[0] ?? "en";
  return dictionaries[language] ?? dictionaries[base] ?? en;
}
