/**
 * The cards at the top of ClearPace notes are fenced code blocks the plugin draws. A note opens
 * with the cursor on its first body line, where Live Preview shows a code block as source, so
 * each card goes under a heading. The block holds one line: Obsidian skips empty code blocks in
 * Live Preview, and without the plugin the line says what the block is for.
 */
export interface CardBlock {
  /** The code block's language, e.g. "clearpace-activity". */
  readonly name: string;
  readonly text: string;
}

export function cardSection(card: CardBlock, heading: string): string[] {
  return [`## ${heading}`, "", "```" + card.name, card.text, "```", ""];
}

const fence = (card: CardBlock): RegExp => new RegExp("^```" + card.name + "\\s*$", "m");

/**
 * Puts the card at the top of an older note's body. Undefined when the body already has the
 * card anywhere, so running it twice changes nothing and a card the runner moved stays put.
 */
export function withCardSection(
  body: string,
  card: CardBlock,
  heading: string
): string | undefined {
  if (fence(card).test(body)) return undefined;
  return [...cardSection(card, heading), body.replace(/^(\r?\n)+/, "")].join("\n");
}

/** The body without the card's section (its heading, block and the blank lines after them). */
export function withoutCardSection(body: string, card: CardBlock): string {
  const section = new RegExp(
    "^## [^\\n]*\\r?\\n\\s*```" + card.name + "\\s*\\r?\\n[\\s\\S]*?^```\\s*(\\r?\\n)*",
    "m"
  );
  return body.replace(section, "");
}
