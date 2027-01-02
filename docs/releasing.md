# Releasing Clay

[Release Please](https://github.com/googleapis/release-please) keeps the next version ready. Merging its pull request publishes the release; the installers follow by themselves.

1. **While working.** A commit that somebody who uses Clay would notice begins with `feat: ` (new) or `fix: ` (mended), in words for them: `fix: the library's models show in the desktop app`. One commit can tell several, each on a line of its own at the end. Everything else (the city, documents, checks) is written as always, and is left out of the notes.
2. **The pull request.** Code reaches `main` by pull request ([how](../.github/CONTRIBUTING.md)). On each push there the action (`.github/workflows/release-please.yml`) brings its pull request up to date: `CHANGELOG.md`, and the version in the eight places it stands (`release-please-config.json`). `fix` moves the last number, `feat` the middle one.
3. **Merge it** when a version should go out. Its tag and its release are made, and are public within a minute. Only the people named in [`CODEOWNERS`](../.github/CODEOWNERS) can let it in: anybody else's merge waits for their approval.
4. **The installers follow by themselves** (`.github/workflows/installers.yml`): GitHub's Macs pack the four apps from the tag and try them, then a job of its own signs the list and sends everything into the release. Only when all is there does it become GitHub's **latest**, the one every Clay asks for its updates; until then, and if anything fails, that stays the release before it. If a run broke off, press *Re-run failed jobs* on it, or start a new one: `gh workflow run installers.yml -f tag=v0.7.0`.

**By hand**, should GitHub not do: on a Mac that has the update key (`~/.clay-release`), from a clean copy at the tag (`git fetch --tags && git worktree add ../clay-release v0.7.0`). In its `apps/desktop`, after `npm ci` there and at the top: pack each app (`npm run electron:pack`, `npm run tauri:pack`, and both with `-- --arch=x64`), `npm run dmg`, `npm run release -- publish`.

**What people see.** Each time Clay opens, and every six hours while it is open, it looks at the signed list and no more. If there is a newer one, a card says so with the release's notes. Nothing is fetched until they press **Update**, and Clay restarts only when they say so, or takes the new one when they close it. (Clay 0.3.0 and older still fetched by themselves.)

**The key**: whoever has it can put any program on every Clay. It is in `~/.clay-release` on Kobina's Mac, and on GitHub as the secret `CLAY_UPDATE_KEY` of the `updates` environment, given only to the job that signs, on `main`. That job installs nothing and builds nothing. An admin of the repository could still get at it, so admins are kept few.

**Checks**: `node updatecheck.mjs` in `apps/desktop` (updates against a server on this machine), and `node updatedemo.mjs` (an update from GitHub itself, with a demo release that reaches nobody and is removed again).
