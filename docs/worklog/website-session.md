# The website and its docs (D12), 2 January 2027

Clay's site is built, in `website/`, and is **not online**. It is plain files that any web server can hold, made by Node alone.

| To | Run |
|---|---|
| build it into `website/out` | `npm run site` |
| see it on this machine | `node website/build.mjs --serve`, then http://127.0.0.1:5480/ |
| take its pictures (git ignores them) | `node website/tools/shots.mjs` and `node website/tools/examples.mjs` |
| learn what was released | `node website/tools/releases.mjs`, after a release is published |
| check it | `npm run check -- site` |

A Clay that somebody else is changing can be stepped round: `CLAY_PAGE` and `CLAY_PLAYER` name another build of the editor and of the player.

## What is in it

- **Front, Download, What is new, Examples**, and 25 pages of docs in five groups: Start, The editor, Make it do things, Work together, Reference.
- **One text for the app and the site.** The editor's help is `public/clay/help/*.md`, with its order in `index.json`. The site reads it, and so does the
  new **Help** in the Clay menu (`src/editor/help`). The desktop app carries `public/clay` whole, so the files go with it. They hold only what the app's
  guide can draw: headings, lists, bold, code, links; no tables and no pictures.
- **The reference is made from the code** (`website/lib/reference.mjs`): script calls from `script.d.ts`, Rust, Zig and C++ calls from `clay.rs`, `clay.zig`
  and `clay.hpp`, plugin calls from `plugin.d.ts`, `clay-host` from its own source, and every key from the editor's table. It stops with an error at
  anything it does not know, so a new call cannot be left out in silence.
- **What is new** comes from `CHANGELOG.md`, and only for versions that can be downloaded.
- **Three examples** (`website/examples`), laid out by a `make.mjs` each: Collect (a whole small game, three scripts), Lakeside (no script), Crossing
  (traffic, and lamps that go by the hour). The site zips them itself.

## Checks

- `website/tools/check.mjs`: every page at a desktop's and a phone's width (1440 and 360), dark and light; no error, nothing too wide, every link and every part of
  a page it names, the zips, and the search.
- `website/tools/shots.mjs first` does every step of "Your first project" by the names on the buttons, up to the exported game.
- `website/tools/examples.mjs` opens each example, plays it, sees that it does what its page says and that Stop puts all back, exports it, and starts the
  exported game in a browser. Its pictures are of those games.
- `website/tools/help.mjs` opens each page of the app's Help, follows a link, and builds the box with a roof of "Building a model" by its steps.

What they caught: two steps of that recipe were wrong (the roof is under the held button, not under G). The library's Street Lamp glows but holds no light, so a
script on it does nothing: Crossing has lights of its own under them.

## Open

- **The docs are of 0.5.0 and the download is 0.4.0** (0.5.0 is a draft on GitHub with no installers). Each docs page says so, until `releases.mjs` has been run
  after 0.5.0 is out. Collect and Crossing need 0.5.0.
- Not tried: the steps for a company's own server, on a real server with a certificate; anything on Linux; the site in Safari or Firefox; the help in the packed
  desktop app (only in the editor as it is served).
- The trees of an exported game come some ten seconds after the rest at a first start, on this Mac with three tests running at once. Not looked into.
- To put it online: a server, the name `clay.bargestudios.com` pointed at it, and a yes from Kobina.
