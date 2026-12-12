import { GarminClient, GarminError, joinPath, syncGarmin } from "@clearpace/core";
import { Notice } from "obsidian";
import { requestHttp } from "@/adapters/request-http";
import { VaultStore } from "@/adapters/vault-store";
import { dailyNoteOption } from "@/daily-notes";
import type ClearPacePlugin from "@/main";
import { profileFrom } from "@/settings/settings";

const NOTICE_MS = 10_000;
const MS_PER_DAY = 86_400_000;
const EXPIRY_WARNING_DAYS = 7;

/** Pull-only Garmin sync with the user's own Personal API key (D-010). */
export class GarminService {
  private running = false;
  private client: { key: string; client: GarminClient } | null = null;

  constructor(private readonly plugin: ClearPacePlugin) {}

  async sync(): Promise<void> {
    const { plugin } = this;
    const { t, settings } = plugin;
    const key = settings.garminKeySecret
      ? plugin.app.secretStorage.getSecret(settings.garminKeySecret)
      : null;
    if (!key) {
      new Notice(t("garmin.no-key"), NOTICE_MS);
      return;
    }
    if (this.running) return;
    this.running = true;
    const notice = new Notice(t("garmin.syncing"), 0);
    try {
      const index = await plugin.readyIndex();
      const result = await syncGarmin(
        this.clientFor(key),
        {
          store: new VaultStore(plugin.app),
          layout: { root: joinPath(settings.root) },
          index,
          t,
          keepOriginal: settings.keepOriginal,
          profile: profileFrom(settings),
          ...dailyNoteOption(plugin.app),
        },
        settings.garminSyncedThrough
      );
      await plugin.updateSettings({ garminSyncedThrough: result.syncedThrough });
      plugin.importer.report(result.outcomes);
      if (result.outcomes.some((o) => o.status === "imported")) plugin.matcher.schedule();
    } catch (error) {
      new Notice(this.explain(error), NOTICE_MS);
    } finally {
      notice.hide();
      this.running = false;
    }
  }

  /** Reminds the user a week before the key expires; Garmin keys last 30 days to a year. */
  remindExpiry(nowMs: number = Date.now()): void {
    const expires = Date.parse(this.plugin.settings.garminKeyExpires);
    if (Number.isNaN(expires) || !this.plugin.settings.garminKeySecret) return;
    const days = Math.ceil((expires - nowMs) / MS_PER_DAY);
    if (days <= EXPIRY_WARNING_DAYS) {
      new Notice(
        days < 0
          ? this.plugin.t("garmin.key-expired")
          : this.plugin.t("garmin.key-expiring", { days }),
        NOTICE_MS
      );
    }
  }

  /** One client per key, so its access token is reused between syncs. */
  private clientFor(key: string): GarminClient {
    if (this.client?.key !== key) this.client = { key, client: new GarminClient(requestHttp, key) };
    return this.client.client;
  }

  private explain(error: unknown): string {
    const { t } = this.plugin;
    if (!(error instanceof GarminError)) {
      return t("garmin.error.unexpected", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
    switch (error.kind) {
      case "unauthorized":
        return t("garmin.error.unauthorized");
      case "rate-limited":
        return t("garmin.error.rate-limited");
      case "network":
        return t("garmin.error.network", { reason: error.message });
      case "server":
        return t("garmin.error.server");
      case "unexpected":
        return t("garmin.error.unexpected", { reason: error.message });
    }
  }
}
