import {
  AI_APPS,
  type AppliedChange,
  Assistant,
  type AssistantAccess,
  type AssistantContext,
  errorMessage,
} from "@clearpace/core";
import { Platform } from "obsidian";
import { dailyNoteOption } from "@/daily-notes";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { profileFrom } from "@/settings/settings";
import { type RunningServer, serverUrl, startServer } from "./server";
import { SettlingStore } from "./settling-store";

/** Both stay on this device: vault sync must not open a port on another computer. */
const ENABLED_KEY = "clearpace-ai-apps";
const TOKEN_SECRET = "clearpace-ai-token";
const TOKEN_BYTES = 32;

/** Lets AI apps on this computer use ClearPace, through a local MCP server. Desktop only. */
export class AiAppsService {
  private readonly store: SettlingStore;
  private readonly assistant: Assistant;
  private server: RunningServer | null = null;
  private failure: string | null = null;
  /** Starts and stops run one after another, so a quick off and on cannot overlap. */
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly plugin: ClearPacePlugin) {
    this.store = new SettlingStore(plugin.app);
    this.assistant = new Assistant({
      context: () => this.context(),
      access: () => this.access(),
      now: () => Date.now(),
      applied: (change) => this.applied(change),
      failed: (error) => this.failed(error),
    });
  }

  get available(): boolean {
    return Platform.isDesktop && Platform.isDesktopApp;
  }

  get enabled(): boolean {
    return this.available && this.plugin.app.loadLocalStorage(ENABLED_KEY) === true;
  }

  /** Why the server is on but not running. */
  get problem(): string | null {
    return this.failure;
  }

  async setEnabled(enabled: boolean): Promise<void> {
    this.plugin.app.saveLocalStorage(ENABLED_KEY, enabled ? true : null);
    if (enabled && this.token() === null) this.replaceToken();
    await this.restart();
  }

  /** Stops the server, then starts it again if it is on, with the current port. */
  restart(): Promise<void> {
    this.queue = this.queue.then(async () => {
      await this.close();
      if (this.enabled) await this.open();
    });
    return this.queue;
  }

  stop(): void {
    this.queue = this.queue.then(() => this.close());
  }

  /** Every connected app has to be set up again. */
  replaceToken(): void {
    const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
    const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    this.plugin.app.secretStorage.setSecret(TOKEN_SECRET, token);
  }

  async copySetup(appId: string): Promise<void> {
    const { plugin } = this;
    const app = AI_APPS.find(({ id }) => id === appId);
    const token = this.token();
    if (!app || token === null) return;
    await navigator.clipboard.writeText(app.setup({ url: this.url, token }));
    plugin.notify(plugin.t("ai.copied"));
  }

  get url(): string {
    return serverUrl(this.plugin.settings.aiPort);
  }

  private token(): string | null {
    const token = this.plugin.app.secretStorage.getSecret(TOKEN_SECRET);
    return token === "" ? null : token;
  }

  private async open(): Promise<void> {
    if (!Platform.isDesktop || !Platform.isDesktopApp) return;
    const { plugin } = this;
    const port = plugin.settings.aiPort;
    try {
      this.server = await startServer(await import("node:http"), {
        port,
        version: plugin.manifest.version,
        assistant: this.assistant,
        token: () => this.token(),
        failed: (error) => this.failed(error),
      });
    } catch (error) {
      const taken = (error as { code?: unknown }).code === "EADDRINUSE";
      this.failure = taken
        ? plugin.t("ai.port-taken", { port })
        : plugin.t("ai.not-started", { reason: errorMessage(error) });
      plugin.notify(this.failure, "long");
    }
  }

  private async close(): Promise<void> {
    const { server } = this;
    this.server = null;
    this.failure = null;
    await server?.close();
  }

  private access(): AssistantAccess {
    const { aiEditPlans, aiShareHeartRate, aiShareRuns } = this.plugin.settings;
    return { edit: aiEditPlans, heartRate: aiShareHeartRate, runs: aiShareRuns };
  }

  private async context(): Promise<AssistantContext> {
    const { plugin } = this;
    const { settings } = plugin;
    const index = await plugin.readyIndex();
    await this.store.settle(index);
    return {
      store: this.store,
      layout: plugin.layout,
      t: plugin.t,
      today: localToday(),
      index,
      profile: profileFrom(settings),
      keptAlerts: settings.keptAlerts,
      share: this.access(),
      defaultIntensity: settings.defaultIntensity,
      ...dailyNoteOption(plugin.app),
    };
  }

  private async applied(change: AppliedChange): Promise<void> {
    const { plugin } = this;
    const { t } = plugin;
    // Now, so a later edit by hand is not mistaken for a write Obsidian has yet to read.
    await this.store.settle(await plugin.readyIndex());
    switch (change.kind) {
      case "sessions":
        plugin.notify(t("ai.applied.sessions", { count: change.count }), "long");
        break;
      case "plan":
        if (change.race) await plugin.profile.saveFirstRace(change.race);
        plugin.notify(t("ai.applied.plan", { count: change.sessions }), "long");
        break;
      case "recalculation":
        plugin.notify(t("recalc.done", change), "long");
        break;
    }
    plugin.matcher.schedule();
  }

  private failed(error: unknown): void {
    this.plugin.notify(this.plugin.t("ai.failed", { reason: errorMessage(error) }), "long");
  }
}
