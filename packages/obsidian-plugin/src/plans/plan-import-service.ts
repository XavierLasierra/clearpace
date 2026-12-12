import { importPlan, joinPath, type PlanTable, parsePlanTable } from "@clearpace/core";
import { Notice, type TFile } from "obsidian";
import { VaultStore } from "@/adapters/vault-store";
import type ClearPacePlugin from "@/main";
import { PlanImportModal, type PlanImportDetails } from "./plan-import-modal";

const NOTICE_MS = 10_000;
const MAX_ERRORS_SHOWN = 5;

/** Imports a hand-written plan from a Markdown table or CSV file (TSK-029). */
export class PlanImportService {
  constructor(private readonly plugin: ClearPacePlugin) {}

  canImport(file: TFile | null): file is TFile {
    return file !== null && (file.extension === "md" || file.extension === "csv");
  }

  async start(file: TFile): Promise<void> {
    const { t } = this.plugin;
    const text = await this.plugin.app.vault.cachedRead(file);
    const table = parsePlanTable(text, file.extension === "csv" ? "csv" : "markdown");
    if (table.rows.length === 0) {
      new Notice(t("plan-import.empty", { reason: table.errors[0]?.message ?? "" }), NOTICE_MS);
      return;
    }
    new PlanImportModal(this.plugin.app, this.plugin, file.basename, (details) => {
      void this.finish(file, details, table).catch((error: unknown) => {
        new Notice(
          t("plan-import.failed", {
            reason: error instanceof Error ? error.message : String(error),
          }),
          NOTICE_MS
        );
      });
    }).open();
  }

  private async finish(file: TFile, details: PlanImportDetails, table: PlanTable): Promise<void> {
    const { plugin } = this;
    const result = await importPlan(
      new VaultStore(plugin.app),
      { root: joinPath(plugin.settings.root) },
      await plugin.readyIndex(),
      { ...details, source: file.basename },
      table.rows
    );
    const lines = [
      plugin.t("plan-import.done", { created: result.created, existing: result.existing }),
      ...table.errors
        .slice(0, MAX_ERRORS_SHOWN)
        .map((e) => plugin.t("plan-import.row-error", { line: e.line, message: e.message })),
    ];
    new Notice(lines.join("\n"), NOTICE_MS);
    if (result.created > 0) plugin.matcher.schedule();
  }
}
