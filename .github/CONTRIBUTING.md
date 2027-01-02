# Working on Clay

This repository holds **Clay**, a game engine and its editor, and the **Accra** game made with it.

## Get it running

Node 22.12 or newer and [Rust](https://rustup.rs).

```bash
npm ci
npm run build:host   # the editor and the player
npm run host         # Clay, in your browser
```

`npm run clay` opens the desktop app as the code stands. The city's own data and textures are not in git (`npm run data`, see the [README](../README.md)); Clay and projects of your own do not need them.

## How a change gets in

```
feat/my-change  ──pull request──▶  main  ──by itself──▶  staging
                                    │
                                    └─▶ "chore(main): release 0.7.0"  ──merge──▶  the release, public
```

1. **Branch off `main`**, one subject a branch: `feat/…`, `fix/…`, `city/…`, `docs/…`, `ci/…`. Nothing is pushed to `main` itself.
2. **Run `npm run check`.** GitHub runs the part that needs no city data (`npm run check -- --clean`), and the tests of `clay-host`.
3. **Open a pull request.** Its title and its commits begin with their kind:

   | | |
   |---|---|
   | `feat:` `fix:` | what somebody who **uses Clay** would notice, in words for them. These become the release's notes and set its number |
   | `city:` | the Accra game |
   | `perf:` `refactor:` `docs:` `test:` `build:` `ci:` `chore:` `revert:` | everything else |

4. **A maintainer merges it** when the checks are green ([who, and how](rulesets/README.md)), with *Create a merge commit*, so the commits stay as they were written and folders that have them already can catch up. *Squash* is for a branch whose commits are not worth keeping: the title then becomes the commit.

`staging` is a copy of `main`, made on every push. Never commit to it: the next push writes over it. Versions, tags and `CHANGELOG.md` are made by Release Please, never by hand: [releasing](../docs/releasing.md).

## In a folder that several people or agents share

Do not switch its branch: others have unfinished work in it. Make a folder of your own beside it, and take it away when the change is merged:

```bash
git fetch && git worktree add -b fix/my-change ../clay-my-change origin/main
```

What needs the city's data can be made in the shared folder instead. Commit only your own files there, then send that commit as a branch:

```bash
git push origin HEAD:refs/heads/city/my-change
```

Commits of others that are not on GitHub yet go along with it, so look first (`git log origin/main..HEAD`) and name them in the pull request. Afterwards the shared folder catches up with `git pull --no-rebase`.

## What we hold to

- Clay is for any team: nothing of Accra goes into the engine, and what a user may want different is theirs to set.
- What runs in the game is measured before and after.
- What can be seen is looked at, from every side, before it is called done.
- Models, pictures, sounds and code made by others are named in [`ATTRIBUTION.md`](../ATTRIBUTION.md), with their licence.

The full rules are in [`CLAUDE.md`](../CLAUDE.md). Please also read [how we treat each other](CODE_OF_CONDUCT.md). Security problems go [here](SECURITY.md), not in an issue.
