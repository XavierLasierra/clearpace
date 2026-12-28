import type { Frontmatter, NoteIndex } from "@clearpace/core";
import { VaultStore } from "@/adapters/vault-store";

const POLL_MS = 50;
const MAX_WAIT_MS = 3000;

/**
 * Obsidian reads a note's properties again a moment after a write. An AI app writes and reads
 * faster than that, so this store answers with what it wrote and can wait for Obsidian.
 */
export class SettlingStore extends VaultStore {
  /** Frontmatter written per path; null for a note that is gone. */
  private readonly written = new Map<string, Frontmatter | null>();

  async readFrontmatter(path: string): Promise<Frontmatter | null> {
    const written = this.written.get(path);
    return written === undefined ? super.readFrontmatter(path) : written && { ...written };
  }

  async updateFrontmatter(path: string, edit: (frontmatter: Frontmatter) => void): Promise<void> {
    await super.updateFrontmatter(path, (frontmatter) => {
      edit(frontmatter);
      this.written.set(path, { ...frontmatter });
    });
  }

  async rename(from: string, to: string): Promise<void> {
    const frontmatter = await this.readFrontmatter(from);
    await super.rename(from, to);
    this.written.set(from, null);
    this.written.set(to, frontmatter ?? {});
  }

  async trash(path: string): Promise<void> {
    await super.trash(path);
    this.written.set(path, null);
  }

  /** Waits until Obsidian has read what was written, then brings the index up to date. */
  async settle(index: NoteIndex): Promise<void> {
    const deadline = Date.now() + MAX_WAIT_MS;
    for (const [path, frontmatter] of [...this.written]) {
      while (Date.now() < deadline && !(await this.isRead(path, frontmatter))) {
        await new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
      }
      if (this.written.get(path) !== frontmatter) continue; // written again while waiting
      this.written.delete(path);
      if (frontmatter === null) index.remove(path);
      else await index.refresh(path);
    }
  }

  private async isRead(path: string, frontmatter: Frontmatter | null): Promise<boolean> {
    if (frontmatter === null) return !(await this.exists(path));
    return JSON.stringify(await super.readFrontmatter(path)) === JSON.stringify(frontmatter);
  }
}
