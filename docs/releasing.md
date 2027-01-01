# Releasing Clay

[Release Please](https://github.com/googleapis/release-please) keeps the next version ready. Nothing goes out until somebody merges its pull request, and then publishes the installers.

1. **While working.** A commit that somebody who uses Clay would notice begins with `feat: ` (new) or `fix: ` (mended), in words for them: `fix: the library's models show in the desktop app`. One commit can tell several, each on a line of its own at the end. Everything else (the city, documents, checks) is written as always, and is left out of the notes.
2. **The pull request.** On each push to `main` the action (`.github/workflows/release-please.yml`) brings its pull request up to date: `CHANGELOG.md`, and the version in the eight places it stands (`release-please-config.json`). `fix` moves the last number, `feat` the middle one.
3. **Merge it** when a version should go out. A **draft** release and its tag are made. It is a draft so that Clays that are out never find a release with nothing in it.
4. **Pack and publish**, on a Mac that has the update key (`~/.clay-release`), from a clean copy at the tag:

   ```bash
   git fetch --tags && git worktree add ../clay-release v0.2.0
   ```

   Some textures are not in git: copy `public/textures/props.json`, `props_{albedo,normal,orm}.ktx2` (`pipeline/accra_pipeline/props_textures.py` makes them) and `roads_{albedo,albedo_etc1s,normal,orm}.ktx2` into it from a folder that has them.

   Then in its `apps/desktop`, after `npm ci` there and at the top: pack each app (`npm run electron:pack`, `npm run tauri:pack`, and both with `-- --arch=x64`), `npm run dmg`, `npm run release -- publish`. It sends the installers into the draft, goes on where it stopped if the line drops, and makes it public only when all is there.

**What people see.** Each time Clay opens, and every six hours while it is open, it looks at the signed list and no more. If there is a newer one, a card says so with the release's notes. Nothing is fetched until they press **Update**, and Clay restarts only when they say so, or takes the new one when they close it. (Clay 0.3.0 and older still fetched by themselves.)

The key never goes to GitHub: whoever has it can put any program on every Clay. That is why the installers are not made there.

**Checks**: `node updatecheck.mjs` in `apps/desktop` (updates against a server on this machine), and `node updatedemo.mjs` (an update from GitHub itself, with a demo release that reaches nobody and is removed again).
