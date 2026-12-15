import { withCardSection } from "@clearpace/core";
import { getFrontMatterInfo, Notice } from "obsidian";
import type ClearPacePlugin from "@/main";

const NOTICE_MS = 6000;

/**
 * Adds the card to activity notes written before it existed. Only the body changes; the
 * frontmatter is kept byte for byte, and notes that already have the card are left alone.
 */
export async function addMissingCards(plugin: ClearPacePlugin): Promise<void> {
  const index = await plugin.readyIndex();
  let added = 0;
  const failed: string[] = [];
  for (const [path] of index.activities()) {
    const file = plugin.app.vault.getFileByPath(path);
    if (!file) continue;
    try {
      await plugin.app.vault.process(file, (text) => {
        const { contentStart } = getFrontMatterInfo(text);
        const body = withCardSection(text.slice(contentStart), plugin.t);
        if (body === undefined) return text;
        added += 1;
        return text.slice(0, contentStart) + body;
      });
    } catch {
      failed.push(path);
    }
  }
  const first = failed[0];
  new Notice(
    first === undefined
      ? plugin.t("card.backfill.done", { count: added })
      : plugin.t("card.backfill.failed", { count: added, failed: failed.length, path: first }),
    NOTICE_MS
  );
}
