//! What a script written in Zig uses: `const clay = @import("clay");`. Clay builds the script to WebAssembly when it is saved, and it runs beside
//! those in other languages, put on things in the same way. Worth it where a script works on many things at once, or has a lot to work out.
//!
//! What crosses between Clay and a script is at the end, under "the boundary": the same as for a script in Rust (clay.rs), and nothing in it is
//! of the web.
const std = @import("std");

/// where something is, and how. Read before `update`, and shown after it
pub const Place = extern struct {
    /// metres east and north of the world's middle
    x: f64 = 0,
    y: f64 = 0,
    /// metres above the ground
    z: f64 = 0,
    /// which way it is turned: degrees, against the clock
    turn: f64 = 0,
    /// 1 is the size it was placed at
    size: f64 = 1,
    /// 1 when it is shown, 0 when it is not
    shown: f64 = 1,

    /// metres along the ground
    pub fn distanceTo(a: Place, b: Place) f64 {
        return std.math.hypot(a.x - b.x, a.y - b.y);
    }
};

/// many things at once. `read` them, work on `at`, `write` them back: two crossings, however many there are
pub const Things = struct {
    ids: []u32 = &.{},
    at: []Place = &.{},

    pub fn len(t: Things) usize {
        return t.at.len;
    }
    pub fn read(t: Things) void {
        raw.clay_read(t.ids.ptr, t.ids.len, t.at.ptr);
    }
    pub fn write(t: Things) void {
        raw.clay_write(t.ids.ptr, t.ids.len, t.at.ptr);
    }
};

/// the block or the area a script is on, for one that ends in `clay.block` or `clay.area`: its middle, and how wide it is, in metres
pub const Block = extern struct { x: f64 = 0, y: f64 = 0, side: f64 = 0 };

/// where a script's own memory is asked for, as in `list.append(clay.memory, 1)`
pub const memory = std.heap.wasm_allocator;

/// what a script is given: the thing it is on, what was set for it, and the world
pub const Me = struct {
    /// the thing it is on
    thing: Place = .{},
    /// or the block, or the area
    block: Block = .{},
    on_block: bool,
    was: Place = .{},
    id: u32,
    set: []const Set,

    /// a number set under Properties (a yes is 1)
    pub fn number(me: *const Me, name: []const u8) f64 {
        return switch (me.value(name)) {
            .number => |n| n,
            .text => stop("“{s}” is not a number", .{name}),
        };
    }
    pub fn yes(me: *const Me, name: []const u8) bool {
        return me.number(name) != 0;
    }
    /// a text, a colour or a choice
    pub fn text(me: *const Me, name: []const u8) []const u8 {
        return switch (me.value(name)) {
            .text => |t| t,
            .number => stop("“{s}” is not a text", .{name}),
        };
    }
    fn value(me: *const Me, name: []const u8) Value {
        for (me.set) |s| if (std.mem.eql(u8, s.name, name)) return s.value;
        stop("nothing called “{s}” is in props", .{name});
    }

    /// all things of that name, or everything (""), as they stand
    pub fn find(_: *const Me, name: []const u8) Things {
        const n = raw.clay_find(name.ptr, name.len, null, 0);
        const ids = room(u32, n);
        return those(ids[0..@min(n, raw.clay_find(name.ptr, name.len, ids.ptr, n))]);
    }
    /// those of them that stand in the block or the area this is on
    pub fn inside(me: *const Me, name: []const u8) Things {
        if (!me.on_block) stop("only a script for a block or an area has an inside", .{});
        const n = raw.clay_inside(me.id, name.ptr, name.len, null, 0);
        const ids = room(u32, n);
        return those(ids[0..@min(n, raw.clay_inside(me.id, name.ptr, name.len, ids.ptr, n))]);
    }
    fn those(ids: []u32) Things {
        const t: Things = .{ .ids = ids, .at = room(Place, ids.len) };
        t.read();
        return t;
    }
    /// seconds since Play was pressed
    pub fn time(_: *const Me) f64 {
        return now()[0];
    }
    /// the hour of the day, 0 to 24
    pub fn hour(_: *const Me) f64 {
        return now()[1];
    }
    /// whoever plays: where they look from
    pub fn player(_: *const Me) Place {
        const n = now();
        return .{ .x = n[2], .y = n[3], .z = n[4] };
    }
    /// the picture shakes, and the gamepad with it: 0.3 is a knock, 1 a blast
    pub fn shake(_: *const Me, strength: f64) void {
        raw.clay_shake(strength);
    }
    /// a line on the screen
    pub fn say(_: *const Me, t: []const u8, seconds: f64) void {
        raw.clay_say(t.ptr, t.len, seconds);
    }
    /// to every script that hears `event`, with a number
    pub fn send(_: *const Me, event: []const u8, data: f64) void {
        raw.clay_send(event.ptr, event.len, data);
    }
    /// a light by its name: 1 is as bright as it was made, 0 is off
    pub fn light(_: *const Me, name: []const u8, power: f64) void {
        raw.clay_light(name.ptr, name.len, power);
    }

    fn look(me: *Me) void {
        if (me.on_block) return;
        raw.clay_read(@ptrCast(&me.id), 1, @ptrCast(&me.thing));
        me.was = me.thing;
    }
    fn show(me: *Me) void {
        if (std.meta.eql(me.thing, me.was)) return;
        raw.clay_write(@ptrCast(&me.id), 1, @ptrCast(&me.thing));
        me.was = me.thing;
    }
};
const Value = union(enum) { number: f64, text: []const u8 };
const Set = struct { name: []const u8, value: Value };
fn now() [5]f64 {
    var n: [5]f64 = undefined;
    raw.clay_now(&n);
    return n;
}
fn room(comptime T: type, n: usize) []T {
    return memory.alloc(T, n) catch @panic("there is no memory left");
}

