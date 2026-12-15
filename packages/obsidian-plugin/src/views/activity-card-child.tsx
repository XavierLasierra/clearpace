import { activityCard, linkReader } from "@clearpace/core";
import { MarkdownRenderChild } from "obsidian";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FitDetail } from "@/activities/fit-reader";
import type ClearPacePlugin from "@/main";
import { ActivityCard } from "./ActivityCard";

/**
 * Draws the card where an activity note has its `clearpace-activity` block, and redraws it
 * when the index changes, so linking or unlinking shows at once.
 */
export class ActivityCardChild extends MarkdownRenderChild {
  private root: Root | null = null;
  private detail: FitDetail = {};
  private unsubscribe: () => void = () => undefined;

  constructor(
    containerEl: HTMLElement,
    private readonly plugin: ClearPacePlugin,
    private readonly notePath: string
  ) {
    super(containerEl);
  }

  onload(): void {
    this.root = createRoot(this.containerEl);
    this.unsubscribe = this.plugin.indexState.subscribe(() => void this.render());
    void this.loadDetail();
  }

  onunload(): void {
    this.unsubscribe();
    this.root?.unmount();
    this.root = null;
  }

  private async loadDetail(): Promise<void> {
    const index = await this.plugin.readyIndex();
    const note = index.get(this.notePath);
    if (note?.kind === "activity") {
      this.detail = await this.plugin.fitReader.detail(this.notePath, note);
    }
    await this.render();
  }

  private async render(): Promise<void> {
    const { plugin } = this;
    const index = await plugin.readyIndex();
    const note = index.get(this.notePath);
    if (!this.root) return;
    if (note?.kind !== "activity") {
      // Copied into another note, or the note is invalid: the training view lists why.
      this.root.render(null);
      return;
    }
    const link = linkReader({
      sessions: index.sessions(),
      activities: index.activities(),
    }).session(note.session);
    const sessionPath = link.kind === "found" ? link.path : undefined;
    const session = sessionPath === undefined ? undefined : index.get(sessionPath);
    const { hrThresholdBpm, routeShape } = plugin.settings;
    const card = activityCard(
      note,
      this.detail.laps,
      session?.kind === "session" ? session : undefined,
      {
        streams: this.detail.streams,
        route: routeShape,
        ...(hrThresholdBpm > 0 ? { thresholdHr: hrThresholdBpm } : {}),
      }
    );
    this.root.render(
      <StrictMode>
        <ActivityCard
          card={card}
          t={plugin.t}
          routeTrimmed={routeShape === "trim"}
          onOpenSession={
            sessionPath === undefined
              ? undefined
              : () => void plugin.app.workspace.openLinkText(sessionPath, this.notePath, false)
          }
          onLink={() => plugin.linkActivity(this.notePath)}
        />
      </StrictMode>
    );
  }
}
