# Hooking scripts to what is in the world: the plan

2 January 2027. Written before any of it was built. **Picked the same day: as recommended, all six** (Kobina: "do it the best way"), and built. How each is used: `public/clay/scripts.md`. What came of it: `docs/worklog/scripting-session.md`.

## Where it stands today

A script can be put on two kinds of thing: a **placed model** (pick it, Properties, Scripts, Add), and a **block of the floor** of an empty
project. That is why there seems to be no way in Accra: a road, a lamp, a gate, a shop, a car or a person has no Scripts part under Properties,
and until now the city had no scripts at all. From 2 January the 72 placed models in Accra take scripts as in any project. What follows is for the rest.

## Six ways to hook a script

| | In words | Example | What it costs to run | What it takes to build |
|---|---|---|---|---|
| **1. On anything picked** | Every picked thing has Scripts under Properties, as a placed model has now | This gate opens when the player comes near | Only the things with a script on them are ever looked at | Medium. Each kind has to say what a script may read and change: a lamp its light, a gate its opening, a sign its words. A kind that says nothing can still be read and can still hear events |
| **2. On a kind of thing** | One script for all of a kind, set once | Every street lamp flickers in the rain | The dear one: 5,000 lamps must not mean 5,000 scripts running. It runs once for the kind, and is handed those near the player | Medium, after 1 |
| **3. On an area** | The areas that can be drawn already, with scripts on them: someone came in, someone left, someone is inside | Walk into the market and the drums start | Next to nothing. The game watches those areas already, and only says when something happened | Small |
| **4. On something that happens** | A script waits for a moment: a car crashed, the sun set, it began to rain, a door was used, the player sat in a car | When a car crashes near the school, the bell rings | Nothing until it happens | Small for each moment. The game's graphs have a list of them to start from |
| **5. On the whole game** | A script that is on nothing, and runs from start to end: score, rules, missions | Ten minutes to reach the airport | One script, once a picture | Small. Today this is done by putting it on some thing that is not meant for it |
| **6. By name, from a script** | A running script finds what it wants: `world.find('Gate 4')`, for any kind | A switch that turns off all the lamps of one street | One look when it is asked, none after. Never a look through the whole city each picture | Medium: the same list as 1, so the two are made together |

## What is recommended

**Build 5, 3 and 4 first, then 1 and 6 together, then 2.**

- **5, 3 and 4 open the most doors for the least work.** A whole-game script, an area and a list of moments are enough for most missions and most
  small surprises, and they cost nothing while nothing happens.
- **1 and 6 are one piece of work.** Both need each kind to say what a script may do with it. Lights, gates and signs come first, then sounds,
  water, cars and people.
- **2 comes last**, because it is the only one that can slow the city down. It needs its limit from the first day: so many near the player, and no more.

## How it would look

- **One Scripts part, everywhere.** Anything that can have a script shows the same Scripts part under Properties, and the same menu entry
  "Add a script" on a right-click in the view and in the list.
- **The game itself** gets a row at the top of the list, "Game", with its scripts under Properties. That is where 5 is set.
- **A list of what is hooked.** The Scripts window says under each script what it is on, and a click goes there.

In a script:

```js
import { Script, onGame, onArea } from 'clay/script';

// 5: on the whole game
export const race = onGame({
  start() { this.on('car:crashed', (e) => this.world.say(`Crash at ${Math.round(e.speed)} km/h`)); },
});

// 3: on an area drawn in the editor
export const market = onArea({
  enter(who) { if (who.player) this.world.light('Stage').on = true; },
  leave(who) { if (who.player) this.world.light('Stage').on = false; },
});
```

## The rules it keeps, whatever is picked

- **No script, no cost.** Nothing is loaded and nothing is called in a game with no scripts.
- **A script never walks the city.** What it is handed is near it, or what it asked for by name.
- **Nothing is changed for good.** When the game stops, everything goes back.
- **The same in every language**: JavaScript, Rust, Zig and C++.

## The pick

1. **As recommended**: 5, 3 and 4, then 1 and 6, then 2.
2. **Picked things first**: 1 and 6, then the rest.
3. **All six in one go**, seen when all of it is done.
