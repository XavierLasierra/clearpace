import {
  doneTotal,
  type ActivityNote,
  type CalendarEntry,
  type CalendarPlan,
  formatKm,
  isRun,
  isStrength,
  type MessageKey,
  metres,
  ruleFindingMessage,
  type SessionNote,
  type Translate,
  type WeekSession,
  type WeekVolume,
  SECONDS_PER_MINUTE,
} from "@clearpace/core";
import type { PlanFinding } from "@/state/index-state";
import { useView } from "@/react/view-context";
import { IconButton } from "./IconButton";
import { showDate } from "@/date-format";

/** Rows shared by the Week, List and Month views. */

export const STATUS_LABEL: Record<SessionNote["status"], MessageKey> = {
  planned: "week.status.planned",
  done: "week.status.done",
  partial: "week.status.partial",
  skipped: "week.status.skipped",
};

/** Plan stripes cycle through this many colours (see styles.css). */
const PLAN_COLOURS = 4;

export function planStripe(color: number): string {
  return `clearpace-stripe ${planColor(color)}`;
}

/** Sets `--clearpace-plan` to the plan's colour, for any mark that shows it. */
export function planColor(color: number): string {
  return `clearpace-plan--${color % PLAN_COLOURS}`;
}

/** The stripe class of a plan, or nothing when only one plan is on screen. */
export function stripeClass(
  planId: string | undefined,
  plans: readonly CalendarPlan[]
): string | undefined {
  if (planId === undefined || plans.length < 2) return undefined;
  const plan = plans.find((p) => p.id === planId);
  return plan ? planStripe(plan.color) : undefined;
}

interface EntryListProps {
  entries: readonly CalendarEntry[];
  /** False where the day is already shown, as in the week grid. */
  showDay?: boolean;
  /** Plans on screen, for the stripe that tells them apart. */
  plans: readonly CalendarPlan[];
}

/** Sessions and unplanned runs as rows, in the order given. */
export function EntryList({ entries, showDay = true, plans }: EntryListProps) {
  return (
    <ul className="clearpace-week__sessions">
      {entries.map((e) =>
        e.kind === "session" ? (
          <SessionRow
            key={e.path}
            item={e}
            stripe={stripeClass(e.session.plan, plans)}
            showDay={showDay}
          />
        ) : (
          <RunRow key={e.path} path={e.path} activity={e.activity} showDay={showDay} />
        )
      )}
    </ul>
  );
}

interface SessionRowProps {
  item: WeekSession;
  stripe?: string | undefined;
  showDay?: boolean;
}

/** What a row measures: minutes for strength, km for a run; what was done, else the target. */
function sessionAmount(item: WeekSession, t: Translate): string {
  const { session } = item;
  const done = doneTotal(item);
  if (isStrength(session)) {
    const s = done?.duration_s ?? session.target_duration_s;
    return s === undefined
      ? ""
      : t("rows.minutes", { minutes: Math.round(s / SECONDS_PER_MINUTE) });
  }
  const m = done?.distance_m ?? session.target_distance_m;
  return m === undefined ? "" : formatKm(metres(m));
}

export function activityAmount(activity: ActivityNote, t: Translate): string {
  return isRun(activity)
    ? formatKm(metres(activity.distance_m))
    : t("rows.minutes", { minutes: Math.round(activity.duration_s / SECONDS_PER_MINUTE) });
}

/** The name of an activity no session claims. */
export function unplannedName(activity: ActivityNote, t: Translate): string {
  return t(isRun(activity) ? "run.unplanned" : "run.unplanned-strength");
}

function SessionRow({ item, stripe, showDay = true }: SessionRowProps) {
  const { t, open, edit } = useView();
  const { path, session, status } = item;
  const day = showDate(session.date, "day");
  const km = sessionAmount(item, t);
  const label = t("week.row-label", {
    day,
    title: session.title,
    km,
    status: t(STATUS_LABEL[status]),
  });
  return (
    <li className={stripe}>
      <button
        type="button"
        className="clearpace-week__row"
        aria-label={label}
        onClick={() => open(path)}
      >
        {showDay && <span className="clearpace-week__day">{day}</span>}
        <span className="clearpace-week__name">{session.title}</span>
        <span className="clearpace-week__km">{km}</span>
        <StatusChip status={status} />
      </button>
      <IconButton
        icon="pencil"
        label={t("session-edit.open", { title: session.title })}
        onClick={() => edit(path)}
      />
    </li>
  );
}

interface RunRowProps {
  path: string;
  activity: ActivityNote;
  showDay?: boolean;
}

function RunRow({ path, activity, showDay = true }: RunRowProps) {
  const { t, open } = useView();
  const day = showDate(activity.date, "day");
  const amount = activityAmount(activity, t);
  const name = unplannedName(activity, t);
  return (
    <li>
      <button
        type="button"
        className="clearpace-week__row"
        aria-label={t("run.row-label", { day, name, amount })}
        onClick={() => open(path)}
      >
        {showDay && <span className="clearpace-week__day">{day}</span>}
        <span className="clearpace-week__name">{name}</span>
        <span className="clearpace-week__km">{amount}</span>
        <StatusChip status="run" />
      </button>
    </li>
  );
}

/** "8.0 km run of 30.0 km", or only what was run in a week without planned distance. */
export function volumeText(volume: WeekVolume, t: Translate): string {
  const done = formatKm(metres(volume.actual_distance_m));
  return volume.planned_distance_m > 0
    ? t("plan-view.volume", { done, planned: formatKm(metres(volume.planned_distance_m)) })
    : t("plan-view.volume-unplanned", { done });
}

/** A session's status, or "run" for an unplanned run, as a word as well as a colour. */
export function StatusChip({ status }: { status: SessionNote["status"] | "run" }) {
  const { t } = useView();
  return (
    <span className={`clearpace-status clearpace-status--${status}`}>
      {t(status === "run" ? "run.status" : STATUS_LABEL[status])}
    </span>
  );
}

interface FindingListProps {
  findings: readonly PlanFinding[];
  plans: readonly CalendarPlan[];
}

/** A week's safety-rule warnings, each with its level and reason. */
export function FindingList({ findings, plans }: FindingListProps) {
  const { t } = useView();
  return (
    <ul className="clearpace-plan-week__findings">
      {findings.map((finding, n) => {
        const { level, reason } = ruleFindingMessage(finding);
        return (
          <li
            key={`${finding.plan}-${finding.rule}-${n}`}
            className={stripeClass(finding.plan, plans)}
          >
            {t("rule.message", {
              level: t(level.key, level.vars),
              reason: t(reason.key, reason.vars),
            })}
          </li>
        );
      })}
    </ul>
  );
}
