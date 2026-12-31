# Set aside: a lighter Electron

31 Dec 2026. Kobina, as an aside for "wayyyy later": scan automatically what the engine needs, and leave out the Chromium parts it does not, so the
desktop app takes less memory and disk. Nothing here is started. Links are in [`01-desktop.md`](01-desktop.md), section 8.

## What is known

- An empty Electron app is about 270 MB; an empty Tauri one about 7 MB. Beside gigabytes of assets this decides little. Memory may matter more, and has not been measured with our city.
- **Without rebuilding Chromium:** languages can be left out (one app went from 51 MB to 1.2 MB), and unused Node packages (another saving there: 863 MB to 325 MB).
- **By rebuilding it:** Electron has switches for the PDF viewer, browser extensions and the spell checker. One such switch saved 1.6 MB. The source alone is about 16 GB, and the build must be repeated for every security update.
- Electron's "fuses" turn features off for safety. They promise no saving.
- **No tool was found that works out which Chromium parts an app uses.** We would be making it.

## How it could go, cheapest first

1. **Package scan.** Run the checks with the packaged app, note each file it opens, and list what was never opened. Languages and stray packages go first.
2. **Feature scan.** Search the built code for browser features (`WebUSB`, `PDF`, speech, printing…) and run the checks with a recorder on the ones left. Out comes a list: used, not used, not sure.
3. **Switch off, then measure.** Turn unused features off with Chromium's own flags, one at a time: memory after ten minutes in the city, start time, frame time. Keep only what shows a gain. Whether flags save memory at all is unverified.
4. **A build of our own**, only if 1 to 3 leave a gap worth a build machine and a new build at each security release.

Plugins are the catch: a feature the engine does not use, a plugin might. The list in step 2 must be made against the plugin API's promises too.

**Look at it again when:** the desktop app is out (step 10), and either its memory with the city open or its download size is a complaint.
