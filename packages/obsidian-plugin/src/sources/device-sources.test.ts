import type { SourceSettings } from "@clearpace/core";
import type { App } from "obsidian";
import { describe, expect, it } from "vitest";
import { DeviceSources } from "./device-sources";

const SHARED: Record<string, SourceSettings> = {
  garmin: {
    secretId: "my-own-secret",
    expires: "2027-12-01",
    syncOnStartup: true,
    syncedThrough: "2026-12-29",
  },
};

/** One device: its own local storage and secrets. */
function device(secrets: Record<string, string> = {}) {
  const storage = new Map<string, string>();
  const app = {
    loadLocalStorage: (key: string): unknown => JSON.parse(storage.get(key) ?? "null"),
    saveLocalStorage: (key: string, value: unknown) => storage.set(key, JSON.stringify(value)),
    secretStorage: { getSecret: (id: string) => secrets[id] ?? null },
  } as unknown as App;
  return new DeviceSources(app);
}

describe("DeviceSources", () => {
  it("takes over data.json on each device with the key, and leaves it for the next one", () => {
    const shared = structuredClone(SHARED);
    for (const sources of [device({ "my-own-secret": "a" }), device({ "my-own-secret": "b" })]) {
      sources.adopt(shared);
      expect(sources.get("garmin")).toEqual(SHARED.garmin);
    }
    expect(shared).toEqual(SHARED);
  });

  it("takes it over once, so a device that has not updated cannot change it back", () => {
    const sources = device({ "my-own-secret": "key" });
    sources.adopt(SHARED);
    const own = { ...SHARED.garmin, secretId: "my-own-secret", expires: "", syncOnStartup: false };
    sources.set("garmin", own);
    sources.adopt(SHARED);
    expect(sources.get("garmin")).toEqual(own);
  });

  it("ignores another device's last sync where there is no key, or a cleared one", () => {
    for (const sources of [device(), device({ "my-own-secret": "" })]) {
      sources.adopt(SHARED);
      expect(sources.get("garmin")).toBeUndefined();
    }
  });
});
