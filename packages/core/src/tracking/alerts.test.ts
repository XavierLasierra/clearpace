import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { trainingPaces } from "../paces/vdot";
import { session, activity } from "../testing/fixtures";
import type { SessionNote, ActivityNote } from "../vault/schema";
import { type AlertInput, weekAlert } from "./alerts";
import { matchActivities } from "./match";
import type { Entry } from "./links";

const WEEK = "2026-12-14";
const PLAN = session.plan;

let n = 0;
const s = (date: string, changes: Partial<SessionNote> = {}): Entry<SessionNote> => [
  `CP/Plans/${PLAN}/${date} ${++n}.md`,
  { ...session, date, type: "easy", target_distance_m: 10000, ...changes },
];
const w = (date: string, km: number, changes: Partial<ActivityNote> = {}): Entry<ActivityNote> => {
  const { session: _link, ...rest } = activity;
  return [
    `CP/Activities/${date} ${++n}.md`,
    { ...rest, date, distance_m: km * 1000, pace_s_per_km: 330, hr_avg_bpm: 140, ...changes },
  ];
};

function alert(
  sessions: Entry<SessionNote>[],
  activities: Entry<ActivityNote>[],
  extra: Partial<AlertInput> = {},
  today = "2026-12-21"
) {
  const match = matchActivities({ sessions, activities, planIds: new Set([PLAN]), today });
  return weekAlert({ match, activities, today, ...extra }, WEEK);
}
const kinds = (a: ReturnType<typeof weekAlert>) => a.signals.map((x) => [x.kind, x.level]);

