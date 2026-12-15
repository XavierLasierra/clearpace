import {
  activePlanIds,
  applyMatchPatches,
  type MatchInput,
  matchPatches,
  matchActivities,
} from "@clearpace/core";
import { debounce, Notice } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";

const NOTICE_MS = 8000;
const MAX_FAILURES_SHOWN = 3;
/**
 * SHORTCUT(owner): waits a fixed delay after an import so the metadata cache has indexed the
 * new notes — ceiling: a slow vault may need more, and the run then misses the newest
 * activities until the next one; upgrade: when imports return the notes they wrote and the
 * index takes them directly.
 */
const AFTER_IMPORT_DELAY_MS = 3000;

/** Links activities to the sessions of active plans and sets session status (TSK-009). */
export class MatchService {
  private running = false;
  private stopped = false;
  private readonly scheduled = debounce(() => void this.run(false), AFTER_IMPORT_DELAY_MS, true);

  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Matches again shortly, after new activities or sessions were written. */
  schedule(): void {
    if (!this.stopped) this.scheduled();
  }

  /** Called on unload, so a pending run never writes after the plugin is gone. */
  stop(): void {
    this.stopped = true;
    this.scheduled.cancel();
  }

  async run(notify: boolean): Promise<void> {
    if (this.running || this.stopped) return;
    this.running = true;
    const { plugin } = this;
    try {
      const index = await plugin.readyIndex();
      const today = localToday();
      const { metadataCache } = plugin.app;
      const input: MatchInput = {
        sessions: index.sessions(),
        activities: index.activities(),
        planIds: activePlanIds(
          index.plans().map(([, plan]) => plan),
          today
        ),
        today,
        noteExists: (target) => metadataCache.getFirstLinkpathDest(target, "") !== null,
      };
      if (input.planIds.size === 0) {
        if (notify) new Notice(plugin.t("match.no-plan"), NOTICE_MS);
        return;
      }
      const result = matchActivities(input);
      const applied = await applyMatchPatches(
        new VaultStore(plugin.app),
        matchPatches(input, result)
      );
      if (notify || applied.updated > 0 || applied.failed.length > 0) {
        const lines = [
          plugin.t("match.done", {
            updated: applied.updated,
            unplanned: result.unplanned.length,
            missed: result.missed.length,
          }),
          ...applied.failed
            .slice(0, MAX_FAILURES_SHOWN)
            .map((f) => plugin.t("match.failed-note", { path: f.path, reason: f.reason })),
        ];
        new Notice(lines.join("\n"), NOTICE_MS);
      }
    } catch (error) {
      new Notice(
        plugin.t("match.failed", {
          reason: error instanceof Error ? error.message : String(error),
        }),
        NOTICE_MS
      );
    } finally {
      this.running = false;
    }
  }
}
