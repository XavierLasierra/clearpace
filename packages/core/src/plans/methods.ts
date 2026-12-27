import type { MessageKey } from "../i18n/translator";
import { predictRaceTime, type TrainingPaces, trainingPaces } from "../paces/vdot";
import type { PlanNote, SessionNote } from "../vault/schema";
import { METRES_PER_KM } from "../units/units";

/**
 * Training methods as three separate layers, registered through one internal registry: how fast
 * (pace), how hard the week is (intensity), how the plan builds (structure).
 */
export type RaceDistance = PlanNote["race_distance"];
export type SessionType = SessionNote["type"];
export const PHASES = ["base", "build", "specific", "taper"] as const;
export type Phase = (typeof PHASES)[number];

/** Quality sessions: what the safety rules and the alerts count as hard. */
export const HARD_SESSION_TYPES: ReadonlySet<SessionType> = new Set([
  "tempo",
  "threshold",
  "intervals",
  "repetition",
  "fartlek",
  "test",
  "race",
]);

/** Longest single run, km, per race distance. */
export const LONG_RUN_CAP_KM: Readonly<Record<RaceDistance, number>> = {
  "5k": 14,
  "10k": 18,
  half: 22,
  marathon: 32,
};

/**
 * Longest single run by time, minutes: slower runners reach these before the distance cap. The
 * long run gets the first two, any other run the last.
 */
export const RUN_CAP_MIN = { long: 150, marathonLong: 180, other: 90 } as const;

interface MethodBase {
  readonly id: string;
  readonly name: MessageKey;
}

export interface PaceModel extends MethodBase {
  readonly kind: "pace";
  paces(vdot: number): TrainingPaces;
  raceTime_s(vdot: number, distance_m: number): number;
}

export interface IntensityModel extends MethodBase {
  readonly kind: "intensity";
  /** The quality sessions of one week, hardest first; `count` of them. */
  hardSessions(phase: Phase, distance: RaceDistance, count: number): SessionType[];
}

export interface StructureInput {
  readonly raceDistance: RaceDistance;
  readonly weeks: number;
  readonly weeklyVolume_m: number;
  /** The most the runner's days can hold with every run within its caps. */
  readonly maxWeekly_m: number;
  /** Length of the plan these weeks finish, when recalculating; phases follow it. */
  readonly fullWeeks?: number;
}

export interface WeekOutline {
  readonly phase: Phase;
  /** Planned volume, without the goal race. */
  readonly distance_m: number;
}

export interface StructureModel extends MethodBase {
  readonly kind: "structure";
  /** Fewest weeks the structure can build a plan in, per race distance. */
  readonly minWeeks: Readonly<Record<RaceDistance, number>>;
  /** Fewest weeks left in which a plan already under way can still be recalculated. */
  readonly minWeeksLeft: Readonly<Record<RaceDistance, number>>;
  weeks(input: StructureInput): WeekOutline[];
}

export type Method = PaceModel | IntensityModel | StructureModel;
export type MethodKind = Method["kind"];
type MethodOf<K extends MethodKind> = Extract<Method, { kind: K }>;

export class MethodRegistry {
  private readonly methods = new Map<string, Method>();

  register(method: Method): void {
    const key = `${method.kind}:${method.id}`;
    if (this.methods.has(key)) throw new Error(`A ${method.kind} method "${method.id}" exists.`);
    this.methods.set(key, method);
  }

  get<K extends MethodKind>(kind: K, id: string): MethodOf<K> | undefined {
    return this.methods.get(`${kind}:${id}`) as MethodOf<K> | undefined;
  }

  list<K extends MethodKind>(kind: K): MethodOf<K>[] {
    return [...this.methods.values()].filter((m): m is MethodOf<K> => m.kind === kind);
  }
}

export const vdotPaces: PaceModel = {
  kind: "pace",
  id: "fitness-score",
  name: "method.vdot",
  paces: (vdot) => trainingPaces(vdot).value,
  raceTime_s: (vdot, distance_m) => predictRaceTime(vdot, distance_m).value,
};

/** The session closest to the race's own effort. */
function raceSpecific(distance: RaceDistance, polarized: boolean): SessionType {
  if (distance === "marathon") return "tempo"; // marathon pace, the one moderate session
  if (distance === "half") return polarized ? "intervals" : "threshold";
  return "intervals";
}

