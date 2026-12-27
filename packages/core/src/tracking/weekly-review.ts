import type { IntensitySplit } from "./intensity";
import { doneTotal } from "./session-runs";
import type { MessageKey, Translate, Vars } from "../i18n/translator";
import { formatKm, metres, SECONDS_PER_MINUTE } from "../units/units";
import { wikiLink } from "../vault/paths";
import { isStrength, type SessionNote } from "../vault/schema";
import type { WeekAlert } from "./alerts";
import type { CurrentWeek, WeekSession } from "./current-week";
import { addDays } from "./dates";

export type ShownStatus = SessionNote["status"] | "harder";

export const STATUS_LABEL: Record<ShownStatus, MessageKey> = {
  planned: "week.status.planned",
  done: "week.status.done",
  partial: "week.status.partial",
  skipped: "week.status.skipped",
  harder: "week.status.harder",
};

/** A finished easy session that was run too hard says so; a partial one stays partial. */
export const shownStatus = ({ status, harder }: WeekSession): ShownStatus =>
  status === "done" && harder ? "harder" : status;

/** "Easy running 78%, planned 82%", or the half that is known; undefined without either. */
export function splitText({ planned, done }: IntensitySplit, t: Translate): string | undefined {
  const vars: Vars = { done: percent(done), planned: percent(planned) };
  if (done !== undefined) {
    return t(planned === undefined ? "intensity.done" : "intensity.split", vars);
  }
  return planned === undefined ? undefined : t("intensity.planned", vars);
}

const percent = (share = 0): number => Math.round(share * 100);

const LAST_DAY_OFFSET = 6;
const LEVEL: Record<NonNullable<WeekAlert["level"]>, MessageKey> = {
  low: "alert.title.low",
  medium: "alert.title.medium",
  high: "alert.title.high",
};

/**
 * The body of a weekly review note: planned against done per session, the week's
 * totals, its alert with every reason, and a free section for how it felt.
 */
export function weeklyReviewBody(
  week: CurrentWeek,
  alert: WeekAlert | undefined,
  t: Translate,
  split: IntensitySplit = {}
): string {
  const { week: volume, sessions } = week;
  const km = (m: number) => formatKm(metres(m));
  const amount = (session: SessionNote, distance_m?: number, duration_s?: number) =>
    isStrength(session) || distance_m === undefined
      ? duration_s === undefined
        ? ""
        : t("rows.minutes", { minutes: Math.round(duration_s / SECONDS_PER_MINUTE) })
      : km(distance_m);
  const easy = splitText(split, t);
  const lines = [
    t("review.intro", {
      plan: wikiLink(week.planPath, week.plan.name),
      from: volume.week_start,
      to: addDays(volume.week_start, LAST_DAY_OFFSET),
    }),
    "",
    `## ${t("review.sessions")}`,
    "",
    `| ${t("review.col.date")} | ${t("review.col.session")} | ${t("review.col.planned")} | ${t("review.col.done")} | ${t("review.col.status")} |`,
    "| --- | --- | --- | --- | --- |",
    ...sessions.map((s) => {
      const { session } = s;
      const done = doneTotal(s);
      const planned = amount(session, session.target_distance_m, session.target_duration_s);
      return `| ${session.date} | ${tableLink(s.path, session.title)} | ${planned} | ${amount(session, done?.distance_m, done?.duration_s)} | ${t(STATUS_LABEL[shownStatus(s)])} |`;
    }),
    "",
    t("review.totals", {
      done: km(volume.actual_distance_m),
      planned: km(volume.planned_distance_m),
      unplanned: week.unplanned,
    }),
    ...(easy === undefined ? [] : ["", easy]),
    "",
    `## ${t("review.alerts")}`,
    "",
    ...(alert?.level === undefined
      ? [t("review.no-alerts")]
      : [
          t(LEVEL[alert.level], { week: volume.week_start }),
          "",
          ...alert.signals.map((signal) => `- ${t(signal.key, signal.vars)}`),
        ]),
    ...(alert?.acwr === undefined ? [] : ["", t("alert.acwr", { acwr: alert.acwr })]),
    "",
    `## ${t("review.felt")}`,
    "",
    "",
  ];
  return lines.join("\n");
}

/** A wikilink inside a table cell: its alias pipe escaped so it does not split the row. */
function tableLink(path: string, title: string): string {
  const link = wikiLink(path, title);
  const pipe = link.lastIndexOf("|");
  return `${link.slice(0, pipe)}\\|${link.slice(pipe + 1)}`;
}
