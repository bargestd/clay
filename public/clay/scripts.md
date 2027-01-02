# Scripts

A script makes something in your project do something: a door that opens when you come near, a lamp that flickers, a stall that shuts at night. It is a small file of JavaScript, kept in your project's `scripts` folder.

## Your first one

1. Open **+ ▸ Scripts**, press **+** in **Files**, on the left, call it `spin`, leave **JavaScript** picked, and press **Create**. It starts as this:

```js spin.js
import { Script, prop } from 'clay/script';

export default class Spin extends Script {
  static props = { speed: prop.number(45, { min: -360, max: 360, unit: 'degrees a second' }) };

  update(dt) {
    this.thing.turn += this.props.speed * dt;
  }
}
```

2. Save it (Ctrl or ⌘ S).
3. Place something, pick it, and under **Properties ▸ Scripts** choose `spin`.
4. Press **Play**. It turns. Change its speed under Properties while it plays, or change the script and save: both show at once.
5. Press **Stop**. Everything goes back to where it was. A script never changes your project, only what is shown while it plays.

## Ones to start from

When you press **+**, a short list says what a new script can start as: something that turns, a door, a thing that goes along a path, a lamp that flickers, a night light, things to collect and count, things that appear one after another, an area, the whole game, a whole block, clouds of your own, or nothing at all. Each is a whole script that works, short enough to read.

Two need more than the thing they are on. **Along a path** goes to things called `Point`, in the order you placed them. **One after another** shows things called `Crate`: a script cannot make new things, so place as many as there may be at once. Both names are set under Properties.

## When it is called

- `start()` once, when Play is pressed.
- `update(dt)` before every picture. `dt` is the seconds since the last one: multiply by it, so that it goes as fast on every computer. Leave it out if you do not need it.
- `stop()` when Play ends.

## When somebody comes near

The player is wherever you look from.

```js door.js
import { Script, prop } from 'clay/script';

export default class Door extends Script {
  static props = { within: prop.number(4, { min: 1, max: 20, unit: 'm' }), opens: prop.number(90, { min: -180, max: 180 }) };

  start() {
    this.shut = this.thing.turn;
    this.to = this.shut;
    this.on('player:near', () => { this.to = this.shut + this.props.opens; this.world.say('Come in'); }, { within: this.props.within });
    this.on('player:far', () => { this.to = this.shut; }, { within: this.props.within });
  }
  update(dt) {
    this.thing.turn += (this.to - this.thing.turn) * Math.min(1, dt * 4);
  }
}
```

## What a script can be put on

| On | Where you put it | What it is |
|---|---|---|
| A thing | Pick it, **Properties ▸ Scripts**, or right-click it ▸ **Add a script…** | `class … extends Script` |
| Every model of one kind | Pick one, **Scripts on every …** | the same |
| An area | Draw a **trigger area**, pick it | `onArea` |
| The whole game | **Game**, the first row of the list | `onGame` |
| A block of the floor | **Floor ▸ Scripts on blocks** | `onBlock` |

A script on every model of a kind runs for those within 150 m of the player, the nearest twenty-four at most.

A light, a sound, a water jet, a flag or a text takes scripts too. It stays where it is, but can be read, shown or hidden, and a light's or a sound's `power` and a light's `color` changed. What the game itself is made of (its roads, walls and houses) can be read and can hear what happens, but a script cannot change it.

## An area: who came in, who went out

Who it notices is set under its Properties: the player, the game's people, its vehicles, and animals. Animals are the placed ones (horses, dogs, cats, fowl), while they are near enough to be drawn; birds in the air and what swims are not noticed.

```js yard.js
import { onArea } from 'clay/script';

export const yard = onArea({
  enter(who) {
    if (who.player) this.world.say('Mind the horses');
    if (who.animal !== undefined) console.log(`${who.kind} came in`);
  },
  leave(who) {
    if (who.player) this.world.say('Goodbye');
  },
});
```

## The whole game: score, time, rules

One on **Game** is on no one thing, and runs from start to end.

```js rules.js
import { onGame } from 'clay/script';

export const rules = onGame({
  start() {
    this.score = 0;
    this.on('score', (points) => { this.score += points; this.world.say(`${this.score} points`); });
  },
});
```

