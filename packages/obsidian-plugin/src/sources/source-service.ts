import {
  type ActivitySource,
  addDays,
  expiryStatus,
  firstSyncStart,
  FIRST_SYNC_DAYS,
  SOURCES,
  SourceError,
  type SourceSettings,
  sourceById,
} from "@clearpace/core";
import { Notice } from "obsidian";
import { requestHttp } from "@/adapters/request-http";
import { dailyNoteOption } from "@/daily-notes";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { profileFrom } from "@/settings/settings";

/** Connects services runs come from, keeps their keys in secret storage and syncs them (D-019). */
export class SourceService {
  private readonly running = new Set<string>();

  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Sources with saved settings and a key in secret storage. */
  connected(): ActivitySource[] {
    return SOURCES.filter((source) => this.secret(source.id) !== null);
  }

  /**
   * Checks the key with the service, then stores it and syncs. Throws SourceError when the
   * service refuses the key, so the form can show why; nothing is saved then.
   */
  async connect(
    id: string,
    key: string,
    expiryDays: number | undefined,
    syncOnStartup: boolean,
    syncFrom: string | undefined
  ): Promise<void> {
    const source = sourceById(id);
    if (!source) throw new Error(`Unknown service: ${id}`);
    await source.verify(requestHttp, key);
    const { plugin } = this;
    const secretId = `clearpace-${id}`;
    plugin.app.secretStorage.setSecret(secretId, key);
    const previous = plugin.settings.sources[id];
    const settings: SourceSettings = {
      secretId,
      expires: expiryDays === undefined ? "" : addDays(localToday(), expiryDays),
      syncOnStartup,
      ...(previous?.syncedThrough === undefined ? {} : { syncedThrough: previous.syncedThrough }),
      ...(syncFrom === undefined ? {} : { syncFrom }),
    };
    await plugin.updateSettings({ sources: { ...plugin.settings.sources, [id]: settings } });
    plugin.notify(plugin.t("connect.done", { service: plugin.t(source.name) }), "long");
    // The form closes now; the first sync reports through its own notices.
    void this.sync(source);
  }

  /** The first sync's suggested start, or undefined when the service has synced before. */
  async suggestedStart(id: string): Promise<string | undefined> {
    const { plugin } = this;
    if (plugin.settings.sources[id]?.syncedThrough !== undefined) return undefined;
    const today = localToday();
    try {
      return firstSyncStart(await plugin.readyIndex(), today);
    } catch {
      return addDays(today, -FIRST_SYNC_DAYS); // The training view shows why the index failed.
    }
  }

  /** Clears the stored key and forgets the service's settings. */
  async disconnect(id: string): Promise<void> {
    const { plugin } = this;
    const settings = plugin.settings.sources[id];
    if (settings) plugin.app.secretStorage.setSecret(settings.secretId, "");
    const { [id]: _removed, ...rest } = plugin.settings.sources;
    await plugin.updateSettings({ sources: rest });
    const source = sourceById(id);
    if (source) {
      plugin.notify(
        plugin.t("settings.sources.disconnected", { service: plugin.t(source.name) }),
        "long"
      );
    }
  }

  async syncAll(onlyOnStartup = false): Promise<void> {
    const sources = this.connected().filter(
      (s) => !onlyOnStartup || this.plugin.settings.sources[s.id]?.syncOnStartup === true
    );
    if (sources.length === 0) {
      if (!onlyOnStartup) this.plugin.notify(this.plugin.t("source.none"), "long");
      return;
    }
    for (const source of sources) await this.sync(source);
  }

  /** Reminds the user a week before a key expires, and after. */
  remindExpiry(): void {
    const { plugin } = this;
    for (const source of this.connected()) {
      const status = expiryStatus(plugin.settings.sources[source.id]?.expires ?? "", localToday());
      const service = plugin.t(source.name);
      if (status.kind === "expired") {
        plugin.notify(plugin.t("source.key-expired", { service }), "long");
      } else if (status.kind === "expiring") {
        plugin.notify(plugin.t("source.key-expiring", { service, days: status.days }), "long");
      }
    }
  }

  /** The message for a failed check or sync, naming the service. */
  explain(source: ActivitySource, error: unknown): string {
    const { t } = this.plugin;
    const service = t(source.name);
    const reason = error instanceof Error ? error.message : String(error);
    if (!(error instanceof SourceError)) return t("source.error.unexpected", { service, reason });
    switch (error.kind) {
      case "unauthorized":
        return t("source.error.unauthorized", { service });
      case "rate-limited":
        return t("source.error.rate-limited", { service });
      case "network":
        return t("source.error.network", { service, reason });
      case "server":
        return t("source.error.server", { service });
      case "unexpected":
        return t("source.error.unexpected", { service, reason });
    }
  }

  private async sync(source: ActivitySource): Promise<void> {
    const { plugin } = this;
    const { t, settings } = plugin;
    const key = this.secret(source.id);
    if (!key) {
      plugin.notify(t("source.no-key", { service: t(source.name) }), "long");
      return;
    }
    if (this.running.has(source.id)) return;
    this.running.add(source.id);
    const notice = new Notice(t("source.syncing", { service: t(source.name) }), 0);
    try {
      const index = await plugin.readyIndex();
      const { syncedThrough, syncFrom } = settings.sources[source.id] ?? {};
      const result = await source.sync(
        requestHttp,
        key,
        {
          store: plugin.store,
          layout: plugin.layout,
          index,
          t,
          keepOriginal: settings.keepOriginal,
          profile: profileFrom(settings),
          ...dailyNoteOption(plugin.app),
        },
        {
          ...(syncedThrough === undefined ? {} : { lastSync: syncedThrough }),
          ...(syncFrom === undefined ? {} : { from: syncFrom }),
        }
      );
      const current = plugin.settings.sources[source.id];
      if (current) {
        await plugin.updateSettings({
          sources: {
            ...plugin.settings.sources,
            [source.id]: { ...current, syncedThrough: result.syncedThrough },
          },
        });
      }
      plugin.importer.report(result.outcomes);
      if (result.outcomes.some((o) => o.status === "imported")) plugin.matcher.schedule();
      if (result.error !== undefined) plugin.notify(this.explain(source, result.error), "long");
    } catch (error) {
      plugin.notify(this.explain(source, error), "long");
    } finally {
      notice.hide();
      this.running.delete(source.id);
    }
  }

  private secret(id: string): string | null {
    const settings = this.plugin.settings.sources[id];
    const key = settings ? this.plugin.app.secretStorage.getSecret(settings.secretId) : null;
    return key === null || key === "" ? null : key;
  }
}
