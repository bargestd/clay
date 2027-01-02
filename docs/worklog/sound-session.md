# Sound session: engines, impacts, fights

Started 27 Oct 2026 on Kobina's request: "now is a good time to extend the audio in the game. car moving sounds (a
variety of them), motor bike sounds, fight sounds, etc".

**Second round, the same day.** His verdict on the synthesised first round: "they all sound like crap and are too loud.
look online for some. drive my chrome if you have to." So the engines, impacts and voices are now **recordings** from
Freesound (CC0, three CC BY), cut into a sound bank; the synthesis (the gas-pulse engines, the modal impacts, the formant
voice) is gone. The bus, the worklet, the workers' records and events are as they were. The tables below describe the
second round; the first round's numbers are kept further down for the record.

### The recordings

- Chosen 27 Oct from Freesound searches (licence filter CC0 or CC BY, most downloaded first) by what each is of and
  how it was recorded; 53 previews fetched with Kobina's yes (`tools/sound/sources.json`, `tools/sound/fetch.mjs`),
  41 used. Downloads: Freesound's public 128 kbps previews (no account needed).
- Engines: the revs of each loop read off its harmonics (cepstrum of the spectrum; the firing line for multi-cylinder
  engines, the cycle rate for singles) and checked against zoomed spectrograms: Elantra idle 880 rpm; Renault 19 idle
  747 and cruise 2460; old diesel car idle 966; diesel van idle 876; minibus idle 660 and cruise 2070; Canter idle 747;
  coach idle 792; Suzuki Gixxer 150 idle 1236 and held 4392; Honda 125 riding 2520.
- What each kind plays (`tools/sound/bank.py` ENGINES): sedan/hatch/SUV the car loops (an SUV sometimes the diesel's
  idle), pickup the diesel car + the minibus driving, trotro the minibus or the van, lorry the Canter + the minibus
  driving lower, bus the coach + the minibus lower, okada the Gixxer + the Honda + the Gixxer held high.
- Voices: a man's shouts and frustration (khenshom, 16 cuts), grunts (lipalearning, 8), Nigerian street and football
  yelling (mkoop028) and an argument (Ambientsoundapp) as the arguments, a woman's "what!" (AmeAngelofSin, CC BY). A
  woman's grunt or argument is a man's clip raised (there is no woman's one yet).
- Horns: the street's horns now go through the bus too (the sim worker writes them into a second ring; the synthesised
  `src/npc/horn.ts` is silent while the mixer runs).

### The bank

