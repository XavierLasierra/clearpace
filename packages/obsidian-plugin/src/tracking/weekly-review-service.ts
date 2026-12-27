import {
  intensitySplit,
  isSession,
  reviewNotePath,
  weeklyReviewBody,
  weekStart,
} from "@clearpace/core";
import type ClearPacePlugin from "@/main";

/** "Create weekly review": a note for this week, written once and then only opened. */
export class WeeklyReviewService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  async create(): Promise<void> {
    const { plugin } = this;
    const { t } = plugin;
    const store = plugin.store;
    try {
      await plugin.readyIndex();
      const snapshot = plugin.indexState.getSnapshot();
      if (snapshot.status !== "ready" || !snapshot.week) {
        plugin.notify(t("review.no-plan"));
        return;
      }
      const { week } = snapshot;
      if (week.sessions.length === 0) {
        plugin.notify(t("review.empty"));
        return;
      }
      // The week the view shows, so the name, table and alert always agree.
      const start = week.week.week_start;
      const path = reviewNotePath(plugin.layout, start);
      if (await store.exists(path)) {
        plugin.notify(t("review.exists"));
      } else {
        const alert = snapshot.alerts.find((a) => a.week_start === start);
        const unplanned = snapshot.entries
          .filter((e) => !isSession(e))
          .filter((e) => weekStart(e.date) === start);
        const split = intensitySplit(week.sessions, unplanned);
        await store
          .create(path, weeklyReviewBody(week, alert, t, split))
          .catch(async (error: unknown) => {
            // A second click may have written it a moment ago; then just open it.
            if (!(await store.exists(path))) throw error;
          });
      }
      await plugin.app.workspace.openLinkText(path, "", false);
    } catch (error) {
      plugin.notify(
        t("review.failed", { reason: error instanceof Error ? error.message : String(error) })
      );
    }
  }
}
