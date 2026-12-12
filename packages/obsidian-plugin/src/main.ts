import { createTranslator, dictionaryFor, NoteIndex, type Translate } from "@clearpace/core";
import { getLanguage, Notice, Plugin, type TAbstractFile, TFile, TFolder } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import { ClearPaceSettingTab } from "@/settings/setting-tab";
import { type ClearPaceSettings, readSettings } from "@/settings/settings";
import { IndexState } from "@/state/index-state";
import { TrainingView, VIEW_ICON, VIEW_TYPE_TRAINING } from "@/views/training-view";

export default class ClearPacePlugin extends Plugin {
  settings: ClearPaceSettings = readSettings(undefined);
  t: Translate = createTranslator();
  readonly indexState = new IndexState();
  private index: NoteIndex | null = null;
  /** False while a rebuild runs, so single-note updates do not publish a half-built index. */
  private indexReady = false;

  async onload(): Promise<void> {
    this.t = createTranslator(dictionaryFor(getLanguage()));
    this.settings = readSettings(await this.loadData());

    this.registerView(VIEW_TYPE_TRAINING, (leaf) => new TrainingView(leaf, this));
    this.addRibbonIcon(VIEW_ICON, this.t("command.open-view"), () => void this.activateView());
    this.addCommand({
      id: "open-view",
      name: this.t("command.open-view"),
      callback: () => void this.activateView(),
    });
    this.addCommand({
      id: "rebuild-index",
      name: this.t("command.rebuild-index"),
      callback: () => void this.rebuildIndex(true),
    });
    this.addSettingTab(new ClearPaceSettingTab(this.app, this));

    // Indexing waits for the layout so it never slows down Obsidian's start.
    this.app.workspace.onLayoutReady(() => {
      this.registerVaultEvents();
      void this.rebuildIndex(false);
    });
  }

  async updateSettings(changes: Partial<ClearPaceSettings>): Promise<void> {
    const previousRoot = this.settings.root;
    this.settings = readSettings({ ...this.settings, ...changes });
    await this.saveData(this.settings);
    if (this.settings.root !== previousRoot) {
      this.rerenderViews();
      await this.rebuildIndex(false);
    }
  }

  private async rebuildIndex(notify: boolean): Promise<void> {
    const index = new NoteIndex(new VaultStore(this.app), this.settings.root);
    this.index = index;
    this.indexReady = false;
    this.indexState.loading();
    try {
      await index.rebuild();
      if (this.index !== index) return; // a newer rebuild started meanwhile
      this.indexReady = true;
      this.indexState.ready(index);
      if (notify) new Notice(this.t("notice.index-rebuilt", { count: index.size }));
    } catch (error) {
      if (this.index === index) this.indexState.failed(error);
    }
  }

  private registerVaultEvents(): void {
    const update = async (change: (index: NoteIndex) => Promise<void> | void) => {
      const index = this.index;
      if (!index) return;
      await change(index);
      if (this.index === index && this.indexReady) this.indexState.ready(index);
    };
    // A folder move or delete may touch many notes at once: re-read everything.
    const touchesRoot = (folder: TAbstractFile, oldPath?: string): boolean => {
      const root = this.settings.root;
      return [folder.path, oldPath].some(
        (path) =>
          path !== undefined &&
          (path === root || this.index?.contains(path) === true || root.startsWith(`${path}/`))
      );
    };
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.index?.contains(file.path)) void update((index) => index.refresh(file.path));
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file instanceof TFolder && touchesRoot(file)) void this.rebuildIndex(false);
        else if (file instanceof TFile && this.index?.contains(file.path)) {
          void update((index) => index.remove(file.path));
        }
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFolder) {
          if (touchesRoot(file, oldPath)) void this.rebuildIndex(false);
          return;
        }
        if (!(file instanceof TFile)) return;
        if (this.index?.contains(file.path) || this.index?.contains(oldPath)) {
          void update((index) => index.rename(oldPath, file.path));
        }
      })
    );
  }

  private async activateView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_TRAINING)[0] ?? null;
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf?.setViewState({ type: VIEW_TYPE_TRAINING, active: true });
    }
    if (leaf) await workspace.revealLeaf(leaf);
  }

  private rerenderViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TRAINING)) {
      if (leaf.view instanceof TrainingView) leaf.view.render();
    }
  }
}
