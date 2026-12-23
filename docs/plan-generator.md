# Plan generator

ClearPace makes a race plan from a few answers, with no AI (vault decisions D-003 and D-006). The same input always gives the same plan. Every session note says what the session is for. The code is in `packages/core/src/plans/` (`generate.ts`, `methods.ts`, `write-plan.ts`).

## Input

| Input                  | Allowed                                                                                                                                         |
| :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| Race distance and date | 5K, 10K, half marathon, marathon                                                                                                                |
| Start date             | The plan starts on the first day of the first whole week that ends on the race's weekday                                                        |
| Plan length            | At least 6 weeks (5K, 10K), 8 (half) or 12 (marathon), at most 30                                                                               |
| Fitness                | Fitness score from a recent race (see `docs/plan-rules.md`), 20 to 90                                                                           |
| Weekly distance now    | From 5, 8, 12 or 20 km up; at least 2 km a running day; at most what the running days hold with every run within its caps (below)               |
| Goal time              | Optional, stored in the plan note only; paces come from fitness score                                                                           |
| Your week              | Run days (3 to 7), one long-run day among them, 0 to 2 hard days among them (not the long-run day), 0 to 2 strength days (not the long-run day) |
| Intensity model        | Polarized or pyramidal                                                                                                                          |

## Methods

Each layer is a method in an internal registry, so new methods plug in later (D-006).