## Clouds of your own

Clay's clouds are one kind, and you can put your own in their place. Turn on **Settings ▸ Packs ▸ Sky and weather**, pick **Clouds** in the list, and press **New clouds**: a script that draws some is made and picked. Change it and save, and the sky changes. They are drawn at every quality, lay their shade on the ground, show in what shines, and go out with your game.

```js flat.js
import { clouds, prop } from 'clay/script';

export const flat = clouds({
  name: 'Thin and flat',
  props: { amount: prop.number(0.5, { min: 0, max: 1 }), base: prop.number(3000, { min: 500, max: 9000, unit: 'm' }) },
  shader: `
    vec4 clouds(vec3 from, vec3 way) {
      float far = reach(from, way, base);
      if (far < 0.0) return vec4(0.0);
      vec2 at = (from + way * far).xz - drift;
      float much = smoothstep(1.0 - amount, 1.3 - amount, fbm(at / 1500.0));
      return vec4(sunLight * 0.8 + skyLight, much * exp(-far / 30000.0));
    }
  `,
});
```

`clouds` is asked once for each place in the picture: you stand at `from`, look along `way`, and give back a colour and how much of the sky behind it is hidden, 0 to 1. Places are in metres, x east, y up, z south.

| The shader knows | |
|---|---|
| each of your props | a number, a yes or no, a colour (`vec3`), or which of a list (`int`, from 0) |
| `time`, `drift` | seconds, and how far the wind has carried things (`vec2`, along x and z) |
| `sun`, `sunLight`, `skyLight` | the way to the sun; its light on something white, and the sky's |
| `night`, `cover` | 1 at night; how much of the sky the weather has covered, 0 to 1 |
| `noise(p)`, `puff(p)`, `fbm(p)` | 0 to 1, of a `vec2` or `vec3`: smooth, round heaps, and smooth with fine detail. A feature is about 1 across |
| `reach(from, way, height)` | how far off the air at that height is; below 0: never |
| `grain()` | 0 to 1, another for each place in the picture: start a walk through a cloud there, and its steps do not show |

- **Cost.** It runs for every place of the sky. `quality: { steps: [9, 13, 20, 28] }` gives the shader a number of its own for Low, Medium, High and Ultra. End every loop at a fixed number like that one.
- **Shade** is worked out from the clouds themselves. Where that is too much work, give `shade: 'float shade(vec2 at) { … }'` and the `height` it is asked at; `shade: false` lays none.
- **From a script**: `this.world.clouds.use('flat.js:flat')`, `this.world.clouds.set('amount', 0.9)`. Both end with Play.
- **By hand**: in place of a shader, `start({ gl, preset, quality })` gives back `{ frame(view), shade(view), stop() }` and draws with WebGL itself, colour already taken times how much is hidden. What a `view` holds is in the reference.
- They are behind everything: what stands in the world is never inside a cloud.
- When something is wrong, the line is shown under **Clouds**, and the clouds from before stay.

## A sky of your own

Pick **Sky** in the list and press **New sky**. It is asked for the light that comes along each way, and that is all it has to say: what stands in the world is lit by it, shines with it, and fades into it far off.

```js two.js
import { prop, sky } from 'clay/script';

export const mars = sky({
  name: 'Mars',
  props: { dust: prop.color('#c98a5a') },
  shader: `
    vec3 sky(vec3 from, vec3 way) {
      vec3 c = dust * mix(1.0, 0.35, clamp(way.y, 0.0, 1.0));
      return mix(c, c * 0.02, night) + vec3(0.5, 0.7, 1.0) * pow(max(dot(way, sun), 0.0), 60.0) * (1.0 - night);
    }
  `,
  light: (now) => ({ sun: '#ffe6cc', sunlight: now.height > 0 ? 0.5 : 0 }),
});
```

It knows what clouds know (the table above) and can have the same `quality` numbers.

