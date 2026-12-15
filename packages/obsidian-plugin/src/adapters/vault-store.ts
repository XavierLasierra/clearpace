import type { Frontmatter, Store } from "@clearpace/core";
import { type App, normalizePath, TFile, Vault } from "obsidian";

/** The core Store port over Obsidian's Vault API (never the raw adapter). */
export class VaultStore implements Store {
  constructor(private readonly app: App) {}

  list(folder: string): Promise<string[]> {
    const root = this.app.vault.getFolderByPath(normalizePath(folder));
    const paths: string[] = [];
    if (root) {
      Vault.recurseChildren(root, (child) => {
        if (child instanceof TFile && child.extension === "md") paths.push(child.path);
      });
    }
    return Promise.resolve(paths);
  }

  /** Reads from the metadata cache, which Obsidian keeps in step with the files. */
  readFrontmatter(path: string): Promise<Frontmatter | null> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    const frontmatter = file ? this.app.metadataCache.getFileCache(file)?.frontmatter : undefined;
    return Promise.resolve(frontmatter ? { ...frontmatter } : null);
  }

  exists(path: string): Promise<boolean> {
    return Promise.resolve(this.app.vault.getAbstractFileByPath(normalizePath(path)) !== null);
  }

  async create(path: string, body: string): Promise<void> {
    const target = normalizePath(path);
    await this.ensureParent(target);
    await this.app.vault.create(target, body);
  }

  async writeBinary(path: string, data: Uint8Array): Promise<void> {
    const target = normalizePath(path);
    const buffer = data.slice().buffer;
    const existing = this.app.vault.getFileByPath(target);
    if (existing) {
      await this.app.vault.modifyBinary(existing, buffer);
      return;
    }
    await this.ensureParent(target);
    await this.app.vault.createBinary(target, buffer);
  }

  private async ensureParent(target: string): Promise<void> {
    const parent = target.includes("/") ? target.slice(0, target.lastIndexOf("/")) : "";
    if (parent !== "" && !this.app.vault.getFolderByPath(parent)) {
      await this.app.vault.createFolder(parent);
    }
  }

  /** Through the file manager, so Obsidian updates links to the note (if the user allows it). */
  async rename(from: string, to: string): Promise<void> {
    const file = this.app.vault.getFileByPath(normalizePath(from));
    if (!file) throw new Error(`ClearPace: note not found: ${from}`);
    const target = normalizePath(to);
    await this.ensureParent(target);
    await this.app.fileManager.renameFile(file, target);
  }

  async readBody(path: string): Promise<string | null> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (!file) return null;
    const text = await this.app.vault.cachedRead(file);
    const end = this.app.metadataCache.getFileCache(file)?.frontmatterPosition?.end.offset;
    return end === undefined ? text : text.slice(end).replace(/^\r?\n/, "");
  }

  async trash(path: string): Promise<void> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (!file) throw new Error(`ClearPace: note not found: ${path}`);
    await this.app.fileManager.trashFile(file);
  }

  async updateFrontmatter(path: string, edit: (frontmatter: Frontmatter) => void): Promise<void> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (!file) throw new Error(`ClearPace: note not found: ${path}`);
    await this.app.fileManager.processFrontMatter(file, edit);
  }
}
