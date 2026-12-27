# Plan rules, load and alerts

ClearPace checks every plan, generated or hand-written, against the rules below. Each rule has a threshold and the source it rests on. Where the evidence is weak, the rule says so, and the threshold reflects common open coaching practice.

A rule gives one of two results. **Warn** asks for a look and is allowed in a plan. **Fail** means the plan breaks the rule, and a generated plan must have none. The code is `packages/core/src/plans/rules.ts` (constants in `RULES`), and its tests run the rules on the sample plans in `packages/core/src/testing/reference-plans.ts`. Change the code, the tests and this document together.

Plans and alerts are educational. They are not medical advice, and no rule here predicts injury.

## Plan rules

Weekly distance excludes the goal race itself. "Hard" sessions are tempo, threshold, intervals, repetition, fartlek, tests and races, including tune-up races.

| Rule                                                                                     | Warn                                                      | Fail                                                                           | Source and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :--------------------------------------------------------------------------------------- | :-------------------------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Volume progression**: a week against the highest week before it                        | more than 10% and more than 5 km above                    | more than 30% and more than 10 km above                                        | The "10% rule" has little support. Buist et al. (2008) found no fewer injuries with a 10% progression than with a standard one. In Nielsen et al. (2014), novices who increased by more than 30% over two weeks had an overall injury hazard ratio of 1.59 (95% CI 0.96–2.66), which is not significant; the excess showed only for some injury types. ClearPace checks one week at a time, a stricter proxy for that two-week window. The distance floor lets small plans add a few km. |
| **Down weeks**: in plans of 12 weeks or more, before the taper                           |                                                           | more than 5 weeks in a row without a week at least 8% below the highest so far | A coaching convention, not a trial result. Common coaching practice places a lighter recovery week every 3–4 weeks.                                                                                                                                                                                                                                                                                                                                                                      |
| **Long-run share**: the longest run against the week's distance, all weeks but race week | over 35%, or over 45% in weeks of four runs or fewer      | over 55%                                                                       | High-volume coaching guidelines often cap the long run at about 25–30% of weekly volume, while low-volume beginner plans often go higher. The warn line marks where the high-volume guideline ends, and the fail line marks extreme single-run concentration.                                                                                                                                                                                                                            |
| **Hard sessions per week**                                                               | more than 2                                               | more than 3                                                                    | ClearPace's own heuristic. It fits the polarized and pyramidal distributions, where about 80% of training time is easy (Seiler, 2010; Stöggl and Sperlich, 2014); those sources give time in zones, not session counts. The race in race week counts.                                                                                                                                                                                                                                    |
| **Hard-session spacing**                                                                 | two hard sessions on consecutive days                     |                                                                                | The hard–easy principle (Bowerman; common coaching practice). Needs session dates, counted 0-based from the plan's first day.                                                                                                                                                                                                                                                                                                                                                            |
| **Taper length**: weeks after the peak week, race week included                          | outside 1–2 weeks (5K, 10K, half) or 2–3 weeks (marathon) | none (the last week is the peak), or more than 4                               | Bosquet et al. (2007): an optimal taper lasts about 2 weeks. Common coaching practice tapers for 1–2 weeks (5K to half marathon) or 2–3 weeks (marathon).                                                                                                                                                                                                                                                                                                                                |
| **Taper volume**: mean taper-week distance against the peak week                         | a cut outside 41–60%                                      | a cut under 20% or over 85%                                                    | Bosquet et al. (2007), meta-analysis of 27 studies: over a taper of about 2 weeks, cut volume by 41–60% and keep intensity and frequency. Wang et al. (2023) found the same band effective for endurance athletes with tapers of up to 21 days. The band is calibrated for 2 weeks, so 1-week tapers may warn.                                                                                                                                                                           |

### Guidelines that are not checked yet

ClearPace does not check these on a plan, so breaking one gives no warning or failure. They describe what a sound plan should meet.

- **Pace tolerance.** A session's target pace must lie within 3% of the fitness score pace for its type: threshold, interval, repetition and marathon pace. Easy and long runs may be slower than the easy range, never faster than its fast end. The 3% band is ClearPace's tolerance.
- **Intensity distribution.** At least 70% of planned running time should be easy, and preferably 75% or more. Seiler (2010) and Casado et al. (2022) put well-trained distance runners at about 75–85% of time at low intensity.
- **Long-run duration.** A long run should stay within 150 minutes, a widely used coaching guideline. Longer novice marathon runs can exceed it, so a check would only warn. Generated plans already stay within it, or within 180 minutes for the marathon (`docs/plan-generator.md`).

