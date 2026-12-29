import type { Vault } from "obsidian";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_WAIT_MS, QUIET_MS, whenVaultQuiet } from "./quiet-vault";

function fakeVault() {
  const listeners = new Set<() => void>();
  return {
    vault: {
      on: (_name: string, listener: () => void) => {
        listeners.add(listener);
        return listener;
      },
      offref: (listener: () => void) => listeners.delete(listener),
    } as unknown as Vault,
    change: () => listeners.forEach((listener) => listener()),
    listeners,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("whenVaultQuiet", () => {
  it("waits again after each change, then runs once and stops listening", () => {
    const { vault, change, listeners } = fakeVault();
    const run = vi.fn();
    whenVaultQuiet(vault, run);
    vi.advanceTimersByTime(QUIET_MS - 1);
    change();
    vi.advanceTimersByTime(QUIET_MS - 1);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
    vi.advanceTimersByTime(MAX_WAIT_MS);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs at the limit when the vault never settles", () => {
    const { vault, change } = fakeVault();
    const run = vi.fn();
    whenVaultQuiet(vault, run);
    for (let ms = 0; ms < MAX_WAIT_MS; ms += 1000) {
      expect(run).not.toHaveBeenCalled();
      change();
      vi.advanceTimersByTime(1000);
    }
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("does not run after it is cancelled", () => {
    const { vault, listeners } = fakeVault();
    const run = vi.fn();
    whenVaultQuiet(vault, run)();
    vi.advanceTimersByTime(MAX_WAIT_MS);
    expect(run).not.toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });
});
