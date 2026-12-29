# Troubleshooting

## Runs

**A file was not imported.** ClearPace reads FIT, GPX and ZIP files. Files that fail stay in `ClearPace/Import`, and the notice says why. Sports other than running and strength are skipped.

**I can't see my FIT or GPX files in Obsidian.** Turn on **Detect all file extensions** under **Settings → Files and links**. They are there either way.

**A run shows as unplanned.** ClearPace pairs runs only with sessions on the same day. Open the run and use **Link this run to a session**. To look for matches again, run **Match runs to plan**.

**A run's card has no charts.** Charts need the original FIT file next to the note. Runs imported from GPX, or with **Keep original files** off, don't have one.

**An old note has no card.** Run **Add the card to older runs and sessions**. It never changes your text.

## Notes

**The training view lists a note with a problem.** The message names the note and what is wrong. Correct that property in the note, or undo your last change to it. The keys are in [the note format](vault-format.md#frontmatter).

**It says a note is a copy of a run.** Your sync tool probably left a conflict copy. ClearPace counts the run once. Delete the copy it names. For other sync problems, see [Several devices](several-devices.md#if-something-goes-wrong).

**It says a note was written by a newer ClearPace.** Update ClearPace on this device.

**The training view looks out of date.** Run **Rebuild training index**. It reads your notes again and changes none of them.

## Garmin

**Garmin did not accept the key.** It may be mistyped, expired or deleted. Create a new one in Garmin Connect and use **Replace key** under **Settings → ClearPace**.

**Garmin is limiting requests, or having problems.** Wait a while and sync again. ClearPace continues from the last sync.

**My other device says Garmin is not connected.** The key stays on the device where you entered it. Let your [vault sync bring the runs](several-devices.md), or connect Garmin there too.

**Nothing happens when Obsidian starts.** With **Sync when Obsidian starts** on, ClearPace waits until your vault has been quiet for 30 seconds, two minutes at most. Press **Sync** to start at once. The switch belongs to each device, so turn it on where you connected Garmin.

**Disconnecting in one vault on my phone disconnected another.** Before version 1.16.2, Obsidian could share secrets between vaults on the same phone. Update Obsidian, then connect again.

**The watch does not show my workouts.** Check that you copied every file, `schedule.fit` included, to `GARMIN/NewFiles`, then ejected the watch. See [Put workouts on your watch](garmin.md#put-workouts-on-your-watch).

## Plans

**Recalculate is not offered.** It is only for plans made with **New plan**, and only when an alert is showing.

**Recalculating says to keep the plan.** Close to the race, new training no longer helps. Keep the plan, and rest if you are tired.

## AI apps

**The app cannot reach ClearPace.** Obsidian must be open with this vault, and **Connect AI apps** on under **Settings → ClearPace**. If you use Claude Desktop, restart it after you open Obsidian.

**The app says it is not authorised.** The token changed. Select **Copy setup** again and replace the old setup in the app.

**ClearPace says the port is in use.** Another vault or program has it. Choose another **Port**, then copy the setup again.

**The app can read but not change plans.** Turn on **Let AI change plans**, then restart the app so that it sees the new tools.

**There is no AI apps section in settings.** It is only on computers, not on phones or tablets.

## Something else

[Open an issue](https://github.com/XavierLasierra/clearpace/issues) with your Obsidian and ClearPace versions, your device, and what you did. Issues are public: leave out your key, and don't attach a FIT or GPX file that starts at your home.
