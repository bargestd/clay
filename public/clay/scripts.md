# Scripts

A script makes something in your project do something: a door that opens when you come near, a lamp that flickers, a stall that shuts at night. It is a small file of JavaScript, kept in your project's `scripts` folder.

## Your first one

1. Open **+ ▸ Scripts**, press **+** in the list and call it `spin`. It starts as this:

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
    const how = { within: this.props.within };
    this.on('player:near', () => { this.to = this.shut + this.props.opens; this.world.say('Come in'); }, how);
    this.on('player:far', () => { this.to = this.shut; }, how);
  }
  update(dt) {
    this.thing.turn += (this.to - this.thing.turn) * Math.min(1, dt * 4);
  }
}
```

## Lights, and things that happen later

`this.world.light('Lamp')` finds a light by its name; `this.thing.lights` are those the thing's own model carries. `this.after(seconds, ...)` does something once, `this.every(seconds, ...)` again and again.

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

## In Rust, for heavy work

A script can be written in Rust. It pays where there is a lot to work out: hundreds of things that watch each other, a route through a town. To move a few things, JavaScript does as well.

You need Rust on your computer, from rustup.rs, and once in a terminal: `rustup target add wasm32-unknown-unknown`. Whoever only opens the project or plays the game needs neither.

End the new script's name in `.rs`: `spin.rs` starts as one that turns what it is on. Saving builds it, and what the compiler says shows at its line. Until it is right, the one built before goes on.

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

It is put on things as any other script is, and hears and sends the same events. It is one file, with no packages and no other files in it. Scripts for blocks are in JavaScript only.

## Writing it

- As you type, the words that fit are listed. **Enter** or **Tab** takes one. **Ctrl Space** asks for them.
- What is wrong has a wavy line under it. **Alt Enter** on it offers what can be done.
- **F1** says what a word is, **Cmd P** (Ctrl P) what a call takes. **Cmd click** goes to where a name is made, **Shift F6** renames it in every script.
- **Shift** twice finds files, names and every command with its key. The keys are WebStorm's.
- `class`, `prop`, `near`, `every` and other short words written out and taken from the list make the whole piece.
- **Cmd F** finds and **Cmd R** replaces. The funnel says where to look: not in comments, only in texts. **Exclude** leaves one out.
- Under the code: what a line is set in by, and a lock against typing.
- The colours are picked under the code. **Settings, Code** takes in a colour scheme from WebStorm or IntelliJ (`.icls`).

## When something is wrong

`console.log(this.thing.turn)` shows in the **Console** tab while it plays; click a line there to go to it.

A script that goes wrong is stopped and the others go on. The Scripts window says what happened and in which line. A loop that never ends stops the whole page, so do not write one: use `update` or `every`.

## In a team

Admins and owners write scripts. Builders put them on things and set what can be set. Playing is your own: nobody else sees it.

Everything a script can do is under **Reference**.
