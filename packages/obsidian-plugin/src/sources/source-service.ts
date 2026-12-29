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
  errorMessage,
} from "@clearpace/core";
import { Notice } from "obsidian";
import { requestHttp } from "@/adapters/request-http";
import { dailyNoteOption } from "@/daily-notes";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { profileFrom } from "@/settings/settings";
import { DeviceSources } from "./device-sources";
import { whenVaultQuiet } from "./quiet-vault";

/** Connects services runs come from, keeps their keys in secret storage and syncs them. */
export class SourceService {
  private readonly running = new Set<string>();
  private readonly device: DeviceSources;
  private cancelStartup: (() => void) | null = null;

  constructor(private readonly plugin: ClearPacePlugin) {
    this.device = new DeviceSources(plugin.app);
  }

  /** What this device keeps for a service. */
  settingsFor(id: string): SourceSettings | undefined {
    return this.device.get(id);
  }

  /** Moves settings from data.json to this device; see DeviceSources.adopt. */
  adoptShared(): void {
    this.device.adopt(this.plugin.settings.sources);
  }

  setSyncOnStartup(id: string, syncOnStartup: boolean): void {
    const settings = this.device.get(id);
    if (settings) this.device.set(id, { ...settings, syncOnStartup });
  }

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
    const previous = this.device.get(id);
    this.device.set(id, {
      secretId,
      expires: expiryDays === undefined ? "" : addDays(localToday(), expiryDays),
      syncOnStartup,
      ...(previous?.syncedThrough === undefined ? {} : { syncedThrough: previous.syncedThrough }),
      ...(syncFrom === undefined ? {} : { syncFrom }),
    });
    plugin.rerenderViews();
    plugin.notify(plugin.t("connect.done", { service: plugin.t(source.name) }), "long");
    // The form closes now; the first sync reports through its own notices.
    void this.sync(source);
  }

  /** The first sync's suggested start, or undefined when the service has synced before. */
  async suggestedStart(id: string): Promise<string | undefined> {
    const { plugin } = this;
    if (this.device.get(id)?.syncedThrough !== undefined) return undefined;
    const today = localToday();
    try {
      return firstSyncStart(await plugin.readyIndex(), today);
    } catch {
      return addDays(today, -FIRST_SYNC_DAYS); // The training view shows why the index failed.
    }
  }

  /**
   * Clears the key from this device. The service's settings stay, so that connecting again
   * continues from the last sync.
   */
  disconnect(id: string): void {
    const { plugin } = this;
    const settings = this.device.get(id);
    if (settings) plugin.app.secretStorage.setSecret(settings.secretId, "");
    plugin.rerenderViews();
    const source = sourceById(id);
    if (source) {
      plugin.notify(
        plugin.t("settings.sources.disconnected", { service: plugin.t(source.name) }),
        "long"
      );
    }
  }

  /** Syncs every connected service now, which also replaces a startup sync still waiting. */
  async syncAll(): Promise<void> {
    this.stop();
    const sources = this.connected();
    if (sources.length === 0) {
      this.plugin.notify(this.plugin.t("source.none"), "long");
      return;
    }
    await this.syncEach(sources);
  }

  /** Syncs the services set to sync at startup, once vault sync has had time to bring its files. */
  syncOnStartup(): void {
    if (this.startupSources().length === 0) return;
    this.stop();
    this.cancelStartup = whenVaultQuiet(this.plugin.app.vault, () => {
      this.cancelStartup = null;
      void this.syncEach(this.startupSources());
    });
  }

  /** Cancels a startup sync that is still waiting. */
  stop(): void {
    this.cancelStartup?.();
    this.cancelStartup = null;
  }

  /** Reminds the user a week before a key expires, and after. */
  remindExpiry(): void {
    const { plugin } = this;
    for (const source of this.connected()) {
      const status = expiryStatus(this.device.get(source.id)?.expires ?? "", localToday());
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
    const reason = errorMessage(error);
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

  private async syncEach(sources: readonly ActivitySource[]): Promise<void> {
    for (const source of sources) await this.sync(source);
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
      const { syncedThrough, syncFrom } = this.device.get(source.id) ?? {};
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
      const current = this.device.get(source.id);
      if (current) {
        this.device.set(source.id, { ...current, syncedThrough: result.syncedThrough });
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

  private startupSources(): ActivitySource[] {
    return this.connected().filter((s) => this.device.get(s.id)?.syncOnStartup === true);
  }

  private secret(id: string): string | null {
    const settings = this.device.get(id);
    const key = settings ? this.plugin.app.secretStorage.getSecret(settings.secretId) : null;
    return key === null || key === "" ? null : key;
  }
}