- **Light.** The colour of the sky's light and of the haze are read off your sky a moment after it changes. `light` says any of it otherwise: `sun`, `sunlight`, `sky`, `skylight`, `ground`, `haze`. Where it says nothing of the sun, the sun is Clay's, and lower and redder in the evening.
- **Under the horizon** the haze lies, so that the edge of the floor does not show. `round: true` leaves your sky all the way round: for space, or a world with no ground.
- **Clouds.** Clay's are part of Clay's sky. With another sky, pick clouds of your own, or none.
- **By hand**: `start({ gl, preset, quality })` gives back `{ frame(view), stop() }`, and draws the six sides of a box round the eye with WebGL: a picture you have, say. They are drawn when something changed; with `moves: true`, always, one after another.

## A weather of your own

Pick **Weather** in the list and press **New weather**. A weather says, before each picture, what the air is like. Rain, wet ground, haze, wind and lightning are made for it; what else falls, it draws itself.

```js ash.js
import { prop, weather } from 'clay/script';

export const ash = weather({
  name: 'Ash',
  props: { thick: prop.number(0.6, { min: 0, max: 1 }) },
  falls: {
    many: [800, 2000, 5000, 9000],
    size: 0.03,
    speed: 0.5,
    shader: `
      vec4 fall(vec2 at, float which) { return vec4(vec3(0.15 + 0.2 * which), step(length(at), 0.5 + 0.4 * noise(at * 3.0 + which * 90.0))); }
      vec3 sway(float which) { return vec3(sin(time * 0.7 + which * 60.0), 0.0, cos(time * 0.5 + which * 20.0)); }
    `,
  },
  frame: (now) => ({ haze: now.props.thick * 0.7, hazeColor: '#6b625c', cover: 0.9, ground: now.props.thick * 0.5, groundColor: '#55504c' }),
});
```

| It can say | |
|---|---|
| `rain`, `wet` | how hard; how wet everything is (left out, it follows the rain) |
| `haze`, `hazeColor` | how near it has come, and its colour |
| `cover` | how much of the sky is covered: the sun goes in |
| `wind`, `windFrom` | metres a second, and the side it comes from |
| `lightning` | yes or no |
| `falls` | how much of what falls is falling |
| `ground`, `groundColor` | how much lies on what faces up, and its colour |

All from 0 to 1 but the wind. What is left out is none of it, and the world's own wind and cover. `now` has `time` (seconds since it began), `dt`, `hour`, `night`, `props`, and `x`, `y`, `z` of whoever looks, so a weather can come and go by itself, keep to the night, or to a place.

- `speed` below 0 rises: embers, with `glows: true`. `stretch: 20` makes streaks of them.
- It lies under a roof too: nothing knows yet what is covered.
- **From a script**: `this.world.weather.use('ash.js:ash')`, `this.world.weather.set('thick', 1)`, and the same for `this.world.sky`. Both end with Play.

## When something happens

`this.on(name, ...)` waits for it, in any script. Nothing is asked of the game for what no script waits for.

| | |
|---|---|
| `day:started`, `night:started` | six in the morning, six in the evening |
| `rain:started`, `rain:stopped` | |
| `car:crashed` | a vehicle ran into something hard: `speed`, `with`, `car`, `x`, `y` |
| `car:entered`, `car:left` | whoever plays took the wheel, or got out |
| `car:burning`, `car:exploded`, `car:door` | |
| `person:down`, `person:up`, `person:killed` | |
| `person:bumped`, `person:missed` | whoever plays pushed into someone; a vehicle only just missed someone |
| `thing:broken` | a lamp post, a sign, a kiosk was knocked over |

Those of cars and people only happen in a game that has them.

## Lights, and things that happen later

`this.world.shake(0.6)` shakes the picture, and the gamepad with it: 0.3 is a knock, 1 a blast. `this.world.shake(0.6, 'Quake')` uses a shake of your own, made under Camera shakes. `this.world.light('Lamp')` finds a light by its name; `this.thing.lights` are those the thing's own model carries. `this.after(seconds, ...)` does something once, `this.every(seconds, ...)` again and again.

```js flicker.js
import { Script, prop } from 'clay/script';

export default class Flicker extends Script {
  static props = { light: prop.text('Lamp', { label: "The light's name" }) };

  start() {
    const light = this.world.light(this.props.light);
    if (light) this.every(0.1, () => { light.power = 0.6 + Math.random() * 0.4; });
  }
}
```

## A script on a block

One on a block looks after everything in it. Put it there under **Floor ▸ Scripts on blocks**.

