import {
  doneTotal,
  addDays,
  type CalendarEntry,
  type CalendarPlan,
  formatKm,
  isSession,
  isStrength,
  metres,
  type SessionNote,
  shownStatus,
  STATUS_LABEL,
  weekStart,
  DAYS_PER_WEEK,
} from "@clearpace/core";
import { moment } from "obsidian";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import type { PlanFinding } from "@/state/index-state";
import { activityAmount, EntryList, FindingList, stripeClass, unplannedName } from "./rows";
import { useView } from "@/react/view-context";
import { PeriodNav } from "./controls";
import { showDate } from "@/date-format";

/** Markers drawn in one day; more show as "+". */
const MAX_MARKERS = 3;
const MARKER: Record<SessionNote["status"], string> = {
  planned: "○",
  done: "✓",
  partial: "◐",
  skipped: "✕",
};
const RUN_MARKER = "•";
const RACE_MARKER = "⚑";

type Selection = { kind: "day"; date: string } | { kind: "week"; start: string };

interface MonthViewProps {
  plans: readonly CalendarPlan[];
  /** The entries the filters let through. */
  entries: readonly CalendarEntry[];
  findings: readonly PlanFinding[];
  today: string;
  /** The month shown, YYYY-MM; the panel keeps it so the filters can follow it. */
  month: string;
  onMonth: (month: string) => void;
}

