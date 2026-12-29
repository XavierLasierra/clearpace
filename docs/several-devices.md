# Several devices

ClearPace keeps everything in your vault, so it works on every device your vault reaches. ClearPace does not copy the vault itself: you choose a tool for that.

## The simple rule

**Connect Garmin on one device only.** Your vault sync brings the runs to the others.

It is fine to connect more than one. If two devices import the same run before they sync, both write the same note and file, so there is nothing to resolve. For that, use the same Obsidian language, Daily notes settings and ClearPace version on each, because they change what is written in the note.

The key, the last sync and **Sync when Obsidian starts** belong to each device. Changing them on one does not change the others.

## Pick one way to sync

Never run two on the same vault, such as Git and Obsidian Sync, or two Git apps on one phone. Each would undo or duplicate what the other does.

- [Git](#with-git): free, but takes some setup.
- [Obsidian Sync](#with-obsidian-sync): paid, and simpler.

## With Git

Keep the repository private: your runs hold the GPS track of where you live and train.

### On a computer

1. Install the **Git** community plugin and connect it to your repository.
2. In its settings, turn on **Pull on startup** and **Pull on commit-and-sync**.
3. Set **Auto commit-and-sync interval (minutes)**, for example to 5.
4. Add this line to the `.gitignore` file in your vault. Those files hold the open tabs of each device:

   ```
   .obsidian/workspace*.json
   ```

### On Android

The Git plugin calls itself unstable on phones and suggests [GitSync](https://gitsync.viscouspotenti.al/wiki/) instead.

1. Set up GitSync with the same repository, and open its folder as your vault in Obsidian.
2. In GitSync, turn on syncing when an app is opened and closed, and choose Obsidian.
3. In Obsidian, open the Git plugin's settings and turn on **Disable on this device**.

GitSync also has an iPhone app. We have not tried it with ClearPace.

### Every day

- After a run, let one device finish syncing before you open Obsidian on the other.
- Update plugins on one device. Their files are in the vault, so the others receive them.

## With Obsidian Sync

> We have not tested this setup. The steps follow Obsidian's own help for [setting up](https://obsidian.md/help/sync/setup) and [choosing what to sync](https://obsidian.md/help/sync/settings), read in December 2026. If something differs, trust the app, and [tell us](https://github.com/XavierLasierra/clearpace/issues).

You need an Obsidian account with a Sync plan. First stop any other tool that syncs this vault. Obsidian advises against using Sync together with iCloud, Dropbox, OneDrive or Google Drive, which on a Mac can include your Documents and Desktop folders.

### On the device that has your vault

1. Make a backup copy of the vault folder.
2. Under **Settings → General**, log in to your account. Under **Settings → Core plugins**, turn on **Sync**.
3. Under **Settings → Sync**, next to **Remote vault**, select **Choose**, then **Create new vault**. If you set an encryption password, keep it safe: the other devices ask for it.
4. Select **Connect**, but do not start syncing yet.
5. [Choose what to sync](#choose-what-to-sync), then close Obsidian completely and open it again.
6. Back in **Settings → Sync**, select **Start syncing** or **Resume**. Wait for the green circle with a check mark: bottom right on a computer, in the right sidebar on a phone.

### On each other device

1. Start without a copy of the vault, so that two copies are not merged. On the screen where you pick a vault, choose **Open vault from Obsidian Sync** on a computer, or **Setup Obsidian Sync** on a phone. Log in and connect to the remote vault.
2. Before you start syncing, close the window that opens and [choose what to sync](#choose-what-to-sync) here too.
3. Close Obsidian completely, open it again and start syncing.
4. When it has finished, restart Obsidian once more so that ClearPace loads. If Obsidian asks, allow community plugins.

### Choose what to sync

Obsidian does not copy these choices between devices, so set them on each one, under **Settings → Sync**:

| Turn on                                                                  | Without it                                                                 |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| **Sync all other types**                                                 | FIT and GPX files stay behind, so runs have no charts on the other devices |
| **Active community plugin list** and **Installed community plugin list** | ClearPace has to be installed and set up by hand on each device            |

### Good to know

- Obsidian syncs only while it is open. After a run, open it on the device with Garmin connected and wait for the check mark.
- The Standard plan allows files up to 5 MB each. The FIT file of a run is normally far smaller.
- If two devices change the same note, Obsidian merges both versions. To get a second note instead, change **Conflict resolution**, on each device.
- To get back an older version of a note, right-click it, or press and hold on a phone, and choose **Open version history**. For deleted notes, see **Deleted files** under **Settings → Sync**.

## When a sync at startup begins

With **Sync when Obsidian starts** on, ClearPace first gives your vault sync time to bring new files. It starts once no file has changed for 15 seconds, and after two minutes at the latest. **Sync** in the training view starts at once.

## If something goes wrong

**A run shows twice.** Your sync tool left a copy of the note, for example with `Conflicted copy` in its name. The training view names it: delete that one. ClearPace counts the run once either way.

**A note has lines with `<<<<<<<` and `>>>>>>>`.** Two devices changed it, and Git kept both versions. Between those lines, keep the text you want, and delete the rest and the marker lines.

**GitSync asks for a force pull.** A force pull replaces what is on the phone with what is in the repository. **Changes you have not pushed from that phone are lost.** Copy any note you wrote there first. A run that disappears comes back the next time a device with Garmin connected syncs, if it is from the last few days.

**A force push** does the opposite: it replaces the repository with what is on that device, and discards what others pushed. Avoid it.