- **Pace, fitness score.** Easy, marathon, threshold, interval and repetition paces from the Daniels and Gilbert (1979) equations. Quality sessions get the pace ± 3 s/km, and tempo runs get marathon pace ± 5 s/km. Easy and long runs get the easy range. The race gets the predicted race pace.
- **Intensity, polarized or pyramidal.** These choose the quality sessions of each phase. Polarized keeps them at interval and repetition pace. Pyramidal adds threshold work. Marathon plans in both models use a marathon-pace run for race-specific work, the one moderate-intensity session. The generator chooses session types only; it does not enforce an 80/20 split of time. A 2024 meta-analysis of 17 studies found polarized training improved VO2peak more, mostly in programmes under 12 weeks, with no advantage in other performance measures (Oliveira, Boppre and Fonseca, Sports Medicine, 2024, https://doi.org/10.1007/s40279-024-02034-z).

  | Phase    | Polarized                                                                   | Pyramidal                                  |
  | :------- | :-------------------------------------------------------------------------- | :----------------------------------------- |
  | Base     | Repetitions                                                                 | Fartlek                                    |
  | Build    | Intervals, repetitions                                                      | Threshold, intervals                       |
  | Specific | Intervals, then repetitions (marathon-pace run for the marathon)            | Race-specific, then threshold or intervals |
  | Taper    | One race-specific session a week, race week included (if hard sessions > 0) | Same                                       |

- **Structure, phased periodization.** The weeks before the taper split about 40% base, 30% build and the rest race-specific. Volume starts at what you run now and rises 9% a week over the highest week so far. Every fourth week, counted back from the peak, is 15% lighter (never in the first two weeks), and growth resumes the week after. That step is 1.09 ÷ 0.85, about +28%, under the 30% week-to-week ramp alert. Peak volume is capped at 60, 70, 80 or 110 km by distance, and at what the running days hold with every run within its caps (below), but never below the volume you start at. The taper takes the peak week down to 70% then 40% for 5K, 10K and half (2 weeks, the length the taper evidence is calibrated on), and 75%, 55% then 35% for the marathon. The race itself is not counted.

## Weeks and sessions

Weeks end on the race's weekday, so race week is always whole. The runner chooses the weekdays for runs, the long run, hard sessions and strength. The plan note keeps them as `run_days`, `long_day`, `hard_days` and `strength_days`, and recalculation reuses them. Hard sessions fill the hard days in order; a hard day without a quality session that phase is an easy run. In race week, the race takes race day and the long-run day becomes an easy run. The form suggests this week, with the long run on the race's weekday and hard sessions on days 2 and 4 of the week, never on consecutive days:

| Days | Run on (day 7 is the race's weekday) |
| :--- | :----------------------------------- |
| 3    | 2, 4, 7                              |
| 4    | 2, 4, 5, 7                           |
| 5    | 1, 2, 4, 5, 7                        |
| 6    | 1, 2, 3, 4, 5, 7                     |
| 7    | every day                            |

A week's volume is split by weight: easy 1, quality 1.2, long run 2. No run takes more than 34% of its week, or 44% with four running days or fewer. The long run is also capped at 14, 18, 22 or 32 km by distance and at 150 minutes at easy pace (180 for the marathon), and every other run at 90 minutes. These time limits are ClearPace's own settings, so slower runners do not get the hours of a faster runner's plan. Distances are rounded to 100 m in a way that keeps the week's total. In race week, runs come only before the race day, and none is longer than half the long-run cap (7, 9, 11 or 16 km), so the race-week total can come out lower than planned. Quality sessions carry their pace for the fast parts only; their distance includes an easy warm-up and cool-down.

Each run also gets `steps` (`packages/core/src/workouts/templates.ts`) that add up to its distance exactly. Easy, recovery, long, steady and race runs are one step at their pace. Other sessions start with a warm-up of 20% of the distance (at most 2 km) and end with a cool-down of 15% (at most 1.5 km), both at easy pace, rounded down to 100 m. In between, intervals run 1 km at interval pace (800 m or 600 m when 1 km would take over 5 minutes) with 400 m jogs, repetitions 400 m with 400 m jogs, and fartlek 500 m hard with 500 m easy, as many sets as fit. Fast running stops at 20 minutes for repetitions, 25 for fartlek (estimated at easy pace), 30 for intervals, 40 for threshold and 75 for marathon pace; what is left over is run easy, half in the warm-up and half in the cool-down. When fewer than two sets fit, or for tempo, threshold and test runs, the middle is one block at the session's pace. A session too short for a warm-up and cool-down is one step.

### Strength

With **Strength sessions a week** above 0, each week gets strength sessions measured in time (`target_duration_s`), with no distance:

| Phase          | Sessions                                       |
| :------------- | :--------------------------------------------- |
| Base and build | 40 min each                                    |
| Race-specific  | 40 min, plus a light 25 min with two a week    |
| Taper          | One light 20 min, on the earliest strength day |
| Race week      | None                                           |

Strength goes on the chosen strength days. On a day that also has a run, it is set to the afternoon (`slot: afternoon`), so the run comes first. The taper's one session takes the earliest strength day. The suggested days, in order of preference: the afternoon of a hard-run day, so hard days stay hard; then a rest day; then the afternoon of an easy day. Never the long-run day, and never the day before the long run or a hard session. Strength adds `strength` to the plan's `method`, links the "Strength training" method note, and changes nothing in the running weeks or the safety rules. Recalculation keeps the plan's strength sessions a week. Sources: Balsalobre-Fernández et al. 2016, Llanos-Lagos et al. 2024 and Robineau et al. 2016, cited in the method note.

## Checks

- Property test: 1,000 random valid inputs, on every race weekday, a quarter of them at the volume limit for their running days. Each plan passes every safety rule in `docs/plan-rules.md` with no warning, and no week would raise the week-to-week ramp alert if run as planned.
- Sample plan inputs: for each of the four made-up sample plans in `packages/core/src/testing/reference-plans.ts`, the generator is given the same race, length, first-week volume, running days and hard sessions. Its peak week must land within 25% of the sample plan's peak.

## Method notes

The first generated plan also copies seven notes into `<root>/Methods/`: fitness score paces, polarized training, pyramidal training, phased periodization, strength training, the safety rules in plain language, and a "not medical advice" note. Each explains the method, its rules, what the evidence says and its limits, with sources. The plan note links to all of them; each session note links to the notes of its plan's methods. A note that is already there is never overwritten, so they can be edited. They are English only for now, because their titles are the link targets. Their text is in `packages/core/src/plans/method-notes.ts`.

## Writing to the vault

The generator writes one plan note (`authored: generated`, `method: block, polarized, fitness-score`) with a week-by-week overview, plus one session note per session. Each session note has its target distance and pace range, and its body explains the session and the phase. A plan with the same name is never overwritten. Session notes are written first and the plan note last, so a failed write never blocks generating again.