```js market.js
import { onBlock, prop } from 'clay/script';

export const nightMarket = onBlock({
  props: { opens: prop.number(18, { min: 0, max: 24, unit: "o'clock" }) },
  load(block) {
    this.every(1, () => { for (const stall of block.find('Stall')) stall.shown = this.world.hour >= this.props.opens; });
  },
});
```

## Scripts that talk to each other

```js bell.js
import { Script } from 'clay/script';

export default class Bell extends Script {
  start() {
    this.on('player:near', () => this.world.send('bell', { from: this.thing.name }));
    this.on('bell', (said) => this.world.say(`${said.from} rang`));
  }
}
```

## In Rust, Zig or C++, for heavy work

A script can be written in Rust, Zig or C++. It pays where there is a lot to work out: hundreds of things that watch each other, a route through a town. To move a few things, JavaScript does as well.

Pick the language when you make the script, or end its name in `.rs`, `.zig` or `.cpp`. Saving builds it, and what the compiler says shows at its line. Until it is right, the one built before goes on.

All three do the same things. Each is one file, with no packages and no other files in it. It is put on things as any other script is, or on an area or the whole game (`area!` and `game!` in Rust, `clay.area` and `clay.game` in Zig, `CLAY_AREA` and `CLAY_GAME` in C++: each is a start in the list), and hears and sends the same events. Two of one name, as `spin.rs` and `spin.zig`, cannot both be built.

Building needs a compiler on your computer. Whoever only opens the project or plays the game needs none.

- **Rust**: from rustup.rs, and once in a terminal: `rustup target add wasm32-unknown-unknown`.
- **Zig and C++**: Zig 0.17 or newer, from ziglang.org/download. Put what you get in the folder `.clay-tools/zig-0.17.1` of your own folder, with its version in the name. Zig builds C++ too. The first script in C++ takes up to half a minute, those after it a second or two.

### Rust

```rust
use clay::*;

struct Wave { flags: Things, t: f64 }

impl Script for Wave {
    fn start(me: &mut Me) -> Self {
        Self { flags: me.find("flag"), t: 0.0 }
    }
    fn update(&mut self, _me: &mut Me, dt: f64) {
        self.t += dt;
        self.flags.read();
        for (i, p) in self.flags.at.iter_mut().enumerate() {
            p.z = (self.t + i as f64 * 0.3).sin().abs();
        }
        self.flags.write();
    }
}
script!(Wave);
```

One for a block ends in `block!`. `me.inside` finds what stands in its block, and `me.block` says where that is. `NightMarket` is put on a block as `nightMarket`.

```rust
use clay::*;

#[derive(Debug)]
struct NightMarket { stalls: Things }

impl Script for NightMarket {
    fn props() -> Vec<Prop> { vec![number("opens", 18.0).range(0.0, 24.0).unit("o'clock")] }
    fn start(me: &mut Me) -> Self { Self { stalls: me.inside("Stall") } }
    fn update(&mut self, me: &mut Me, _dt: f64) {
        let open = me.hour() >= me.number("opens");
        for stall in &mut self.stalls.at { stall.shown = if open { 1.0 } else { 0.0 }; }
        self.stalls.write();
    }
}
block!(NightMarket);
```

### Zig

```zig
const clay = @import("clay");

const Wave = struct {
    flags: clay.Things,
    t: f64 = 0,

    pub const props = .{clay.number("height", 1).range(0, 5).unit("m")};

    pub fn start(me: *clay.Me) Wave {
        return .{ .flags = me.find("flag") };
    }
    pub fn update(self: *Wave, me: *clay.Me, dt: f64) void {
        self.t += dt;
        self.flags.read();
        for (self.flags.at, 0..) |*p, i| {
            p.z = @abs(@sin(self.t + @as(f64, @floatFromInt(i)) * 0.3)) * me.number("height");
        }
        self.flags.write();
    }
};
comptime {
    clay.script(Wave);
}
```

What Clay calls is `pub`. One for a block ends in `clay.block(NightMarket)`. `clay.log("{d} flags", .{n})` writes in the Console.

### C++

