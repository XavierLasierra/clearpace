import { useId } from "preact/compat";
import { useView } from "@/preact/view-context";

interface GetStartedProps {
  runs: number;
  /** True once the profile has the recent race that sets training paces. */
  hasRace: boolean;
  hasSources: boolean;
  /** Vault folder watched for activity files. */
  importFolder: string;
  onImport: () => void;
  onConnect: () => void;
  onFillProfile: () => void;
  onNewPlan: () => void;
}

interface Step {
  readonly title: string;
  readonly text: string;
  readonly done: boolean;
  readonly actions: ReadonlyArray<{ readonly label: string; readonly run: () => void }>;
}

/** The way to a first plan, shown until there is one. Any step can be skipped. */
export function GetStarted(props: GetStartedProps) {
  const { runs, hasRace, hasSources, importFolder } = props;
  const { t } = useView();
  const titleId = useId();
  const steps: Step[] = [
    {
      title: t("start.runs"),
      text:
        runs > 0
          ? t("start.runs.done", { count: runs })
          : t("start.runs.text", { folder: importFolder }),
      done: runs > 0,
      actions: [
        { label: t("view.import"), run: props.onImport },
        ...(hasSources ? [] : [{ label: t("view.connect"), run: props.onConnect }]),
      ],
    },
    {
      title: t("start.profile"),
      text: t(hasRace ? "start.profile.done" : "start.profile.text"),
      done: hasRace,
      actions:
        runs > 0 ? [{ label: t("settings.profile.fill.name"), run: props.onFillProfile }] : [],
    },
    {
      title: t("start.plan"),
      text: t("start.plan.text"),
      done: false,
      actions: [{ label: t("command.new-plan"), run: props.onNewPlan }],
    },
  ];
  const next = steps.find((step) => !step.done && step.actions.length > 0);

  return (
    <section className="clearpace-start" aria-labelledby={titleId}>
      <h3 id={titleId} className="clearpace-week__title">
        {t("start.title")}
      </h3>
      <ol className="clearpace-start__steps">
        {steps.map((step) => (
          <li key={step.title}>
            <strong>{step.title}</strong>
            {step.done && <span className="clearpace-status--done"> ✓</span>}
            <p className="clearpace-panel__muted">{step.text}</p>
            {!step.done && step.actions.length > 0 && (
              <div className="clearpace-start__actions">
                {step.actions.map(({ label, run }, i) => (
                  <button
                    key={label}
                    type="button"
                    className={step === next && i === 0 ? "mod-cta" : undefined}
                    onClick={run}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
