import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { ruleFindingMessage } from "./rule-messages";
import type { RuleId } from "./rules";

const RULE_IDS: RuleId[] = [
  "volume-progression",
  "down-weeks",
  "long-run-share",
  "hard-sessions",
  "hard-spacing",
  "taper-length",
  "taper-volume",
];

describe("ruleFindingMessage", () => {
  it("says every finding in words, shares as percentages", () => {
    const t = createTranslator();
    for (const rule of RULE_IDS) {
      const { level, reason } = ruleFindingMessage({ rule, level: "warn", week: 3, value: 0.42 });
      const text = t("rule.message", { level: t(level.key), reason: t(reason.key, reason.vars) });
      expect(text).not.toContain("{");
      expect(text.startsWith("Worth a look: ")).toBe(true);
    }
    const share = ruleFindingMessage({
      rule: "long-run-share",
      level: "fail",
      week: 1,
      value: 0.6,
    });
    expect(share.reason.vars).toEqual({ value: 60 });
    expect(share.level.key).toBe("rule.fail");
    const jump = ruleFindingMessage({
      rule: "volume-progression",
      level: "fail",
      week: 2,
      value: Number.POSITIVE_INFINITY,
    });
    expect(jump.reason.vars).toEqual({ value: 999 });
  });
});
