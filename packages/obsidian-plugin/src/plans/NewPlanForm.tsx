import {
  defaultWeekPattern,
  type Explanation,
  type GeneratedPlan,
  generatePlan,
  isIsoDate,
  parseDuration,
  patternCounts,
  type PlanInput,
  planInputIssues,
  RACE_DISTANCE_M,
  RACE_DISTANCES,
  type RaceDistance,
  type Translate,
  vdotFromRace,
  weekdayOf,
  type WeekPattern,
  parseKm,
} from "@clearpace/core";
import {
  type SyntheticEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/compat";
import { SegmentedControl } from "@/views/controls";
import { PlanPreview, planSummary } from "./PlanPreview";
import { WeekDaysPicker } from "./WeekDaysPicker";

/** The week suggested until the runner picks days: 4 runs, 1 hard, long on race weekday. */
const SUGGESTED = { runs: 4, hard: 1 } as const;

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

/** The race the plan's paces come from. */
export interface RecentRace {
  readonly distance: RaceDistance;
  /** As typed, in a form parseDuration reads. */
  readonly time: string;
}

interface NewPlanFormProps {
  defaults: NewPlanDefaults;
  t: Translate;
  /** Writes the plan; resolves to an error message to show, or undefined when done. */
  onCreate: (plan: GeneratedPlan, race: RecentRace) => Promise<string | undefined>;
}

/** The "New plan" form: the generator's inputs, what is missing, and a preview. */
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
  // Undefined until the runner picks a day, so the suggestion follows the race weekday.
  const [chosenWeek, setChosenWeek] = useState<WeekPattern | undefined>();
  const [intensity, setIntensity] = useState(defaults.intensity);
  const [goalTime, setGoalTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const id = useId();
  // Preact does not focus autoFocus elements. A layout effect runs before the phone's sheet slides
  // in; any later, and focusing scrolls the form away from its top.
  const nameInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => nameInput.current?.focus(), []);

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
  const week =
    chosenWeek ??
    defaultWeekPattern(
      isIsoDate(raceDate) ? weekdayOf(raceDate) : "sun",
      SUGGESTED.runs,
      SUGGESTED.hard
    );
  const input: PlanInput = {
    name: name.trim(),
    raceDistance,
    raceDate,
    startDate,
    vdot,
    weeklyVolume_m: parseKm(weeklyKm) ?? Number.NaN,
    ...patternCounts(week),
    week,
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
    const message = await onCreate(plan, { distance: recentDistance, time: recentTime });
    // On success the modal closes and this form unmounts; only an error needs state.
    if (message !== undefined) {
      setError(message);
      setBusy(false);
    }
  };

  const field = (key: string) => `${id}-${key}`;
  const distanceOptions = RACE_DISTANCES.map((d) => ({ value: d, label: t(`distance.${d}`) }));
  return (
    <form className="clearpace-new-plan" onSubmit={(e) => void submit(e)} noValidate>
      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.race")}</legend>
        <div className="clearpace-new-plan__fields">
          <label htmlFor={field("name")}>{t("plan-new.name")}</label>
          <input
            id={field("name")}
            type="text"
            ref={nameInput}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <span>{t("plan-new.distance")}</span>
          <SegmentedControl
            label={t("plan-new.distance")}
            options={distanceOptions}
            value={raceDistance}
            onChange={setRaceDistance}
          />
          <label htmlFor={field("race-date")}>{t("plan-new.race-date")}</label>
          <input
            id={field("race-date")}
            type="date"
            className="clearpace-date"
            value={raceDate}
            onChange={(e) => setRaceDate(e.currentTarget.value)}
          />
          <label htmlFor={field("start-date")}>{t("plan-new.start-date")}</label>
          <input
            id={field("start-date")}
            type="date"
            className="clearpace-date"
            value={startDate}
            onChange={(e) => setStartDate(e.currentTarget.value)}
          />
          <label htmlFor={field("goal")}>{t("plan-new.goal")}</label>
          <input
            id={field("goal")}
            type="text"
            placeholder="1:45:00"
            aria-describedby={field("goal-desc")}
            value={goalTime}
            onChange={(e) => setGoalTime(e.currentTarget.value)}
          />
          <p id={field("goal-desc")} className="clearpace-new-plan__hint">
            {t("plan-new.goal-desc")}
          </p>
        </div>
      </fieldset>

      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.fitness")}</legend>
        <div className="clearpace-new-plan__fields">
          <span>{t("plan-new.recent-distance")}</span>
          <SegmentedControl
            label={t("plan-new.recent-distance")}
            options={distanceOptions}
            value={recentDistance}
            onChange={setRecentDistance}
          />
          <label htmlFor={field("recent-time")}>{t("plan-new.recent-time")}</label>
          <input
            id={field("recent-time")}
            type="text"
            placeholder="25:00"
            aria-describedby={field("vdot")}
            value={recentTime}
            onChange={(e) => setRecentTime(e.currentTarget.value)}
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
            onChange={(e) => setWeeklyKm(e.currentTarget.value)}
          />
        </div>
      </fieldset>

      <fieldset className="clearpace-new-plan__group">
        <legend>{t("plan-new.week")}</legend>
        <div className="clearpace-new-plan__fields">
          <p className="clearpace-new-plan__hint">{t("plan-new.week-desc")}</p>
          <div className="clearpace-new-plan__wide">
            <WeekDaysPicker value={week} onChange={setChosenWeek} t={t} />
          </div>
          <p className="clearpace-new-plan__hint">{t("plan-new.strength-desc")}</p>
          <span>{t("settings.intensity.name")}</span>
          <SegmentedControl
            label={t("settings.intensity.name")}
            options={defaults.intensities.map((o) => ({ value: o.id, label: o.label }))}
            value={intensity}
            onChange={setIntensity}
          />
          <p id={field("intensity-desc")} className="clearpace-new-plan__hint">
            {t("settings.intensity.desc")}
          </p>
        </div>
      </fieldset>

      <section className="clearpace-new-plan__preview" aria-labelledby={field("preview")}>
        <h3 id={field("preview")}>{t("plan-new.preview")}</h3>
        <p id={field("status")} className="clearpace-panel__summary" aria-live="polite">
          {plan ? planSummary(plan, t) : t("plan-new.missing", { count: issues.length })}
        </p>
        {plan ? <PlanPreview plan={plan} t={t} /> : <Issues issues={issues} t={t} />}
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
    <ul className="clearpace-new-plan__issues">
      {issues.map((issue) => (
        <li key={issue.key}>{t(issue.key, issue.vars)}</li>
      ))}
    </ul>
  );
}
