import {
  type ActivityFile,
  errorMessage,
  importActivityFiles,
  type ImportOutcome,
  unfinishedFiles,
} from "@clearpace/core";
import { debounce, Platform, type TAbstractFile, TFile } from "obsidian";
import { dailyNoteOption } from "@/daily-notes";
import type ClearPacePlugin from "@/main";
import { importFolder, profileFrom } from "@/settings/settings";

const ACTIVITY_EXTENSIONS = ["fit", "gpx", "zip"];
const WATCH_DELAY_MS = 1500;

/** Imports activity files picked by the user or dropped into the watched Import folder. */
export class ImportService {
  private readonly pending = new Set<string>();
  private readonly flushWatched = debounce(
    () => void this.importWatched().catch((error: unknown) => this.fail(error)),
    WATCH_DELAY_MS,
    true
  );

  constructor(private readonly plugin: ClearPacePlugin) {}

  /** Opens the system file picker; ZIP covers Garmin downloads and exports. */
  pickFiles(): void {
    const input = createEl("input", {
      type: "file",
      // iOS greys out files whose type it does not know, so mobile gets no filter.
      attr: Platform.isMobile ? { multiple: "" } : { multiple: "", accept: ".fit,.gpx,.zip" },
    });
    input.addEventListener("change", () => {
      const files = Array.from(input.files ?? []);
      void Promise.all(
        files.map(async (file) => ({
          name: file.name,
          bytes: new Uint8Array(await file.arrayBuffer()),
        }))
      )
        .then((read) => this.run(read))
        .catch((error: unknown) => this.fail(error));
    });
    input.click();
  }

  /** Queues a file if it sits in the Import folder; for files created or moved there, and start-up. */
  watch(file: TAbstractFile): void {
    if (!(file instanceof TFile) || !this.isWatched(file)) return;
    this.pending.add(file.path);
    this.flushWatched();
  }

  scanWatchedFolder(): void {
    const folder = this.plugin.app.vault.getFolderByPath(importFolder(this.plugin.settings));
    for (const child of folder?.children ?? []) this.watch(child);
  }

  private isWatched(file: TFile): boolean {
    return (
      file.parent?.path === importFolder(this.plugin.settings) &&
      ACTIVITY_EXTENSIONS.includes(file.extension.toLowerCase())
    );
  }

  private async importWatched(): Promise<void> {
    const { vault, fileManager } = this.plugin.app;
    const files = [...this.pending].flatMap((path) => {
      const file = vault.getFileByPath(path);
      return file ? [file] : [];
    });
    this.pending.clear();
    if (files.length === 0) return;

    const read = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        bytes: new Uint8Array(await vault.readBinary(file)),
      }))
    );
    const outcomes = await this.run(read);
    // Failed files stay in the Import folder so the user can see them; the rest are done.
    const unfinished = unfinishedFiles(outcomes);
    for (const file of files) {
      if (!unfinished.has(file.name)) await fileManager.trashFile(file);
    }
  }

  private async run(files: ActivityFile[]): Promise<ImportOutcome[]> {
    if (files.length === 0) return [];
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const outcomes = await importActivityFiles(
      {
        store: plugin.store,
        layout: plugin.layout,
        index,
        t: plugin.t,
        keepOriginal: plugin.settings.keepOriginal,
        profile: profileFrom(plugin.settings),
        ...dailyNoteOption(plugin.app),
      },
      files
    );
    this.report(outcomes);
    if (outcomes.some((o) => o.status === "imported")) plugin.matcher.schedule();
    return outcomes;
  }

  private fail(error: unknown): void {
    const reason = errorMessage(error);
    this.plugin.notify(this.plugin.t("import.failed", { reason }), "long");
  }

  report(outcomes: readonly ImportOutcome[]): void {
    const { t } = this.plugin;
    const count = (status: ImportOutcome["status"]) =>
      outcomes.filter((o) => o.status === status).length;
    const lines = [
      t("import.summary", {
        imported: count("imported"),
        duplicates: count("duplicate"),
        skipped: count("not-running"),
        failed: count("failed") + count("empty"),
      }),
      ...outcomes.flatMap((o) => {
        if (o.status !== "failed" && o.status !== "empty") return [];
        const reason = o.status === "failed" ? o.reason : t("import.empty-archive");
        return [t("import.failed-file", { file: o.file, reason })];
      }),
    ];
    this.plugin.notify(lines.join("\n"), "long");
  }
}