/// what can be set under Properties: `pub const props = .{ clay.number("speed", 2).range(0, 9).unit("m") };`
pub const Prop = struct {
    name: []const u8,
    kind: []const u8,
    start: []const u8,
    more: []const u8 = "",

    fn with(comptime p: Prop, comptime k: []const u8, comptime v: []const u8) Prop {
        return .{ .name = p.name, .kind = p.kind, .start = p.start, .more = p.more ++ ",\"" ++ k ++ "\":" ++ v };
    }
    pub fn range(comptime p: Prop, comptime min: f64, comptime max: f64) Prop {
        return p.with("min", num(min)).with("max", num(max));
    }
    pub fn step(comptime p: Prop, comptime by: f64) Prop {
        return p.with("step", num(by));
    }
    pub fn unit(comptime p: Prop, comptime t: []const u8) Prop {
        return p.with("unit", quote(t));
    }
    pub fn label(comptime p: Prop, comptime t: []const u8) Prop {
        return p.with("label", quote(t));
    }
    pub fn hint(comptime p: Prop, comptime t: []const u8) Prop {
        return p.with("hint", quote(t));
    }
};
pub fn number(comptime name: []const u8, comptime start: f64) Prop {
    return .{ .name = name, .kind = "number", .start = num(start) };
}
pub fn text(comptime name: []const u8, comptime start: []const u8) Prop {
    return .{ .name = name, .kind = "text", .start = quote(start) };
}
pub fn yes(comptime name: []const u8, comptime start: bool) Prop {
    return .{ .name = name, .kind = "yes", .start = if (start) "true" else "false" };
}
/// "#rrggbb"
pub fn color(comptime name: []const u8, comptime start: []const u8) Prop {
    return .{ .name = name, .kind = "color", .start = quote(start) };
}
pub fn choice(comptime name: []const u8, comptime start: []const u8, comptime of: []const []const u8) Prop {
    comptime var l: []const u8 = "";
    inline for (of, 0..) |t, i| l = l ++ (if (i > 0) "," else "") ++ quote(t);
    return .{ .name = name, .kind = "choice", .start = quote(start), .more = ",\"list\":[" ++ l ++ "]" };
}
fn num(comptime v: f64) []const u8 {
    return std.fmt.comptimePrint("{d}", .{v});
}
fn quote(comptime t: []const u8) []const u8 {
    comptime {
        @setEvalBranchQuota(20000);
        var o: []const u8 = "\"";
        for (t) |c| o = o ++ if (c == '"' or c == '\\') [_]u8{ '\\', c } else if (c < 32) std.fmt.comptimePrint("\\u{x:0>4}", .{c}) else [_]u8{c};
        return o ++ "\"";
    }
}

