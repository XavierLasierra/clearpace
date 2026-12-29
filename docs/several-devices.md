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

> We have not tested this setup. The steps follow [Obsidian's help](https://obsidian.md/help/sync/settings).

Set these on every device, under **Settings → Sync**, because Obsidian does not copy them between devices:

1. Turn on **Sync all other types**. Without it, the FIT files stay behind and runs have no charts on the other devices.
2. Turn on **Active community plugin list** and **Installed community plugin list**, so that ClearPace and its settings arrive too.

## When a sync at startup begins

With **Sync when Obsidian starts** on, ClearPace first gives your vault sync time to bring new files. It starts once no file has changed for 30 seconds, and after two minutes at the latest. **Sync** in the training view starts at once.

## If something goes wrong

**A run shows twice.** Your sync tool left a copy of the note. The training view names it: delete that one. ClearPace counts the run once either way.

**A note has lines with `<<<<<<<` and `>>>>>>>`.** Two devices changed it, and Git kept both versions. Between those lines, keep the text you want, and delete the rest and the marker lines.

**GitSync asks for a force pull.** A force pull replaces what is on the phone with what is in the repository. **Changes you have not pushed from that phone are lost.** Copy any note you wrote there first. A run that disappears comes back the next time you sync with Garmin, if it is from the last few days.

**A force push** does the opposite: it replaces the repository with what is on that device, and discards what others pushed. Avoid it.
