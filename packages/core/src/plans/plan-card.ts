import type { Translate } from "../i18n/translator";
import { sum } from "../numbers";
import { RACE_DISTANCE_M } from "../paces/load";
import { type ProfileRace, type RacePrediction, racePrediction } from "../paces/prediction";
import { isSession, type SessionEntry } from "../tracking/calendar";
import { daysBetween } from "../tracking/dates";
import { nextSession } from "../tracking/overview";
import { shownStatus } from "../tracking/session-status";
import type { TrainingState } from "../tracking/training-state";
import { plannedTotal, type WeekBar, weekBars } from "../tracking/week-bars";
import { type CardBlock, cardSection, withCardSection } from "../vault/card-block";
import { isRun, isStrength, type PlanNote } from "../vault/schema";
import { METRES_PER_KM } from "../units/units";

/** Name of the fenced code block that shows the card at the top of a plan note. */
export const PLAN_CARD: CardBlock = { name: "clearpace-plan", text: "ClearPace plan overview" };

/** Running sessions by what became of them. */
export interface PlanCounts {
  readonly done: number;
  readonly partial: number;
  readonly missed: number;
  readonly skipped: number;
  readonly planned: number;
}

export interface PlanCard {
  readonly race_date: string;
  /** Negative once the race has passed. */
  readonly daysToRace: number;
  readonly goal?: { readonly time_s: number; readonly pace_s_per_km: number };
  readonly prediction?: RacePrediction;
  /** From the plan's first week to race week. */
  readonly weeks: readonly WeekBar[];
  /** Place of this week in `weeks`, from 1; undefined before the plan starts and after it ends. */
  readonly week?: number;
  /** Distance over the weeks that are over. */
  readonly soFar?: { readonly done_m: number; readonly planned_m: number };
  readonly next?: SessionEntry;
  readonly counts: PlanCounts;
  /** Longest run in training, the race left out. */
  readonly longest: { readonly done_m: number; readonly planned_m: number };
}

/** A plan at a glance: the race, how the weeks are going and what comes next. */
export function planCard(
  plan: PlanNote,
  state: TrainingState,
  race: ProfileRace | undefined
): PlanCard {
  const { today } = state;
  const items = state.entries.filter(isSession).filter((e) => e.session.plan === plan.id);
  const sessions = items.map((e) => e.session);
  const running = items.filter((e) => !isStrength(e.session));
  const first = items[0]?.date;
  const daysToRace = daysBetween(today, plan.race_date);
  const weeks =
    first === undefined ? [] : weekBars(sessions, state.runs, first, plan.race_date, today);
  const current = weeks.findIndex((w) => w.when === "current");
  const past = weeks.filter((w) => w.when === "past");
  const prediction = daysToRace >= 0 ? racePrediction(race, plan.race_distance) : undefined;
  const next = nextSession(state.entries, new Set([plan.id]), today);
  const training = state.runs.filter(
    (r) => isRun(r) && first !== undefined && r.date >= first && r.date < plan.race_date
  );
  return {
    race_date: plan.race_date,
    daysToRace,
    ...(plan.goal_time_s
      ? {
          goal: {
            time_s: plan.goal_time_s,
            pace_s_per_km: plan.goal_time_s / (RACE_DISTANCE_M[plan.race_distance] / METRES_PER_KM),
          },
        }
      : {}),
    ...(prediction ? { prediction } : {}),
    weeks,
    ...(current === -1 ? {} : { week: current + 1 }),
    ...(past.length === 0
      ? {}
      : {
          soFar: {
            done_m: sum(past.map((w) => w.done_m)),
            planned_m: sum(past.map(plannedTotal)),
          },
        }),
    ...(next ? { next } : {}),
    counts: count(running),
    longest: {
      done_m: Math.max(0, ...training.map((r) => r.distance_m)),
      planned_m: Math.max(
        0,
        ...running
          .filter((e) => e.session.type !== "race")
          .map((e) => e.session.target_distance_m ?? 0)
      ),
    },
  };
}

function count(items: readonly SessionEntry[]): PlanCounts {
  const counts = { done: 0, partial: 0, missed: 0, skipped: 0, planned: 0 };
  for (const item of items) {
    const status = shownStatus(item);
    counts[status === "harder" ? "done" : status] += 1;
  }
  return counts;
}

/** The plan card's section at the top of a plan note. */
export const planCardSection = (t: Translate): string[] =>
  cardSection(PLAN_CARD, t("plan.overview"));

/** Puts the plan card at the top of an older plan note; see withCardSection. */
export const withPlanCard = (body: string, t: Translate): string | undefined =>
  withCardSection(body, PLAN_CARD, t("plan.overview"));
