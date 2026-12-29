import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { plan, session, activity } from "../testing/fixtures";
import type { WeekAlert } from "./alerts";
import type { CurrentWeek } from "./current-week";
import { weeklyReviewBody } from "./weekly-review";

const week: CurrentWeek = {
  planPath: "CP/Plans/hm/Half 2027.md",
  plan: { ...plan, name: "Half | 2027" },
  week: {
    week_start: "2026-12-14",
    planned_distance_m: 18000,
    planned_duration_s: 0,
    actual_distance_m: 10100,
    actual_duration_s: 0,
    sessions: { planned: 1, done: 1, partial: 0, skipped: 0 },
    activities: 1,
  },
  sessions: [
    {
      path: "CP/Plans/hm/2026-12-15 Easy 10 km.md",
      session: { ...session, date: "2026-12-15", title: "Easy | 10 km", target_distance_m: 10000 },
      status: "done",
      activity: { ...activity, distance_m: 10100 },
    },
    {
      path: "CP/Plans/hm/2026-12-18 Long.md",
      session: { ...session, date: "2026-12-18", title: "Long", target_distance_m: 8000 },
      status: "planned",
    },
  ],
  unplanned: 0,
};

describe("weeklyReviewBody", () => {
  const t = createTranslator();

  it("tables planned against done, escaping pipes, and leaves room for how it felt", () => {
    const body = weeklyReviewBody(week, undefined, t);
    expect(body).toContain("Week 2026-12-14 to 2026-12-20 of [[CP/Plans/hm/Half 2027|Half 2027]].");
    expect(body).toContain(
      "| 2026-12-15 | [[CP/Plans/hm/2026-12-15 Easy 10 km\\|Easy 10 km]] | 10.0 km | 10.1 km | Done |"
    );
    expect(body).toContain(
      "| 2026-12-18 | [[CP/Plans/hm/2026-12-18 Long\\|Long]] | 8.0 km |  | Planned |"
    );
    expect(body).toContain("Run 10.1 km of 18.0 km planned.");
    expect(body).toContain("No open alerts this week");
    expect(body.trimEnd().endsWith("## How it felt")).toBe(true);
  });

  it("shows the distance of all of a session's runs", () => {
    const [first] = week.sessions;
    const extras = [{ ...activity, distance_m: 2000 }];
    const body = weeklyReviewBody({ ...week, sessions: [{ ...first!, extras }] }, undefined, t);
    expect(body).toContain("| 10.0 km | 12.1 km | Done |");
  });

  it("shows the share of easy running and an easy session run too hard", () => {
    const [first] = week.sessions;
    const body = weeklyReviewBody(
      { ...week, sessions: [{ ...first!, harder: true }] },
      undefined,
      t,
      { planned: 0.8, done: 0.7 }
    );
    expect(body).toContain("| 10.1 km | Harder than planned |");
    expect(body).toContain("Easy running 70%, planned 80%");
  });

  it("shows strength in minutes", () => {
    const strength: CurrentWeek["sessions"][number] = {
      path: "CP/Plans/hm/2026-12-16 Strength.md",
      session: {
        ...session,
        type: "strength",
        title: "Strength",
        target_distance_m: undefined,
        target_duration_s: 2400,
      },
      status: "done",
      activity: { ...activity, sport: "strength", distance_m: 0, duration_s: 2100 },
    };
    const body = weeklyReviewBody({ ...week, sessions: [strength] }, undefined, t);
    expect(body).toContain("| 40 min | 35 min | Done |");
  });

  it("keeps link brackets and anchors in titles out of the link", () => {
    const odd: CurrentWeek = {
      ...week,
      sessions: [
        { ...week.sessions[1]!, session: { ...week.sessions[1]!.session, title: "Long ]] #1 ^x" } },
      ],
    };
    expect(weeklyReviewBody(odd, undefined, t)).toContain(
      "[[CP/Plans/hm/2026-12-18 Long\\|Long 1 x]]"
    );
  });

  it("lists the week's alert reasons and the load ratio", () => {
    const alert: WeekAlert = {
      week_start: "2026-12-14",
      level: "low",
      signals: [{ kind: "extra", level: "low", key: "alert.extra", vars: { count: 2 } }],
      acwr: 1.4,
    };
    const body = weeklyReviewBody(week, alert, t);
    expect(body).toContain("Low alert, week of 2026-12-14");
    expect(body).toContain("- Runs outside the plan this week: 2.");
    expect(body).toContain("Load ratio, last 7 days against the 21 days before: 1.4.");
    expect(body).not.toContain("{");
  });
});