`cd pipeline && uv run python ../tools/sound/bank.py` -> `public/data/v1/sound/bank.mp3` (mono, 32 kHz, 96 kbps,
1.7 MB, 143 s) + `bank.json`; `tools/sound/build/bank.f32` and `bank.wav` for the native tools and for ears. A loop's
end is moved within a firing period to match its start and crossfaded (equal power, 80 ms) into what precedes its start;
each clip is levelled by its loudest 100 ms (loops by RMS). The page decodes it in an OfflineAudioContext at 32 kHz, finds
the opening click (the MP3 decoder's delay), and hands it to the worklet in 2 MB pieces a frame; the worklet copies 16k
samples a quantum into the module (16-bit, 9 MB of wasm memory).

### Numbers, second round (27 Oct afternoon, load average 2 to 3)

- Audio thread, `tools/audioprof.mjs --secs=10` (CPU time): Low 14.9 µs a quantum (0.56%), Medium 15.7 (0.59%), High
  20.2 (0.76%), Ultra 28.8 (1.08%): a third to a quarter of the synthesis. Module 39 KB.
- Natively, 12 engines at a junction: 8 µs a quantum (0.30% of real time).
- In the page (`tools/soundcheck.mjs`, High): street 8 engines; the player's car -22 dBFS at the worklet's output, -27
  after the mixer's level (0.6); the first round's was -21 at level 1: about 6 dB quieter, and the street under it.
- The click that starts sound: a frame of about 200 ms with the mixer off too (the ambience, the horns and the tyres'
  screech each make an AudioContext on the first press, uncapped); with the mixer on, once in two runs 383 ms. The
  bank's loading after it: p50 8.4 ms, p99 12 to 14 ms either way. One shared AudioContext would take most of that
  first frame away (not done: those three are other sessions' files).

## What there is (first round; the second replaced engine.rs, shot.rs and voice.rs with bank.rs and sample players)

| Part | Where | Notes |
|---|---|---|
| Bank | `tools/sound/{sources.json,fetch.mjs,bank.py}` -> `public/data/v1/sound/bank.{mp3,json}` | second round: the recordings, cut and levelled |
| DSP crate | `wasm/accra-audio` -> `src/wasm/audio/accra_audio.wasm` (39 KB) | no wasm-bindgen (an AudioWorkletGlobalScope has no TextDecoder): plain `extern "C"` exports, no imports; `node tools/build-wasm.mjs audio` |
| Engine model | `wasm/accra-audio/src/engine.rs` | per cylinder a gas pulse (sharp rise, slower fall) through a pipe (feedback comb, length by seed) and silencer (low pass + chamber band); rasp of a worn pipe, misfires, overrun pops; diesel knock per injection; trotro rattle and gear whine; lorry turbo and air brakes; tyre roar; a gearbox for the street's vehicles from speed and acceleration; Doppler, distance, air |
| Kinds | 8 roles: sedan (I4), hatch (small I4), SUV (V6 petrol or diesel I4 by seed), pickup (diesel I4), trotro (old diesel van), truck (I6 diesel), bus (I6 diesel), okada (125 cc single) | each vehicle's seed sets wear (skewed old), pipe length, silencer, idle, loudness, uneven cylinders |
| One-shots | `wasm/accra-audio/src/shot.rs` | crash (metal / wall / loose), glass, body struck, fall, shove, scuffle, bump, pole clang (light / heavy, a second clang when it lands), wood (kiosk, stall, pole), leaves (tree struck), starter, door, horn (the game's: src/npc/horn.ts's notes) |
| Voices | `wasm/accra-audio/src/voice.rs` | formant voice: a polyBLEP throat through three formants, vowel glides, jitter, roughness when pushed, breath. "Ei!", "Ah-ah!", "Hey!", "Oh!", grunts, a gasp, an argument's run of syllables; a man's or a woman's (the game worker knows the men among the variants: `look.riders`); muffled inside a car |
| Bus | `src/sound/bus.ts` | one SharedArrayBuffer: header (two seqlocks, one-shot count), 16 engine records (12 street, 4 game), a ring of 64 one-shots |
| Worklet | `src/sound/mixer.worklet.ts` | every other quantum copies each writer's block if whole, new one-shots, then `render(128)` |
| Page | `src/sound/mixer.ts` | makes the bus; on the first press an AudioContext at 48 kHz (a 96 kHz device would double the synthesis), the worklet, the module; tells the workers; the status bar's speaker turns it down, stops the writers and suspends the context |
| Street side | `wasm/accra-sim/src/sound.rs`, `src/workers/sim.worker.ts` | after each step (and after the snapshot has gone) the loudest within reach, each kept in its slot while heard (a held one counts 1.6x), as records |
| Game side | `src/game/sound.ts`, `src/workers/game.worker.ts`, `src/game/graph/runtime.ts` (`onGesture`) | engines of the player's vehicle (the physics' rpm, gear, throttle) and the nearest three of the game's; one-shots from the physics' events, broken lamps and windows (dents), gestures, and the graphs' `sound.play` / horn (which went nowhere before) |
| Quality | `engineVoices` 3 / 5 / 8 / 12, `engineReach` 70 / 90 / 120 / 150 m, `sfxVoices` 4 / 6 / 10 / 16 | both voices 0: no mixer, no bus, no module downloaded, the workers never called |
| Tools | `cargo run --release --example sheet -- <dir>` (in wasm/accra-audio: WAV sound sheets), `tools/audioprof.mjs` (audio-thread cost per preset), `cargo run --release --example soundcheck -- traffic.raw [x y] [voices] [reach]` (in wasm/accra-sim: the street pass natively), `tools/soundcheck.mjs` (in the page: records street, car, crash, okada, foot to WAV), `tools/soundprof.mjs` (frame A/B, a copy of gameprof.mjs) | dev server `accra-sound` on :5203 (`tools/vite.sound.config.ts`, HMR off) |

## How the events become sounds (src/game/sound.ts)

| Event | Sound |
|---|---|
| vehicleHit, what 0 / 1 / 3 | crash: strength dv / 12 m/s; a wall gets a scrape after a hard one; once per 0.12 s a vehicle, and one crash for a pile-up within 4 m and 0.15 s (the bike.crash graph's own `crash` included) |
| vehicleHit, what 2 | body struck (a thud, a slap, a bonnet's dent, a cry) |
| personDown | fall 0.3 to 0.45 s later; a cry if no vehicle did it |
| personUp | scuffle and a breath |
| vehicleEntered | door (not an okada), starter, the engine catches after it with a flare of revs |
| vehicleLeft | engine winds down; door |
| propBroken | streetlights, signals, signs, bollards, shelters, boards, containers: clang (heavy for masts, shelters, boards, containers) and a lamp's glass; utility poles, small kiosks, stalls: wood; palms and trees: leaves and wood |
| tree struck | leaves |
| personBumped | bump (sometimes an "uh") |
| lamps / windows broken (dents) | glass, by how many vertices broke |
| gestures | shove: the push and its effort; shoved: "oof" and feet; startle: a gasp; rageYell: a shout (two when long); rageArgue: an argument for its seconds; rageFist / Arms / Point: a shout six times in ten; seatRage: a shout, muffled |

## Numbers (27 Oct 2026, M3 Pro, Chromium headless, load average 4 to 12 from other sessions)

- Audio thread, `tools/audioprof.mjs --secs=20`, CPU time a 128-sample quantum (2667 µs at 48 kHz), each preset's
  caps all sounding (street engines + the game's 4, one-shots kept going): Low 38.6 µs (1.45%), Medium 46.1 (1.73%),
  High 65.1 (2.44%), Ultra 96.9 (3.63%). An earlier run at load 4.7 by wall clock: 29 / 39 / 53 / 75 µs. The worst
  quanta read 0.4 to 1.2 ms and are not trusted: they include V8's background compile threads and the load.
- Natively (`cargo run --release --example sheet`): 12 engines at a junction 22 µs a quantum (0.82% of real time).
- Street pass, `soundcheck` example, 700 vehicles live, 12 voices, 150 m: Makola 1.5 µs mean, 26 µs worst; Ring Road
  junction 2.0 / 36 µs. 11 to 12 engines heard; a slot changes hands 0.2 to 0.6 times a second; nothing out of reach.
- Frame, `tools/soundprof.mjs --rounds=3` (High, 1920x1080, uncapped, Makola street pose, game on, the B arm
  `&qset=engineVoices:0&qset=sfxVoices:0`): p50 17.13 off -> 17.19 on (+0.06, noise), p99 33.22 -> 30.94 (noise);
  driving 8 s p50 17.21 / 17.13 / 17.37 off against 17.06 / 17.13 / 17.06 on. 7 engines sounding in the on arm.
  The baseline itself (17 ms at this pose on High) is far over the 8.3 ms gate: it is the game's and the city's, not
  this change's, and was there before.
- In the page (`tools/soundcheck.mjs`, High, kwame-nkrumah-interchange): street 8 engines, -30 dBFS; the player's
  car -20 dBFS; one-shots arrive (6 to 23 written per scene).
- Levels calibrated in the sheet against each other (a horn 8 m off as reference, about -15 dBFS loudest 100 ms): a
  car passing 4 m off -21, a lorry -16, an okada -20, a heavy crash 8 m off -12, glass -23, a shout 5 m off about -14.

## The menus' sounds (1 Jan 2027)

Kobina: "add game menu sound effects", "they should be subtle".

- Every panel has them without asking: `dress` (`src/ui/screens.ts`) gives a panel its looks and, by `heard` (`src/sound/menu.ts`), its sounds. From line to line (keys, mouse,
  gamepad), a button, a switch on and off, a slider (higher as it rises); the kit says a menu opening and shutting and a game saved; the workshop's panel and the full-screen map
  say theirs. One at a time: a button that opens a menu is heard as the menu opening. The editor's Panels preview is silent (`quiet`).
- Recordings we had, no download: 490951 (soft soles), 86232 (a car door's handle), 346169 (a card box), 543685 (two taps on wood), all CC0. `tools/sound/menu/cuts.py`, cut by
  `tools/mall/sounds.py` into `public/data/v1/sound/menu.mp3` (32 KB) and `.json`. Chosen by length, pitch and spectrum, not by ear: his ear decides.
- Their own level past the mixer's (a menu turns that one down), the slider "Menus" in Settings, at 50% to begin with. Measured in the game (Medium, Makola): the loudest tenth of a
  second -41 dB, a step down a list -49, peaks -25; the world behind a menu is usually at -39, peaks -26.
- Nothing a frame: one short voice a press. None where the mixer does not run (engineVoices and sfxVoices 0). TypeScript: page events and Web Audio calls only.
- `node tools/sound/menucheck.mjs [--out=dir]` (25 s): real keys and clicks, what was said at each, how loud each came out, and a recording.
- The cockpit's and the train cab's own bars of buttons are not menus and are silent.

## Gotchas

- The game's input lets go of keys that are not pressed again each frame: a script holds them in a rAF loop
  (`tools/physcheck.mjs`, `tools/soundcheck.mjs`).
- Moving the editor camera before spawning a car spawns it where that camera looks: it can stand stuck.
- The Browser pane runs about one frame a second while hidden: the street's records then come once a second. Use the
  headless tools.
- A sound session's dev server must be reloaded after an edit (HMR off), and `node tools/build-wasm.mjs audio` after
  any change to the crate.

## Not done

- Not heard by me: everything here was judged by level, spectrogram and the counts; Kobina's ear decides.
- Recorded samples instead of synthesis (a real okada, real voices): would need recordings and their licences.
- The ambience, the street's horns and the tyre screech still make their own AudioContexts (four in all now); moving
  them onto the bus would leave one.
- Children's voices (the game does not say who is a child here); queued gestures make no sound.
- No street crashes (the street does not crash); no fights among the street's own people (only the game's).
- Without cross-origin isolation there are no engines (the ambience and horns still play).
- Low and Medium not run in the page; no other browser than Chromium.
