import type { App } from "obsidian";
import type { ReactNode } from "react";
import type ClearPacePlugin from "@/main";
import { ReactModal } from "@/react/mount";
import { ViewProvider } from "@/react/view-context";
import { WorkoutBuilder, type WorkoutBuilderProps } from "./WorkoutBuilder";

/** Hosts the workout builder; it closes once a save succeeds. */
export class WorkoutBuilderModal extends ReactModal {
  constructor(
    app: App,
    private readonly plugin: ClearPacePlugin,
    private readonly title: string,
    private readonly props: Omit<WorkoutBuilderProps, "onCancel">
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.title);
    this.modalEl.addClass("clearpace-builder-modal");
    super.onOpen();
  }

  protected content(): ReactNode {
    return (
      <ViewProvider value={this.plugin.viewActions()}>
        <WorkoutBuilder
          {...this.props}
          onSave={async (steps, meta) => {
            const error = await this.props.onSave(steps, meta);
            if (error === undefined) this.close();
            return error;
          }}
          onCancel={() => this.close()}
        />
      </ViewProvider>
    );
  }
}
