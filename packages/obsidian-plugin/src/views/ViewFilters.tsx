import type { CalendarPlan, CalendarShow, MessageKey } from "@clearpace/core";
import { planColor } from "./rows";
import { useView } from "@/preact/view-context";
import { SegmentedControl, ToggleChip } from "./controls";

const SHOW_LABEL: Record<CalendarShow, MessageKey> = {
  all: "filter.all",
  sessions: "filter.sessions",
  runs: "filter.runs",
};

interface ViewFiltersProps {
  show: CalendarShow;
  onShow: (show: CalendarShow) => void;
  /** Plans on screen; their buttons appear only when there are two or more. */
  plans: readonly CalendarPlan[];
  hidden: ReadonlySet<string>;
  onToggle: (planId: string) => void;
}

/** The Show filter and, with several plans, a button per plan to hide or show it. */
export function ViewFilters({ show, onShow, plans, hidden, onToggle }: ViewFiltersProps) {
  const { t } = useView();
  return (
    <div className="clearpace-filters">
      <SegmentedControl
        label={t("filter.show")}
        options={(Object.keys(SHOW_LABEL) as CalendarShow[]).map((key) => ({
          value: key,
          label: t(SHOW_LABEL[key]),
        }))}
        value={show}
        onChange={onShow}
      />
      {plans.length > 1 && (
        <div className="clearpace-chips" role="group" aria-label={t("filter.plans")}>
          {plans.map((plan) => (
            <ToggleChip
              key={plan.id}
              pressed={!hidden.has(plan.id)}
              colorClass={planColor(plan.color)}
              onClick={() => onToggle(plan.id)}
            >
              {plan.name}
            </ToggleChip>
          ))}
        </div>
      )}
    </div>
  );
}
