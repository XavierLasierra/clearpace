import type { NoteIndex } from "@clearpace/core";
import { type App, MarkdownRenderChild, Modal } from "obsidian";
import { type ReactNode, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type ClearPacePlugin from "@/main";
import { type ViewActions, ViewProvider } from "./view-context";

/** A React root inside an Obsidian element, rendered in StrictMode. */
export class ReactMount {
  private root: Root | null = null;

  constructor(private readonly el: HTMLElement) {}

  render(node: ReactNode): void {
    this.root ??= createRoot(this.el);
    this.root.render(<StrictMode>{node}</StrictMode>);
  }

  unmount(): void {
    this.root?.unmount();
    this.root = null;
  }
}

/** A modal whose content is React: rendered on open, unmounted on close. */
export abstract class ReactModal extends Modal {
  private readonly mount: ReactMount;

  constructor(app: App) {
    super(app);
    this.mount = new ReactMount(this.contentEl);
  }

  protected abstract content(): ReactNode;

  onOpen(): void {
    this.mount.render(this.content());
  }

  onClose(): void {
    this.mount.unmount();
    this.contentEl.empty();
  }
}

/**
 * A code block drawn from the note index, as the cards at the top of ClearPace notes are. It
 * redraws whenever the index changes, so a link, edit or import shows at once.
 */
export abstract class IndexBlock extends MarkdownRenderChild {
  private readonly mount: ReactMount;
  private unsubscribe: () => void = () => undefined;
  private live = false;
  private readonly actions: ViewActions;

  constructor(
    containerEl: HTMLElement,
    protected readonly plugin: ClearPacePlugin,
    protected readonly notePath: string
  ) {
    super(containerEl);
    this.mount = new ReactMount(containerEl);
    this.actions = plugin.viewActions(notePath);
  }

  /** What to draw for the note as the index has it now; null when it is not such a note. */
  protected abstract content(index: NoteIndex): ReactNode;

  onload(): void {
    this.live = true;
    this.unsubscribe = this.plugin.indexState.subscribe(() => void this.update());
    void this.update();
  }

  onunload(): void {
    this.live = false;
    this.unsubscribe();
    this.mount.unmount();
  }

  protected async update(): Promise<void> {
    const index = await this.plugin.readyIndex();
    if (this.live) {
      const content = this.content(index) ?? (
        <p className="clearpace-panel__muted">{this.plugin.t("card.unavailable")}</p>
      );
      this.mount.render(<ViewProvider value={this.actions}>{content}</ViewProvider>);
    }
  }
}
