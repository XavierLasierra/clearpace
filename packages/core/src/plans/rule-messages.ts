import type { MessageKey } from "../i18n/translator";
import type { Explanation } from "../paces/vdot";
import type { RuleFinding, RuleId } from "./rules";

const REASON: Record<RuleId, MessageKey> = {
  "volume-progression": "rule.volume-progression",
  "down-weeks": "rule.down-weeks",
  "long-run-share": "rule.long-run-share",
  "hard-sessions": "rule.hard-sessions",
  "hard-spacing": "rule.hard-spacing",
  "taper-length": "rule.taper-length",
  "taper-volume": "rule.taper-volume",
};
const SHARES: ReadonlySet<RuleId> = new Set([
  "volume-progression",
  "long-run-share",
  "taper-volume",
]);
const MAX_PERCENT_SHOWN = 999;

/** A finding as a sentence: the level, then the reason with its measured value. */
export function ruleFindingMessage(finding: RuleFinding): {
  readonly level: Explanation;
  readonly reason: Explanation;
} {
  const value = SHARES.has(finding.rule)
    ? Math.min(MAX_PERCENT_SHOWN, Math.round(finding.value * 100))
    : finding.value;
  return {
    level: { key: finding.level === "fail" ? "rule.fail" : "rule.warn", vars: {} },
    reason: { key: REASON[finding.rule], vars: { value } },
  };
}
