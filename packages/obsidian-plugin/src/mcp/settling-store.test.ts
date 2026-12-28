import type { Frontmatter, NoteIndex } from "@clearpace/core";
import type { App } from "obsidian";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettlingStore } from "./settling-store";

/** Files as written, and as Obsidian has read them so far. */
const vault = vi.hoisted(() => ({
  files: new Map<string, Record<string, unknown>>(),
  read: new Map<string, Record<string, unknown>>(),
}));

vi.mock("@/adapters/vault-store", () => ({
  VaultStore: class {
    readFrontmatter(path: string) {
      return Promise.resolve(vault.read.get(path) ?? null);
    }
    exists(path: string) {
      return Promise.resolve(vault.files.has(path));
    }
    updateFrontmatter(path: string, edit: (frontmatter: Frontmatter) => void) {
      const frontmatter = { ...vault.files.get(path) };
      edit(frontmatter);
      vault.files.set(path, frontmatter);
      return Promise.resolve();
    }
    rename(from: string, to: string) {
      vault.files.set(to, vault.files.get(from) ?? {});
      vault.files.delete(from);
      return Promise.resolve();
    }
    trash(path: string) {
      vault.files.delete(path);
      return Promise.resolve();
    }
  },
}));

const catchUp = () => (vault.read = new Map(vault.files));

function setup() {
  const index = { refresh: vi.fn(() => Promise.resolve()), remove: vi.fn() };
  return {
    store: new SettlingStore({} as App),
    index,
    settle: (store: SettlingStore) => store.settle(index as unknown as NoteIndex),
  };
}

beforeEach(() => {
  vi.stubGlobal("window", globalThis);
  vault.files = new Map([["a.md", { title: "A" }]]);
  catchUp();
});

describe("SettlingStore", () => {
  it("reads back what it wrote before Obsidian has", async () => {
    const { store } = setup();
    await store.updateFrontmatter("a.md", (f) => (f.title = "B"));
    expect(await store.readFrontmatter("a.md")).toEqual({ title: "B" });
    await store.rename("a.md", "b.md");
    expect(await store.readFrontmatter("a.md")).toBeNull();
    expect(await store.readFrontmatter("b.md")).toEqual({ title: "B" });
  });

  it("waits for Obsidian, then updates the index and lets go", async () => {
    const { store, index, settle } = setup();
    await store.rename("a.md", "b.md");
    await store.updateFrontmatter("b.md", (f) => (f.title = "B"));
    setTimeout(catchUp, 120);
    const start = Date.now();
    await settle(store);
    expect(Date.now() - start).toBeGreaterThan(90);
    expect(index.remove).toHaveBeenCalledWith("a.md");
    expect(index.refresh).toHaveBeenCalledWith("b.md");
    vault.read.set("b.md", { title: "By hand" });
    expect(await store.readFrontmatter("b.md")).toEqual({ title: "By hand" });
  });

  it("gives up waiting instead of hanging, and trusts Obsidian", async () => {
    vi.useFakeTimers();
    const { store, settle } = setup();
    await store.updateFrontmatter("a.md", (f) => (f.title = "B"));
    const settled = settle(store);
    await vi.advanceTimersByTimeAsync(4000);
    await settled;
    vi.useRealTimers();
    expect(await store.readFrontmatter("a.md")).toEqual({ title: "A" });
  });
});
