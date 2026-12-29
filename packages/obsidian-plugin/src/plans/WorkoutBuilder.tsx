import {
  addRepeat,
  addStep,
  type DraftItem,
  fromDrafts,
  isRepeatOf,
  MAX_REPEAT,
  MIN_REPEAT,
  type MessageKey,
  NEW_REPEAT_STEPS,
  NEW_STEP,
  SESSION_TYPES,
  type SessionNote,
  setRepeatCount,
  type StepAt,
  toDraft,
  toDrafts,
  type WorkoutItem,
  workoutView,
} from "@clearpace/core";
import { useState } from "preact/compat";
import { useView } from "@/preact/view-context";
import { WorkoutView } from "@/views/WorkoutView";
import { Order, StepEditor } from "./StepEditor";

type SessionType = SessionNote["type"];

export interface LibraryWorkout {
  readonly name: string;
  readonly steps: readonly WorkoutItem[];
}

export interface WorkoutBuilderProps {
  initial: readonly WorkoutItem[];
  /** Library workouts to start from; empty hides the choice. */
  library: readonly LibraryWorkout[];
  /** Asks for a name and type: a new library workout. */
  isNew?: boolean;
  /** The session's type, for "Save to library"; undefined hides that action. */
  sessionType?: SessionType;
  /** Saves; resolves to an error message, or undefined when done. */
  onSave: (
    steps: WorkoutItem[],
    meta: { name: string; type: SessionType }
  ) => Promise<string | undefined>;
  onSaveToLibrary?: (name: string, steps: WorkoutItem[]) => Promise<void>;
  onCancel: () => void;
}

/** Builds a workout step by step, with its shape and total drawn as it changes. */
export function WorkoutBuilder({
  initial,
  library,
  isNew = false,
  sessionType,
  onSave,
  onSaveToLibrary,
  onCancel,
}: WorkoutBuilderProps) {
  const { t } = useView();
  const [items, setItems] = useState<DraftItem[]>(() => toDrafts(initial));
  const [name, setName] = useState("");
  const [type, setType] = useState<SessionType>(sessionType ?? "intervals");
  const [libraryName, setLibraryName] = useState("");
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  const result = fromDrafts(items);
  const errors = shown && !result.ok ? result.errors : [];
  const nameMissing = isNew && name.trim() === "";
  const errorAt = (at: StepAt): MessageKey | undefined =>
    errors.find((e) => e.at.length === at.length && e.at.every((n, k) => n === at[k]))?.error;

  const save = async () => {
    setShown(true);
    if (!result.ok || nameMissing) return;
    setSaving(true);
    const error = await onSave(result.steps, { name: name.trim(), type });
    setSaving(false);
    setFailure(error);
  };

  return (
    <div className="clearpace-builder">
      {isNew && (
        <div className="clearpace-builder__meta">
          <label>
            {t("workout-builder.name")}
            <input type="text" value={name} onChange={(e) => setName(e.currentTarget.value)} />
          </label>
          <label>
            {t("workout-builder.type")}
            <select value={type} onChange={(e) => setType(e.currentTarget.value as SessionType)}>
              {SESSION_TYPES.filter((s) => s !== "strength").map((s) => (
                <option key={s} value={s}>
                  {t(`session-type.${s}`)}
                </option>
              ))}
            </select>
          </label>
          {shown && nameMissing && (
            <p className="clearpace-builder__error" role="alert">
              {t("workout-builder.error.name")}
            </p>
          )}
        </div>
      )}
      {library.length > 0 && (
        <label className="clearpace-builder__library">
          {t("workout-builder.start-from")}
          <select
            value=""
            onChange={(e) => {
              const picked = library[Number(e.currentTarget.value)];
              if (picked) setItems(toDrafts(picked.steps));
            }}
          >
            <option value="">{t("workout-builder.start-from.choose")}</option>
            {library.map((w, i) => (
              <option key={w.name} value={i}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {result.ok && <WorkoutView workout={workoutView(result.steps, undefined, t)} />}

      <ol className="clearpace-builder__items">
        {items.map((item, i) =>
          isRepeatOf(item) ? (
            <li key={i} className="clearpace-builder__repeat">
              <div className="clearpace-builder__repeat-head">
                <label>
                  {t("workout-builder.repeat")}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={MIN_REPEAT}
                    max={MAX_REPEAT}
                    value={item.repeat}
                    onChange={(e) =>
                      setItems(setRepeatCount(items, i, Number(e.currentTarget.value)))
                    }
                  />
                </label>
                <Order
                  at={[i]}
                  count={items.length}
                  label={t("workout-builder.repeat-label", { n: i + 1 })}
                  items={items}
                  onChange={setItems}
                />
              </div>
              <ol className="clearpace-builder__items">
                {item.steps.map((draft, j) => (
                  <StepEditor
                    key={j}
                    draft={draft}
                    at={[i, j]}
                    count={item.steps.length}
                    items={items}
                    error={errorAt([i, j])}
                    onChange={setItems}
                  />
                ))}
              </ol>
              <button type="button" onClick={() => setItems(addStep(items, toDraft(NEW_STEP), i))}>
                {t("workout-builder.add-to-repeat")}
              </button>
            </li>
          ) : (
            <StepEditor
              key={i}
              draft={item}
              at={[i]}
              count={items.length}
              items={items}
              error={errorAt([i])}
              onChange={setItems}
            />
          )
        )}
      </ol>
      {shown && errors.some((e) => e.error === "workout.error.empty") && (
        <p className="clearpace-builder__error" role="alert">
          {t("workout.error.empty")}
        </p>
      )}

      <div className="clearpace-builder__add">
        <button type="button" onClick={() => setItems(addStep(items, toDraft(NEW_STEP)))}>
          {t("workout-builder.add-step")}
        </button>
        <button
          type="button"
          onClick={() => setItems(addRepeat(items, NEW_REPEAT_STEPS.map(toDraft)))}
        >
          {t("workout-builder.add-repeat")}
        </button>
      </div>

      {onSaveToLibrary && (
        <div className="clearpace-builder__to-library">
          <label>
            {t("workout-builder.library-name")}
            <input
              type="text"
              value={libraryName}
              onChange={(e) => setLibraryName(e.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            disabled={!result.ok || libraryName.trim() === ""}
            onClick={() => {
              if (result.ok) void onSaveToLibrary(libraryName.trim(), result.steps);
            }}
          >
            {t("workout-builder.save-to-library")}
          </button>
        </div>
      )}

      {failure && (
        <p className="clearpace-builder__error" role="alert">
          {failure}
        </p>
      )}
      <div className="clearpace-builder__actions">
        <button type="button" onClick={onCancel}>
          {t("workout-builder.cancel")}
        </button>
        <button type="button" className="mod-cta" disabled={saving} onClick={() => void save()}>
          {t("workout-builder.save")}
        </button>
      </div>
    </div>
  );
}
