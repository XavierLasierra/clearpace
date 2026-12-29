import { SOURCES, type SourceSettings } from "@clearpace/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type ClearPacePlugin from "@/main";
import { MAX_WAIT_MS, QUIET_MS } from "./quiet-vault";
import { SourceService } from "./source-service";

vi.mock("obsidian", () => ({
  Notice: class {
    hide() {}
  },
}));

const [garmin] = SOURCES;
if (!garmin) throw new Error("no source to test with");

const CONNECTED: SourceSettings = {
  secretId: "clearpace-garmin",
  expires: "",
  syncOnStartup: true,
  syncedThrough: "2026-12-20",
};

function setup(shared: SourceSettings) {
  const storage = new Map<string, unknown>();
  const updateSettings = vi.fn();
  const plugin = {
    app: {
      loadLocalStorage: (key: string) => storage.get(key) ?? null,
      saveLocalStorage: (key: string, value: unknown) => storage.set(key, value),
      secretStorage: { getSecret: () => "key", setSecret: vi.fn() },
      vault: { on: () => ({}), offref: () => undefined },
    },
    settings: { sources: { garmin: shared }, raceTime: "", raceDistance: "" },
    t: (key: string) => key,
    readyIndex: () => Promise.resolve({}),
    importer: { report: vi.fn() },
    notify: vi.fn(),
    rerenderViews: vi.fn(),
    updateSettings,
  } as unknown as ClearPacePlugin;
  const service = new SourceService(plugin);
  service.adoptShared();
  return { service, updateSettings };
}

const sync = vi.spyOn(garmin, "sync");

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  sync.mockReset().mockResolvedValue({ outcomes: [], syncedThrough: "2026-12-29" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SourceService", () => {
  it("waits at startup, then syncs and keeps the date on this device only", async () => {
    const { service, updateSettings } = setup(CONNECTED);
    service.syncOnStartup();
    await vi.advanceTimersByTimeAsync(QUIET_MS - 1);
    expect(sync).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync.mock.calls[0]?.[3]).toEqual({ lastSync: "2026-12-20" });
    expect(service.settingsFor("garmin")?.syncedThrough).toBe("2026-12-29");
    expect(updateSettings).not.toHaveBeenCalled();
  });

  it("syncs at once by hand, and not again when the wait would end", async () => {
    const { service } = setup(CONNECTED);
    service.syncOnStartup();
    await service.syncAll();
    expect(sync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("syncs once when a key is replaced during the wait", async () => {
    const { service } = setup(CONNECTED);
    vi.spyOn(garmin, "verify").mockResolvedValue(undefined);
    service.syncOnStartup();
    await service.connect("garmin", "new key", undefined, true, undefined);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(service.settingsFor("garmin")?.syncedThrough).toBe("2026-12-29");
  });

  it("does not sync at startup when the switch is off, even if turned off while waiting", async () => {
    const off = setup({ ...CONNECTED, syncOnStartup: false });
    off.service.syncOnStartup();
    const { service } = setup(CONNECTED);
    service.syncOnStartup();
    service.setSyncOnStartup("garmin", false);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    expect(sync).not.toHaveBeenCalled();
  });
});
