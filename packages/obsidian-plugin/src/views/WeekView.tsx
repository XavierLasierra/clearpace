import {
  type ActivityNote,
  addDays,
  type CalendarEntry,
  type CalendarPlan,
  calendarWeeks,
  entrySlot,
  intensitySplit,
  isSession,
  SESSION_SLOTS,
  splitText,
  weekStart,
  DAYS_PER_WEEK,
} from "@clearpace/core";
import { useId, useState } from "react";
import { PeriodNav } from "./controls";
import type { PlanFinding } from "@/state/index-state";
import { EntryList, FindingList, volumeText } from "./rows";
import { useView } from "@/react/view-context";
import { showDate } from "@/date-format";

const SLOT_LABEL = { morning: "slot.morning", afternoon: "slot.afternoon" } as const;

interface WeekViewProps {
  plans: readonly CalendarPlan[];
  entries: readonly CalendarEntry[];
  runs: readonly ActivityNote[];
  findings: readonly PlanFinding[];
  today: string;
}

/** One week, a row per day split into morning and afternoon, with its distance run and planned. */
export function WeekView({ plans, entries, runs, findings, today }: WeekViewProps) {
  const { t } = useView();
  const titleId = useId();
  const [start, setStart] = useState(() => weekStart(today));
  const end = addDays(start, DAYS_PER_WEEK - 1);
  const [week] = calendarWeeks(
    entries,
    entries.filter(isSession).map((e) => ({ ...e.session, status: e.status })),
    runs,
    start,
    end
  );
  const shown = week?.entries ?? [];
  const easy = splitText(
    intensitySplit(
      shown.filter(isSession),
      shown.filter((e) => !isSession(e))
    ),
    t
  );
  const weekFindings = findings.filter((f) => f.week_start === start);
  const onScreen = plans.filter((p) => shown.some((e) => isSession(e) && e.session.plan === p.id));

  return (
    <section className="clearpace-week" aria-labelledby={titleId}>
      <PeriodNav
        title={t("week-view.title", { date: showDate(start, "dayMonth") })}
        titleId={titleId}
        previousLabel={t("week-view.previous")}
        nextLabel={t("week-view.next")}
        onPrevious={() => setStart(addDays(start, -DAYS_PER_WEEK))}
        onNext={() => setStart(addDays(start, DAYS_PER_WEEK))}
        todayLabel={t("week-view.this-week")}
        onToday={() => setStart(weekStart(today))}
      />
      {week && <p className="clearpace-panel__summary">{volumeText(week.volume, t)}</p>}
      {easy && <p className="clearpace-panel__muted">{easy}</p>}
      {weekFindings.length > 0 && <FindingList findings={weekFindings} plans={onScreen} />}
      <table className="clearpace-week-grid" aria-label={t("week-view.grid")}>
        <thead>
          <tr>
            <th scope="col">{t("week-view.day")}</th>
            {SESSION_SLOTS.map((slot) => (
              <th key={slot} scope="col">
                {t(SLOT_LABEL[slot])}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: DAYS_PER_WEEK }, (_, d) => {
            const date = addDays(start, d);
            const day = shown.filter((e) => e.date === date);
            return (
              <tr
                key={date}
                className={date === today ? "clearpace-week-grid__today" : undefined}
                aria-current={date === today ? "date" : undefined}
              >
                <th scope="row">{showDate(date, "day")}</th>
                {SESSION_SLOTS.map((slot) => {
                  const inSlot = day.filter((e) => entrySlot(e) === slot);
                  return (
                    <td key={slot}>
                      {inSlot.length > 0 && (
                        <EntryList entries={inSlot} showDay={false} plans={onScreen} />
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
