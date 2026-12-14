import { ItemView, type WorkspaceLeaf } from "obsidian";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type ClearPacePlugin from "@/main";
import { importFolder } from "@/settings/settings";
import { TrainingPanel } from "./TrainingPanel";

export const VIEW_TYPE_TRAINING = "clearpace-training";
export const VIEW_ICON = "footprints";

export class TrainingView extends ItemView {
  private root: Root | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: ClearPacePlugin
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_TRAINING;
  }

  getDisplayText(): string {
    return this.plugin.t("view.title");
  }

  getIcon(): string {
    return VIEW_ICON;
  }

  async onOpen(): Promise<void> {
    this.root = createRoot(this.contentEl);
    this.render();
  }

  /** Re-renders with current settings, for example after the root folder changes. */
  render(): void {
    this.root?.render(
      <StrictMode>
        <TrainingPanel
          state={this.plugin.indexState}
          importFolder={importFolder(this.plugin.settings)}
          onImport={() => this.plugin.importer.pickFiles()}
          hasSources={this.plugin.sources.connected().length > 0}
          onConnect={() => this.plugin.openConnect()}
          onSync={() => void this.plugin.sources.syncAll()}
          t={this.plugin.t}
          onOpen={(path) => void this.app.workspace.openLinkText(path, "", false)}
          onKeep={(id) => void this.plugin.keepPlan(id)}
          onRecalculate={(planId) => this.plugin.recalculate(planId)}
          onNewPlan={() => this.plugin.openNewPlan()}
          onEdit={(path) => this.plugin.editSession(path)}
        />
      </StrictMode>
    );
  }

  async onClose(): Promise<void> {
    this.root?.unmount();
    this.root = null;
  }
}
