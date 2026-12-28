/** Long enough to talk a change over, short enough that the plan has not moved on. */
export const PREVIEW_LIFETIME_MS = 10 * 60 * 1000;
const MAX_PREVIEWS = 20;

/** Changes shown to an AI app and not written yet. In memory only: a restart forgets them. */
export class Previews<T> {
  private readonly pending = new Map<string, { readonly change: T; readonly expires: number }>();
  private count = 0;

  constructor(private readonly now: () => number) {}

  add(change: T): string {
    const now = this.now();
    for (const [id, { expires }] of this.pending) if (expires <= now) this.pending.delete(id);
    const oldest = this.pending.keys().next();
    if (this.pending.size >= MAX_PREVIEWS && !oldest.done) this.pending.delete(oldest.value);
    // The time keeps an id from before a restart from naming a new change.
    const id = `change-${now.toString(36)}-${++this.count}`;
    this.pending.set(id, { change, expires: now + PREVIEW_LIFETIME_MS });
    return id;
  }

  /** The change, once: undefined when it is unknown, used or expired. */
  take(id: string): T | undefined {
    const found = this.pending.get(id);
    this.pending.delete(id);
    return found && found.expires > this.now() ? found.change : undefined;
  }
}
