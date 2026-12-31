import { ItemView, type WorkspaceLeaf } from "obsidian";
import type ClearPacePlugin from "@/main";
import { PreactMount } from "@/preact/mount";
import { importFolder, profileRace } from "@/settings/settings";
import { TrainingPanel } from "./TrainingPanel";

export const VIEW_TYPE_TRAINING = "clearpace-training";
export const VIEW_ICON = "footprints";

export class TrainingView extends ItemView {
  private readonly mount = new PreactMount(this.contentEl);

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
    this.render();
  }

  /** Re-renders with current settings, for example after the root folder changes. */
  render(): void {
    this.mount.render(
      <TrainingPanel
        state={this.plugin.indexState}
        importFolder={importFolder(this.plugin.settings)}
        onImport={() => this.plugin.importer.pickFiles()}
        onExport={() => void this.plugin.exporter.open()}
        onDismissExport={() => void this.plugin.exporter.dismissReminder()}
        hasSources={this.plugin.sources.connected().length > 0}
        onConnect={() => this.plugin.openConnect()}
        onSync={() => void this.plugin.sources.syncAll()}
        actions={this.plugin.viewActions()}
        onKeep={(id) => void this.plugin.keepPlan(id)}
        onRecalculate={(planId) => this.plugin.recalculate(planId)}
        onNewPlan={() => this.plugin.openNewPlan()}
        race={profileRace(this.plugin.settings)}
        onFillProfile={() => void this.plugin.profile.fillProfile()}
        onRetry={() => void this.plugin.index.rebuild()}
      />
    );
  }

  async onClose(): Promise<void> {
    this.mount.unmount();
  }
}
