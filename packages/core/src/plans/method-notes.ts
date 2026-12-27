import { joinPath, safeFileName, type VaultLayout } from "../vault/paths";
import type { Store } from "../vault/store";

/**
 * Notes explaining each method, the safety rules and the disclaimer. They are copied
 * into the vault on the first generated plan, never overwritten, so the user can edit them.
 * English only for now: the titles are link targets, so translating them needs a per-language
 * file name. Numbers in the text are checked against the code in method-notes.test.ts.
 */
export const METHOD_NOTE_IDS = [
  "fitness-score",
  "polarized",
  "pyramidal",
  "block",
  "strength",
  "safety",
  "disclaimer",
] as const;
export type MethodNoteId = (typeof METHOD_NOTE_IDS)[number];

export interface MethodNote {
  readonly id: MethodNoteId;
  /** Note name, also the wikilink target. */
  readonly title: string;
  readonly body: string;
}

const METHODS_FOLDER = "Methods";

const DISCLAIMER_TITLE = "ClearPace - Not medical advice";
const DISCLAIMER_LINK = `[[${DISCLAIMER_TITLE}]]`;

export const METHOD_NOTES: Readonly<Record<MethodNoteId, MethodNote>> = {
  "fitness-score": {
    id: "fitness-score",
    title: "ClearPace - Fitness score paces",
    body: `# Fitness score paces

**What it is.** The fitness score is a single number worked out from a recent race. ClearPace uses it to set training paces and to predict race times. It comes from the equations Jack Daniels and Jimmy Gilbert published in 1979, not from copyrighted tables in books.

**The formulas.**

- Oxygen cost of running at speed *v* (metres per minute): VO2 = −4.60 + 0.182258·v + 0.000104·v²
- Share of VO2max you can hold for *t* minutes: 0.8 + 0.1894393·e^(−0.012778·t) + 0.2989558·e^(−0.1932605·t)
- Fitness score = oxygen cost of the race pace ÷ that share.

**Training paces** are speeds whose oxygen cost is a share of the fitness score: easy about 63–73%, threshold 88%, interval 97.5% (roughly 3K to 5K race pace), repetition 107%. Marathon pace is the predicted marathon pace. Race predictions solve the same equations for time. The pace shares are ClearPace's own settings, close to widely used coaching pace charts; they are not a trial result.

**What the evidence says, and the limits.** In ClearPace's tests, race predictions and fitness scores round-trip within 0.01 for scores 30 to 75 across 5K to marathon distances, and match an independent solver of the 1979 equations; outside that range they are not checked. The predictions assume you trained for the distance: a fast 5K predicts a marathon time that most people only reach with the long runs to match. Heat, hills and fatigue slow every pace. Update your recent race after a new result.

VDOT is a trademark of The Run SMART Project. ClearPace is not affiliated with it; its fitness score uses the equations Daniels and Gilbert published in 1979.

**Sources.**

- Daniels J, Gilbert J. *Oxygen Power: Performance Tables for Distance Runners.* 1979.

${DISCLAIMER_LINK}
`,
  },
  polarized: {
    id: "polarized",
    title: "ClearPace - Polarized training",
    body: `# Polarized training

**What it is.** Most running is easy, and the quality sessions are clearly hard: intervals and short repetitions. Little time is spent in between, at threshold. Descriptions of elite endurance athletes put roughly 80% of sessions at easy intensity (Seiler, 2010).

**How ClearPace uses it.** Base weeks have short repetitions, build weeks intervals and repetitions, and race-specific weeks intervals plus repetitions. Marathon plans swap the repetitions in race-specific weeks for a marathon-pace run, because marathon pace is the race itself; with one hard day a week, that run is the hard session. ClearPace chooses the session types; it does not measure or enforce an 80/20 split of your time.

**What the evidence says, and the limits.** A 9-week trial in well-trained endurance athletes found larger gains with polarized training than with threshold, high-intensity or high-volume training (Stöggl and Sperlich, 2014). A 2024 meta-analysis of 17 studies found polarized training improved VO2peak more than other distributions, mostly in programmes under 12 weeks and in higher-level athletes, with no advantage in time trials or other performance measures (Oliveira et al., 2024). Most studies are short and use trained athletes rather than recreational runners.

**Sources.**

- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? *Int J Sports Physiol Perform.* 2010;5(3):276–91.
- Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. *Front Physiol.* 2014;5:33.
- Oliveira PS, Boppre G, Fonseca H. Comparison of polarized versus other types of endurance training intensity distribution on athletes' endurance performance: a systematic review with meta-analysis. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

${DISCLAIMER_LINK}
`,
  },
  pyramidal: {
    id: "pyramidal",
    title: "ClearPace - Pyramidal training",
    body: `# Pyramidal training

**What it is.** Most running is easy, less is at threshold ("comfortably hard"), and the least is at interval pace and faster. The time shrinks as intensity rises, like a pyramid. A review of highly trained and elite distance runners found most train this way, with polarized training more common among 1500 m runners and in the competition period (Casado et al., 2022).

**How ClearPace uses it.** Base weeks have a fartlek by feel. Build weeks have a threshold run and intervals. Race-specific weeks have the session closest to the race (intervals for 5K and 10K, threshold for the half, a marathon-pace run for the marathon) plus threshold or intervals.

**What the evidence says, and the limits.** The 2024 meta-analysis in the polarized note found polarized training improved VO2peak more, mostly in programmes under 12 weeks, with no advantage in other performance measures. Choose the one you enjoy and can repeat.

**Sources.**

- Casado A, González-Mohíno F, González-Ravé JM, Foster C. Training periodization, methods, intensity distribution, and volume in highly trained and elite distance runners: a systematic review. *Int J Sports Physiol Perform.* 2022;17(6):820–33.
- Oliveira PS, Boppre G, Fonseca H. *Sports Med.* 2024;54:2071–95. https://doi.org/10.1007/s40279-024-02034-z

${DISCLAIMER_LINK}
`,
  },
  block: {
    id: "block",
    title: "ClearPace - Phased periodization",
    body: `# Phased periodization

**What it is.** The plan builds in phases, each with its own job: base (aerobic volume), build (more volume and longer quality sessions), race-specific (sessions close to race pace and effort) and taper (less volume so you arrive fresh).

**The rules ClearPace follows.**

- About 40% of the weeks before the taper are base, 30% build, and the rest race-specific.
- Volume starts at what you run now and rises 9% a week over the highest week so far.
- About every fourth week, counted back from the peak, is 15% lighter; none comes in the first two weeks. Growth resumes the week after, a step of about 28%.
- Peak volume is capped by race distance and by your running days, and never set below what you run now.
- The long run stops at 150 minutes (180 for the marathon) and every other run at 90, so slower runners are not on their feet for hours longer. These limits are ClearPace's own settings.
- The taper is 2 weeks (70% then 40% of the peak week, a mean cut of 45%) for 5K to half marathon, and 3 weeks (75%, 55%, 35%) for the marathon, keeping one quality session a week.

**What the evidence says, and the limits.** A meta-analysis across endurance sports found the best performance gains with a taper of about 2 weeks that cuts volume by 41–60% and keeps intensity (Bosquet et al., 2007). A 2023 meta-analysis of 14 studies agreed: up to 3 weeks, volume cut by 41–60%, intensity and frequency kept (Wang et al., 2023). Lighter weeks every few weeks are a coaching convention, not a trial result. No single growth rate is proven to prevent injury.

**Sources.**

- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. *PLoS One.* 2023;18(5):e0282838.

${DISCLAIMER_LINK}
`,
  },
  strength: {
    id: "strength",
    title: "ClearPace - Strength training",
    body: `# Strength training

**What it is.** Heavy lifts (squats, deadlifts, step-ups, calf raises) and jumps (hops, bounds, box jumps), added to your running. Pick up to 2 **strength days** when you make a plan, and ClearPace adds a session on each.

**When to do them.** You choose the days; only the long-run day is ruled out. On a day that also has a run, ClearPace puts strength in the afternoon.

- Best: the afternoon of a hard-run day. Run first, lift at least 3 hours later (6 is better), so hard days stay hard and easy days stay easy.
- Otherwise a rest day, then the afternoon of an easy day. Avoid the day before the long run or a hard session.
- While building: 40 minutes each. In the race-specific weeks: one of 40 minutes and, with two a week, one light one of 25. In the taper: one light session of 20 minutes, early in the week. Race week: none.

**What the evidence says.** In controlled trials, 2–3 strength sessions a week for 8–12 weeks made trained runners more economical: they used less energy at the same pace (Balsalobre-Fernández et al., 2016). A larger review found the best results when heavy lifting and jumps are combined (Llanos-Lagos et al., 2024). Running right after lifting, or lifting right after running, blunts both: a gap of 6 hours or more worked better than none (Robineau et al., 2016). The benefit lasts for weeks, so cutting back before a race costs little.

**What ClearPace does with strength.** Strength sessions and workouts are measured in time. They never count toward weekly distance, alerts or the running safety rules. A strength workout from your watch (Garmin's "Strength training") is matched to the strength session of that day.

**Sources.**

- Balsalobre-Fernández C, Santos-Concejero J, Grivas GV. Effects of strength training on running economy in highly trained runners: a systematic review with meta-analysis of controlled trials. *J Strength Cond Res.* 2016;30(8):2361–8.
- Llanos-Lagos C, Ramirez-Campillo R, Moran J, Sáez de Villarreal E. Effect of strength training programs in middle- and long-distance runners' economy at different running speeds: a systematic review with meta-analysis. *Sports Med.* 2024. https://doi.org/10.1007/s40279-023-01978-y
- Robineau J, Babault N, Piscione J, Lacome M, Bigard AX. Specific training effects of concurrent aerobic and strength exercises depend on recovery duration. *J Strength Cond Res.* 2016;30(3):672–83.

${DISCLAIMER_LINK}
`,
  },
  safety: {
    id: "safety",
    title: "ClearPace - Safety rules",
    body: `# Safety rules

ClearPace's plan generator builds every plan within these rules. A rule has two levels: a warning asks you to look, a failure means the plan breaks it.

- **Weekly volume.** Warning when a week is more than 10% and more than 5 km above the highest week before it; failure above 30% and 10 km. The evidence is weak: the "10% rule" has not been shown to prevent injuries (Buist et al., 2008), and in novices only some injury types were more common after increases above 30% over two weeks (Nielsen et al., 2014).
- **Lighter weeks.** In plans of 12 weeks or more, no more than 5 weeks in a row without a week at least 8% below the highest so far.
- **Long-run share.** Warning when the long run is over 35% of the week (45% in weeks of four runs or fewer), failure over 55%. High-volume coaching guidelines often advise about 25–30%; low-volume beginner plans often go higher.
- **Hard sessions.** Warning above 2 a week, failure above 3, and a warning for two on consecutive days. The limit of 2 is ClearPace's own rule of thumb, not a trial result. Fartleks, tests and races count as hard.
- **Taper.** 1–2 weeks for 5K to half marathon and 2–3 for the marathon, with a mean cut of 41–60% from the peak week (Bosquet et al., 2007).

**Alerts** compare what you ran with your plan. One example: a run more than 10% longer than your longest of the previous 30 days. In a study of 5,205 runners, injuries were more common after such spikes (Frandsen et al., 2025), an association rather than proof of cause. Other alerts cover a week well over plan, easy runs done too hard, and missed or extra sessions. Each alert says why. You can keep the plan; nothing changes without your choice.

**What ClearPace does not claim.** The acute:chronic workload ratio is shown for information only: research shows it does not predict injury reliably (Impellizzeri et al., 2020, 2021). No rule can promise you stay injury-free.

**Sources.**

- Buist I, Bredeweg SW, van Mechelen W, et al. No effect of a graded training program on the number of running-related injuries in novice runners. *Am J Sports Med.* 2008;36(1):33–9.
- Nielsen RØ, Parner ET, Nohr EA, et al. Excessive progression in weekly running distance and risk of running-related injuries. *J Orthop Sports Phys Ther.* 2014;44(10):739–47.
- Frandsen JSB, Hulme A, Parner ET, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. *Br J Sports Med.* 2025;59(17):1203–10. https://doi.org/10.1136/bjsports-2024-109380
- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. *Med Sci Sports Exerc.* 2007;39(8):1358–65.
- Impellizzeri FM, Tenan MS, Kempton T, et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. *Int J Sports Physiol Perform.* 2020;15(6):907–13.
- Impellizzeri FM, Woodcock S, Coutts AJ, et al. What role do chronic workloads play in the acute to chronic workload ratio? *Sports Med.* 2021;51(3):581–92.

${DISCLAIMER_LINK}
`,
  },
  disclaimer: {
    id: "disclaimer",
    title: DISCLAIMER_TITLE,
    body: `# Not medical advice

ClearPace is an educational tool, and you use it at your own risk. Its plans, paces and alerts come from published training methods and the safety rules explained in these notes. They are not medical advice and not a substitute for a coach, doctor or physiotherapist. ClearPace is not designed for runners under 18.

- Check with a doctor before starting or sharply increasing training if you have a heart condition, high blood pressure, diabetes, asthma or another long-term condition, take regular medication, are pregnant, are new to exercise or returning after a long break, or are recovering from illness or injury.
- Call emergency services for chest pain, fainting or severe breathlessness. Stop running and get medical advice for dizziness, palpitations or pain that gets worse.
- Pain that changes how you run is a reason to rest, not to follow the plan.
- Heat, humidity and altitude make every pace harder. Slow down, drink, and skip hard sessions in extreme conditions.

You decide what you run. ClearPace never changes your plan without your choice.
`,
  },
};

export function methodNotePath(layout: VaultLayout, id: MethodNoteId): string {
  return joinPath(layout.root, METHODS_FOLDER, `${safeFileName(METHOD_NOTES[id].title)}.md`);
}

/** The wikilink to a method note, e.g. "[[ClearPace - Fitness score paces]]". */
export function methodNoteLink(id: MethodNoteId): string {
  return `[[${METHOD_NOTES[id].title}]]`;
}

/**
 * Copies the method notes that are not in the vault yet; an existing note is left as it is.
 * A note that cannot be written is skipped: the links still work once it exists.
 */
export async function writeMethodNotes(store: Store, layout: VaultLayout): Promise<number> {
  let created = 0;
  for (const id of METHOD_NOTE_IDS) {
    const path = methodNotePath(layout, id);
    try {
      if (await store.exists(path)) continue;
      await store.create(path, METHOD_NOTES[id].body);
      created++;
    } catch {
      // Another write got there first, or the folder is blocked; the plan does not depend on it.
    }
  }
  return created;
}
