# Privacy

ClearPace has no account, telemetry or server of its own online. It collects nothing about you or how you use it.

## Where your data is

Your plans, sessions, runs and reviews are notes and files in your vault. Anyone who can read your vault can read them.

**Syncing or sharing your vault carries your training data with it**, including the original FIT and GPX files. Those hold the full GPS track of each run, usually starting and ending at your home. If that matters to you:

- Turn off **Keep original files** under **Settings → ClearPace**. Runs you import later keep their note but not the file, so their cards have no charts or route. Files already in your vault stay until you delete them.
- Leave the `ClearPace` folder out of what you share or publish.

The card draws the shape of the route without a map, and by default leaves out the first and last 200 m. This only changes the drawing: the file still holds the full track.

## When ClearPace goes online

Only if you connect a service. Garmin is the only one today, and ClearPace then talks only to Garmin (`personal.connectapi.garmin.com`):

- when you connect, to check your key and get your first runs
- when you press **Sync**
- when Obsidian starts, if you turned on **Sync when Obsidian starts**

It exchanges your key for a short-lived access token, lists your activities, and downloads the original files of your runs and strength workouts straight into your vault. It sends Garmin nothing about your plans or notes.

Without a key, ClearPace works fully offline.

## AI apps

Off by default, and only on computers. If you turn on **Connect AI apps**, ClearPace opens a port that answers only programs on your computer that have a secret token. ClearPace itself still sends nothing over the internet.

The AI app you connect does: what it reads from ClearPace goes to the company behind that app, under that company's privacy terms. By default this includes your plans, completed runs and heart rate. You can turn off runs and heart rate. Routes, original files and the text of your notes are never shared. See [what is shared](ai.md#what-is-shared).

## Your Garmin key

- The key is in Obsidian's secret storage on the device where you entered it. It is not in your notes or in the plugin's settings file, so syncing your vault does not copy it.
- It is sent only to Garmin.
- Obsidian encrypts it on computers with your operating system's encryption. On Linux without a system keyring, Obsidian can't encrypt it and warns you.
- Other plugins you install can read Obsidian's secret storage, so install only plugins you trust.
- **Disconnect** removes the key from that device. To make it useless everywhere, delete it in Garmin Connect.

The date the key expires and the date of the last sync also stay on that device. Versions up to 0.1.2 kept them in the plugin's settings file, which can sync with your vault. The old dates stay in that file, without the key.