function intensity(id: "polarized" | "pyramidal", name: MessageKey): IntensityModel {
  const polarized = id === "polarized";
  const byPhase: Record<Phase, (d: RaceDistance) => SessionType[]> = polarized
    ? {
        base: () => ["repetition"],
        build: () => ["intervals", "repetition"],
        // The race's own session first, so one hard day a week still trains marathon pace.
        specific: (d) => {
          const specific = raceSpecific(d, true);
          return [specific, specific === "intervals" ? "repetition" : "intervals"];
        },
        taper: (d) => [raceSpecific(d, true)],
      }
    : {
        base: () => ["fartlek"],
        build: () => ["threshold", "intervals"],
        specific: (d) => {
          const specific = raceSpecific(d, false);
          return [specific, specific === "intervals" ? "threshold" : "intervals"];
        },
        taper: (d) => [raceSpecific(d, false)],
      };
  return {
    kind: "intensity",
    id,
    name,
    hardSessions: (phase, distance, count) => byPhase[phase](distance).slice(0, count),
  };
}

export const polarizedIntensity = intensity("polarized", "method.polarized");
export const pyramidalIntensity = intensity("pyramidal", "method.pyramidal");

export const BLOCK = {
  /** Loading weeks rise this much over the highest week so far (rule warns above 10%). */
  growth: 0.09,
  /**
   * Every fourth week is lighter by this much (the rule needs at least 8%). Growth resumes
   * the week after: 1.09 / 0.85 is a 28% step, under the 30% week-to-week ramp alert.
   */
  downCut: 0.15,
  downEvery: 4,
  /** Shares of the pre-taper weeks; specific takes the rest. */
  baseShare: 0.4,
  buildShare: 0.3,
  /** Peak weekly volume, km, per race distance. */
  peakCap_km: { "5k": 60, "10k": 70, half: 80, marathon: 110 },

  /** Taper weeks (the last is race week) as shares of the peak week, within RULES.taperWeeks. */
  taper: { "5k": [0.7, 0.4], "10k": [0.7, 0.4], half: [0.7, 0.4], marathon: [0.75, 0.55, 0.35] },
  minWeeks: { "5k": 6, "10k": 6, half: 8, marathon: 12 },
  /** One week before the taper: once it starts, new training no longer helps the race. */
  minWeeksLeft: { "5k": 3, "10k": 3, half: 3, marathon: 4 },
} as const;

/** Base, build, race-specific and taper blocks, with 3:1 loading and a fixed taper. */
export const blockStructure: StructureModel = {
  kind: "structure",
  id: "block",
  name: "method.block",
  minWeeks: BLOCK.minWeeks,
  minWeeksLeft: BLOCK.minWeeksLeft,
  weeks({ raceDistance, weeks, weeklyVolume_m, maxWeekly_m, fullWeeks = weeks }) {
    const taper = BLOCK.taper[raceDistance];
    const build = weeks - taper.length;
    const cap = Math.max(
      weeklyVolume_m,
      Math.min(BLOCK.peakCap_km[raceDistance] * METRES_PER_KM, maxWeekly_m)
    );
    const fullBuild = fullWeeks - taper.length;
    const weeksDone = fullWeeks - weeks;
    const baseWeeks = Math.max(1, Math.round(fullBuild * BLOCK.baseShare)) - weeksDone;
    const buildWeeks = Math.max(1, Math.round(fullBuild * BLOCK.buildShare));

    const outline: WeekOutline[] = [];
    let highest = weeklyVolume_m;
    for (let i = 0; i < build; i++) {
      const fromPeak = build - 1 - i;
      const phase: Phase =
        i < baseWeeks ? "base" : i < baseWeeks + buildWeeks ? "build" : "specific";
      // No lighter week straight after the start: there is nothing to recover from yet.
      const down = i >= 2 && fromPeak % BLOCK.downEvery === BLOCK.downEvery - 1;
      const distance = down
        ? highest * (1 - BLOCK.downCut)
        : i === 0
          ? weeklyVolume_m
          : Math.min(cap, highest * (1 + BLOCK.growth));
      if (!down) highest = Math.max(highest, distance);
      outline.push({ phase, distance_m: distance });
    }
    const peak = highest;
    for (const share of taper) outline.push({ phase: "taper", distance_m: peak * share });
    return outline;
  },
};

/** Registry with the built-in methods. */
export function builtInMethods(): MethodRegistry {
  const registry = new MethodRegistry();
  for (const method of [vdotPaces, polarizedIntensity, pyramidalIntensity, blockStructure]) {
    registry.register(method);
  }
  return registry;
}
