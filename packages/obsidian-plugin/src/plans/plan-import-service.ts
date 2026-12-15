import { importPlan, type PlanTable, parsePlanTable } from "@clearpace/core";
import { type TFile } from "obsidian";
import type ClearPacePlugin from "@/main";
import { PlanImportModal, type PlanImportDetails } from "./plan-import-modal";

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
      this.plugin.notify(
        t("plan-import.empty", { reason: table.errors[0]?.message ?? "" }),
        "long"
      );
      return;
    }
    new PlanImportModal(this.plugin.app, this.plugin, file.basename, (details) => {
      void this.finish(file, details, table).catch((error: unknown) => {
        this.plugin.notify(
          t("plan-import.failed", {
            reason: error instanceof Error ? error.message : String(error),
          }),
          "long"
        );
      });
    }).open();
  }

  private async finish(file: TFile, details: PlanImportDetails, table: PlanTable): Promise<void> {
    const { plugin } = this;
    const result = await importPlan(
      plugin.store,
      plugin.layout,
      await plugin.readyIndex(),
      { ...details, source: file.basename },
      table.rows,
      plugin.t
    );
    const lines = [
      plugin.t("plan-import.done", { created: result.created, existing: result.existing }),
      ...table.errors
        .slice(0, MAX_ERRORS_SHOWN)
        .map((e) => plugin.t("plan-import.row-error", { line: e.line, message: e.message })),
    ];
    plugin.notify(lines.join("\n"), "long");
    if (result.created > 0) plugin.matcher.schedule();
  }
}
