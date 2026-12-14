import type { Translate } from "../i18n/translator";
import { formatKm, metres } from "../units/units";
import type { NoteIndex } from "../vault/note-index";
import { planNotePath, sessionNotePath, type VaultLayout, wikiLink } from "../vault/paths";
import type { PlanNote, SessionNote } from "../vault/schema";
import { createNote, type Store } from "../vault/store";
import { hash53 } from "../activities/activity";
import type { GeneratedPlan, GeneratedWeek } from "./generate";
import { METHOD_NOTE_IDS, type MethodNoteId, methodNoteLink } from "./method-notes";
import type { Phase } from "./methods";

export class PlanExistsError extends Error {
  constructor(readonly planId: string) {
    super(`A plan with id "${planId}" already exists.`);
  }
}

const PHASE_NAME = {
  base: "plan.phase.base",
  build: "plan.phase.build",
  specific: "plan.phase.specific",
  taper: "plan.phase.taper",
} as const satisfies Record<Phase, string>;

/**
 * Writes a generated plan as a plan note and one session note per session, marked generated
 * (TSK-007). Never touches an existing plan: a plan with the same id throws PlanExistsError.
 */
export async function writeGeneratedPlan(
  store: Store,
  layout: VaultLayout,
  index: NoteIndex,
  plan: GeneratedPlan,
  t: Translate,
  /** Link target of the daily note for a date, when the user keeps daily notes (TSK-011). */
  dailyNote?: (date: string) => string | undefined
): Promise<{ planPath: string; created: number }> {
  const wanted = planNotePath(layout, plan.id, plan.input.name);
  if (
    index.plans().some(([, existing]) => existing.id === plan.id) ||
    (await store.exists(wanted))
  ) {
    throw new PlanExistsError(plan.id);
  }
  const { input } = plan;
  const note: PlanNote = {
    clearpace: 1,
    kind: "plan",
    id: plan.id,
    name: input.name,
    race_distance: input.raceDistance,
    race_date: input.raceDate,
    ...(input.goalTime_s === undefined ? {} : { goal_time_s: input.goalTime_s }),
    method: plan.method,
    authored: "generated",
  };
  const overview = plan.weeks.map((week, i) =>
    t("plan.body.week", {
      week: i + 1,
      phase: t(PHASE_NAME[week.phase]),
      distance: formatKm(metres(week.distance_m)),
    })
  );
  const methods = methodLinks(plan.method);
  const body = [
    t("plan.body.intro", { method: plan.method }),
    "",
    ...overview,
    "",
    t("plan.body.methods", {
      links: [...methods, methodNoteLink("safety"), methodNoteLink("disclaimer")].join(" · "),
    }),
    "",
  ].join("\n");
  // Sessions first and the plan note last: if a write fails, no plan note claims the id, so
  // generating again is not blocked.
  const created = await writeSessions(store, layout, plan, plan.weeks, t, dailyNote);
  const planPath = await createNote(store, wanted, note, body);
  return { planPath, created };
}

/**
 * Writes the sessions of `weeks` as generated session notes, each with its fingerprint, and
 * returns how many were written. Dates in `skipDates` get no session.
 */
export async function writeSessions(
  store: Store,
  layout: VaultLayout,
  plan: GeneratedPlan,
  weeks: readonly GeneratedWeek[],
  t: Translate,
  dailyNote?: (date: string) => string | undefined,
  skipDates: ReadonlySet<string> = new Set()
): Promise<number> {
  const footer = t("plan.body.methods", { links: methodLinks(plan.method).join(" · ") });
  let created = 0;
  for (const week of weeks) {
    for (const s of week.sessions) {
      if (skipDates.has(s.date)) continue;
      const title = t(s.title.key, s.title.vars);
      const fields: SessionNote = {
        clearpace: 1,
        kind: "session",
        plan: plan.id,
        date: s.date,
        type: s.type,
        title,
        target_distance_m: s.distance_m,
        ...(s.pace_s_per_km
          ? {
              target_pace_min_s_per_km: Math.round(s.pace_s_per_km[0]),
              target_pace_max_s_per_km: Math.round(s.pace_s_per_km[1]),
            }
          : {}),
        authored: "generated",
        status: "planned",
      };
      const why = s.why.map((w) => t(w.key, w.vars)).join(" ");
      const daily = dailyNote?.(s.date);
      const dailyLine =
        daily === undefined ? "" : `\n${t("daily.link", { link: wikiLink(daily) })}\n`;
      const body = `${why}\n\n${footer}\n${dailyLine}`;
      const session = { ...fields, fingerprint: sessionFingerprint(fields, body) };
      await createNote(store, sessionNotePath(layout, plan.id, s.date, title), session, body);
      created++;
    }
  }
  return created;
}

/**
 * Hash of what a generated session says: its date, type, title, targets and body. Status,
 * links and the fingerprint itself are left out, since matching changes them.
 */
export function sessionFingerprint(session: SessionNote, body: string): string {
  const fields = [
    session.date,
    session.type,
    session.title,
    session.target_distance_m ?? null,
    session.target_duration_s ?? null,
    session.target_pace_min_s_per_km ?? null,
    session.target_pace_max_s_per_km ?? null,
  ];
  return hash53(`${JSON.stringify(fields)}\n${body.trim()}`);
}

/** Links to the notes of the plan's methods ("block, polarized, vdot"), in that order. */
function methodLinks(method: string): string[] {
  const ids = method.split(",").map((id) => id.trim());
  return ids
    .filter((id): id is MethodNoteId => (METHOD_NOTE_IDS as readonly string[]).includes(id))
    .map(methodNoteLink);
}
