import { type ClearPaceNote, NoteIndex } from "@clearpace/core";
import { type TAbstractFile, TFile, TFolder } from "obsidian";
import type ClearPacePlugin from "@/main";

/** Keeps the note index in step with the vault and publishes each change to `indexState`. */
export class TrainingIndex {
  private index: NoteIndex | null = null;
  private build: Promise<NoteIndex> | null = null;
  /** False while a rebuild runs, so single-note updates do not publish a half-built index. */
  private isReady = false;

  constructor(private readonly plugin: ClearPacePlugin) {}

  get(path: string): ClearPaceNote | undefined {
    return this.index?.get(path);
  }

  /**
   * The index once its current rebuild has finished. Waits for the layout: a card in a note that
   * Obsidian reopens at start asks before the vault's files are loaded, and would get none.
   */
  async ready(): Promise<NoteIndex> {
    await new Promise<void>((resolve) => this.plugin.app.workspace.onLayoutReady(resolve));
    if (this.index && this.isReady) return this.index;
    if (this.build) return this.build;
    await this.rebuild();
    if (!this.index) throw new Error("ClearPace: the training index is not available.");
    return this.index;
  }

  async rebuild(notify = false): Promise<void> {
    const { plugin } = this;
    const index = new NoteIndex(plugin.store, plugin.settings.root);
    this.index = index;
    this.build = index.rebuild().then(() => index);
    this.isReady = false;
    plugin.indexState.loading();
    try {
      await this.build;
      if (this.index !== index) return; // a newer rebuild started meanwhile
      this.isReady = true;
      plugin.indexState.ready(index);
      if (notify) plugin.notify(plugin.t("notice.index-rebuilt", { count: index.size }));
    } catch (error) {
      if (this.index === index) plugin.indexState.failed(error);
    }
  }

  /** Follows changes to notes until the plugin unloads. */
  watchVault(): void {
    const { plugin } = this;
    const { metadataCache, vault } = plugin.app;
    plugin.registerEvent(
      metadataCache.on("changed", ({ path }) => {
        if (this.contains(path)) void this.update((index) => index.refresh(path));
      })
    );
    plugin.registerEvent(
      vault.on("delete", (file) => {
        if (file instanceof TFolder && this.touchesRoot(file)) void this.rebuild();
        else if (file instanceof TFile && this.contains(file.path)) {
          void this.update((index) => index.remove(file.path));
        }
      })
    );
    plugin.registerEvent(
      vault.on("rename", (file, oldPath) => {
        if (file instanceof TFolder && this.touchesRoot(file, oldPath)) void this.rebuild();
        else if (file instanceof TFile && (this.contains(file.path) || this.contains(oldPath))) {
          void this.update((index) => index.rename(oldPath, file.path));
        }
      })
    );
  }

  private contains(path: string): boolean {
    return this.index?.contains(path) === true;
  }

  private async update(change: (index: NoteIndex) => Promise<void> | void): Promise<void> {
    const { index } = this;
    if (!index) return;
    await change(index);
    if (this.index === index && this.isReady) this.plugin.indexState.ready(index);
  }

  /** A folder move or delete may touch many notes at once, so those re-read everything. */
  private touchesRoot(folder: TAbstractFile, oldPath?: string): boolean {
    const { root } = this.plugin.settings;
    return [folder.path, oldPath].some(
      (path) =>
        path !== undefined && (path === root || this.contains(path) || root.startsWith(`${path}/`))
    );
  }
}
