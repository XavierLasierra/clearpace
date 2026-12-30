import type { Translate } from "../i18n/translator";
import { formatKm, metres } from "../units/units";
import type { NoteIndex } from "../vault/note-index";
import { planNotePath, sessionNotePath, type VaultLayout, wikiLink } from "../vault/paths";
import type { PlanNote, SessionNote } from "../vault/schema";
import { createNote, type Store } from "../vault/store";
import { hash53 } from "../activities/activity";
import { noteLink } from "../tracking/links";
import { withoutCardSection } from "../vault/card-block";
import { SESSION_CARD, sessionCardSection } from "./session-card";
import type { GeneratedPlan, GeneratedSession, GeneratedWeek } from "./generate";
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
 * Writes a generated plan as a plan note and one session note per session, marked generated.
 * Never touches an existing plan: a plan with the same id throws PlanExistsError.
 */
export async function writeGeneratedPlan(
  store: Store,
  layout: VaultLayout,
  index: NoteIndex,
  plan: GeneratedPlan,
  t: Translate,
  /** Link target of the daily note for a date, when the user keeps daily notes. */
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
    run_days: [...plan.week.run],
    long_day: plan.week.long,
    hard_days: [...plan.week.hard],
    strength_days: [...plan.week.strength],
  };
  const overview = plan.weeks.map((week, i) =>
    t("plan.body.week", {
      week: i + 1,
      phase: t(PHASE_NAME[week.phase]),
      distance: formatKm(metres(week.distance_m)),
    })
  );
  const methods = methodLinks(plan.method, t);
  const body = [
    t("plan.body.intro"),
    "",
    ...overview,
    "",
    t("plan.body.methods", {
      links: [...methods, methodNoteLink("safety", t), methodNoteLink("disclaimer", t)].join(" · "),
    }),
    "",
  ].join("\n");
  // Sessions first and the plan note last: if a write fails, no plan note claims the id, so
  // generating again is not blocked.
  const created = await writeSessions(store, layout, plan, wanted, plan.weeks, t, dailyNote);
  const planPath = await createNote(store, wanted, note, body);
  return { planPath, created };
}

/**
 * Writes the sessions of `weeks` as generated session notes, each with its fingerprint, and
 * returns how many were written, leaving out those `skip` picks.
 */
export async function writeSessions(
  store: Store,
  layout: VaultLayout,
  plan: GeneratedPlan,
  /** The plan note, which every session links to. */
  planPath: string | undefined,
  weeks: readonly GeneratedWeek[],
  t: Translate,
  dailyNote?: (date: string) => string | undefined,
  skip: (session: GeneratedSession) => boolean = () => false
): Promise<number> {
  const footer = t("plan.body.methods", { links: methodLinks(plan.method, t).join(" · ") });
  let created = 0;
  for (const week of weeks) {
    for (const s of week.sessions) {
      if (skip(s)) continue;
      const title = t(s.title.key, s.title.vars);
      const fields: SessionNote = {
        clearpace: 1,
        kind: "session",
        plan: plan.id,
        ...(planPath === undefined ? {} : { plan_note: noteLink(planPath) }),
        date: s.date,
        type: s.type,
        title,
        ...(s.slot ? { slot: s.slot } : {}),
        ...(s.duration_s === undefined
          ? { target_distance_m: s.distance_m }
          : { target_duration_s: s.duration_s }),
        ...(s.pace_s_per_km
          ? {
              target_pace_min_s_per_km: Math.round(s.pace_s_per_km[0]),
              target_pace_max_s_per_km: Math.round(s.pace_s_per_km[1]),
            }
          : {}),
        ...(s.steps ? { steps: [...s.steps] } : {}),
        authored: "generated",
        status: "planned",
      };
      const why = s.why.map((w) => t(w.key, w.vars)).join(" ");
      const daily = dailyNote?.(s.date);
      const dailyLine =
        daily === undefined ? "" : `\n${t("daily.link", { link: wikiLink(daily) })}\n`;
      const body = sessionBody(`${why}\n\n${footer}\n${dailyLine}`, t);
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
    // Appended only when set, so sessions written before slots keep their fingerprint.
    ...(session.slot === undefined ? [] : [session.slot]),
    // Likewise for steps.
    ...(session.steps === undefined ? [] : [session.steps]),
  ];
  return hash53(`${JSON.stringify(fields)}\n${fingerprintBody(body)}`);
}

/**
 * A session note's body: the card, the text ClearPace writes, then an empty Notes section that
 * is the runner's.
 */
export function sessionBody(text: string, t: Translate): string {
  return [
    ...sessionCardSection(t),
    text.replace(/\s+$/, ""),
    "",
    `## ${t("session.notes")}`,
    "",
    "",
  ].join("\n");
}

/**
 * What of a body counts as written by ClearPace. The card and an empty heading at the end (the
 * Notes section, until the runner writes in it) are left out, so adding the card to an older
 * note keeps its fingerprint and a recalculation can still replace it.
 */
function fingerprintBody(body: string): string {
  return withoutCardSection(body, SESSION_CARD)
    .replace(/\r?\n## [^\n]*\s*$/, "")
    .trim();
}

/** Links to the notes of the plan's methods ("block, polarized, fitness-score"), in that order. */
function methodLinks(method: string, t: Translate): string[] {
  const ids = method.split(",").map((id) => id.trim());
  return ids
    .filter((id): id is MethodNoteId => (METHOD_NOTE_IDS as readonly string[]).includes(id))
    .map((id) => methodNoteLink(id, t));
}
