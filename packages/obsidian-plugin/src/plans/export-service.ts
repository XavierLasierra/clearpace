import {
  errorMessage,
  type ExportRange,
  exportWorkouts,
  isWorkoutExport,
  joinPath,
  type NoteIndex,
  watchFolder,
  type WorkoutExport,
} from "@clearpace/core";
import { TFile } from "obsidian";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { ExportModal } from "./export-modal";

/** Writes the coming sessions as workout files to copy to a watch. */
export class ExportService {
  private running = false;

  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Asks how far ahead to export; says so at once when no run is left to export. */
  async open(): Promise<void> {
    await this.guarded(async () => {
      const { plugin } = this;
      const index = await plugin.readyIndex();
      const all = this.build(index, "plan");
      if (all.workouts > 0) {
        new ExportModal(plugin.app, plugin, (range) => this.build(index, range)).open();
        return;
      }
      await this.clearOld(new Set());
      await this.dismissReminder();
      plugin.notify(this.nothing(all.skipped), "long");
    });
  }

  /** Writes the files from the notes as they are now; undefined when that failed. */
  async write(range: ExportRange): Promise<WorkoutExport | undefined> {
    return this.guarded(async () => {
      const { plugin } = this;
      const result = this.build(await plugin.readyIndex(), range);
      for (const { name, bytes } of result.files) {
        await plugin.store.writeBinary(joinPath(this.folder, name), bytes);
      }
      await this.clearOld(new Set(result.files.map((f) => f.name)));
      await plugin.updateSettings({ exportRange: range, lastExport: result.record });
      return result;
    });
  }

  /** No reminder about the last export; the next one starts afresh. */
  async dismissReminder(): Promise<void> {
    if (this.plugin.settings.lastExport) await this.plugin.updateSettings({ lastExport: null });
  }

  get folder(): string {
    return watchFolder(this.plugin.layout);
  }

  private build(index: NoteIndex, range: ExportRange): WorkoutExport {
    const plans = index.plans().map(([, plan]) => plan);
    return exportWorkouts(plans, index.sessions(), localToday(), range);
  }

  /** One at a time; a failure is shown to the user. */
  private async guarded<T>(work: () => Promise<T>): Promise<T | undefined> {
    if (this.running) return undefined;
    this.running = true;
    const { plugin } = this;
    try {
      return await work();
    } catch (error) {
      const reason = errorMessage(error);
      plugin.notify(plugin.t("export.failed", { reason }), "long");
      return undefined;
    } finally {
      this.running = false;
    }
  }

  /** Trashes files of earlier exports, so the folder holds only what the watch should get. */
  private async clearOld(current: ReadonlySet<string>): Promise<void> {
    const { vault, fileManager } = this.plugin.app;
    const old = (vault.getFolderByPath(this.folder)?.children ?? []).filter(
      (file) => file instanceof TFile && isWorkoutExport(file.name) && !current.has(file.name)
    );
    for (const file of old) await fileManager.trashFile(file);
  }

  private nothing(skipped: readonly string[]): string {
    const { t } = this.plugin;
    return [
      t("export.none"),
      ...(skipped.length > 0 ? [t("export.skipped", { titles: skipped.join(", ") })] : []),
    ].join("\n");
  }
}
