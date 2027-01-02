# Changelog

## [0.6.0](https://github.com/bargestd/clay/compare/v0.5.0...v0.6.0) (2027-01-02)


### Features

* a commit window like a code editor's, changes shown split or unified with ribbons, code, graph or both in one view, and a console that goes along the bottom ([9072f42](https://github.com/bargestd/clay/commit/9072f426d3025fb3731cfe70c0812aeee0618ed5))
* clouds of your own: write them in a script, pick them beside Clay's, and they shade the ground, show in mirrors and go out with your game ([1349ae7](https://github.com/bargestd/clay/commit/1349ae70e379efbc0d8be69a9187511eb0a8bd0c))
* Help in the Clay menu: how each part of the editor is used, page by page, and how to work together, with the guides to scripts and plugins beside it ([4543894](https://github.com/bargestd/clay/commit/45438949795f34a3c0c5eab88827db5ce5560e10))
* panels with lists, looks that change, rules, tabs, text boxes, dials and pieces of your own, made without code ([89648cb](https://github.com/bargestd/clay/commit/89648cb7570d7ef44bc3695bf035880967143688))
* prefabs, and camera shakes you make yourself, in every project and in exported games ([511a2bd](https://github.com/bargestd/clay/commit/511a2bd92023c6e02e56992c5a85ebfff8021aa4))
* scripts in folders, git in the editor, scripts as graphs and back, docks on both sides, and a colour of your own ([2d9db55](https://github.com/bargestd/clay/commit/2d9db5584f72ecfc3aeb2d9baeaf9b3b06fe05c7))

## [0.5.0](https://github.com/bargestd/clay/compare/v0.4.0...v0.5.0) (2027-01-02)


### Features

* a game picks its own quality at the first start with a test of a tenth of a second, keeps what a player chooses, and can test again from Settings; exported games have it too ([1ddf323](https://github.com/bargestd/clay/commit/1ddf323e605424eda2bc4234064f33e4da55441c))
* a game's panel can show a long page of text, such as its credits; Clay's own Copyright names only the engine and its libraries ([89ca8f7](https://github.com/bargestd/clay/commit/89ca8f7e119da5766d37b25482412699c23fa647))
* crashes, blasts and hard landings shake the picture and the gamepad, a script or a graph can shake them too, and an area can set the camera: wider, farther off or from a fixed place ([0c309b8](https://github.com/bargestd/clay/commit/0c309b8eca784c920c334cbc30145aba059fc000))
* photo mode: from the pause menu the game stands still, the camera flies free with a lens and a tilt, and the picture is saved; exported games have it too ([207c9f5](https://github.com/bargestd/clay/commit/207c9f55790b96f4e2c4228784baad787f42bc11))
* players can change every key and gamepad button in Settings, clashes are named and prompts show the key as it is now; exported games have a pause menu with settings ([bda6aeb](https://github.com/bargestd/clay/commit/bda6aebe3787f7a0c0e3471fea5cf458d6e2c976))
* scripts for the whole game, areas, every model of a kind and what happens; a code editor with tabs, two views, a console and menus; Rust, Zig and C++ ([0d3b0d5](https://github.com/bargestd/clay/commit/0d3b0d52c2224d7f28cc64555a74929939b61d2e))


### Bug Fixes

* a project opens in the editor, where it was last left, not in a view that is neither the editor nor the game; the panel of place, height and buildings at the top left is gone ([2eda9e4](https://github.com/bargestd/clay/commit/2eda9e49b23a3bce5ce5917d7f28dab4847565ef))
* a quality chosen in Settings loads the game again every time, also when nothing but the place in the address has changed ([a822329](https://github.com/bargestd/clay/commit/a8223292b865479579f0c3bc187e3e65569af154))
* the note on a thing with no script for it reads right ([c5c0f37](https://github.com/bargestd/clay/commit/c5c0f37ac6c9b9f9aa543c5634db7191e33b9cc5))
* the turn ring is a whole one with an arrow to take hold of, the thing follows the pointer round, and its degrees show; Shift turns in steps of 15 ([a4bd6f0](https://github.com/bargestd/clay/commit/a4bd6f099fb61565f4da4a9bb5cba88a224916a0))

## [0.4.0](https://github.com/bargestd/clay/compare/v0.3.0...v0.4.0) (2027-01-01)


### Features

* a right click on the top bar: minimise, zoom, full screen, new or open, dock tabs; and on a tab, close it, the others or those to its right ([7bd2ac9](https://github.com/bargestd/clay/commit/7bd2ac9e47f5c46e4deaca7223a18bc4a1dd9d28))
* Clay looks for a newer version each time it opens and tells you; nothing is fetched or changed until you press Update ([bc415bb](https://github.com/bargestd/clay/commit/bc415bb10be538836c99e01a128e127164be3a11))


### Bug Fixes

* in a whole game's own editor the top bar moves the window, and the window's buttons no longer lie on the Clay menu ([77cb281](https://github.com/bargestd/clay/commit/77cb281382479015f5de1e2884072eea90d23772))

## [0.3.0](https://github.com/bargestd/clay/compare/v0.2.0...v0.3.0) (2027-01-01)


### Features

* a loop that never ends is stopped in exported games too ([4c84007](https://github.com/bargestd/clay/commit/4c84007e1511db7a7e65c01a949fe11c7e056361))
* a loop that never ends is stopped in scripts in Rust too ([45fdefe](https://github.com/bargestd/clay/commit/45fdefe165b9db77c8e270b319cd3914589c677c))
* a whole game with an editor of its own can be opened from the desktop app, and is remembered ([d90a2e6](https://github.com/bargestd/clay/commit/d90a2e6786fc11f98bf5d7db6f68f677ea58c4f2))
* packs in a project's settings, the first of them the full sky: clouds, stars, light by the hour, rain, dust and storms ([b587f40](https://github.com/bargestd/clay/commit/b587f402a2540922e8791520ef8f88d364176c0e))
* roads drawn in any project have a surface: asphalt, kerbs, footways, lane lines and junctions, each yours to set, in the editor and the games exported from it ([11c768a](https://github.com/bargestd/clay/commit/11c768a5fef90cdee86b6bd58cc520c00b857d00))
* scripts are written as in WebStorm: names completed, mistakes shown and put right, renamed everywhere, in your own colour scheme ([80b16b4](https://github.com/bargestd/clay/commit/80b16b4b0a82fe233b3c0701156987addec5d550))
* scripts can be written in Rust, and Find and Replace is laid out as in WebStorm ([fb18b39](https://github.com/bargestd/clay/commit/fb18b39638cf00b1c2fd186aa72c4b1e0d3deb07))
* scripts keep what they held when saved while playing, show their values and their time, and can start from ready ones ([54e988d](https://github.com/bargestd/clay/commit/54e988dc11ba7d596fcb523300517ef289f77b67))
* the Blocks window in any project: name, lock, isolate and fly to blocks on a map of your own ground, and claim them where people work together ([4671f3f](https://github.com/bargestd/clay/commit/4671f3fafebe8244ee2f41372cb876d91c8b0241))
* the cars pack: cars to place, and roads drawn for traffic to drive, in any project and the games exported from it ([11c6329](https://github.com/bargestd/clay/commit/11c6329e909a80236cc57a0e76c03933f3311703))
* the people pack: people to place, paths for people to walk, and characters of your own made in Adam, in any project and the games exported from it ([8f92a38](https://github.com/bargestd/clay/commit/8f92a38ba88b6749f294d0d46b739b24f1547539))
* the trees and plants pack: ready trees, palms and shrubs to place or paint in any project, and trees of your own made with Eden Tree ([628e022](https://github.com/bargestd/clay/commit/628e022964c2fbb4bea43db806a801165c72cb49))
* the water pack: lakes, rivers, fountains and a sea round the floor, in any project and the games exported from it ([7dc7ec9](https://github.com/bargestd/clay/commit/7dc7ec92a4c1b8d559f3888987517d22f93aa62f))


### Bug Fixes

* rain in the daytime has a grey sky on High and Ultra, not a black one ([de9009f](https://github.com/bargestd/clay/commit/de9009fec386bbe67d32c6bf311edbc340a23f8d))
* trees on Low are pictures of the real trees, not balls on sticks ([9ee0c84](https://github.com/bargestd/clay/commit/9ee0c845106ae4fd5bd53af8f8cb9bbfedcdbf76))

## [0.2.0](https://github.com/bargestd/clay/compare/v0.1.0...v0.2.0) (2026-12-31)


### Features

* a game can be exported as a Mac app or a Windows program too, signed by nobody yet ([c918576](https://github.com/bargestd/clay/commit/c918576980d26d5543272deba24327dd8b630b71))
* a game has its own icon and loading picture, a full screen button, and a stick for fingers ([c918576](https://github.com/bargestd/clay/commit/c918576980d26d5543272deba24327dd8b630b71))
* a project says what it is built for, and exports its game for the web ([c918576](https://github.com/bargestd/clay/commit/c918576980d26d5543272deba24327dd8b630b71))


### Bug Fixes

* an update goes on from where it stopped when the line drops, however slow the line is ([2a2d273](https://github.com/bargestd/clay/commit/2a2d273fdcb2c65fbb3f4a8f57a970c667f547b3))
* the library's models show in projects made with the desktop app ([c918576](https://github.com/bargestd/clay/commit/c918576980d26d5543272deba24327dd8b630b71))
* the right-click menu of the vehicles is shorter ([c918576](https://github.com/bargestd/clay/commit/c918576980d26d5543272deba24327dd8b630b71))