## Reference fixtures

- **Fitness score equations** (`testing/vdot-fixtures.ts`, `paces/vdot.test.ts`): public test parameters covering fitness scores 30 to 75 in steps of 5 across 5K, 10K, half marathon and marathon distances. Tests check that `vdotFromRace` and `predictRaceTime` round-trip within 0.01, that faster times give higher scores and longer distances take longer at the same score, and that spot points match an independent plain-bisection solver of the Daniels and Gilbert (1979) equations.
- **Training paces** (same files): checks that generated paces sit at the documented shares of the fitness score through the oxygen-cost equation — 63–73% (easy), 88% (threshold), 97.5% (interval) and 107% (repetition), with marathon pace equal to the predicted marathon pace — and become faster as the score rises.
- **Sample plans** (`testing/reference-plans.ts`): four made-up recreational plans (5K 8 weeks, 10K 10 weeks, half marathon 12 weeks, marathon 16 weeks) written to follow the rules above (at most ~10% weekly growth, a lighter week every 3rd or 4th week, long run 25–35% of the week, hard sessions never on consecutive days, 1–2 week taper or 2–3 weeks for the marathon). All four pass `checkPlan` with no findings. A separate made-up case in `plans/rules.test.ts` checks that an over-long run (over 55% share) and an off-target taper trigger the expected findings.

## Training load

One number per activity, on the scale of Training Stress Score: 100 is one hour at threshold. The load for an activity is

```
load = duration_h × IF² × 100
```

where IF, the intensity factor, comes from heart rate or pace:

- **Heart rate, when the activity has an average and the runner profile has resting and threshold heart rate.** IF = (HR_avg − HR_rest) / (HR_threshold − HR_rest), the heart-rate-reserve form of hrTSS. Heart rate reflects the runner's internal load, including heat and hills.
- **Pace, otherwise.** IF = VO2(v) / VO2(v_T), where VO2(v) is the oxygen cost of the average speed from the Daniels and Gilbert equation, and v_T is the runner's threshold speed from the fitness score. At threshold pace the oxygen cost is 88% of the fitness score by definition, so IF = VO2(v) / (0.88 × fitness score). The fitness score comes from the recent race in the runner profile. This is a pace-based TSS (rTSS) without grade adjustment.

IF is clamped at 0, with no upper cap, and the load is rounded to one decimal. A walk-paced run can score 0, which is still a load.

Limits: average pace under-counts interval sessions, because recoveries pull the average down. Lap data can fix this later. Without a fitness score or a heart-rate profile, an activity has no load, and the alerts below fall back to distance.

## Alerts

Alerts compare what was run with the plan. Each signal has a level, and a week's alert takes the highest level of its signals. Two medium signals in one week make a high alert. Every alert names its signals and offers "keep plan", and on a generated plan also "recalculate remaining weeks" (see [Everyday use](everyday-use.md#alerts)). Nothing changes without the user's choice. Medium signals of two different kinds make a high alert; several spikes in one week count as one signal, the largest.

The training view shows this week's alert and last week's. This week is still under way, so its volume and ramp are lower bounds, and only sessions dated before today can count as missed. "Keep plan" hides the alert for that plan and week until it rises to a higher level.

