import { type ActivityNote, type LapSummary, parseFitActivity } from "@clearpace/core";
import type { App } from "obsidian";

interface Cached {
  readonly mtime: number;
  readonly laps: readonly LapSummary[] | undefined;
}

/**
 * Laps of an activity, read from the original FIT file kept next to its note (D-002). GPX
 * files have no laps, and without a kept original there is nothing to read.
 */
export class LapsReader {
  private readonly cache = new Map<string, Cached>();

  constructor(private readonly app: App) {}

  async laps(notePath: string, note: ActivityNote): Promise<readonly LapSummary[] | undefined> {
    if (!note.source_file?.toLowerCase().endsWith(".fit")) return undefined;
    const folder = notePath.slice(0, notePath.lastIndexOf("/") + 1);
    const file = this.app.vault.getFileByPath(folder + note.source_file);
    if (!file) return undefined;
    const cached = this.cache.get(file.path);
    if (cached?.mtime === file.stat.mtime) return cached.laps;
    let laps: readonly LapSummary[] | undefined;
    try {
      laps = (await parseFitActivity(new Uint8Array(await this.app.vault.readBinary(file)))).laps;
    } catch {
      // An unreadable original only costs the chart; the note's laps table is still there.
      laps = undefined;
    }
    this.cache.set(file.path, { mtime: file.stat.mtime, laps });
    return laps;
  }
}
