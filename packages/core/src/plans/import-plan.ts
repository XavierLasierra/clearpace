import type { Translate } from "../i18n/translator";
import type { NoteIndex } from "../vault/note-index";
import { planNotePath, sessionNotePath, slugify, type VaultLayout } from "../vault/paths";
import type { PlanNote, SessionNote } from "../vault/schema";
import { createNote, type Store } from "../vault/store";
import type { PlanRow } from "./plan-table";
import { sessionBody } from "./write-plan";

export interface PlanDetails {
  readonly name: string;
  readonly raceDistance: PlanNote["race_distance"];
  readonly raceDate: string;
  readonly goalTime_s?: number;
  /** Wikilink target of the note the plan came from, shown in the plan note. */
  readonly source?: string;
}

export interface PlanImportResult {
  readonly planId: string;
  readonly planPath: string;
  readonly created: number;
  /** Rows whose date and title already exist in this plan; they are left as they are. */
  readonly existing: number;
}

/**
 * Turns a hand-written plan into a plan note and session notes, all marked user-authored so
 * no recalculation rewrites them (TSK-029). Importing again only adds sessions that are new.
 */
export async function importPlan(
  store: Store,
  layout: VaultLayout,
  index: NoteIndex,
  details: PlanDetails,
  rows: readonly PlanRow[],
  t: Translate
): Promise<PlanImportResult> {
  const planId = slugify(details.name);
  if (planId === "") throw new Error("The plan needs a name with letters or numbers.");

  const existingPlan = index.plans().find(([, plan]) => plan.id === planId);
  let planPath = existingPlan?.[0];
  if (!planPath) {
    const plan: PlanNote = {
      clearpace: 1,
      kind: "plan",
      id: planId,
      name: details.name,
      race_distance: details.raceDistance,
      race_date: details.raceDate,
      ...(details.goalTime_s === undefined ? {} : { goal_time_s: details.goalTime_s }),
      method: "hand-written",
      authored: "user",
    };
    const body = details.source ? `Imported from [[${details.source}]].\n` : "";
    planPath = await createNote(store, planNotePath(layout, planId, details.name), plan, body);
  }

  const known = new Set(index.sessions(planId).map(([, s]) => `${s.date} ${s.title}`));
  let created = 0;
  let existing = 0;
  for (const row of rows) {
    const key = `${row.date} ${row.title}`;
    if (known.has(key)) {
      existing++;
      continue;
    }
    const session: SessionNote = {
      clearpace: 1,
      kind: "session",
      plan: planId,
      date: row.date,
      type: row.type,
      title: row.title,
      ...(row.slot === undefined ? {} : { slot: row.slot }),
      ...(row.distance_m === undefined ? {} : { target_distance_m: row.distance_m }),
      ...(row.duration_s === undefined ? {} : { target_duration_s: row.duration_s }),
      ...(row.pace_min_s_per_km === undefined
        ? {}
        : { target_pace_min_s_per_km: row.pace_min_s_per_km }),
      ...(row.pace_max_s_per_km === undefined
        ? {}
        : { target_pace_max_s_per_km: row.pace_max_s_per_km }),
      authored: "user",
      status: "planned",
    };
    await createNote(
      store,
      sessionNotePath(layout, planId, row.date, row.title),
      session,
      sessionBody("", t)
    );
    known.add(key);
    created++;
  }
  return { planId, planPath, created, existing };
}
