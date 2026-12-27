import type { GeneratedPlan } from "@clearpace/core";
import type { App } from "obsidian";
import type { ReactNode } from "react";
import type ClearPacePlugin from "@/main";
import { ReactModal } from "@/react/mount";
import { type NewPlanDefaults, NewPlanForm, type RecentRace } from "./NewPlanForm";

/** Hosts the React "New plan" form. */
export class NewPlanModal extends ReactModal {
  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly defaults: NewPlanDefaults,
    private readonly create: (plan: GeneratedPlan, race: RecentRace) => Promise<string | undefined>
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.plugin.t("plan-new.title"));
    this.modalEl.addClass("clearpace-new-plan-modal");
    super.onOpen();
  }

  protected content(): ReactNode {
    return (
      <NewPlanForm
        defaults={this.defaults}
        t={this.plugin.t}
        onCreate={async (plan, race) => {
          const error = await this.create(plan, race);
          if (error === undefined) this.close();
          return error;
        }}
      />
    );
  }
}