```cpp
#include "clay.hpp"
using namespace clay;

struct Wave : Script {
    Things flags;
    double t = 0;

    static std::vector<Prop> props() {
        return {number("height", 1).range(0, 5).unit("m")};
    }
    void start(Me& me) {
        flags = me.find("flag");
    }
    void update(Me& me, double dt) {
        t += dt;
        flags.read();
        for (std::size_t i = 0; i < flags.size(); i++) {
            flags.at[i].z = std::abs(std::sin(t + i * 0.3)) * me.number("height");
        }
        flags.write();
    }
};
CLAY_SCRIPT(Wave, flags, t);
```

It is C++20, without exceptions. C++'s own library is there, but not what reaches for files, threads or the clock. One for a block ends in `CLAY_BLOCK(NightMarket, stalls)`. `print("flags: ", n)` writes in the Console.

## Changing it while it plays

Save a script while it plays and it goes on from where it was: a counter keeps its count, a door that is open stays open.

- The new version starts: its `start()` runs, and what it listens to and waits for is its own. What the old one was waiting for is dropped.
- Then what the old one held in `this.something` is put back into the field of the same name. Numbers, texts, yes and no, lists, plain objects, `Map` and `Set` are kept.
- Written to start as something else, a field takes the new start: change `this.pace = 1` to `this.pace = 7` and it is 7. So does one that holds another kind of thing now. One that is gone from the script is gone.
- Things and lights are those the new `start()` finds.
- Not kept: functions, objects of your own classes, and `#private` fields.
- A version that goes wrong loses nothing. Put it right, save, and it goes on from what was held. One that cannot be read at all leaves the old one running.

To start afresh each time, write `static keep = false;` in the class (on a block, `keep: false`). To keep it your own way, write `save()`, which gives what to keep, and `load(kept)`, which the new version is handed after its `start()`. Stop and Play always begin from nothing, and so does a change under Properties.

## Seeing what it holds

While it plays, what a line sets stands beside it, as it is now: `this.open = false;   open = true`. The eye under the code leaves that out. Where many things have the script, pick one to see its values, or choose it beside the eye.

The **Values** tab lists all it holds. So does **Properties ▸ Scripts**, under each script of the picked thing. It shows what is in `this`; a `const` or `let` inside a function is not shown, so use `console.log` for those. A script in Rust shows its values when `#[derive(Debug)]` stands over its struct, one in C++ those named at its end, as in `CLAY_SCRIPT(Wave, flags, t)`, and one in Zig all of them. Theirs are in the list, not beside the code.

The **Time** tab says how long each script takes in a frame, whatever it is written in, the slowest first. Yellow is a millisecond or more, red is three. A whole frame has 8.3.

## The window

- Every script opens in a tab. A tab can be dragged along the row. **Split** at the end of the row gives two groups of tabs; a tab can be dragged, or sent with its menu, from one to the other. A group whose last tab is closed goes away.
- The **⋮** at the end of a row has the rest: split down, unsplit, change orientation, **Sync scroll** (the two go along together), close them all, and **Configure editor tabs**: where a script opens, how many tabs a group holds, and which comes forward as one is closed.
- The **Console** is under the code. Its menu puts it along the whole bottom, in the dock at the side or in a window of its own, and the button in the status bar hides and shows it.
- A right click works everywhere: in Files, on a script, on a tab, in the code. From a script's menu you can rename it, make a copy, see what it is on, open it **in another program** or show its **folder**.
- At the bottom right, in the status bar: where you are, the colours, line ends, what a line is set in by, and a lock against typing.

## Files and folders

**Files**, on the left, has the project's scripts. Press the folder with a **+** to make a folder, and carry scripts into it, or folders into each other. Ctrl or ⌘ picks one more, Shift picks all from one to the other. F2 gives a script or a folder another name.

When a script or a folder moves, everything that uses it follows: what it is put on, and the scripts that take it in. A script in a folder takes in another by its path: `import { ease } from '../ease.js'`.

Any tab can be carried to the other side, or onto another tab to share its place. **Put every tab back where it began**, in a tab's menu, undoes that.

## As a graph

At the top right of a JavaScript script are **Code**, **Graph** and **Both**. Graph shows it as nodes and wires. It is the same script: change a node and its line of code changes, change the code and the nodes change. Both has them beside each other; drag the line between them.

