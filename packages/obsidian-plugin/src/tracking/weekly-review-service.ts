import { joinPath, reviewNotePath, weeklyReviewBody } from "@clearpace/core";
import { Notice } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import type ClearPacePlugin from "@/main";

const NOTICE_MS = 6000;

/** "Create weekly review": a note for this week, written once and then only opened (TSK-011). */
export class WeeklyReviewService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async create(): Promise<void> {
    const { plugin } = this;
    const { t } = plugin;
    const store = new VaultStore(plugin.app);
    try {
      await plugin.readyIndex();
      const snapshot = plugin.indexState.getSnapshot();
      if (snapshot.status !== "ready" || !snapshot.week) {
        new Notice(t("review.no-plan"), NOTICE_MS);
        return;
      }
      const { week } = snapshot;
      if (week.sessions.length === 0) {
        new Notice(t("review.empty"), NOTICE_MS);
        return;
      }
      // The week the view shows, so the name, table and alert always agree.
      const start = week.week.week_start;
      const path = reviewNotePath({ root: joinPath(plugin.settings.root) }, start);
      if (await store.exists(path)) {
        new Notice(t("review.exists"), NOTICE_MS);
      } else {
        const alert = snapshot.alerts.find((a) => a.week_start === start);
        await store.create(path, weeklyReviewBody(week, alert, t)).catch(async (error: unknown) => {
          // A second click may have written it a moment ago; then just open it.
          if (!(await store.exists(path))) throw error;
        });
      }
      await plugin.app.workspace.openLinkText(path, "", false);
    } catch (error) {
      new Notice(
        t("review.failed", { reason: error instanceof Error ? error.message : String(error) }),
        NOTICE_MS
      );
    }
  }
}