describe("weekAlert", () => {
  it("is quiet when the week went to plan", () => {
    const a = alert([s("2026-12-15")], [w("2026-12-08", 10), w("2026-12-15", 10)]);
    expect(a.level).toBeUndefined();
    expect(a.signals).toEqual([]);
  });

  it("does not call a warm-up next to its session's run an extra run", () => {
    const at = (time: string) => ({ start: `2026-12-15T${time}+01:00`, duration_s: 1200 });
    const a = alert(
      [s("2026-12-15")],
      [w("2026-12-15", 10, at("08:00:00")), w("2026-12-15", 1, at("07:30:00"))]
    );
    expect(kinds(a)).not.toContainEqual(["extra", expect.anything()]);
  });

  it("grades a single-run spike against the longest run of 30 days", () => {
    const history = [w("2026-11-20", 10)];
    expect(kinds(alert([s("2026-12-15")], [...history, w("2026-12-15", 11.5)]))).toContainEqual([
      "spike",
      "low",
    ]);
    expect(
      kinds(
        alert([s("2026-12-15", { target_distance_m: 14000 })], [...history, w("2026-12-15", 14)])
      )
    ).toContainEqual(["spike", "medium"]);
    const big = alert(
      [s("2026-12-15", { target_distance_m: 21000 })],
      [...history, w("2026-12-15", 21)]
    );
    expect(big.level).toBe("high");
  });

  it("ignores runs older than 30 days for the spike", () => {
    const a = alert([s("2026-12-15")], [w("2026-11-01", 5), w("2026-12-15", 10)]);
    expect(kinds(a)).not.toContainEqual(["spike", expect.anything()]);
  });

  it("flags volume above plan and a ramp from last week", () => {
    const a = alert(
      [s("2026-12-15")],
      [w("2026-12-08", 10), w("2026-12-15", 10), w("2026-12-17", 4.5)]
    );
    expect(kinds(a)).toEqual(
      expect.arrayContaining([
        ["volume", "medium"],
        ["ramp", "low"],
        ["extra", "low"],
      ])
    );
  });

  it("flags easy runs done too hard without counting them again as hard runs", () => {
    const paces = trainingPaces(50).value;
    const fast = { pace_s_per_km: 255 }; // threshold pace at VDOT 50
    const a = alert(
      [s("2026-12-15"), s("2026-12-17")],
      [w("2026-12-08", 20), w("2026-12-15", 10, fast), w("2026-12-17", 10, fast)],
      { paces }
    );
    expect(kinds(a)).toEqual([["intensity", "medium"]]);
    expect(a.level).toBe("medium");
  });

  it("flags more hard runs than planned", () => {
    const paces = trainingPaces(50).value;
    const a = alert(
      [s("2026-12-15", { type: "threshold" })],
      [
        w("2026-12-08", 20),
        w("2026-12-15", 10, { pace_s_per_km: 255 }),
        w("2026-12-17", 8, { pace_s_per_km: 250 }),
      ],
      { paces }
    );
    expect(a.signals.find((x) => x.key === "alert.intensity.hard")?.vars).toEqual({
      done: 2,
      planned: 1,
    });
  });

  it("makes a high alert from medium signals of two different kinds", () => {
    const paces = trainingPaces(50).value;
    const fast = { pace_s_per_km: 255 };
    const a = alert(
      [s("2026-12-15"), s("2026-12-17")],
      [
        w("2026-12-01", 20),
        w("2026-12-08", 30),
        w("2026-12-15", 15, fast),
        w("2026-12-17", 15, fast),
      ],
      { paces }
    );
    expect(kinds(a)).toEqual(
      expect.arrayContaining([
        ["intensity", "medium"],
        ["volume", "medium"],
      ])
    );
    expect(a.level).toBe("high");
  });

  it("counts only the largest spike of the week", () => {
    const a = alert(
      [
        s("2026-12-15", { target_distance_m: 14000 }),
        s("2026-12-17", { target_distance_m: 21000 }),
      ],
      [w("2026-11-20", 10), w("2026-12-15", 14), w("2026-12-17", 21)]
    );
    expect(a.signals.filter((x) => x.kind === "spike")).toHaveLength(1);
    // 14 km is +40% on 10 km; 21 km is +50% on the 14 km two days before it.
    expect(a.signals.find((x) => x.kind === "spike")?.vars.percent).toBe(50);
  });

  it("does not count sessions not yet due as missed", () => {
    const a = alert(
      [s("2026-12-08"), s("2026-12-10"), s("2026-12-15"), s("2026-12-17")],
      [w("2026-12-08", 2)],
      {},
      "2026-12-15"
    );
    expect(a.signals.filter((x) => x.kind === "missed")).toEqual([]);
  });

  it("ignores runs from before the plan as extra", () => {
    const a = alert([s("2026-12-17")], [w("2026-12-15", 5), w("2026-12-17", 10)]);
    expect(a.signals.map((x) => x.kind)).not.toContain("extra");
  });

  it("is quiet about runs from before the plan, however hard or long", () => {
    const paces = trainingPaces(50).value;
    const before = [
      w("2026-12-01", 10),
      w("2026-12-08", 10),
      w("2026-12-15", 25, { pace_s_per_km: 250 }),
    ];
    expect(alert([s("2026-12-21")], before, { paces }).signals).toEqual([]);
    // The plan starts midweek: only the run after its first session is compared with it.
    const midweek = alert([s("2026-12-17")], [...before, w("2026-12-17", 10)], { paces });
    expect(kinds(midweek)).toEqual([["ramp", "low"]]);
  });

  it("uses threshold heart rate when there are no paces", () => {
    const a = alert(
      [s("2026-12-15")],
      [w("2026-12-08", 10), w("2026-12-15", 10, { hr_avg_bpm: 175 })],
      {
        hrThresholdBpm: 170,
      }
    );
    expect(kinds(a)).toContainEqual(["intensity", "low"]);
  });

  it("flags missed sessions, the long run, and a two-week shortfall", () => {
    const a = alert(
      [
        s("2026-12-08"),
        s("2026-12-10"),
        s("2026-12-15"),
        s("2026-12-16"),
        s("2026-12-19", { type: "long" }),
      ],
      [w("2026-12-08", 4), w("2026-12-15", 4)]
    );
    expect(kinds(a)).toEqual(
      expect.arrayContaining([
        ["missed", "low"],
        ["missed", "medium"],
      ])
    );
    expect(a.signals.find((x) => x.level === "low" && x.kind === "missed")?.key).toBe(
      "alert.missed.long"
    );
  });

  it("reports ACWR as information without raising the level", () => {
    const loads = ["2026-11-23", "2026-11-30", "2026-12-07"].map((d) => w(d, 10, { load: 50 }));
    const a = alert([s("2026-12-15")], [...loads, w("2026-12-15", 10, { load: 200 })]);
    // 200 this week against 150 over the 21 days before: 50 a week.
    expect(a.acwr).toBe(4);
    expect(a.signals.map((x) => x.kind)).not.toContain("acwr");
  });

  it("explains every signal with all placeholders filled", () => {
    const t = createTranslator();
    const a = alert(
      [s("2026-12-15"), s("2026-12-16"), s("2026-12-19", { type: "long" })],
      [w("2026-11-20", 5), w("2026-12-08", 20), w("2026-12-15", 12, { hr_avg_bpm: 180 })],
      { paces: trainingPaces(50).value, hrThresholdBpm: 170 }
    );
    expect(a.signals.length).toBeGreaterThan(1);
    for (const signal of a.signals) expect(t(signal.key, signal.vars)).not.toContain("{");
  });
});
