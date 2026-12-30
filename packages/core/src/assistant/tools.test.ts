import { describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import type { RunnerProfile } from "../paces/load";
import { generatePlan } from "../plans/generate";
import { writeGeneratedPlan } from "../plans/write-plan";
import { activity } from "../testing/fixtures";
import { MemoryStore } from "../testing/memory-store";
import { formatDuration, seconds } from "../units/units";
import { NoteIndex } from "../vault/note-index";
import type { SessionNote } from "../vault/schema";
import type { AppliedChange } from "./context";
import { Assistant, type AssistantAccess } from "./tools";

const ROOT = "Sport/CP";
const PLAN = "spring-10k";
const TODAY = "2027-02-17";
const ALL: AssistantAccess = { heartRate: true, runs: true, edit: true };
const t = createTranslator();

type Json = Record<string, unknown>;

async function setup(access: Partial<AssistantAccess> = {}, profile: RunnerProfile = { vdot: 45 }) {
  const store = new MemoryStore();
  const layout = { root: ROOT };
  const generated = generatePlan({
    name: "Spring 10K",
    raceDistance: "10k",
    raceDate: "2027-04-11",
    startDate: "2027-02-01",
    vdot: 45,
    weeklyVolume_m: 25_000,
    runningDays: 4,
    hardPerWeek: 1,
    strengthPerWeek: 1,
    intensity: "pyramidal",
  });
  const index = new NoteIndex(store, ROOT);
  await writeGeneratedPlan(store, layout, index, generated, t);
  await index.rebuild();
  const host = {
    access: { ...ALL, ...access },
    now: 1000,
    applied: [] as AppliedChange[],
    errors: [] as unknown[],
  };
  const assistant = new Assistant({
    context: () =>
      Promise.resolve({
        store,
        layout,
        t,
        today: TODAY,
        index,
        profile,
        keptAlerts: [],
        share: host.access,
        defaultIntensity: "polarized",
      }),
    access: () => host.access,
    now: () => host.now,
    applied: async (change) => {
      host.applied.push(change);
      await index.rebuild();
    },
    failed: (error) => host.errors.push(error),
  });
  const ok = async (name: string, args: unknown = {}): Promise<Json> => {
    const result = await assistant.call(name, args);
    if (!result.ok) throw new Error(result.message);
    return result.data as Json;
  };
  const refusal = async (name: string, args: unknown = {}): Promise<string> => {
    const result = await assistant.call(name, args);
    return result.ok ? "accepted" : result.message;
  };
  const sessions = () => index.sessions(PLAN);
  const upcoming = (test: (s: SessionNote) => boolean) => {
    const found = sessions().find(([, s]) => s.date > TODAY && test(s));
    if (!found) throw new Error("no such session");
    return { id: found[0].slice(ROOT.length + 1, -3), path: found[0], note: found[1] };
  };
  return { store, index, assistant, host, ok, refusal, sessions, upcoming };
}

const files = (store: MemoryStore) => JSON.stringify([...store.notes]);

describe("what AI apps can read", () => {
  /** Every private value a note can hold, each recognisable in the output. */
  async function marked(access: Partial<AssistantAccess>) {
    const all = await setup(access, { vdot: 45, hr_rest_bpm: 47, hr_threshold_bpm: 171 });
    const { store, index, upcoming } = all;
    const run = `${ROOT}/Activities/2027/2027-02-16 SECRET-RUN-NAME.md`;
    store.seed(
      run,
      {
        ...activity,
        date: "2027-02-16",
        start: "2027-02-16T07:31:00+01:00",
        distance_m: 9870,
        hr_avg_bpm: 173,
        hr_max_bpm: 191,
        load: 88.8,
        source_id: "SECRET-SOURCE",
        source_file: "[[SECRET-FILE.fit]]",
        plan_note: "[[SECRET-PLAN-LINK]]",
        home: "SECRET-USER-KEY",
      },
      "SECRET-RUN-BODY"
    );
    const easy = upcoming((s) => s.type === "easy");
    const note = store.notes.get(easy.path);
    store.seed(
      easy.path,
      {
        ...note?.frontmatter,
        steps: [{ kind: "run", duration_s: 1800, hr_min_bpm: 131, hr_max_bpm: 149 }],
        plan_note: "[[SECRET-PLAN-LINK]]",
        workout: "[[SECRET-WORKOUT-LINK]]",
        diary: "SECRET-USER-KEY",
      },
      "SECRET-NOTES"
    );
    await index.rebuild();
    const output: string[] = [];
    const record = async (name: string, args: unknown) => {
      output.push(JSON.stringify(await all.assistant.call(name, args)));
    };
    await record("get_overview", {});
    await record("get_plan", { plan: PLAN, include_steps: true });
    await record("list_runs", {});
    await record("preview_session_changes", { changes: [{ session: easy.id, skip: true }] });
    await record("preview_session_changes", { changes: [{ session: "nope", skip: true }] });
    await record("preview_recalculation", { plan: PLAN });
    await record("apply_change", { change: "nope" });
    return output.join("\n");
  }
  const HEART_RATE = /\b(47|171|173|191|88\.8|131|149)\b/;

  it("never sends note text, recording ids, files, unknown fields or the vault's folders", async () => {
    const output = await marked({});
    expect(output).not.toContain("SECRET");
    expect(output).not.toContain("Sport");
    expect(output).toContain("9.87");
  });

  it("sends heart rate only when it is shared", async () => {
    const shared = await marked({});
    for (const value of ["47", "171", "173", "191", "88.8", "131", "149"]) {
      expect(shared).toMatch(new RegExp(`\\b${value.replace(".", "\\.")}\\b`));
    }
    const hidden = await marked({ heartRate: false });
    expect(hidden).not.toMatch(HEART_RATE);
    expect(hidden).toContain('"heart_rate_target":"not shared"');
  });

  it("works alerts out from pace alone when heart rate is not shared", async () => {
    const alerts = async (heartRate: boolean) => {
      const { store, index, ok } = await setup({ heartRate }, { vdot: 45, hr_threshold_bpm: 160 });
      for (const day of ["15", "16"]) {
        store.seed(`${ROOT}/Activities/${day}.md`, {
          ...activity,
          date: `2027-02-${day}`,
          pace_s_per_km: 420,
          hr_avg_bpm: 175,
          source_id: day,
        });
      }
      await index.rebuild();
      return JSON.stringify((await ok("get_overview")).alerts);
    };
    expect(await alerts(true)).toMatch(/hard/i);
    expect(await alerts(false)).not.toMatch(/hard/i);
  });

  it("sends nothing about completed runs when they are not shared", async () => {
    const output = await marked({ runs: false });
    expect(output).not.toContain("9.87");
    expect(output).not.toMatch(/"(done|done_km|alerts|runs_outside_plan)"/);
    expect(output).toContain("This tool is not available.");
  });

  it("finds a plan's sessions in any range, however wide", async () => {
    const { ok, refusal, sessions } = await setup();
    const count = async (range: Json) => {
      const { weeks } = await ok("get_plan", { plan: PLAN, ...range });
      return (weeks as { sessions: unknown[] }[]).flatMap((week) => week.sessions).length;
    };
    expect(await count({})).toBe(sessions().length);
    expect(await count({ from: "2001-01-01", to: "2099-12-31" })).toBe(sessions().length);
    expect(await count({ from: "2099-01-01" })).toBe(0);
    expect(
      await refusal("get_plan", { plan: PLAN, from: "2027-03-02", to: "2027-03-01" })
    ).toContain("before the first");
  });

  it("pages runs, newest first", async () => {
    const { store, index, ok } = await setup();
    for (const day of ["10", "11", "12"]) {
      store.seed(`${ROOT}/Activities/${day}.md`, {
        ...activity,
        date: `2027-02-${day}`,
        source_id: day,
      });
    }
    await index.rebuild();
    const first = await ok("list_runs", { limit: 2 });
    expect(first).toMatchObject({
      total: 3,
      next_offset: 2,
      runs: [{ date: "2027-02-12" }, { date: "2027-02-11" }],
    });
    const last = await ok("list_runs", { limit: 2, offset: 2 });
    expect(last).toMatchObject({ runs: [{ date: "2027-02-10" }] });
    expect(last).not.toHaveProperty("next_offset");
  });

  it("explains each method with its sources", async () => {
    const { ok } = await setup();
    expect((await ok("explain_method", { topic: "polarized" })).text).toContain("Sources");
  });
});

describe("access", () => {
  it("offers no tool that changes plans when editing is off, nor runs one by name", async () => {
    const { assistant, refusal, store } = await setup({ edit: false });
    const names = assistant.tools().map((tool) => tool.name);
    expect(names).toEqual(["get_overview", "get_plan", "list_runs", "explain_method"]);
    const before = files(store);
    expect(await refusal("apply_change", { change: "x" })).toBe("This tool is not available.");
    expect(files(store)).toBe(before);
  });

  it("refuses to apply once editing is turned off after a preview", async () => {
    const { ok, refusal, upcoming, host } = await setup();
    const { change } = await ok("preview_session_changes", {
      changes: [{ session: upcoming((s) => s.type === "easy").id, skip: true }],
    });
    host.access = { ...ALL, edit: false };
    expect(await refusal("apply_change", { change })).toBe("This tool is not available.");
  });

  it("marks only apply_change as writing, and describes every input", async () => {
    const { assistant } = await setup();
    const tools = assistant.tools();
    expect(tools.filter((tool) => !tool.readOnly).map((tool) => tool.name)).toEqual([
      "apply_change",
    ]);
    for (const tool of tools) expect(tool.inputSchema).toMatchObject({ type: "object" });
  });

  it("keeps an unexpected error's text for the runner", async () => {
    const { store, ok, refusal, upcoming, host } = await setup();
    const { change } = await ok("preview_session_changes", {
      changes: [{ session: upcoming((s) => s.type === "easy").id, skip: true }],
    });
    store.updateFrontmatter = () => Promise.reject(new Error("SECRET /Users/me"));
    expect(await refusal("apply_change", { change })).not.toContain("SECRET");
    expect(host.errors).toHaveLength(1);
  });
});

describe("changing sessions", () => {
  it("previews without writing, then applies once", async () => {
    const { store, ok, refusal, upcoming, sessions, host } = await setup();
    const easy = upcoming((s) => s.type === "easy");
    const before = files(store);
    const preview = await ok("preview_session_changes", {
      changes: [
        {
          session: easy.id,
          steps: null,
          distance_km: 5.5,
          pace: "6:00-6:20",
          time_of_day: "morning",
        },
      ],
    });
    expect(preview).toMatchObject({
      written: false,
      changes: [{ after: { distance_km: 5.5, pace: "6:00–6:20 /km", time_of_day: "morning" } }],
    });
    expect(files(store)).toBe(before);
    expect(await ok("apply_change", { change: preview.change })).toEqual({
      written: true,
      sessions_changed: 1,
    });
    expect(sessions().find(([path]) => path === easy.path)?.[1]).toMatchObject({
      target_distance_m: 5500,
      target_pace_min_s_per_km: 360,
      authored: "user",
    });
    expect(host.applied).toEqual([{ kind: "sessions", count: 1 }]);
    expect(await refusal("apply_change", { change: preview.change })).toContain("already used");
  });

  it("warns about a safety rule the change would newly break", async () => {
    const { ok, upcoming, sessions } = await setup();
    const hard = upcoming((s) => ["threshold", "intervals", "tempo"].includes(s.type));
    const other = sessions().find(
      ([, s]) => ["threshold", "intervals", "tempo"].includes(s.type) && s.date > hard.note.date
    );
    const day = new Date(Date.parse(hard.note.date) + 86_400_000).toISOString().slice(0, 10);
    const preview = await ok("preview_session_changes", {
      changes: [{ session: other?.[0].slice(ROOT.length + 1, -3), date: day }],
    });
    expect(JSON.stringify(preview.new_warnings)).toContain("consecutive days");
  });

  it("swaps two sessions' days", async () => {
    const { ok, upcoming, sessions } = await setup();
    const a = upcoming((s) => s.type === "easy");
    const b = upcoming((s) => s.type === "long");
    const { change } = await ok("preview_session_changes", {
      changes: [{ session: a.id, swap_with: b.id }],
    });
    await ok("apply_change", { change });
    const dateOf = (title: string, date: string) =>
      sessions().some(([, s]) => s.title === title && s.date === date);
    expect(dateOf(a.note.title, b.note.date)).toBe(true);
    expect(dateOf(b.note.title, a.note.date)).toBe(true);
  });

  it("replaces steps, which set the distance", async () => {
    const { ok, upcoming } = await setup();
    const easy = upcoming((s) => s.type === "easy");
    const preview = await ok("preview_session_changes", {
      changes: [{ session: easy.id, steps: [{ kind: "run", distance_m: 7000 }] }],
    });
    expect(preview).toMatchObject({ changes: [{ after: { distance_km: 7 } }] });
  });

  it("follows the edit form's limits", async () => {
    const { refusal, upcoming } = await setup();
    const id = (type: SessionNote["type"]) => upcoming((s) => s.type === type).id;
    const stepped = upcoming((s) => s.steps !== undefined && s.type !== "race").id;
    const refuse = (change: Json) => refusal("preview_session_changes", { changes: [change] });
    expect(await refuse({ session: id("race"), skip: true })).toContain("goal race");
    expect(await refuse({ session: id("race"), date: "2027-04-10" })).toContain("goal race");
    expect(await refuse({ session: id("easy"), swap_with: id("race") })).toContain("goal race");
    expect(await refuse({ session: id("strength"), distance_km: 5 })).toContain("strength");
    expect(await refuse({ session: stepped, distance_km: 5 })).toContain("steps");
    expect(await refuse({ session: id("easy"), date: "2027-02-30" })).toContain("YYYY-MM-DD");
    expect(await refuse({ session: id("easy") })).toContain("Nothing changes");
    const { note } = upcoming((s) => s.type === "easy" && s.target_pace_min_s_per_km !== undefined);
    const [fast, slow] = [note.target_pace_min_s_per_km, note.target_pace_max_s_per_km].map((s) =>
      formatDuration(seconds(s ?? 0))
    );
    expect(await refuse({ session: id("easy"), pace: `${fast}-${slow}` })).toContain(
      "Nothing changes"
    );
    expect(await refuse({ session: "../../Private/diary", skip: true })).toContain("no session");
  });

  it("leaves a session that was run alone, and refuses the same session twice", async () => {
    const { store, index, refusal, sessions, upcoming, host } = await setup();
    const [path] = sessions()[0] ?? [""];
    await store.updateFrontmatter(path, (f) => (f.status = "done"));
    await index.rebuild();
    const done = path.slice(ROOT.length + 1, -3);
    expect(
      await refusal("preview_session_changes", { changes: [{ session: done, skip: true }] })
    ).toContain("already done");
    host.access = { ...ALL, runs: false };
    expect(
      await refusal("preview_session_changes", { changes: [{ session: done, skip: true }] })
    ).toBe(`"${done}" cannot change.`);
    host.access = ALL;
    const easy = upcoming((s) => s.type === "easy").id;
    const twice = [
      { session: easy, skip: true },
      { session: easy, distance_km: 3 },
    ];
    expect(await refusal("preview_session_changes", { changes: twice })).toContain(
      "more than once"
    );
  });

  it("refuses a preview that is old or whose session changed since", async () => {
    const { store, index, ok, refusal, upcoming, host } = await setup();
    const easy = upcoming((s) => s.type === "easy");
    const args = { changes: [{ session: easy.id, skip: true }] };
    const old = await ok("preview_session_changes", args);
    host.now += 11 * 60 * 1000;
    expect(await refusal("apply_change", { change: old.change })).toContain("older than");
    const stale = await ok("preview_session_changes", args);
    await store.updateFrontmatter(easy.path, (f) => (f.title = "Mine"));
    await index.rebuild();
    const before = files(store);
    expect(await refusal("apply_change", { change: stale.change })).toContain("changed since");
    expect(files(store)).toBe(before);
  });
});

describe("new plans", () => {
  const request = {
    name: "Autumn half",
    race_distance: "half",
    race_date: "2027-06-20",
    weekly_km: 30,
  };

  it("previews and creates a plan with its sessions and method notes", async () => {
    const { store, index, ok, host } = await setup();
    const before = files(store);
    const preview = await ok("preview_new_plan", {
      ...request,
      recent_race: { distance: "10k", time: "48:00" },
      week: { run: ["tue", "thu", "sat", "sun"], long: "sun", hard: ["tue"] },
    });
    expect(files(store)).toBe(before);
    expect(preview.week).toMatchObject({ run: ["tue", "thu", "sat", "sun"], long: "sun" });
    await ok("apply_change", { change: preview.change });
    expect(index.plans().map(([, p]) => p.id)).toContain("autumn-half");
    expect(index.sessions("autumn-half").length).toBeGreaterThan(20);
    expect(host.applied[0]).toMatchObject({
      kind: "plan",
      race: { distance: "10k", time_s: 2880 },
    });
  });

  it("explains what is missing or wrong", async () => {
    const { refusal } = await setup({}, {});
    expect(await refusal("preview_new_plan", request)).toContain("recent race");
    const recent_race = { distance: "10k", time: "48:00" };
    expect(await refusal("preview_new_plan", { ...request, recent_race, weekly_km: 1 })).toContain(
      "km"
    );
    expect(
      await refusal("preview_new_plan", { ...request, recent_race, name: "Spring 10K" })
    ).toContain("already exists");
    expect(await refusal("preview_new_plan", { name: "x" })).toContain("race_date");
  });
});

describe("recalculation", () => {
  /** Inside the weeks a recalculation replaces, which start with the next whole week. */
  const later = (s: SessionNote) => s.type === "easy" && s.date > "2027-03-01";

  it("previews, then replaces unchanged sessions only", async () => {
    const { ok, upcoming } = await setup();
    const preview = await ok("preview_recalculation", { plan: PLAN });
    expect(preview).toMatchObject({ written: false });
    const id = upcoming(later).id;
    const { change } = await ok("preview_session_changes", {
      changes: [{ session: id, steps: null, distance_km: 3 }],
    });
    await ok("apply_change", { change });
    const again = await ok("preview_recalculation", { plan: PLAN });
    expect(again.sessions_kept).toContain(id);
    const applied = await ok("apply_change", { change: again.change });
    expect(applied.sessions_replaced).toBe((again.sessions_replaced as string[]).length);
  });

  it("refuses a preview the plan has moved on from, and says why it cannot start", async () => {
    const { store, index, ok, refusal, upcoming } = await setup();
    const { change } = await ok("preview_recalculation", { plan: PLAN });
    await store.updateFrontmatter(upcoming(later).path, (f) => {
      f.title = "Mine";
    });
    await index.rebuild();
    expect(await refusal("apply_change", { change })).toContain("changed since");
    expect(await refusal("preview_recalculation", { plan: "nope" })).toContain("no plan");
    const unfit = await setup({}, {});
    expect(await unfit.refusal("preview_recalculation", { plan: PLAN })).toBe(
      t("recalc.no-fitness")
    );
  });
});
