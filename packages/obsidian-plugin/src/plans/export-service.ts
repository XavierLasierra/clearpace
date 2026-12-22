import { exportWorkouts, isWorkoutExport, joinPath, watchFolder } from "@clearpace/core";
import { TFile } from "obsidian";
import { localToday } from "@/local-date";
import type ClearPacePlugin from "@/main";
import { ExportModal } from "./export-modal";

/** Writes the coming sessions as workout files to copy to a watch (TSK-021). */
export class ExportService {
  private running = false;

  constructor(private readonly plugin: ClearPacePlugin) {}

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const { plugin } = this;
    try {
      const index = await plugin.readyIndex();
      const result = exportWorkouts(
        index.plans().map(([, plan]) => plan),
        index.sessions(),
        localToday()
      );
      const folder = watchFolder(plugin.layout);
      for (const { name, bytes } of result.files) {
        await plugin.store.writeBinary(joinPath(folder, name), bytes);
      }
      await this.clearOld(folder, new Set(result.files.map((f) => f.name)));
      if (result.workouts > 0) new ExportModal(plugin.app, plugin, folder, result).open();
      else plugin.notify(this.nothing(result.skipped), "long");
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      plugin.notify(plugin.t("export.failed", { reason }), "long");
    } finally {
      this.running = false;
    }
  }

  /** Trashes files of earlier exports, so the folder holds only what the watch should get. */
  private async clearOld(folder: string, current: ReadonlySet<string>): Promise<void> {
    const { vault, fileManager } = this.plugin.app;
    const old = (vault.getFolderByPath(folder)?.children ?? []).filter(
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
