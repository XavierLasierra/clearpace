import {
  MAX_HARD_DAYS,
  MAX_STRENGTH_DAYS,
  patternCounts,
  sortWeekdays,
  type Translate,
  type Weekday,
  WEEKDAYS,
  type WeekPattern,
} from "@clearpace/core";
import { type KeyboardEvent, useId, useRef } from "preact/compat";

interface WeekDaysPickerProps {
  value: WeekPattern;
  onChange: (week: WeekPattern) => void;
  t: Translate;
}

type Row = "run" | "long" | "hard" | "strength";

const ROW_LABEL = {
  run: "plan-new.row.run",
  long: "plan-new.row.long",
  hard: "plan-new.row.hard",
  strength: "plan-new.row.strength",
} as const;

/**
 * The runner's week as four rows of day buttons: run, long run, hard and strength. Days that
 * cannot take a role are disabled rather than flagged, so every pick is one tap.
 */
export function WeekDaysPicker({ value, onChange, t }: WeekDaysPickerProps) {
  const id = useId();
  const { run, long, hard, strength } = value;
  const counts = patternCounts(value);

  const toggleRun = (day: Weekday) => {
    if (!run.includes(day)) return onChange({ ...value, run: sortWeekdays([...run, day]) });
    const rest = run.filter((d) => d !== day);
    onChange({
      ...value,
      run: rest,
      // The long run moves to the latest running day left, as most runners go long late.
      long: day === long ? (rest.at(-1) ?? long) : long,
      hard: hard.filter((d) => d !== day),
    });
  };
  const setLong = (day: Weekday) =>
    onChange({
      ...value,
      long: day,
      hard: hard.filter((d) => d !== day),
      strength: strength.filter((d) => d !== day),
    });
  const toggle = (row: "hard" | "strength", day: Weekday) => {
    const list = value[row];
    onChange({
      ...value,
      [row]: list.includes(day) ? list.filter((d) => d !== day) : sortWeekdays([...list, day]),
    });
  };

  const enabled: Record<Exclude<Row, "run">, (day: Weekday) => boolean> = {
    long: (day) => run.includes(day),
    hard: (day) =>
      run.includes(day) && day !== long && (hard.includes(day) || hard.length < MAX_HARD_DAYS),
    strength: (day) =>
      day !== long && (strength.includes(day) || strength.length < MAX_STRENGTH_DAYS),
  };
  const dayName = (day: Weekday) => t(`weekday.${day}`);

  return (
    <div className="clearpace-days" aria-describedby={`${id}-count`}>
      <div className="clearpace-days__row" aria-hidden="true">
        <span />
        {WEEKDAYS.map((day) => (
          <span key={day} className="clearpace-days__head">
            {t(`weekday-short.${day}`)}
          </span>
        ))}
      </div>
      <ToggleRow
        label={t(ROW_LABEL.run)}
        labelId={`${id}-run`}
        isOn={(day) => run.includes(day)}
        isEnabled={() => true}
        onToggle={toggleRun}
        dayName={dayName}
      />
      <LongRow
        label={t(ROW_LABEL.long)}
        labelId={`${id}-long`}
        value={long}
        isEnabled={enabled.long}
        onChange={setLong}
        dayName={dayName}
      />
      <ToggleRow
        label={t(ROW_LABEL.hard)}
        labelId={`${id}-hard`}
        isOn={(day) => hard.includes(day)}
        isEnabled={enabled.hard}
        onToggle={(day) => toggle("hard", day)}
        dayName={dayName}
      />
      <ToggleRow
        label={t(ROW_LABEL.strength)}
        labelId={`${id}-strength`}
        isOn={(day) => strength.includes(day)}
        isEnabled={enabled.strength}
        onToggle={(day) => toggle("strength", day)}
        dayName={dayName}
      />
      <p id={`${id}-count`} className="clearpace-days__count" aria-live="polite">
        {t("plan-new.week-count", {
          runs: counts.runningDays,
          hard: counts.hardPerWeek,
          strength: counts.strengthPerWeek,
        })}
      </p>
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  labelId: string;
  isOn: (day: Weekday) => boolean;
  isEnabled: (day: Weekday) => boolean;
  onToggle: (day: Weekday) => void;
  dayName: (day: Weekday) => string;
}

/** Days that can be on together, each a pressed or unpressed button. */
function ToggleRow({ label, labelId, isOn, isEnabled, onToggle, dayName }: ToggleRowProps) {
  return (
    <div className="clearpace-days__row" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="clearpace-days__label">
        {label}
      </span>
      {WEEKDAYS.map((day) => (
        <button
          key={day}
          type="button"
          className="clearpace-days__day"
          aria-pressed={isOn(day)}
          aria-label={dayName(day)}
          title={dayName(day)}
          disabled={!isEnabled(day) && !isOn(day)}
          onClick={() => onToggle(day)}
        />
      ))}
    </div>
  );
}

interface LongRowProps {
  label: string;
  labelId: string;
  value: Weekday;
  isEnabled: (day: Weekday) => boolean;
  onChange: (day: Weekday) => void;
  dayName: (day: Weekday) => string;
}

/** One day out of the running days; arrow keys move between the days that can take it. */
function LongRow({ label, labelId, value, isEnabled, onChange, dayName }: LongRowProps) {
  const refs = useRef(new Map<Weekday, HTMLButtonElement>());
  const choices = WEEKDAYS.filter(isEnabled);
  const focusable = choices.includes(value) ? value : choices[0];
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : undefined;
    const back = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : undefined;
    const by = step ?? back;
    if (by === undefined || choices.length === 0) return;
    e.preventDefault();
    const at = Math.max(0, choices.indexOf(value));
    const next = choices[(at + by + choices.length) % choices.length];
    if (!next) return;
    onChange(next);
    refs.current.get(next)?.focus();
  };
  return (
    <div className="clearpace-days__row" role="radiogroup" aria-labelledby={labelId}>
      <span id={labelId} className="clearpace-days__label">
        {label}
      </span>
      {WEEKDAYS.map((day) => (
        <button
          key={day}
          ref={(el) => {
            if (el) refs.current.set(day, el);
            else refs.current.delete(day);
          }}
          type="button"
          role="radio"
          className="clearpace-days__day"
          aria-checked={day === value && isEnabled(day)}
          aria-label={dayName(day)}
          title={dayName(day)}
          tabIndex={day === focusable ? 0 : -1}
          disabled={!isEnabled(day)}
          onClick={() => onChange(day)}
          onKeyDown={onKeyDown}
        />
      ))}
    </div>
  );
}
