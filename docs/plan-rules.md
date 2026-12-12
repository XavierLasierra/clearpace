# Plan rules, load and alerts

ClearPace checks every plan, generated or hand-written, against the rules below (vault decisions D-011 and D-016). Each rule has a threshold and the source it rests on. Where the evidence is weak, the rule says so, and the threshold was calibrated so that the most-followed published plans pass.

A rule gives one of two results. **Warn** asks for a look and is allowed in a plan. **Fail** means the plan breaks the rule, and a generated plan must have none. The code is `packages/core/src/plans/rules.ts` (constants in `RULES`), and its tests run the rules on the reference plans in `packages/core/src/testing/reference-plans.ts`. Change the code, the tests and this document together.

Plans and alerts are educational. They are not medical advice, and no rule here predicts injury.

## Plan rules

Weekly distance excludes the goal race itself. "Hard" sessions are tempo, threshold, intervals, repetition, fartlek, tests and races, including tune-up races.

| Rule                                                                                     | Warn                                                      | Fail                                                                           | Source and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :--------------------------------------------------------------------------------------- | :-------------------------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Volume progression**: a week against the highest week before it                        | more than 10% and more than 5 km above                    | more than 30% and more than 10 km above                                        | The "10% rule" has little support. Buist et al. (2008) found no fewer injuries with a 10% progression than with a standard one. In Nielsen et al. (2014), novices who increased by more than 30% over two weeks had an overall injury hazard ratio of 1.59 (95% CI 0.96–2.66), which is not significant; the excess showed only for some injury types. ClearPace checks one week at a time, a stricter proxy for that two-week window. The distance floor lets small plans add a few km. |
| **Down weeks**: in plans of 12 weeks or more, before the taper                           |                                                           | more than 5 weeks in a row without a week at least 8% below the highest so far | A coaching convention, not a trial result. In the Higdon Novice 1 marathon, a step-back week comes every 2–4 weeks and cuts 8–50%. Pfitzinger and Daniels use recovery weeks too; their cadence is not yet checked against the books.                                                                                                                                                                                                                                                    |
| **Long-run share**: the longest run against the week's distance, all weeks but race week | over 35%                                                  | over 55%                                                                       | Daniels and the Hansons cap the long run at about 25–30% of weekly volume. Low-volume novice plans go higher: Higdon Novice 1 marathon reaches 51.7%, Novice 10K 52.4%. The warn line marks where the published high-volume advice ends.                                                                                                                                                                                                                                                 |
| **Hard sessions per week**                                                               | more than 2                                               | more than 3                                                                    | ClearPace's own heuristic. It fits the polarized and pyramidal distributions, where about 80% of training time is easy (Seiler, 2010; Stöggl and Sperlich, 2014); those sources give time in zones, not session counts. The race in race week counts.                                                                                                                                                                                                                                    |
| **Hard-session spacing**                                                                 | two hard sessions on consecutive days                     |                                                                                | The hard–easy principle (Daniels; Bowerman). Needs session dates, counted 0-based from the plan's first day.                                                                                                                                                                                                                                                                                                                                                                             |
| **Taper length**: weeks after the peak week, race week included                          | outside 1–2 weeks (5K, 10K, half) or 2–3 weeks (marathon) | none (the last week is the peak), or more than 4                               | Bosquet et al. (2007): an optimal taper lasts about 2 weeks. Published plans taper for 1 week (Higdon 5K to half) to 3 weeks (Higdon and Pfitzinger marathons).                                                                                                                                                                                                                                                                                                                          |
| **Taper volume**: mean taper-week distance against the peak week                         | a cut outside 41–60%                                      | a cut under 20% or over 85%                                                    | Bosquet et al. (2007), meta-analysis of 27 studies: over a taper of about 2 weeks, cut volume by 41–60% and keep intensity and frequency. Wang et al. (2023) found the same band effective for endurance athletes with tapers of up to 21 days. The band is calibrated for 2 weeks, so 1-week tapers may warn.                                                                                                                                                                           |

### Rules that wait for the pace layer (TSK-005)

These need VDOT paces, so they are documented now and enforced once paces exist.

