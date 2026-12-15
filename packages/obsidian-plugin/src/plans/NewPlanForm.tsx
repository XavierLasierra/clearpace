import {
  addDays,
  type Explanation,
  formatDuration,
  formatKm,
  type GeneratedPlan,
  GENERATOR,
  generatePlan,
  HARD_SESSION_TYPES,
  type MessageKey,
  metres,
  parseDuration,
  type PlanInput,
  planInputIssues,
  RACE_DISTANCE_M,
  RACE_DISTANCES,
  type RaceDistance,
  type SessionType,
  seconds,
  type Translate,
  vdotFromRace,
  METRES_PER_KM,
  SECONDS_PER_MINUTE,
  DAYS_PER_WEEK,
  parseKm,
} from "@clearpace/core";
import { type SyntheticEvent, useId, useMemo, useState } from "react";
import { showDate } from "@/date-format";

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const RUNNING_DAYS = range(GENERATOR.minRunningDays, GENERATOR.maxRunningDays);
const HARD_PER_WEEK = range(0, GENERATOR.maxHardPerWeek);
const STRENGTH_PER_WEEK = range(0, GENERATOR.maxStrengthPerWeek);

const PHASE: Record<GeneratedPlan["weeks"][number]["phase"], MessageKey> = {
  base: "plan.phase.base",
  build: "plan.phase.build",
  specific: "plan.phase.specific",
  taper: "plan.phase.taper",
};

const SESSION_TYPE: Record<SessionType, MessageKey> = {
  easy: "session-type.easy",
  recovery: "session-type.recovery",
  long: "session-type.long",
  steady: "session-type.steady",
  tempo: "session-type.tempo",
  threshold: "session-type.threshold",
  intervals: "session-type.intervals",
  repetition: "session-type.repetition",
  fartlek: "session-type.fartlek",
  test: "session-type.test",
  race: "session-type.race",
  strength: "session-type.strength",
};

interface IntensityOption {
  readonly id: string;
  readonly label: string;
}

export interface NewPlanDefaults {
  readonly startDate: string;
  readonly intensity: string;
  readonly intensities: readonly IntensityOption[];
  readonly recentDistance: RaceDistance | "";
  readonly recentTime: string;
}

interface NewPlanFormProps {
  defaults: NewPlanDefaults;
  t: Translate;
  /** Writes the plan; resolves to an error message to show, or undefined when done. */
  onCreate: (plan: GeneratedPlan) => Promise<string | undefined>;
}

