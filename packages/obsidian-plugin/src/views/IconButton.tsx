import { setIcon } from "obsidian";
import { useEffect, useRef } from "preact/compat";

interface IconButtonProps {
  /** A Lucide icon name, as Obsidian's setIcon takes it. */
  icon: string;
  /** What the button does; Obsidian shows it as the tooltip too. */
  label: string;
  onClick: () => void;
}

/** A button that shows only an icon, labelled for screen readers and on hover. */
export function IconButton({ icon, label, onClick }: IconButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ref.current) setIcon(ref.current, icon);
  }, [icon]);
  return (
    <button
      ref={ref}
      type="button"
      className="clickable-icon clearpace-icon-button"
      aria-label={label}
      onClick={onClick}
    />
  );
}