- White wires say what comes next. Coloured ones carry a value. Drag from a dot to a dot; let go on the canvas to pick what comes there.
- **Add a node**, a double click or Tab lists everything a script can do. With a node picked, the new one goes after it.
- Delete takes a node out and joins what was before it to what was after. Ctrl or ⌘ with C, V, D and Z copy, paste, double and undo.
- Code with no node of its own stands in a **Code** node, as it is written.
- While a graph cannot be written as a script, a line on it says why, and the script stays as it was.

Scripts in Rust, Zig, C++ and the rest are written only. Where the nodes stand is kept in your browser, not in the project.

## Git

**Commit**, the second tab on the left, keeps the project's history with git, in the Clay app on the computer the project is on. **Start with git** begins it.

- **Changes** are files git knows, **Unversioned Files** are new to it. New scripts are ticked for you; tick any other new file that belongs in it. Write what it does and press **Commit**.
- Click a file to see what changed: **Split** has before and after beside each other, **Unified** one under the other. Ctrl or ⌘ picks one more, Shift picks all from one to the other.
- **Roll back** puts what is picked back as it was committed. **Shelve** does too, but keeps what you did: the same button brings it back.
- The eye groups the files by **Directory** or **Repository**, and shows **Ignored Files**.
- **Amend** puts the last commit right, until it is sent: what is ticked goes into it, with the words you leave there.
- The branch's name, in the status bar, makes a new branch or changes to another, and gets and sends. **Commit and push** does both at once. The first time it asks for the address of an empty repository, on GitHub or anywhere else. It uses the sign-in git already has on your computer. Clay asks for no password and keeps none.
- **History**, on the right, has the commits. Click one for its files, and a file to see what was done to it. The arrows go from change to change and on into the next file. **Settings ▸ Code ▸ All files in one place** shows them one under another instead.

## Writing it

- As you type, the words that fit are listed. **Enter** or **Tab** takes one. **Ctrl Space** asks for them.
- What is wrong has a wavy line under it. **Alt Enter** on it offers what can be done.
- **Cmd click** (Ctrl click) goes to where a name is made; on the place where it is made, it lists where it is used. **Shift F6** renames it in every script. **F1** says what a word is, **Cmd P** what a call takes.
- More than one caret: **Alt click** puts another, **Ctrl G** (Alt J) takes the next of the same word, **Ctrl Alt ↑** and **↓** put one on the next line, and **Alt** with a drag picks a square.
- **Shift** twice finds files, names and every command with its key. The keys are WebStorm's.
- `class`, `prop`, `near`, `every`, `game`, `area` and other short words written out and taken from the list make the whole piece.
- **Cmd F** finds and **Cmd R** replaces. The funnel says where to look: not in comments, only in texts. **Exclude** leaves one out.
- **Settings, Code** takes in a colour scheme from WebStorm or IntelliJ (`.icls`), and says whether file icons are in colour or plain.

### Changing text

**Right click ▸ Text**, or Shift twice and its name, for whatever is picked, each caret by itself: the way words are written together (`camelCase`, `snake_case`, `UPPER CASE`…), sort and shuffle lines, leave out doubles and empty lines, line up by a mark, count up, trim, swap, encode and decode, and sums. **Cmd U** (Ctrl U) goes through the ways of writing a word, one at each press.

## When something is wrong

`console.log(this.thing.turn)` shows in the **Console** tab while it plays; click a line there to go to it.

A script that goes wrong is stopped and the others go on. The Scripts window says what happened and in which line. A loop that never ends is stopped after three seconds, and its line said; in a game you export, after ten, as a player's computer may be slower than yours. Its script stops and the game plays on.

`while (true)` with a `break` is fine: only a loop that holds up the whole page for that long is stopped. Nothing is drawn and no key is heard until `update` returns, so what a loop waits for can never come while it runs. To wait for something use `update` or `every`. Work that takes seconds is better done a little each frame.

What goes wrong in Rust, Zig or C++ is said at its line in the same way, an index past a list's end too. A script in Rust built before this was added is stopped too, but its line is not known until it is saved again. A game exported before has no limit until it is exported again.

## In a team

Admins and owners write scripts. Builders put them on things and set what can be set. Playing is your own: nobody else sees it.

Everything a script can do is under **Reference**.
