import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { ACTIVITY_CARD_BLOCK } from "./activity-card";
import { withActivityCard } from "./activity-note";

const t = createTranslator();
const OLD_BODY = "## Laps\n\n| # |\n| --: |\n| 1 |\n\n## Notes\n\nFelt good.\n";

describe("withActivityCard", () => {
  it("puts the card under a Summary heading above the existing body", () => {
    const body = withActivityCard(OLD_BODY, t);
    expect(body).toBe(
      "## Summary\n\n```" + ACTIVITY_CARD_BLOCK + "\nClearPace activity card\n```\n\n" + OLD_BODY
    );
  });

  it("drops leading blank lines so the card starts the body", () => {
    expect(withActivityCard("\n\n## Notes\n", t)).toMatch(/^## Summary\n[\s\S]*```\n\n## Notes\n$/);
  });

  it("changes nothing when the note already has the card, wherever it is", () => {
    const once = withActivityCard(OLD_BODY, t);
    expect(once).toBeDefined();
    expect(withActivityCard(once ?? "", t)).toBeUndefined();
    const moved = `## Notes\n\nFelt good.\n\n\`\`\`${ACTIVITY_CARD_BLOCK}\nanything\n\`\`\`\n`;
    expect(withActivityCard(moved, t)).toBeUndefined();
  });

  it("does not take a mention of the block name in prose for the card", () => {
    expect(withActivityCard(`Uses ${ACTIVITY_CARD_BLOCK} blocks.\n`, t)).toBeDefined();
  });
});
