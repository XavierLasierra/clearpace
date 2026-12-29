import {
  type DraftItem,
  type MessageKey,
  moveAt,
  removeAt,
  STEP_KIND_LABEL,
  STEP_KINDS,
  type StepAt,
  type StepDraft,
  updateStep,
} from "@clearpace/core";
import { useId } from "preact/compat";
import { useView } from "@/preact/view-context";
import { IconButton } from "@/views/IconButton";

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

interface EditorProps {
  at: StepAt;
  count: number;
  items: DraftItem[];
  onChange: (items: DraftItem[]) => void;
}

/** One step: its kind, length, target and note, with the buttons to move or remove it. */
export function StepEditor({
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
          onChange={(e) => set({ kind: e.currentTarget.value as StepDraft["kind"] })}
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
          onChange={(e) =>
            set({ length: e.currentTarget.value as StepDraft["length"], lengthText: "" })
          }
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
            onChange={(e) => set({ lengthText: e.currentTarget.value })}
          />
        )}
        <select
          aria-label={t("workout-builder.target", { n })}
          value={draft.target}
          onChange={(e) =>
            set({ target: e.currentTarget.value as StepDraft["target"], targetText: "" })
          }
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
            onChange={(e) => set({ targetText: e.currentTarget.value })}
          />
        )}
        <input
          type="text"
          className="clearpace-builder__note"
          aria-label={t("workout-builder.note", { n })}
          placeholder={t("workout-builder.note-placeholder")}
          value={draft.note}
          onChange={(e) => set({ note: e.currentTarget.value })}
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
export function Order({ at, count, label, items, onChange }: EditorProps & { label: string }) {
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