/// a line in the Console, written as std.debug.print is
pub noinline fn log(comptime fmt: []const u8, args: anytype) void {
    const t = std.fmt.allocPrint(memory, fmt, args) catch return;
    defer memory.free(t);
    raw.clay_log(t.ptr, t.len, 0);
}
/// the script stops here and says why, in words with something in them. @panic("why") does too
pub fn stop(comptime fmt: []const u8, args: anytype) noreturn {
    fell(std.fmt.allocPrint(memory, fmt, args) catch fmt, null);
}
/// (for Clay: what Zig itself stops for goes the same way)
pub fn fell(t: []const u8, _: ?usize) noreturn {
    raw.clay_fail(t.ptr, t.len, 0);
    @trap();
}

/// what `save` puts what is to be kept in: `kept.put(self.count);`
pub const Kept = struct {
    l: std.ArrayList(f64) = .empty,
    pub fn put(k: *Kept, v: f64) void {
        k.l.append(memory, v) catch @panic("there is no memory left");
    }
};

/// at the end of the file: `comptime { clay.script(Spin); }`. Spin is a struct with `start`; and, where they are wanted, `update`, `heard`, `stop`,
/// `save` and `load`, `props` and `hears`:
///
///     pub const props = .{clay.number("speed", 45)};
///     pub const hears = .{ "bell", "near 3" };           // near: "player:near" and "player:far", within 3 metres
///     pub fn start(me: *clay.Me) Spin                    // once, when Play is pressed
///     pub fn update(self: *Spin, me: *clay.Me, dt: f64) void   // before every picture; dt: seconds since the last
///     pub fn heard(self: *Spin, me: *clay.Me, event: []const u8, data: f64) void
///     pub fn stop(self: *Spin, me: *clay.Me) void        // when Play ends, or it is taken off
///     pub fn save(self: *Spin, kept: *clay.Kept) void    // kept while a new version takes its place,
///     pub fn load(self: *Spin, kept: []const f64) void   // and given to the new one, after its start
pub fn script(comptime T: type) void {
    _ = Gives(T, .thing);
}
/// or, for a script that is put on a block: `comptime { clay.block(NightMarket); }`
pub fn block(comptime T: type) void {
    _ = Gives(T, .block);
}
/// or on an area: `comptime { clay.area(Welcome); }`. Its `heard` is told "enter" and "leave" without asking: 1 is whoever plays, 0 anybody else
pub fn area(comptime T: type) void {
    _ = Gives(T, .area);
}
/// or on the whole game: `comptime { clay.game(Rules); }`
pub fn game(comptime T: type) void {
    _ = Gives(T, .game);
}

// ---- the boundary, version 1 (clay.rs says it in full)
const raw = struct {
    extern "clay" fn clay_shake(strength: f64) void;
    extern "clay" fn clay_say(t: [*]const u8, n: usize, seconds: f64) void;
    extern "clay" fn clay_log(t: [*]const u8, n: usize, line: u32) void;
    extern "clay" fn clay_fail(t: [*]const u8, n: usize, line: u32) void;
    extern "clay" fn clay_find(t: [*]const u8, n: usize, to: ?[*]u32, room: usize) usize;
    extern "clay" fn clay_read(ids: [*]const u32, n: usize, to: [*]Place) void;
    extern "clay" fn clay_write(ids: [*]const u32, n: usize, from: [*]const Place) void;
    extern "clay" fn clay_now(to: *[5]f64) void;
    extern "clay" fn clay_send(t: [*]const u8, n: usize, data: f64) void;
    extern "clay" fn clay_light(t: [*]const u8, n: usize, power: f64) void;
    extern "clay" fn clay_ground(block: u32, to: *Block) void;
    extern "clay" fn clay_inside(block: u32, t: [*]const u8, n: usize, to: ?[*]u32, room: usize) usize;
};
fn last(comptime T: type) []const u8 {
    const full = @typeName(T);
    return full[if (std.mem.lastIndexOfScalar(u8, full, '.')) |i| i + 1 else 0..];
}
const Span = extern struct { at: [*]const u8, n: usize };