/** The "New plan" form (TSK-010): the generator's inputs, what is missing, and a preview. */
export function NewPlanForm({ defaults, t, onCreate }: NewPlanFormProps) {
  const [name, setName] = useState("");
  const [raceDistance, setRaceDistance] = useState<RaceDistance>("half");
  const [raceDate, setRaceDate] = useState("");
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [recentDistance, setRecentDistance] = useState<RaceDistance>(
    defaults.recentDistance === "" ? "5k" : defaults.recentDistance
  );
  const [recentTime, setRecentTime] = useState(defaults.recentTime);
  const [weeklyKm, setWeeklyKm] = useState("");
  const [runningDays, setRunningDays] = useState(4);
  const [hardPerWeek, setHardPerWeek] = useState(1);
  const [strengthPerWeek, setStrengthPerWeek] = useState(0);
  const [intensity, setIntensity] = useState(defaults.intensity);
  const [goalTime, setGoalTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const id = useId();

  const vdot = useMemo(() => {
    const time = parseDuration(recentTime);
    if (time === undefined) return Number.NaN;
    try {
      return vdotFromRace(RACE_DISTANCE_M[recentDistance], time).value;
    } catch {
      return Number.NaN;
    }
  }, [recentDistance, recentTime]);

  const goal = goalTime.trim() === "" ? undefined : (parseDuration(goalTime) ?? Number.NaN);
  const input: PlanInput = {
    name: name.trim(),
    raceDistance,
    raceDate,
    startDate,
    vdot,
    weeklyVolume_m: parseKm(weeklyKm) ?? Number.NaN,
    runningDays,
    hardPerWeek,
    strengthPerWeek,
    intensity,
    ...(goal === undefined ? {} : { goalTime_s: goal }),
  };
  const issues = planInputIssues(input);
  // Generating takes well under a millisecond, so it simply runs on every render.
  const plan = issues.length === 0 ? generatePlan(input) : undefined;

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (!plan || busy) return;
    setBusy(true);
    setError(undefined);
    const message = await onCreate(plan);
    // On success the modal closes and this form unmounts; only an error needs state.
    if (message !== undefined) {
      setError(message);
      setBusy(false);
    }
  };

  const field = (key: string) => `${id}-${key}`;
  return (
    <form className="clearpace-new-plan" onSubmit={(e) => void submit(e)} noValidate>
      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.race")}</legend>
        <div className="clearpace-new-plan__fields">
          <label htmlFor={field("name")}>{t("plan-import.name")}</label>
          <input
            id={field("name")}
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <label htmlFor={field("distance")}>{t("plan-import.distance")}</label>
          <select
            id={field("distance")}
            className="dropdown"
            value={raceDistance}
            onChange={(e) => setRaceDistance(e.target.value as RaceDistance)}
          >
            {RACE_DISTANCES.map((d) => (
              <option key={d} value={d}>
                {t(`distance.${d}`)}
              </option>
            ))}
          </select>
          <label htmlFor={field("race-date")}>{t("plan-import.race-date")}</label>
          <input
            id={field("race-date")}
            type="date"
            value={raceDate}
            onChange={(e) => setRaceDate(e.target.value)}
          />
          <label htmlFor={field("start-date")}>{t("plan-new.start-date")}</label>
          <input
            id={field("start-date")}
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <label htmlFor={field("goal")}>{t("plan-import.goal")}</label>
          <input
            id={field("goal")}
            type="text"
            placeholder="1:45:00"
            aria-describedby={field("goal-desc")}
            value={goalTime}
            onChange={(e) => setGoalTime(e.target.value)}
          />
          <p id={field("goal-desc")} className="clearpace-new-plan__hint">
            {t("plan-new.goal-desc")}
          </p>
        </div>
      </fieldset>

      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.fitness")}</legend>
        <div className="clearpace-new-plan__fields">
          <label htmlFor={field("recent-distance")}>{t("plan-new.recent-distance")}</label>
          <select
            id={field("recent-distance")}
            className="dropdown"
            value={recentDistance}
            onChange={(e) => setRecentDistance(e.target.value as RaceDistance)}
          >
            {RACE_DISTANCES.map((d) => (
              <option key={d} value={d}>
                {t(`distance.${d}`)}
              </option>
            ))}
          </select>
          <label htmlFor={field("recent-time")}>{t("plan-new.recent-time")}</label>
          <input
            id={field("recent-time")}
            type="text"
            placeholder="25:00"
            aria-describedby={field("vdot")}
            value={recentTime}
            onChange={(e) => setRecentTime(e.target.value)}
          />
          <p id={field("vdot")} className="clearpace-new-plan__hint">
            {Number.isFinite(vdot)
              ? t("plan-new.vdot", { vdot: Math.round(vdot * 10) / 10 })
              : t("plan-new.vdot-missing")}
          </p>
          <label htmlFor={field("weekly")}>{t("plan-new.weekly")}</label>
          <input
            id={field("weekly")}
            type="text"
            inputMode="decimal"
            placeholder="30"
            value={weeklyKm}
            onChange={(e) => setWeeklyKm(e.target.value)}
          />
        </div>
      </fieldset>

      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.week")}</legend>
        <div className="clearpace-new-plan__fields">
          <label htmlFor={field("days")}>{t("plan-new.days")}</label>
          <select
            id={field("days")}
            className="dropdown"
            value={runningDays}
            onChange={(e) => setRunningDays(Number(e.target.value))}
          >
            {RUNNING_DAYS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <label htmlFor={field("hard")}>{t("plan-new.hard")}</label>
          <select
            id={field("hard")}
            className="dropdown"
            value={hardPerWeek}
            onChange={(e) => setHardPerWeek(Number(e.target.value))}
          >
            {HARD_PER_WEEK.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <label htmlFor={field("strength")}>{t("plan-new.strength")}</label>
          <select
            id={field("strength")}
            className="dropdown"
            value={strengthPerWeek}
            aria-describedby={field("strength-desc")}
            onChange={(e) => setStrengthPerWeek(Number(e.target.value))}
          >
            {STRENGTH_PER_WEEK.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <p id={field("strength-desc")} className="clearpace-new-plan__hint">
            {t("plan-new.strength-desc")}
          </p>
          <label htmlFor={field("intensity")}>{t("settings.intensity.name")}</label>
          <select
            id={field("intensity")}
            className="dropdown"
            value={intensity}
            aria-describedby={field("intensity-desc")}
            onChange={(e) => setIntensity(e.target.value)}
          >
            {defaults.intensities.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <p id={field("intensity-desc")} className="clearpace-new-plan__hint">
            {t("settings.intensity.desc")}
          </p>
        </div>
      </fieldset>

      <section className="clearpace-new-plan__preview" aria-labelledby={field("preview")}>
        <h3 id={field("preview")}>{t("plan-new.preview")}</h3>
        <p id={field("status")} className="clearpace-panel__summary" aria-live="polite">
          {plan ? summary(plan, t) : t("plan-new.missing", { count: issues.length })}
        </p>
        {plan ? <Preview plan={plan} t={t} /> : <Issues issues={issues} t={t} />}
      </section>

      {error && (
        <p className="clearpace-modal__error" role="alert">
          {error}
        </p>
      )}
      <div className="clearpace-new-plan__actions">
        <button
          type="submit"
          className="mod-cta"
          disabled={!plan || busy}
          aria-describedby={field("status")}
        >
          {busy ? t("plan-new.creating") : t("plan-new.create")}
        </button>
      </div>
    </form>
  );
}

function Issues({ issues, t }: { issues: readonly Explanation[]; t: Translate }) {
  return (
    <>
      <ul className="clearpace-new-plan__issues">
        {issues.map((issue) => (
          <li key={issue.key}>{t(issue.key, issue.vars)}</li>
        ))}
      </ul>
    </>
  );
}

function summary(plan: GeneratedPlan, t: Translate): string {
  const peak = Math.max(...plan.weeks.map((w) => w.distance_m));
  const race = plan.weeks.at(-1)?.sessions.at(-1);
  const raceTime =
    race?.pace_s_per_km && race.distance_m > 0
      ? formatDuration(seconds((race.pace_s_per_km[0] * race.distance_m) / METRES_PER_KM))
      : "";
  return t("plan-new.summary", {
    weeks: plan.weeks.length,
    start: showDate(plan.startDate, "dayMonthYear"),
    peak: formatKm(metres(peak)),
    time: raceTime,
  });
}

function Preview({ plan, t }: { plan: GeneratedPlan; t: Translate }) {
  const strength = (plan.input.strengthPerWeek ?? 0) > 0;
  return (
    <>
      <div className="clearpace-new-plan__table-wrap">
        <table className="clearpace-new-plan__table">
          <thead>
            <tr>
              <th scope="col">{t("plan-new.col.week")}</th>
              <th scope="col">{t("plan-new.col.phase")}</th>
              <th scope="col">{t("plan-new.col.distance")}</th>
              <th scope="col">{t("plan-new.col.quality")}</th>
              {strength && <th scope="col">{t("plan-new.col.strength")}</th>}
            </tr>
          </thead>
          <tbody>
            {plan.weeks.map((week, i) => (
              <tr key={addDays(plan.startDate, i * DAYS_PER_WEEK)}>
                <th scope="row">
                  {t("plan-new.week-of", {
                    n: i + 1,
                    date: showDate(addDays(plan.startDate, i * DAYS_PER_WEEK), "dayMonth"),
                  })}
                </th>
                <td>{t(PHASE[week.phase])}</td>
                <td className="clearpace-num">{formatKm(metres(week.distance_m))}</td>
                <td>
                  {week.sessions
                    .filter((s) => HARD_SESSION_TYPES.has(s.type) && s.type !== "race")
                    .map((s) => t(SESSION_TYPE[s.type]))
                    .join(", ") || "—"}
                </td>
                {strength && (
                  <td className="clearpace-num">
                    {week.sessions
                      .filter((s) => s.type === "strength")
                      .map((s) =>
                        t("rows.minutes", { minutes: (s.duration_s ?? 0) / SECONDS_PER_MINUTE })
                      )
                      .join(", ") || "—"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="clearpace-panel__muted">{t("plan-new.edit-later")}</p>
    </>
  );
}