/** A month of sessions and runs; the chosen day's rows, or a week's warnings, show below. */
export function MonthView({ plans, entries, findings, today, month, onMonth }: MonthViewProps) {
  const { t } = useView();
  const titleId = useId();
  const [selected, setSelected] = useState<Selection>({ kind: "day", date: today });
  const cells = useRef(new Map<string, HTMLButtonElement>());
  const [focusNext, setFocusNext] = useState(false);

  const first = `${month}-01`;
  const last = moment(first).endOf("month").format("YYYY-MM-DD");
  const weeks: string[] = [];
  for (let start = weekStart(first); start <= last; start = addDays(start, DAYS_PER_WEEK)) {
    weeks.push(start);
  }
  const byDate = new Map<string, CalendarEntry[]>();
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const dayEntries = (date: string) => byDate.get(date) ?? [];
  const focusDate =
    selected.kind === "day" && selected.date.startsWith(month) ? selected.date : first;

  useEffect(() => {
    if (!focusNext) return;
    cells.current.get(focusDate)?.focus();
    setFocusNext(false);
  }, [focusNext, focusDate]);

  const selectDay = (date: string, focus = false) => {
    setSelected({ kind: "day", date });
    onMonth(date.slice(0, 7));
    setFocusNext(focus);
  };
  const shiftMonth = (by: number) => {
    const next = moment(first).add(by, "month").format("YYYY-MM");
    onMonth(next);
    setSelected({ kind: "day", date: `${next}-01` });
  };
  const onKey = (event: KeyboardEvent, date: string) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -DAYS_PER_WEEK, ArrowDown: DAYS_PER_WEEK }[
      event.key
    ];
    if (by === undefined) return;
    event.preventDefault();
    selectDay(addDays(date, by), true);
  };

  const label = (date: string) => {
    const items = dayEntries(date).map((e) =>
      isSession(e)
        ? `${e.session.title}, ${t(STATUS_LABEL[shownStatus(e)])}`
        : `${unplannedName(e.activity, t)}, ${activityAmount(e.activity, t)}`
    );
    return t("month.day-label", {
      day: showDate(date, "weekdayDayMonth"),
      items: items.length > 0 ? items.join("; ") : t("month.day-nothing"),
    });
  };
  const hasFindings = weeks.some((start) => findings.some((f) => f.week_start === start));

  return (
    <section className="clearpace-month" aria-labelledby={titleId}>
      <PeriodNav
        title={showDate(first, "month")}
        titleId={titleId}
        previousLabel={t("month.previous")}
        nextLabel={t("month.next")}
        onPrevious={() => shiftMonth(-1)}
        onNext={() => shiftMonth(1)}
        todayLabel={t("month.today")}
        onToday={() => selectDay(today)}
      />
      <table
        className="clearpace-month__grid"
        aria-label={t("month.grid", { month: showDate(first, "month") })}
      >
        <thead>
          <tr>
            {Array.from({ length: DAYS_PER_WEEK }, (_, d) => {
              const day = moment(weeks[0]).add(d, "day");
              return (
                <th key={d} scope="col" abbr={day.format("dddd")}>
                  {day.format("dd")}
                </th>
              );
            })}
            {hasFindings && <th scope="col" aria-hidden="true" />}
          </tr>
        </thead>
        <tbody>
          {weeks.map((start) => {
            const weekFindings = findings.filter((f) => f.week_start === start);
            return (
              <tr key={start}>
                {Array.from({ length: DAYS_PER_WEEK }, (_, d) => {
                  const date = addDays(start, d);
                  const items = dayEntries(date);
                  const isSelected = selected.kind === "day" && selected.date === date;
                  const classes = [
                    "clearpace-month__day",
                    date.startsWith(month) ? "" : "clearpace-month__day--outside",
                    date === today ? "clearpace-month__day--today" : "",
                  ].join(" ");
                  return (
                    <td key={date}>
                      <button
                        type="button"
                        ref={(el) => {
                          if (el) cells.current.set(date, el);
                          else cells.current.delete(date);
                        }}
                        className={classes}
                        tabIndex={date === focusDate ? 0 : -1}
                        aria-label={label(date)}
                        aria-pressed={isSelected}
                        onClick={() => selectDay(date)}
                        onKeyDown={(e) => onKey(e, date)}
                      >
                        <span className="clearpace-month__date" aria-hidden="true">
                          {Number(date.slice(8))}
                        </span>
                        <span className="clearpace-month__markers" aria-hidden="true">
                          {items.slice(0, MAX_MARKERS).map((e) => (
                            <span key={e.path} className={markerClass(e, plans)}>
                              {marker(e)}
                            </span>
                          ))}
                          {items.length > MAX_MARKERS && "+"}
                        </span>
                        <span className="clearpace-month__km" aria-hidden="true">
                          {dayKm(items)}
                        </span>
                      </button>
                    </td>
                  );
                })}
                {hasFindings && (
                  <td>
                    {weekFindings.length > 0 && (
                      <button
                        type="button"
                        className="clearpace-month__warning"
                        aria-pressed={selected.kind === "week" && selected.start === start}
                        aria-label={t("month.week-warnings", {
                          date: showDate(start, "dayMonth"),
                          count: weekFindings.length,
                        })}
                        onClick={() => setSelected({ kind: "week", start })}
                      >
                        ⚠
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="clearpace-month__legend">{t("month.legend")}</p>
      <div className="clearpace-month__details" aria-live="polite">
        {selected.kind === "day" ? (
          <>
            <h4 className="clearpace-month__details-title">
              {showDate(selected.date, "longDate")}
            </h4>
            {dayEntries(selected.date).length === 0 ? (
              <p className="clearpace-panel__muted">{t("month.nothing")}</p>
            ) : (
              <EntryList entries={dayEntries(selected.date)} plans={plans} />
            )}
          </>
        ) : (
          <>
            <h4 className="clearpace-month__details-title">
              {t("month.week-title", { date: showDate(selected.start, "dayMonth") })}
            </h4>
            <FindingList
              findings={findings.filter((f) => f.week_start === selected.start)}
              plans={plans}
            />
          </>
        )}
      </div>
    </section>
  );
}

function markerClass(entry: CalendarEntry, plans: readonly CalendarPlan[]): string {
  if (!isSession(entry)) return "clearpace-marker clearpace-marker--run";
  const stripe = stripeClass(entry.session.plan, plans);
  return `clearpace-marker clearpace-marker--${entry.status}${stripe ? ` ${stripe}` : ""}`;
}

function marker(entry: CalendarEntry): string {
  if (!isSession(entry)) return RUN_MARKER;
  if (entry.session.type === "race") return RACE_MARKER;
  return MARKER[entry.status];
}

/** Distance of the day: what was run, or what is planned where nothing was. Strength has none. */
function dayKm(entries: readonly CalendarEntry[]): string {
  const total = entries.reduce((sum, e) => {
    if (!isSession(e)) return sum + e.activity.distance_m;
    if (isStrength(e.session)) return sum;
    return sum + (doneTotal(e)?.distance_m ?? e.session.target_distance_m ?? 0);
  }, 0);
  return total > 0 ? formatKm(metres(total)) : "";
}
