# Who may do what to which branch

Anybody can open a pull request. These say what gets in. GitHub reads them from its own settings, not from here: after a change, send the file.

| File | What it says |
|---|---|
| `main.json` | `main` changes by pull request alone, with green checks, for everybody. It is never rewritten or deleted |
| `who-merges.json` | only the accounts in `bypass_actors` merge into `main`, releases included: `@archx3` |
| `releases.json` | what holds a release together ([`CODEOWNERS`](../CODEOWNERS)) needs its owner's approval, also if more people may merge into `main` one day |
| `staging.json` | nobody writes to `staging` but the action that copies `main` to it |

To let somebody else merge, put their number (`gh api users/<name> --jq .id`) beside the first in `bypass_actors`. Then, as an admin:

```bash
gh api repos/bargestd/clay/rulesets --jq '.[] | "\(.id) \(.name)"'
gh api -X PUT repos/bargestd/clay/rulesets/<id> --input .github/rulesets/who-merges.json
```

Who merges ticks *Merge without waiting for requirements to be met*, or adds `--admin` to `gh pr merge`. That passes only the limit on who: the checks in `main.json` still have to be green.

The action writes to `staging` with a deploy key, whose secret half is `STAGING_KEY` in the `staging` environment: only jobs on `main` are given it, and it opens no other branch that has a rule.

The key Clay's updates are signed with is `CLAY_UPDATE_KEY` in the `updates` environment, which also gives it to jobs on `main` alone. Who can change what runs on `main`, or that environment, can sign an update for every Clay.

An admin of the repository can change all of this in its settings, so admins are kept few.
