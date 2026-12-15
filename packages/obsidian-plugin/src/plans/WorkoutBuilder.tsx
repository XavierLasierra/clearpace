import {
  addRepeat,
  addStep,
  type DraftItem,
  fromDrafts,
  isRepeatOf,
  MAX_REPEAT,
  MIN_REPEAT,
  type MessageKey,
  moveAt,
  NEW_REPEAT_STEPS,
  NEW_STEP,
  removeAt,
  SESSION_TYPES,
  type SessionNote,
  setRepeatCount,
  STEP_KIND_LABEL,
  STEP_KINDS,
  type StepAt,
  type StepDraft,
  toDraft,
  toDrafts,
  updateStep,
  type WorkoutItem,
  workoutView,
} from "@clearpace/core";
import { useId, useState } from "react";
import { useView } from "@/react/view-context";
import { IconButton } from "@/views/IconButton";
import { WorkoutView } from "@/views/WorkoutView";

type SessionType = SessionNote["type"];

const LENGTH_LABEL: Record<StepDraft["length"], MessageKey> = {
  distance: "workout-builder.length.distance",
  time: "workout-builder.length.time",
  open: "workout-builder.length.open",
};
const TARGET_LABEL: Record<StepDraft["target"], MessageKey> = {
  none: "workout-builder.target.none",
  pace: "workout-builder.target.pace",
  hr: "workout-builder.target.hr",
};
const PLACEHOLDER: Partial<Record<StepDraft["length"] | StepDraft["target"], string>> = {
  distance: "0.8",
  time: "1:30",
  pace: "4:30-4:40",
  hr: "150-160",
};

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
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            {t("workout-builder.type")}
            <select value={type} onChange={(e) => setType(e.target.value as SessionType)}>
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
              const picked = library[Number(e.target.value)];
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
                    onChange={(e) => setItems(setRepeatCount(items, i, Number(e.target.value)))}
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
              onChange={(e) => setLibraryName(e.target.value)}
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

interface EditorProps {
  at: StepAt;
  count: number;
  items: DraftItem[];
  onChange: (items: DraftItem[]) => void;
}

function StepEditor({
  draft,
  at,
  count,
  items,
  error,
  onChange,
}: EditorProps & { draft: StepDraft; error: MessageKey | undefined }) {
  const { t } = useView();
  const id = useId();
  const set = (change: Partial<StepDraft>) =>
    onChange(updateStep(items, at, { ...draft, ...change }));
  const n = at.map((k) => k + 1).join(".");
  return (
    <li className={`clearpace-builder__step clearpace-step--${draft.kind}`}>
      <div className="clearpace-builder__fields">
        <select
          aria-label={t("workout-builder.kind", { n })}
          value={draft.kind}
          onChange={(e) => set({ kind: e.target.value as StepDraft["kind"] })}
        >
          {STEP_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(STEP_KIND_LABEL[k])}
            </option>
          ))}
        </select>
        <select
          aria-label={t("workout-builder.length", { n })}
          value={draft.length}
          onChange={(e) => set({ length: e.target.value as StepDraft["length"], lengthText: "" })}
        >
          {(Object.keys(LENGTH_LABEL) as StepDraft["length"][]).map((k) => (
            <option key={k} value={k}>
              {t(LENGTH_LABEL[k])}
            </option>
          ))}
        </select>
        {draft.length !== "open" && (
          <input
            type="text"
            inputMode="decimal"
            aria-label={t(LENGTH_LABEL[draft.length])}
            placeholder={PLACEHOLDER[draft.length]}
            value={draft.lengthText}
            aria-invalid={error === "workout.error.distance" || error === "workout.error.time"}
            aria-describedby={error ? id : undefined}
            onChange={(e) => set({ lengthText: e.target.value })}
          />
        )}
        <select
          aria-label={t("workout-builder.target", { n })}
          value={draft.target}
          onChange={(e) => set({ target: e.target.value as StepDraft["target"], targetText: "" })}
        >
          {(Object.keys(TARGET_LABEL) as StepDraft["target"][]).map((k) => (
            <option key={k} value={k}>
              {t(TARGET_LABEL[k])}
            </option>
          ))}
        </select>
        {draft.target !== "none" && (
          <input
            type="text"
            inputMode="numeric"
            aria-label={t(TARGET_LABEL[draft.target])}
            placeholder={PLACEHOLDER[draft.target]}
            value={draft.targetText}
            aria-invalid={error === "workout.error.pace" || error === "workout.error.hr"}
            aria-describedby={error ? id : undefined}
            onChange={(e) => set({ targetText: e.target.value })}
          />
        )}
        <input
          type="text"
          className="clearpace-builder__note"
          aria-label={t("workout-builder.note", { n })}
          placeholder={t("workout-builder.note-placeholder")}
          value={draft.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </div>
      <Order
        at={at}
        count={count}
        label={t("workout-builder.step-label", { n })}
        items={items}
        onChange={onChange}
      />
      {error && (
        <p id={id} className="clearpace-builder__error" role="alert">
          {t(error)}
        </p>
      )}
    </li>
  );
}

/** Up, down and remove for a step or repeat. */
function Order({ at, count, label, items, onChange }: EditorProps & { label: string }) {
  const { t } = useView();
  const place = at[at.length - 1] ?? 0;
  return (
    <div className="clearpace-builder__order">
      {place > 0 && (
        <IconButton
          icon="arrow-up"
          label={t("workout-builder.move-up", { what: label })}
          onClick={() => onChange(moveAt(items, at, -1))}
        />
      )}
      {place < count - 1 && (
        <IconButton
          icon="arrow-down"
          label={t("workout-builder.move-down", { what: label })}
          onClick={() => onChange(moveAt(items, at, 1))}
        />
      )}
      <IconButton
        icon="trash-2"
        label={t("workout-builder.remove", { what: label })}
        onClick={() => onChange(removeAt(items, at))}
      />
    </div>
  );
}