| Signal                                                                                                      | Low                                                                                                                   | Medium                                                       | High                  | Source                                                                                                                                                                                                                                                                                        |
| :---------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- | :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Single-run spike**: a run against the longest run of the previous 30 days                                 | more than 10% longer                                                                                                  | more than 30% longer                                         | more than 100% longer | Frandsen et al. (2025), 5,205 runners: injury rate rose with spikes above 10% (HRR 1.64 for 10–30%, 1.52 for 30–100%, 2.28 above 100%). The levels follow the spike's size. That is a presentation choice, not an effect gradient: the 30–100% group had a lower ratio than the 10–30% group. |
| **Weekly volume above plan**                                                                                | more than 20% over the planned distance                                                                               | more than 40% over                                           |                       | Heuristic.                                                                                                                                                                                                                                                                                    |
| **Week-to-week ramp**: actual distance against the previous week, when the previous week was at least 10 km | more than 30% higher                                                                                                  |                                                              |                       | Nielsen et al. (2014), two-week window. Frandsen et al. (2025) found no link for week-to-week change, so this signal stays low.                                                                                                                                                               |
| **Intensity above plan**                                                                                    | an easy or long run faster than the easy range's fast end by more than 5%, or with average heart rate above threshold | two such runs in a week, or more hard sessions than planned  |                       | The plan's intensity distribution (Seiler, 2010).                                                                                                                                                                                                                                             |
| **Missed sessions**                                                                                         | 2 or more missed in a week, or the long run missed                                                                    | less than half the planned distance run for 2 weeks in a row |                       | Heuristic. It suggests recalculating, not making up the runs.                                                                                                                                                                                                                                 |
| **Extra sessions**: from the plan's first session on                                                        | a run outside the plan                                                                                                |                                                              |                       | Information.                                                                                                                                                                                                                                                                                  |

A run counts as **hard** when its average pace is within 3% of threshold pace (or faster), or its average heart rate is at threshold heart rate or above. Average pace hides the efforts of an interval session, so this undercounts rather than overcounts. Without paces or threshold heart rate, the intensity signals are skipped. The code is `packages/core/src/tracking/alerts.ts` (constants in `ALERTS`) and `intensity.ts` beside it (constants in `INTENSITY`).

An easy, recovery or long session that meets the "intensity above plan" test shows as **harder than planned** once it is done. The note's `status` stays `done`.

**Easy running** is the share of a week's distance in easy sessions, planned and done. Whole sessions count as easy or hard, warm-up and cool-down included, because activity notes keep no time per intensity. So it reads lower than the time-in-zone shares in the studies, and no rule or alert uses it. An easy session run harder than planned counts as hard, and so does an unplanned hard run.

**ACWR** (acute:chronic workload ratio: the last 7 days' load against the weekly average of the 21 days before them, uncoupled) is shown as information only. It never raises an alert by itself and is never presented as injury risk. Impellizzeri et al. (2020, 2021) showed the ratio is statistically fragile and does not predict injury reliably. Frandsen et al. (2025) even found ACWR spikes associated with lower risk.

## Review rubric

Before a release, a runner reviews sample plans (5K, 10K, half, marathon; two levels each) with this checklist. It is adapted from the 22 criteria in Düking et al. (2024). Rate each item from 1 (bad) to 5 (good), or 0 when it does not apply, and add a comment.

**Primary**

1. Overall quality of the plan.
2. Advises a health check for runners at higher risk.
3. States a clear goal: race, distance, target time.
4. Overall testing approach.
5. Tests the starting level (recent race or time trial).
6. Derives the training variables from the test (fitness score paces, heart-rate zones).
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
- Daniels J, Gilbert J. Oxygen Power: Performance Tables for Distance Runners. 1979.
- Düking P, Sperlich B, Voigt L, et al. ChatGPT generated training plans for runners are not rated optimal by coaching experts, but increase in quality with additional input information. J Sports Sci Med. 2024;23:56–72. https://pmc.ncbi.nlm.nih.gov/articles/PMC10915606/
- Frandsen JSB, Hulme A, Parner ET, et al. How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study. Br J Sports Med. 2025;59(17):1203–10. https://doi.org/10.1136/bjsports-2024-109380
- Impellizzeri FM, Tenan MS, Kempton T, et al. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. Int J Sports Physiol Perform. 2020;15(6):907–13.
- Impellizzeri FM, Woodcock S, Coutts AJ, et al. What role do chronic workloads play in the acute to chronic workload ratio? Time to dismiss ACWR and its underlying theory. Sports Med. 2021;51(3):581–92.
- Nielsen RØ, Parner ET, Nohr EA, et al. Excessive progression in weekly running distance and risk of running-related injuries: an association which varies according to type of injury. J Orthop Sports Phys Ther. 2014;44(10):739–47.
- Seiler S. What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform. 2010;5(3):276–91.
- Stöggl T, Sperlich B. Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. Front Physiol. 2014;5:33.
- Wang Z, Wang YT, Gao W, Zhong Y. Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis. PLoS One. 2023;18(5):e0282838. https://pubmed.ncbi.nlm.nih.gov/37163550/