fn Gives(comptime T: type, comptime on: enum { thing, block, area, game }) type {
    if (!@hasDecl(T, "start")) @compileError("it needs `pub fn start(me: *clay.Me) " ++ last(T) ++ "`, called once when Play is pressed");
    return struct {
        const One = struct { me: Me, it: T };
        var all: std.ArrayList(?*One) = .empty;
        var given: []f64 = &.{};
        var span: Span = undefined;
        /// what the last answer was written in
        var said: std.Io.Writer.Allocating = .init(memory);

        fn told(n: usize) []const u8 {
            return std.mem.sliceAsBytes(given)[0..n];
        }
        fn give(b: []const u8) *const Span {
            span = .{ .at = b.ptr, .n = b.len };
            return &span;
        }
        fn one(at: u32) ?*One {
            return if (at < all.items.len) all.items[at] else null;
        }
        fn clay_version() callconv(.c) u32 {
            return 1;
        }
        fn clay_room(n: usize) callconv(.c) [*]f64 {
            const k = (n + 7) / 8;
            if (given.len < k) {
                memory.free(given);
                given = room(f64, k);
            }
            return given.ptr;
        }
        fn clay_about() callconv(.c) *const Span {
            const t = comptime t: {
                @setEvalBranchQuota(100000);
                var o: []const u8 = "{\"props\":{";
                if (@hasDecl(T, "props")) for (T.props, 0..) |p, i| {
                    o = o ++ (if (i > 0) "," else "") ++ quote(p.name) ++ ":{\"type\":\"" ++ p.kind ++ "\",\"start\":" ++ p.start ++ p.more ++ "}";
                };
                o = o ++ "},\"hears\":[";
                if (@hasDecl(T, "hears")) for (T.hears, 0..) |e, i| {
                    o = o ++ (if (i > 0) "," else "") ++ quote(e);
                };
                o = o ++ "]";
                if (on != .thing) {
                    // (NightMarket is put on a block as nightMarket)
                    const name = last(T);
                    o = o ++ ",\"block\":" ++ quote([_]u8{std.ascii.toLower(name[0])} ++ name[1..]);
                    if (on != .block) o = o ++ ",\"for\":" ++ quote(@tagName(on));
                }
                break :t o ++ "}";
            };
            return give(t);
        }
        /// what is set was put in the room first: name, kind (n or t) and value, parted by 0x1f, one from the next by 0x1e
        fn clay_start(id: u32, n: usize) callconv(.c) u32 {
            const t = memory.dupe(u8, told(n)) catch @panic("there is no memory left");
            var set: std.ArrayList(Set) = .empty;
            var l = std.mem.splitScalar(u8, t, 0x1e);
            while (l.next()) |x| {
                var p = std.mem.splitScalar(u8, x, 0x1f);
                const name = p.next() orelse continue;
                const kind = p.next() orelse continue;
                const v = p.rest();
                set.append(memory, .{ .name = name, .value = if (kind[0] == 'n') .{ .number = std.fmt.parseFloat(f64, v) catch 0 } else .{ .text = v } }) catch @panic("there is no memory left");
            }
            const o = memory.create(One) catch @panic("there is no memory left");
            o.me = .{ .id = id, .on_block = on != .thing, .set = set.items };
            if (on != .thing) raw.clay_ground(id, &o.me.block);
            o.me.look();
            o.it = T.start(&o.me);
            o.me.show();
            for (all.items, 0..) |x, i| if (x == null) {
                all.items[i] = o;
                return i;
            };
            all.append(memory, o) catch @panic("there is no memory left");
            return all.items.len - 1;
        }
        fn clay_update(at: u32, dt: f64) callconv(.c) void {
            if (!@hasDecl(T, "update")) return;
            const o = one(at) orelse return;
            o.me.look();
            o.it.update(&o.me, dt);
            o.me.show();
        }
        fn clay_heard(at: u32, n: usize, data: f64) callconv(.c) void {
            if (!@hasDecl(T, "heard")) return;
            const o = one(at) orelse return;
            const e = memory.dupe(u8, told(n)) catch return;
            defer memory.free(e);
            o.me.look();
            o.it.heard(&o.me, e, data);
            o.me.show();
        }
        fn clay_stop(at: u32) callconv(.c) void {
            const o = one(at) orelse return;
            if (@hasDecl(T, "stop")) {
                o.me.look();
                o.it.stop(&o.me);
                o.me.show();
            }
            all.items[at] = null;
        }
        fn clay_save(at: u32) callconv(.c) *const Span {
            var k: Kept = .{};
            if (@hasDecl(T, "save")) if (one(at)) |o| o.it.save(&k);
            said.clearRetainingCapacity();
            said.writer.writeAll(std.mem.sliceAsBytes(k.l.items)) catch {};
            k.l.deinit(memory);
            return give(said.written());
        }
        fn clay_load(at: u32, n: usize) callconv(.c) void {
            if (!@hasDecl(T, "load")) return;
            const o = one(at) orelse return;
            const l = memory.dupe(f64, given[0..n]) catch return;
            defer memory.free(l);
            o.me.look();
            o.it.load(l);
            o.me.show();
        }
        /// only asked while somebody looks at what it holds: each field's name and what is in it, in words
        fn clay_values(at: u32) callconv(.c) *const Span {
            said.clearRetainingCapacity();
            if (one(at)) |o| {
                const s = @typeInfo(T).@"struct";
                inline for (s.field_names, 0..) |name, i| {
                    if (i > 0) said.writer.writeByte(0x1e) catch {};
                    said.writer.writeAll(name ++ "\x1f") catch {};
                    tell(&said.writer, @field(o.it, name), 0) catch {};
                }
            }
            return give(said.written());
        }
        comptime {
            for (.{ "clay_version", "clay_room", "clay_about", "clay_start", "clay_update", "clay_heard", "clay_stop", "clay_save", "clay_load", "clay_values" }) |n| @export(&@field(@This(), n), .{ .name = n });
        }
    };
}
/// short, and never further in than two steps
fn tell(w: *std.Io.Writer, v: anytype, comptime deep: u8) std.Io.Writer.Error!void {
    const T = @TypeOf(v);
    if (T == Things) return w.print("{d} things", .{v.len()});
    switch (@typeInfo(T)) {
        .int, .float, .comptime_int, .comptime_float => try w.print("{d}", .{v}),
        .bool => try w.writeAll(if (v) "true" else "false"),
        .@"enum" => try w.print("{t}", .{v}),
        .void => {},
        .optional => if (v) |x| try tell(w, x, deep) else try w.writeAll("null"),
        .pointer => |p| if (p.size == .slice) {
            if (p.child == u8) try w.print("\"{s}\"{s}", .{ v[0..@min(v.len, 40)], if (v.len > 40) "…" else "" }) else try some(w, v, deep);
        } else try w.writeAll("…"),
        .array => |a| if (a.child == u8) try w.print("{d} bytes", .{v.len}) else try some(w, &v, deep),
        .@"struct" => |s| {
            // (a list of Zig's own is what is in it)
            if (@hasField(T, "items") and @typeInfo(@FieldType(T, "items")) == .pointer) return tell(w, v.items, deep);
            if (deep > 1) return w.writeAll("{…}");
            try w.writeByte('{');
            inline for (s.field_names, 0..) |name, i| if (i < 6) {
                try w.writeAll((if (i > 0) ", " else "") ++ name ++ ": ");
                try tell(w, @field(v, name), deep + 1);
            };
            try w.writeAll(if (s.field_names.len > 6) ", …}" else "}");
        },
        else => try w.writeAll("…"),
    }
}
fn some(w: *std.Io.Writer, l: anytype, comptime deep: u8) std.Io.Writer.Error!void {
    if (deep > 1) return w.print("{d} in a list", .{l.len});
    try w.writeByte('[');
    for (l[0..@min(l.len, 4)], 0..) |x, i| {
        if (i > 0) try w.writeAll(", ");
        try tell(w, x, deep + 1);
    }
    if (l.len > 4) try w.print(", …] {d}", .{l.len}) else try w.writeByte(']');
}
