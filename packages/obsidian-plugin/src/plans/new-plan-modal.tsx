import type { GeneratedPlan } from "@clearpace/core";
import { type App, Modal } from "obsidian";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type ClearPacePlugin from "@/main";
import { type NewPlanDefaults, NewPlanForm } from "./NewPlanForm";

/** Hosts the React "New plan" form. */
export class NewPlanModal extends Modal {
  private root: Root | null = null;

  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly defaults: NewPlanDefaults,
    private readonly create: (plan: GeneratedPlan) => Promise<string | undefined>
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.plugin.t("plan-new.title"));
    this.modalEl.addClass("clearpace-new-plan-modal");
    this.root = createRoot(this.contentEl);
    this.root.render(
      <StrictMode>
        <NewPlanForm
          defaults={this.defaults}
          t={this.plugin.t}
          onCreate={async (plan) => {
            const error = await this.create(plan);
            if (error === undefined) this.close();
            return error;
          }}
        />
      </StrictMode>
    );
  }

  onClose(): void {
    this.root?.unmount();
    this.root = null;
    this.contentEl.empty();
  }
}
