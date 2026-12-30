import { type Translate, withActivityCard, withPlanCard, withSessionCard } from "@clearpace/core";
import { getFrontMatterInfo } from "obsidian";
import type ClearPacePlugin from "@/main";

type AddCard = (body: string, t: Translate) => string | undefined;

/**
 * Adds the card to activity, session and plan notes written before it existed. Only the body
 * changes; the frontmatter is kept byte for byte, and notes that already have the card are left
 * alone.
 */
export async function addMissingCards(plugin: ClearPacePlugin): Promise<void> {
  const index = await plugin.readyIndex();
  let added = 0;
  const failed: string[] = [];
  const notes: Array<[string, AddCard]> = [
    ...index.activities().map(([path]): [string, AddCard] => [path, withActivityCard]),
    ...index.sessions().map(([path]): [string, AddCard] => [path, withSessionCard]),
    ...index.plans().map(([path]): [string, AddCard] => [path, withPlanCard]),
  ];
  for (const [path, addCard] of notes) {
    const file = plugin.app.vault.getFileByPath(path);
    if (!file) continue;
    try {
      await plugin.app.vault.process(file, (text) => {
        const { contentStart } = getFrontMatterInfo(text);
        const body = addCard(text.slice(contentStart), plugin.t);
        if (body === undefined) return text;
        added += 1;
        return text.slice(0, contentStart) + body;
      });
    } catch {
      failed.push(path);
    }
  }
  const first = failed[0];
  plugin.notify(
    first === undefined
      ? plugin.t("card.backfill.done", { count: added })
      : plugin.t("card.backfill.failed", { count: added, failed: failed.length, path: first })
  );
}
