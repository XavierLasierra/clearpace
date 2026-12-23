import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import type { ActivityNote, SessionNote } from "../vault/schema";
import { SESSION_CARD, sessionCard, withSessionCard } from "./session-card";
import { sessionBody, sessionFingerprint } from "./write-plan";

const t = createTranslator();
const session: SessionNote = {
  clearpace: 1,
  kind: "session",
  plan: "spring-10k",
  date: "2027-02-02",
  type: "intervals",
  title: "Intervals 10.0 km",
  slot: "morning",
  target_distance_m: 10_000,
  target_pace_min_s_per_km: 250,
  target_pace_max_s_per_km: 260,
  steps: [
    { kind: "warmup", distance_m: 2000, pace_min_s_per_km: 330, pace_max_s_per_km: 360 },
    {
      repeat: 5,
      steps: [
        { kind: "run", distance_m: 1000, pace_min_s_per_km: 250, pace_max_s_per_km: 260 },
        { kind: "recover", duration_s: 90 },
      ],
    },
    { kind: "cooldown" },
  ],
  authored: "generated",
  status: "planned",
};

describe("sessionCard", () => {
  it("shows the session's type, targets and steps", () => {
    const card = sessionCard(session, [], t);
    expect(card).toMatchObject({
      title: "Intervals 10.0 km",
      type: "session-type.intervals",
      slot: "morning",
      status: "planned",
      target: "10.0 km",
      pace: "4:10–4:20 /km",
    });
    expect(card.workout?.rows).toEqual([
      { kind: "warmup", label: "Warm-up", detail: "2.0 km · 5:30–6:00 /km" },
      {
        repeat: 5,
        steps: [
          { kind: "run", label: "Run", detail: "1.0 km · 4:10–4:20 /km" },
          { kind: "recover", label: "Recover", detail: "1:30" },
        ],
      },
      { kind: "cooldown", label: "Cool-down", detail: "Until lap button" },
    ]);
    expect(card.workout?.bars).toHaveLength(12);
    expect(card.workout?.total).toMatch(
      /^\d+\.\d km · about [\d:]+, plus steps until the lap button$/
    );
    expect(card.done).toBeUndefined();
  });

  it("writes short distances in metres and heart rate targets in bpm", () => {
    const card = sessionCard(
      { ...session, steps: [{ kind: "run", distance_m: 400, hr_min_bpm: 150, hr_max_bpm: 165 }] },
      [],
      t
    );
    expect(card.workout?.rows[0]).toMatchObject({ detail: "400 m · 150–165 bpm" });
  });

  it("has no workout without steps, and shows what was done once linked", () => {
    const activity: ActivityNote = {
      clearpace: 1,
      kind: "activity",
      date: "2027-02-02",
      distance_m: 10_120,
      duration_s: 2940,
      pace_s_per_km: 290.5,
      origin: "fit",
      source_id: "a1",
    };
    const { steps: _, ...plain } = session;
    const card = sessionCard({ ...plain, status: "done" }, [["CP/run.md", activity]], t);
    expect(card.workout).toBeUndefined();
    expect(card.done).toEqual({ distance: "10.1 km", time: "49:00", pace: "4:51 /km" });
  });
});

describe("sessionCard with several runs", () => {
  const run = (start: string, distance_m: number, duration_s: number): ActivityNote => ({
    clearpace: 1,
    kind: "activity",
    date: "2027-02-02",
    start: `2027-02-02T${start}+01:00`,
    distance_m,
    duration_s,
    pace_s_per_km: (duration_s / distance_m) * 1000,
    origin: "fit",
    source_id: start,
  });

  it("shows the total, then each run in the order it was run", () => {
    const runs = [
      ["CP/race.md", run("10:00:00", 5000, 1200)],
      ["CP/cool-down.md", run("10:40:00", 1000, 360)],
      ["CP/warm-up.md", run("09:30:00", 2000, 720)],
    ] as const;
    expect(sessionCard(session, runs, t).done).toEqual({
      distance: "8.0 km",
      time: "38:00",
      runs: [
        { path: "CP/warm-up.md", distance: "2.0 km", time: "12:00", pace: "6:00 /km" },
        { path: "CP/race.md", distance: "5.0 km", time: "20:00", pace: "4:00 /km" },
        { path: "CP/cool-down.md", distance: "1.0 km", time: "6:00", pace: "6:00 /km" },
      ],
    });
  });

  it("leaves a strength workout linked by hand out of a run's total", () => {
    const gym: ActivityNote = { ...run("11:00:00", 0, 1800), sport: "strength" };
    const runs = [
      ["CP/race.md", run("10:00:00", 5000, 1200)],
      ["CP/gym.md", gym],
    ] as const;
    expect(sessionCard(session, runs, t).done).toEqual({
      distance: "5.0 km",
      time: "20:00",
      pace: "4:00 /km",
    });
  });
});

describe("session note body", () => {
  const OLD_BODY = "Intervals at 4:10.\n\nMethods: [[Block]]\n";

  it("opens with the card and ends with an empty Notes section", () => {
    const body = sessionBody("Why.\n", t);
    expect(body).toBe(
      `## Workout\n\n\`\`\`${SESSION_CARD.name}\n${SESSION_CARD.text}\n\`\`\`\n\nWhy.\n\n## Notes\n\n`
    );
  });

  it("adds the card to an older note once", () => {
    const once = withSessionCard(OLD_BODY, t);
    expect(once).toMatch(/^## Workout\n\n```clearpace-session\n/);
    expect(once).toContain(OLD_BODY);
    expect(withSessionCard(once ?? "", t)).toBeUndefined();
  });

  it("keeps an older note's fingerprint when the card or an empty Notes section is added", () => {
    const before = sessionFingerprint(session, OLD_BODY);
    expect(sessionFingerprint(session, withSessionCard(OLD_BODY, t) ?? "")).toBe(before);
    expect(sessionFingerprint(session, sessionBody(OLD_BODY, t))).toBe(before);
  });

  it("changes the fingerprint once the runner writes notes", () => {
    const body = sessionBody(OLD_BODY, t);
    expect(sessionFingerprint(session, `${body}Felt strong.\n`)).not.toBe(
      sessionFingerprint(session, body)
    );
  });
});