- **Pace tolerance.** A session's target pace must lie within 3% of the VDOT pace for its type: threshold, interval, repetition and marathon pace. Easy and long runs may be slower than the easy range, never faster than its fast end. Daniels gives a range only for easy running, so the 3% band is ClearPace's tolerance, not a published one.
- **Intensity distribution.** At least 70% of planned running time is easy (fail below). Warn below 75%. Seiler (2010) and Casado et al. (2022) put well-trained distance runners at about 75–85% of time at low intensity.
- **Long-run duration.** Warn when a long run is planned beyond 150 minutes (Daniels' cap). Novice marathon plans exceed it, so it is a warning only.

## Reference fixtures

- **VDOT points** (`testing/vdot-fixtures.ts`): race times for VDOT 30 to 75 at 5K, 10K, half and marathon (39 points), from the tables in Daniels' Running Formula. Each point was checked against the Daniels and Gilbert (1979) equations and agrees within 0.1 VDOT. The tolerance for the TSK-005 implementation is 0.15 VDOT.
- **Training paces for VDOT 50** (same file): easy 4:56–5:34, marathon 4:31, threshold 4:15, interval 3:55 and repetition 3:37 per km. These are where Daniels-based calculators and table reproductions agree; the book's Table 5.2 is not open, so the owner checks them. Through the oxygen-cost equation, they sit at about 63–73% (easy), 82% (marathon), 88% (threshold), 97% (interval) and 107% (repetition) of VO2max. TSK-005 settles its percentages against them, with a tolerance of 3 s/km.
- **Reference plans** (`testing/reference-plans.ts`), summary metrics only, never plan text:
  - Hal Higdon Novice 1 marathon and half marathon, Novice 10K and Novice 5K, read from halhigdon.com. None fails a rule. They warn on long-run share, which is high in low-volume plans, on the taper cut (38% for the 5K, 61% for the half), and, in the marathon, on volume progression in weeks 10, 13 and 15 (+21%, +12.5%, +11%).
  - The owner's Half Marathon 2027 plan. It fails one rule: in week 2 the long run is 13 of 23 km (57%). The fixture keeps it as an expected finding. The plan also warns on its taper: weeks 11–13 after the 58 km peak read as 3 taper weeks, with a 37% mean cut.
  - Pfitzinger 18/55 and Hansons beginner marathon are recorded as peak figures from secondary sources only. They are not detailed enough to run the rules on. Daniels' plans have no fixture yet. The owner checks these against the books.

## Training load

One number per workout, on the scale of Training Stress Score: 100 is one hour at threshold. The load for a workout is

```
load = duration_h × IF² × 100
```

where IF, the intensity factor, comes from heart rate or pace:

- **Heart rate, when the workout has an average and the runner profile has resting and threshold heart rate.** IF = (HR_avg − HR_rest) / (HR_threshold − HR_rest), the heart-rate-reserve form of hrTSS. Heart rate reflects the runner's internal load, including heat and hills.
- **Pace, otherwise.** IF = VO2(v) / VO2(v_T), where VO2(v) is the oxygen cost of the average speed from the Daniels and Gilbert equation, and v_T is the runner's threshold speed from VDOT. At threshold pace the oxygen cost is 88% of VDOT by definition, so IF = VO2(v) / (0.88 × VDOT). VDOT comes from the recent race in the runner profile. This is a pace-based TSS (rTSS) without grade adjustment.

IF is clamped at 0, with no upper cap, and the load is rounded to one decimal. A walk-paced run can score 0, which is still a load.

Limits: average pace under-counts interval sessions, because recoveries pull the average down. Lap data can fix this later. Without a VDOT or a heart-rate profile, a workout has no load, and the alerts below fall back to distance.

## Alerts

Alerts compare what was run with the plan (TSK-009). Each signal has a level, and a week's alert takes the highest level of its signals. Two medium signals in one week make a high alert. Every alert names its signals and offers "keep plan"; "recalculate remaining weeks" will join it once the plan generator exists (TSK-007). Nothing changes without the user's choice. Medium signals of two different kinds make a high alert; several spikes in one week count as one signal, the largest.

The training view shows this week's alert and last week's. This week is still under way, so its volume and ramp are lower bounds, and only sessions dated before today can count as missed. "Keep plan" hides the alert for that plan and week until it rises to a higher level.

| Signal                                                                                                      | Low                                                                                                                   | Medium                                                       | High                  | Source                                                                                                                                                                                                                                                                                        |
| :---------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- | :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Single-run spike**: a run against the longest run of the previous 30 days                                 | more than 10% longer                                                                                                  | more than 30% longer                                         | more than 100% longer | Frandsen et al. (2025), 5,205 runners: injury rate rose with spikes above 10% (HRR 1.64 for 10–30%, 1.52 for 30–100%, 2.28 above 100%). The levels follow the spike's size. That is a presentation choice, not an effect gradient: the 30–100% group had a lower ratio than the 10–30% group. |
| **Weekly volume above plan**                                                                                | more than 20% over the planned distance                                                                               | more than 40% over                                           |                       | Heuristic.                                                                                                                                                                                                                                                                                    |
| **Week-to-week ramp**: actual distance against the previous week, when the previous week was at least 10 km | more than 30% higher                                                                                                  |                                                              |                       | Nielsen et al. (2014), two-week window. Frandsen et al. (2025) found no link for week-to-week change, so this signal stays low.                                                                                                                                                               |
| **Intensity above plan**                                                                                    | an easy or long run faster than the easy range's fast end by more than 5%, or with average heart rate above threshold | two such runs in a week, or more hard sessions than planned  |                       | The plan's intensity distribution (Seiler, 2010).                                                                                                                                                                                                                                             |
| **Missed sessions**                                                                                         | 2 or more missed in a week, or the long run missed                                                                    | less than half the planned distance run for 2 weeks in a row |                       | Heuristic. It suggests recalculating, not making up the runs.                                                                                                                                                                                                                                 |
| **Extra sessions**: from the plan's first session on                                                        | a run outside the plan                                                                                                |                                                              |                       | Information.                                                                                                                                                                                                                                                                                  |

A run counts as **hard** when its average pace is within 3% of threshold pace (or faster), or its average heart rate is at threshold heart rate or above. Average pace hides the efforts of an interval session, so this undercounts rather than overcounts. Without paces or threshold heart rate, the intensity signals are skipped. The code is `packages/core/src/tracking/alerts.ts` (constants in `ALERTS`).

**ACWR** (acute:chronic workload ratio: the last 7 days' load against the weekly average of the 21 days before them, uncoupled) is shown as information only. It never raises an alert by itself and is never presented as injury risk. Impellizzeri et al. (2020, 2021) showed the ratio is statistically fragile and does not predict injury reliably. Frandsen et al. (2025) even found ACWR spikes associated with lower risk.

## Review rubric

The owner reviews sample plans (5K, 10K, half, marathon; two levels each) with this checklist. It is adapted from the 22 criteria in Düking et al. (2024). Rate each item from 1 (bad) to 5 (good), or 0 when it does not apply, and add a comment.

**Primary**

1. Overall quality of the plan.
2. Advises a health check for runners at higher risk.
3. States a clear goal: race, distance, target time.
4. Overall testing approach.
5. Tests the starting level (recent race or time trial).
6. Derives the training variables from the test (VDOT paces, heart-rate zones).
7. Retests during the plan to see the training effect.
8. Overall monitoring approach.
9. Monitors internal load (heart rate, how the run felt).
10. Monitors external load (distance, pace).
11. Accounts for context (heat, altitude, terrain).
12. Training types fit the goal and the method.
13. Training volume fits the runner's level.
14. Training intensities fit the runner's level.
15. Training frequency fits the runner's week.
16. Volume progression, with down weeks and a taper.
17. Intensity progression.
18. Frequency progression.

**Secondary**

19. Nutrition and fuelling (long runs, race day).
20. Recovery (sleep, easy days, rest days).
21. Psychological skills (pacing strategy, race plan).
22. Skill work (strides, drills, running technique).

Düking et al. found ChatGPT plans weakest on volume progression and intensity (items 13, 14, 16 and 17). The plan rules above check those items automatically.

## References

- Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc. 2007;39(8):1358–65. https://pubmed.ncbi.nlm.nih.gov/17762369/
- Buist I, Bredeweg SW, van Mechelen W, et al. No effect of a graded training program on the number of running-related injuries in novice runners. Am J Sports Med. 2008;36(1):33–9.
- Casado A, González-Mohíno F, González-Ravé JM, Foster C. Training periodization, methods, intensity distribution, and volume in highly trained and elite distance runners: a systematic review. Int J Sports Physiol Perform. 2022;17(6):820–33.
- Daniels J. Daniels' Running Formula. Human Kinetics.
- Daniels J, Gilbert J. Oxygen Power: Performance Tables for Distance Runners. 1979.
- Düking P, Sperlich B, Voigt L, et al. ChatGPT generated training plans for runners are not rated optimal by coaching experts, but increase in quality with additional input information. J Sports Sci Med. 2024;23:56–72. https://pmc.ncbi.nlm.nih.gov/articles/PMC10915606/
- Frandsen JSB, Hulme A, Parner ET, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. Br J Sports Med. 2025;59(17):1203–10. https://doi.org/10.1136/bjsports-2024-109380
- Impellizzeri FM, Tenan MS, Kempton T, et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. Int J Sports Physiol Perform. 2020;15(6):907–13.
- Impellizzeri FM, Woodcock S, Coutts AJ, et al. What role do chronic workloads play in the acute to chronic workload ratio? Time to dismiss ACWR and its underlying theory. Sports Med. 2021;51(3):581–92.
- Nielsen RØ, Parner ET, Nohr EA, et al. Excessive progression in weekly running distance and risk of running-related injuries: an association which varies according to type of injury. J Orthop Sports Phys Ther. 2014;44(10):739–47.
- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform. 2010;5(3):276–91.
- Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. Front Physiol. 2014;5:33.
- Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. PLoS One. 2023;18(5):e0282838. https://pubmed.ncbi.nlm.nih.gov/37163550/
- Hal Higdon training programs (Novice 1 marathon and half marathon, Novice 10K, Novice 5K), halhigdon.com, read 2026-12-12.
