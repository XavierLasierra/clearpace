import { type KeyboardEvent, type ReactNode, useRef } from "preact/compat";
import { IconButton } from "./IconButton";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface ChoiceProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Left/Right (and Home/End) move between choices and pick the one landed on. */
function useArrowKeys<T extends string>({ options, value, onChange }: ChoiceProps<T>) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const onKeyDown = (e: KeyboardEvent) => {
    const at = options.findIndex((o) => o.value === value);
    const last = options.length - 1;
    const to =
      e.key === "ArrowRight"
        ? (at + 1) % options.length
        : e.key === "ArrowLeft"
          ? (at + last) % options.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : undefined;
    if (to === undefined) return;
    e.preventDefault();
    const next = options[to];
    if (!next) return;
    onChange(next.value);
    refs.current.get(next.value)?.focus();
  };
  const ref = (key: T) => (el: HTMLButtonElement | null) => {
    if (el) refs.current.set(key, el);
    else refs.current.delete(key);
  };
  return { onKeyDown, ref };
}

/** Switches between views of the same content; pair the content with `tabPanelProps`. */
export function Tabs<T extends string>(props: ChoiceProps<T> & { panelId: string }) {
  const { label, options, value, onChange, panelId } = props;
  const keys = useArrowKeys(props);
  return (
    <div className="clearpace-tabs" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          ref={keys.ref(o.value)}
          type="button"
          role="tab"
          id={`${panelId}-${o.value}`}
          aria-selected={o.value === value}
          aria-controls={panelId}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={keys.onKeyDown}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Props for the element a `Tabs` switches. */
export function tabPanelProps(panelId: string, value: string) {
  return { id: panelId, role: "tabpanel", "aria-labelledby": `${panelId}-${value}` } as const;
}

/** One choice out of a few that filters what is shown. */
export function SegmentedControl<T extends string>(props: ChoiceProps<T>) {
  const { label, options, value, onChange } = props;
  const keys = useArrowKeys(props);
  return (
    <div className="clearpace-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          ref={keys.ref(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={keys.onKeyDown}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface ToggleChipProps {
  pressed: boolean;
  onClick: () => void;
  /** Colours the chip's dot, such as a plan stripe class. */
  colorClass?: string;
  children: ReactNode;
}

/** An on/off pill; the dot is filled when on. */
export function ToggleChip({ pressed, onClick, colorClass = "", children }: ToggleChipProps) {
  return (
    <button type="button" className="clearpace-chip" aria-pressed={pressed} onClick={onClick}>
      <span className={`clearpace-chip__dot ${colorClass}`} aria-hidden="true" />
      {children}
    </button>
  );
}

interface PeriodNavProps {
  title: string;
  titleId: string;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  todayLabel: string;
  onToday: () => void;
}

/** ‹ title › and a quiet jump back to today, for paging through weeks or months. */
export function PeriodNav(props: PeriodNavProps) {
  return (
    <div className="clearpace-period-nav">
      <IconButton icon="chevron-left" label={props.previousLabel} onClick={props.onPrevious} />
      <h3 id={props.titleId} className="clearpace-period-nav__title">
        {props.title}
      </h3>
      <IconButton icon="chevron-right" label={props.nextLabel} onClick={props.onNext} />
      <button type="button" className="clearpace-period-nav__today" onClick={props.onToday}>
        {props.todayLabel}
      </button>
    </div>
  );
}
