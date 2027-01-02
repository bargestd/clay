// What a new script in Rust, Zig or C++ starts as: one that turns what it is on, or one for a block, an area or the whole game. Each is
// built as it is by tools/editor/langcheck.mjs.
export type Built = 'rs' | 'zig' | 'cpp';
export type Where = 'thing' | 'block' | 'area' | 'game';
/** `night-market.rs` has NightMarket in it. What the language, or Clay, already has is not taken again */
const TAKEN = new Set(['Script', 'Me', 'Things', 'Place', 'Prop', 'Block', 'Kept', 'All', 'Look', 'Span', 'Said', 'Told', 'Untold', 'Self', 'Vec', 'String', 'Option', 'Some', 'None', 'Ok', 'Err', 'Box', 'Result', 'Default', 'Debug', 'Clone', 'Copy', 'Drop', 'Iterator', 'Fn', 'FnMut', 'FnOnce', 'Send', 'Sync', 'Sized', 'Eq', 'Ord', 'Into', 'From', 'Extend']);
export function classOf(file: string): string {
  const n = file.replace(/\.\w+$/, '').replace(/(^|-)([a-z0-9])/g, (_, _d, c: string) => c.toUpperCase()).replace(/-/g, '').replace(/^(?=\d)/, 'Script');
  return TAKEN.has(n) ? `My${n}` : n;
}
const TEXTS: Record<Built, Record<Where, string>> = {
  rs: {
    thing: `use clay::*;

#[derive(Debug)]
struct Spin {
    turned: f64,
}

impl Script for Spin {
    fn props() -> Vec<Prop> {
        vec![number("speed", 45.0).range(-360.0, 360.0).unit("degrees a second")]
    }
    fn start(_me: &mut Me) -> Self {
        Self { turned: 0.0 }
    }
    fn update(&mut self, me: &mut Me, dt: f64) {
        let by = me.number("speed") * dt;
        self.turned += by;
        me.thing.turn += by;
    }
}
script!(Spin);
`,
    block: `use clay::*;

#[derive(Debug)]
struct Spin {
    stalls: Things,
    open: Option<bool>,
}

impl Script for Spin {
    fn props() -> Vec<Prop> {
        vec![number("opens", 18.0).range(0.0, 24.0).unit("o'clock")]
    }
    fn start(me: &mut Me) -> Self {
        Self { stalls: me.inside("Stall"), open: None }
    }
    fn update(&mut self, me: &mut Me, _dt: f64) {
        let open = me.hour() >= me.number("opens");
        if self.open == Some(open) {
            return;
        }
        self.open = Some(open);
        for stall in &mut self.stalls.at {
            stall.shown = if open { 1.0 } else { 0.0 };
        }
        self.stalls.write();
    }
}
block!(Spin);
`,
    area: `use clay::*;

#[derive(Debug)]
struct Spin {
    came: u32,
}

impl Script for Spin {
    fn start(_me: &mut Me) -> Self {
        Self { came: 0 }
    }
    // "enter" and "leave": 1 is whoever plays, 0 anybody else the area notices
    fn heard(&mut self, me: &mut Me, event: &str, player: f64) {
        if event == "enter" && player == 1.0 {
            self.came += 1;
            me.say("Welcome", 3.0);
        }
    }
}
area!(Spin);
`,
    game: `use clay::*;

#[derive(Debug)]
struct Spin {
    score: f64,
}

impl Script for Spin {
    fn hears() -> Vec<&'static str> {
        vec!["point"]
    }
    fn start(_me: &mut Me) -> Self {
        Self { score: 0.0 }
    }
    // another script sends it: me.send("point", 1.0)
    fn heard(&mut self, me: &mut Me, _event: &str, points: f64) {
        self.score += points;
        me.say(&format!("{} points", self.score), 2.0);
    }
}
game!(Spin);
`,
  },
  zig: {
    thing: `const clay = @import("clay");

const Spin = struct {
    turned: f64 = 0,

    pub const props = .{clay.number("speed", 45).range(-360, 360).unit("degrees a second")};

    pub fn start(_: *clay.Me) Spin {
        return .{};
    }
    pub fn update(self: *Spin, me: *clay.Me, dt: f64) void {
        const by = me.number("speed") * dt;
        self.turned += by;
        me.thing.turn += by;
    }
};
comptime {
    clay.script(Spin);
}
`,
    block: `const clay = @import("clay");

const Spin = struct {
    stalls: clay.Things,
    open: ?bool = null,

    pub const props = .{clay.number("opens", 18).range(0, 24).unit("o'clock")};

    pub fn start(me: *clay.Me) Spin {
        return .{ .stalls = me.inside("Stall") };
    }
    pub fn update(self: *Spin, me: *clay.Me, _: f64) void {
        const open = me.hour() >= me.number("opens");
        if (open == self.open) return;
        self.open = open;
        for (self.stalls.at) |*stall| stall.shown = if (open) 1 else 0;
        self.stalls.write();
    }
};
comptime {
    clay.block(Spin);
}
`,
    area: `const clay = @import("clay");

const Spin = struct {
    came: u32 = 0,

    pub fn start(_: *clay.Me) Spin {
        return .{};
    }
    // "enter" and "leave": 1 is whoever plays, 0 anybody else the area notices
    pub fn heard(self: *Spin, me: *clay.Me, event: []const u8, player: f64) void {
        if (event[0] != 'e' or player != 1) return;
        self.came += 1;
        me.say("Welcome", 3);
    }
};
comptime {
    clay.area(Spin);
}
`,
    game: `const std = @import("std");
const clay = @import("clay");

const Spin = struct {
    score: f64 = 0,

    pub const hears = .{"point"};

    pub fn start(_: *clay.Me) Spin {
        return .{};
    }
    // another script sends it: me.send("point", 1)
    pub fn heard(self: *Spin, me: *clay.Me, _: []const u8, points: f64) void {
        self.score += points;
        var room: [40]u8 = undefined;
        me.say(std.fmt.bufPrint(&room, "{d} points", .{self.score}) catch "many points", 2);
    }
};
comptime {
    clay.game(Spin);
}
`,
  },
  cpp: {
    thing: `#include "clay.hpp"
using namespace clay;

struct Spin : Script {
    double turned = 0;

    static std::vector<Prop> props() {
        return {number("speed", 45).range(-360, 360).unit("degrees a second")};
    }
    void update(Me& me, double dt) {
        const double by = me.number("speed") * dt;
        turned += by;
        me.thing.turn += by;
    }
};
CLAY_SCRIPT(Spin, turned);
`,
    block: `#include "clay.hpp"
using namespace clay;

struct Spin : Script {
    Things stalls;
    std::optional<bool> open;

    static std::vector<Prop> props() {
        return {number("opens", 18).range(0, 24).unit("o'clock")};
    }
    void start(Me& me) {
        stalls = me.inside("Stall");
    }
    void update(Me& me, double) {
        const bool now = me.hour() >= me.number("opens");
        if (now == open) return;
        open = now;
        for (Place& stall : stalls.at) stall.shown = now ? 1 : 0;
        stalls.write();
    }
};
CLAY_BLOCK(Spin, stalls, open);
`,
    area: `#include "clay.hpp"
using namespace clay;

struct Spin : Script {
    int came = 0;

    // "enter" and "leave": 1 is whoever plays, 0 anybody else the area notices
    void heard(Me& me, std::string_view event, double player) {
        if (event != "enter" || player != 1) return;
        came++;
        me.say("Welcome", 3);
    }
};
CLAY_AREA(Spin, came);
`,
    game: `#include "clay.hpp"
using namespace clay;

struct Spin : Script {
    int score = 0;

    static std::vector<std::string> hears() {
        return {"point"};
    }
    // another script sends it: me.send("point", 1)
    void heard(Me& me, std::string_view, double points) {
        score += static_cast<int>(points);
        me.say(std::to_string(score) + " points", 2);
    }
};
CLAY_GAME(Spin, score);
`,
  },
};
/** what they start from, as JavaScript's are offered (index.ts) */
export const BUILT_STARTERS: { id: Where; file: string; name: string; about: string }[] = [
  { id: 'thing', file: 'spin', name: 'Turning', about: 'It turns, as fast as you set' },
  { id: 'block', file: 'market', name: 'A whole block', about: 'Stalls that open at night, looked after by their block' },
  { id: 'area', file: 'welcome', name: 'An area', about: 'Someone came in, someone went out' },
  { id: 'game', file: 'rules', name: 'The whole game', about: 'Keeps the score, on no one thing' },
];
/** the text of a new one, with that name for its struct, for what it is to be put on */
export const firstOf = (lang: Built, className: string, where: Where = 'thing'): string => TEXTS[lang][where].replace(/\bSpin\b/g, className);
