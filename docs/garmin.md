# Garmin

ClearPace works with Garmin in two separate ways. You can use either one without the other:

- [Get your runs from Garmin Connect](#get-your-runs), over the internet, with your own key.
- [Put planned workouts on your watch](#put-workouts-on-your-watch), by USB cable.

ClearPace is not affiliated with or endorsed by Garmin.

## Get your runs

You need a Personal API key, which Garmin offers for personal use.

1. Sign in to [Garmin Connect](https://connect.garmin.com) in a web browser.
2. Open **Profile & Account**, then **Settings**, then **Personal API Key**.
3. Create a key, accept the terms and pick how long it lasts. Garmin shows the key only once, so copy it now.
4. In Obsidian, run **Connect a service** and choose Garmin.
5. Paste the key, choose how long it lasts and the date to import runs from (up to a year back), then press **Connect and sync**.

After that, press **Sync** in the training view to get new runs and strength workouts. To do it automatically, turn on **Sync when Obsidian starts**. It begins about 15 seconds after Obsidian opens, so that your vault sync can bring new files first.

### Several devices

The key stays on the device where you entered it. The simplest setup is to connect Garmin on one device and let your vault sync bring the runs to the others. [Several devices](several-devices.md) explains how to sync a vault.

### Replace or remove the key

ClearPace reminds you a week before the key expires. Create a new one in Garmin Connect, then use **Replace key** under **Settings → ClearPace**.

**Disconnect** removes the key from that device only, and your runs stay. To cut off every device at once, delete the key in Garmin Connect.

## Put workouts on your watch

Garmin does not let apps send workouts to Garmin Connect without its approval, so this works by USB cable. Other brands are not supported yet.

1. Press **Export workouts for Garmin watch** in the training view, or run it from the command palette. Choose how far ahead to export: the next 2 weeks, the next 4 weeks or the rest of the plan. The files go to `ClearPace/Watch`.
2. Connect the watch to a computer with its USB cable.
3. Copy every file in `ClearPace/Watch`, `schedule.fit` included, to `GARMIN/NewFiles` on the watch.
4. Eject the watch, unplug it and wait a moment.
5. On the watch, press **START**, choose **Run**, hold **UP**, then open **Training** and the training calendar. Each workout is on its day.

When your plan changes, export and copy again. Edited workouts replace the old ones.

A short export suits a plan that still changes; a long one saves trips to the cable. Garmin does not say how many scheduled workouts a watch holds, so after a long export, check that the last run is on the watch.

The training view reminds you to export again when your plan has changed since the last export, and when its workouts end within 3 days and more runs are planned. ClearPace knows what it exported, not whether you copied it. **Dismiss until the next export** hides the reminder.

> **This replaces the whole calendar on the watch,** including one synced from Garmin Connect. Workouts you saved on the watch in other ways stay.

If the watch does not appear as a drive, set **System > USB mode** to mass storage on the watch. Tested on a Forerunner 245, which shortens titles to about 30 characters. Menus may differ on other models.
