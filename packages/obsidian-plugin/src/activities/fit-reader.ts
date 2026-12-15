import {
  type ActivityNote,
  type ActivityStreams,
  type LapSummary,
  parseFitDetail,
} from "@clearpace/core";
import type { App } from "obsidian";

/** What the card draws from the original file. */
export interface FitDetail {
  readonly laps?: readonly LapSummary[];
  readonly streams?: ActivityStreams;
}

interface Cached {
  readonly mtime: number;
  readonly detail: FitDetail;
}

/** Notes opened recently keep their parsed file; a long session does not hold every run. */
const MAX_CACHED = 20;

/**
 * Laps and per-second streams of an activity, read once from the original FIT file kept next
 * to its note (D-002). GPX files are not read: without a kept FIT there is nothing to draw.
 */
export class FitReader {
  private readonly cache = new Map<string, Cached>();

  constructor(private readonly app: App) {}

  async detail(notePath: string, note: ActivityNote): Promise<FitDetail> {
    if (!note.source_file?.toLowerCase().endsWith(".fit")) return {};
    const folder = notePath.slice(0, notePath.lastIndexOf("/") + 1);
    const file = this.app.vault.getFileByPath(folder + note.source_file);
    if (!file) return {};
    const cached = this.cache.get(file.path);
    if (cached?.mtime === file.stat.mtime) {
      // Re-insert so the map's order stays least recently used first.
      this.cache.delete(file.path);
      this.cache.set(file.path, cached);
      return cached.detail;
    }
    let detail: FitDetail;
    try {
      const parsed = await parseFitDetail(new Uint8Array(await this.app.vault.readBinary(file)));
      detail = {
        laps: parsed.activity.laps,
        ...(parsed.streams ? { streams: parsed.streams } : {}),
      };
    } catch {
      // An unreadable original only costs the charts; the note's laps table is still there.
      detail = {};
    }
    this.cache.delete(file.path);
    this.cache.set(file.path, { mtime: file.stat.mtime, detail });
    const oldest = this.cache.keys().next();
    if (this.cache.size > MAX_CACHED && !oldest.done) this.cache.delete(oldest.value);
    return detail;
  }
}
