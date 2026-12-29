# Moving an app out of vibe-code-creations

How MIXDEX got its own repository and address on 2026-12-29. The next app can follow the same steps. The scripts named here are in `docs/move/`.

## Why it is easy to keep people's data

`hamproductions.github.io/<app>/` and `hamproductions.github.io/vibe-code-creations/<app>/` are one origin. localStorage, IndexedDB and sign-in tokens are shared, so nothing has to be copied. Three things clash instead:

- **Offline copies.** Both service workers see the same caches. Give the new worker a cache name the old one does not delete. Here the old one cleans up `mixdex-*`, so the new name is `mixdex:offline-v1`.
- **Registered addresses.** personal.ham-san.net only sends sign-ins to the address it knows (`publicUrl` in cron-thing, `src/personal/apps.ts`). Keep the old address in the app until the server knows the new one. The forwarding page keeps query and hash, so the sign-in arrives.
- **The old worker.** It never goes away by itself and would show the old copy for ever. The old address needs a new `sw.js` under the same name.

## Steps

1. **History.** Clone vibe-code-creations bare at a fixed commit and run `filter.py` with [git-filter-repo](https://github.com/newren/git-filter-repo). It takes the app's folder and moves the parts to where they belong now. It drops built files, old screenshots and work notes, older versions of large files, and agent lines in commit texts. Compare the file hashes with the old folder: nothing may differ. Clone the result with `file://`, or the whole old repository comes along inside `.git`.
2. **Read what goes public**, every added and removed line of the history: keys, private paths, names, other people's material. A saved copy of somebody else's web page was in the old notes here.
3. **Own repository:** address in `index.html`, build to `dist/`, `npm test`, `scripts/check-build.mjs`, `public/licenses.txt`, README, `.github/workflows/pages.yml`. Create the repository, then turn on Pages with `build_type=workflow`, then push.
4. **Check the new address** while the old app is still in place.
5. **Rehearse the switch on GitHub**, not on your own machine. `local.mjs` serves both addresses on one origin and switches when `/switch` is opened. `e2e.mjs` fills a browser with data, switches, and compares. Copy the folder to a side branch as `move/`, and `rehearse.yml` into `.github/workflows/` with the commit of the old app in it. Chrome runs on Linux, WebKit on a Mac, because WebKit on Linux records no film. Fit the links and the saved data at the top of `e2e.mjs` to the app.
6. **Switch the old address:** only `index.html` and `sw.js` from `docs/move/old/` and the pictures of shared links stay. Link the start page to the new address.
7. **Run the same test on the real addresses**, then remove the test branch.

## Way back

Revert the switching commit in vibe-code-creations. The old app is back at the old address with the same data. Phones that already have the forwarding worker get the old one again at the next visit, because the browser compares `sw.js` every time.

## Traps

- Chrome ignores more than 200 link changes in 10 seconds without a word. Wait between them.
- Wait until the old worker is `activated` before switching in a test. Otherwise the test is about a browser that never had an offline copy.
- A settings check has to come before the test opens links like `?lang=en`. Those change the settings themselves, as they should.
- Set the background colour before `location.replace`. The other way round Safari's engine shows a few white frames in dark mode.
- GitHub's machines: a browser download can hang, so `install.mjs` tries again. A Mac can take 10 minutes to come, and once none came at all: start again. `macos-15-intel` starts at once but compiles ffmpeg for more than 10 minutes.
- Compare a flash with an ordinary opening of the new address, and make sure the film shows the app at all.
- Offline and never been at the new address: the forwarding worker shows a short page that says to open it once with a connection.
