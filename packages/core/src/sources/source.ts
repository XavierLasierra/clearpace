import type { ImportContext, ImportOutcome } from "../activities/import";
import type { Http } from "../garmin/http";
import type { MessageKey } from "../i18n/translator";

export type SourceErrorKind = "unauthorized" | "rate-limited" | "server" | "network" | "unexpected";

/** A service refused or failed a request; `kind` picks the message the user sees. */
export class SourceError extends Error {
  constructor(
    readonly kind: SourceErrorKind,
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export interface SourceLink {
  readonly label: MessageKey;
  readonly url: string;
}

export interface SourceStep {
  readonly text: MessageKey;
  readonly links?: readonly SourceLink[];
}

export interface SourceSyncResult {
  readonly outcomes: readonly ImportOutcome[];
  /** Date (YYYY-MM-DD) to pass back as `lastSync` next time. */
  readonly syncedThrough: string;
}

/**
 * A service runs can come from, set up with a key the user creates (D-019). Its runs go
 * through the file import, so duplicates and notes behave as for imported files.
 */
export interface ActivitySource {
  readonly id: string;
  readonly name: MessageKey;
  /** One line on what the service brings. */
  readonly blurb: MessageKey;
  /** How to get the key, in order. */
  readonly steps: readonly SourceStep[];
  /** Key lifetimes the service offers, in days; absent when keys do not expire. */
  readonly expiryChoicesDays?: readonly number[];
  /** Checks the key with the service; throws SourceError when it is refused. */
  verify(http: Http, secret: string): Promise<void>;
  sync(
    http: Http,
    secret: string,
    context: ImportContext,
    lastSync?: string
  ): Promise<SourceSyncResult>;
}
