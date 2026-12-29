import { readSourceSettings, type SourceSettings } from "@clearpace/core";
import type { App } from "obsidian";

const STORAGE_KEY = "clearpace-sources";

/**
 * Settings of the services connected on this device. They stay out of data.json, which vault sync
 * shares: each device has its own key, last sync and startup choice, and a sync must not change a
 * file that another device changes too.
 */
export class DeviceSources {
  constructor(private readonly app: App) {}

  get(id: string): SourceSettings | undefined {
    return this.all()[id];
  }

  set(id: string, settings: SourceSettings): void {
    this.app.saveLocalStorage(STORAGE_KEY, { ...this.all(), [id]: settings });
  }

  /**
   * Takes over what versions up to 0.1.2 kept in data.json, once per service, on a device that
   * has the key. The caller leaves data.json as it is: other devices may not have read it yet.
   */
  adopt(shared: Readonly<Record<string, SourceSettings>>): void {
    for (const [id, settings] of Object.entries(shared)) {
      if (this.get(id) || !this.app.secretStorage.getSecret(settings.secretId)) continue;
      this.set(id, settings);
    }
  }

  private all(): Record<string, SourceSettings> {
    return readSourceSettings(this.app.loadLocalStorage(STORAGE_KEY));
  }
}
