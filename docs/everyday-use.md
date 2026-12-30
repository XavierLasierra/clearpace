# Everyday use

## Follow your training

The training view has four tabs:

- **Overview** shows how your running is going, with or without a plan: this week, your weekly distance, your [fitness trend](#fitness-trend) and a few key numbers.
- **Week** shows one week, day by day, split into morning and afternoon, with the share of easy running and any warnings for that week.
- **List** shows every week of your active plans, with the distance run and planned, and any warnings.
- **Month** is a calendar, past plans included. Tap a day to see its sessions and runs. The marks mean: ○ planned, ✓ done, ◐ partial, ✕ missed or skipped, • unplanned run, ⚑ race.

List and Month can show everything, only sessions or only what you did. With several plans, each gets a colour and a button to hide it. Filters never change the week totals.

Select any row to open its note.

### The plan card

A plan's note opens with a card that always shows the plan as it stands: the race and your goal, the time your recent race predicts, this week, the next session, and the distance run and planned in every week. Tap a week to read it. The text below the card and the **Notes** section are yours to change.

For a plan note made before 0.2.0, or written by hand, run **Add the card to older notes**.

### Fitness trend

The fitness trend is your average training load over about six weeks. It shows how much you have trained, not how fast you are, so follow its direction rather than the number.

- It needs six weeks of runs. Until then it shows how far along you are. Importing older runs fills it in sooner.
- Between six and twelve weeks it is marked as an early estimate.
- It needs the training load of your runs, which comes from [your profile](getting-started.md#2-fill-in-your-profile). If more than one in five recent runs has none, ClearPace says so instead of drawing a misleading line.

## Runs and sessions

A **session** is what the plan asks for. A **run** is what you did. ClearPace pairs each run with the session planned for that day. Runs within an hour of each other, such as a warm-up and a race, count together.

| Status              | Meaning                                                          |
| :------------------ | :--------------------------------------------------------------- |
| Planned             | Still to come                                                    |
| Done                | You covered at least 80% of its distance or time                 |
| Partial             | You covered less than 80%                                        |
| Missed              | Its day has passed without a run                                 |
| Skipped             | You chose to skip it                                             |
| Harder than planned | An easy session run clearly too fast, or at threshold heart rate |

**Harder than planned** needs a recent race or a threshold heart rate in settings.

If a pairing is wrong, open the run's note:

- **Link this run to a session** picks another session, up to a week away.
- **Unlink this run from the plan** takes the run out, and ClearPace leaves it out until you link it again.

If you did a session without a watch, set its `status` to `done` in the note. ClearPace keeps it.

### The run card

Each run's note opens with a card that shows its distance, time, pace and heart rate against the session's targets. Easy, recovery, long, steady and race runs say whether the pace was on target. Intervals, tempo and threshold runs are judged by their fast laps, because warm-ups and recoveries pull the average down.

With the original FIT file kept, the card also draws laps, pace, heart rate, elevation and the shape of the route. Point at or drag along a chart to read it. With a threshold heart rate in settings, it adds your time in five heart-rate zones. "About" next to the climb means that it comes from GPS, which is less exact than a barometer.

## Change a session

Use the pencil on any session, or run **Edit this session** from its note. You can move it, swap it with another, skip it, or change its distance, pace or time of day. The goal race stays where it is.

If the change breaks a [safety rule](plan-rules.md), ClearPace tells you which and why. It never stops you.

### Workouts

**Edit workout** on a session opens the workout builder, where you add steps and repeats with a distance or time and a pace or heart-rate target. **Save to library** keeps a workout for later, and **Start from** loads one into another session. **New workout** makes one from scratch. Changing a library workout never changes sessions already planned.

## Alerts

When what you run drifts from the plan, the training view shows an alert with its reasons, for example a run much longer than your recent ones, more distance than planned, easy runs done too hard, or missed sessions. The signals and their sources are in [the rules](plan-rules.md#alerts).

- **Keep plan** hides the alert and changes nothing. It comes back only if it rises to a higher level.
- **Recalculate remaining weeks** builds new weeks from tomorrow to the race, from what you have actually been running. A confirmation shows how many sessions it replaces.

Recalculating keeps every session you ran, skipped, linked or changed. Replaced sessions go to the trash, so you can restore them. It works only on plans made with **New plan**, and not once the taper is close.

## Weekly review and daily notes

**Create weekly review** writes a note for this week with planned against done, the share of easy running, any alert, and room for how the week felt. Running it again opens the same note.

With the Daily notes core plugin on, new sessions and runs link to that day's note.
