// What a script written in C++ uses: `#include "clay.hpp"`. Clay builds the script to WebAssembly when it is saved, and it runs beside those in
// other languages, put on things in the same way. Worth it where a script works on many things at once, or has a lot to work out.
// It is C++20 without exceptions; the standard library is there, but not what reaches for files, threads or the clock.
//
// What crosses between Clay and a script is at the end, under "the boundary": the same as for a script in Rust (clay.rs), and nothing in it is
// of the web.
#pragma once
// (Clay reads this before the script: what the library stops for, as an index past a list's end, is said as the script's own mistakes are)
#define _LIBCPP___ASSERTION_HANDLER
#define _LIBCPP_ASSERTION_HANDLER(t) ::clay_library_stop(t)
[[noreturn]] void clay_library_stop(const char* t);
#include <algorithm>
#include <array>
#include <charconv>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <optional>
#include <source_location>
#include <span>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>
#include <vector>

namespace clay {

/** where something is, and how. Read before `update`, and shown after it */
struct Place {
    /** metres east and north of the world's middle */
    double x = 0, y = 0;
    /** metres above the ground */
    double z = 0;
    /** which way it is turned: degrees, against the clock */
    double turn = 0;
    /** 1 is the size it was placed at */
    double size = 1;
    /** 1 when it is shown, 0 when it is not */
    double shown = 1;

    /** metres along the ground */
    double distance_to(const Place& o) const { return std::hypot(x - o.x, y - o.y); }
    bool operator==(const Place&) const = default;
};
/** the block or the area a script is on, for one that ends in CLAY_BLOCK or CLAY_AREA: its middle, and how wide it is, in metres */
struct Block { double x = 0, y = 0, side = 0; };

namespace raw {
#define CLAY_ASK(name) extern "C" __attribute__((import_module("clay"), import_name(#name)))
CLAY_ASK(clay_shake) void clay_shake(double strength);
CLAY_ASK(clay_say) void clay_say(const char* t, std::size_t n, double seconds);
CLAY_ASK(clay_log) void clay_log(const char* t, std::size_t n, std::uint32_t line);
CLAY_ASK(clay_fail) void clay_fail(const char* t, std::size_t n, std::uint32_t line);
CLAY_ASK(clay_find) std::size_t clay_find(const char* t, std::size_t n, std::uint32_t* to, std::size_t room);
CLAY_ASK(clay_read) void clay_read(const std::uint32_t* ids, std::size_t n, Place* to);
CLAY_ASK(clay_write) void clay_write(const std::uint32_t* ids, std::size_t n, const Place* from);
CLAY_ASK(clay_now) void clay_now(double* to);
CLAY_ASK(clay_send) void clay_send(const char* t, std::size_t n, double data);
CLAY_ASK(clay_light) void clay_light(const char* t, std::size_t n, double power);
CLAY_ASK(clay_ground) void clay_ground(std::uint32_t block, Block* to);
CLAY_ASK(clay_inside) std::size_t clay_inside(std::uint32_t block, const char* t, std::size_t n, std::uint32_t* to, std::size_t room);
#undef CLAY_ASK
}

/** in words: numbers, yes and no, texts, and lists of them */
template <class T> void put(std::string& o, const T& v, int deep = 0);

/** the first thing said, and the line it is said on */
struct Said {
    std::string text; std::uint32_t line;
    template <class T> Said(const T& v, std::source_location at = std::source_location::current()) : line(at.line()) { put(text, v, -1); }
};
/** a line in the Console: print("birds: ", n) */
template <class... T> void print(Said first, const T&... more) { (put(first.text, more, -1), ...); raw::clay_log(first.text.data(), first.text.size(), first.line); }
/** the script stops here and says why */
template <class... T> [[noreturn]] void fail(Said first, const T&... more) { (put(first.text, more, -1), ...); raw::clay_fail(first.text.data(), first.text.size(), first.line); __builtin_trap(); }
/** (what was wrong is in the script's own line, which Clay finds) */
[[noreturn]] inline void fell(std::string_view t) { raw::clay_fail(t.data(), t.size(), 0); __builtin_trap(); }

/** many things at once. `read` them, work on `at`, `write` them back: two crossings, however many there are */
struct Things {
    std::vector<std::uint32_t> ids;
    std::vector<Place> at;
    std::size_t size() const { return at.size(); }
    void read() { raw::clay_read(ids.data(), ids.size(), at.data()); }
    void write() const { raw::clay_write(ids.data(), ids.size(), at.data()); }
};

/** what a script is given: the thing it is on, what was set for it, and the world */
class Me {
public:
    /** the thing it is on */
    Place thing;
    /** or the block, or the area */
    Block block;

    /** a number set under Properties (a yes is 1) */
    double number(std::string_view name) const { const Set& s = set_(name); if (!s.is_number) fell("“" + s.name + "” is not a number"); return s.number; }
    bool yes(std::string_view name) const { return number(name) != 0; }
    /** a text, a colour or a choice */
    const std::string& text(std::string_view name) const { const Set& s = set_(name); if (s.is_number) fell("“" + s.name + "” is not a text"); return s.text; }

    /** all things of that name, or everything (""), as they stand */
    Things find(std::string_view name) const { return those([&](std::uint32_t* to, std::size_t room) { return raw::clay_find(name.data(), name.size(), to, room); }); }
    /** those of them that stand in the block or the area this is on */
    Things inside(std::string_view name) const { if (!on_block) fell("only a script for a block or an area has an inside"); return those([&](std::uint32_t* to, std::size_t room) { return raw::clay_inside(id, name.data(), name.size(), to, room); }); }
    /** seconds since Play was pressed */
    double time() const { return now()[0]; }
    /** the hour of the day, 0 to 24 */
    double hour() const { return now()[1]; }
    /** whoever plays: where they look from */
    Place player() const { const auto n = now(); return {n[2], n[3], n[4]}; }
    /** a line on the screen */
    /// the picture shakes, and the gamepad with it: 0.3 is a knock, 1 a blast
    void shake(double strength = 0.6) const { raw::clay_shake(strength); }
    void say(std::string_view t, double seconds = 3) const { raw::clay_say(t.data(), t.size(), seconds); }
    /** to every script that hears `event`, with a number */
    void send(std::string_view event, double data = 0) const { raw::clay_send(event.data(), event.size(), data); }
    /** a light by its name: 1 is as bright as it was made, 0 is off */
    void light(std::string_view name, double power) const { raw::clay_light(name.data(), name.size(), power); }

private:
    struct Set { std::string name, text; double number; bool is_number; };
    std::vector<Set> set;
    std::uint32_t id = 0;
    bool on_block = false;
    Place was;
    const Set& set_(std::string_view name) const { for (const Set& s : set) if (s.name == name) return s; fell("nothing called “" + std::string(name) + "” is in props()"); }
    static std::array<double, 5> now() { std::array<double, 5> n; raw::clay_now(n.data()); return n; }
    template <class F> static Things those(F ask) { Things t; t.ids.resize(ask(nullptr, 0)); t.ids.resize(std::min(ask(t.ids.data(), t.ids.size()), t.ids.size())); t.at.resize(t.ids.size()); t.read(); return t; }
    void look() { if (on_block) return; raw::clay_read(&id, 1, &thing); was = thing; }
    void show() { if (thing == was) return; raw::clay_write(&id, 1, &thing); was = thing; }
    template <class, int> friend struct All;
};

inline std::string quote(std::string_view t) {
    std::string o = "\"";
    for (char c : t) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (static_cast<unsigned char>(c) < 32) { o += "\\u00"; o += "0123456789abcdef"[c >> 4 & 15]; o += "0123456789abcdef"[c & 15]; } else o += c; }
    return o + "\"";
}
inline std::string digits(double v) { if (!std::isfinite(v)) return "0"; char b[40]; return {b, std::to_chars(b, b + sizeof b, v).ptr}; }
/** what can be set under Properties */
struct Prop {
    std::string name, kind, start, more;
    Prop range(double min, double max) && { return std::move(*this).with("min", digits(min)).with("max", digits(max)); }
    Prop step(double by) && { return std::move(*this).with("step", digits(by)); }
    Prop unit(std::string_view t) && { return std::move(*this).with("unit", quote(t)); }
    Prop label(std::string_view t) && { return std::move(*this).with("label", quote(t)); }
    Prop hint(std::string_view t) && { return std::move(*this).with("hint", quote(t)); }
private:
    Prop with(const char* k, std::string v) && { more += std::string(",\"") + k + "\":" + v; return std::move(*this); }
};
inline Prop number(std::string name, double start) { return {std::move(name), "number", digits(start), ""}; }
inline Prop text(std::string name, std::string_view start) { return {std::move(name), "text", quote(start), ""}; }
inline Prop yes(std::string name, bool start) { return {std::move(name), "yes", start ? "true" : "false", ""}; }
/** "#rrggbb" */
inline Prop color(std::string name, std::string_view start) { return {std::move(name), "color", quote(start), ""}; }
inline Prop choice(std::string name, std::string_view start, std::vector<std::string> of) { std::string l; for (const auto& t : of) l += (l.empty() ? "" : ",") + quote(t); return {std::move(name), "choice", quote(start), ",\"list\":[" + l + "]"}; }

/** a script. Write those of these that are wanted, in a struct that begins `struct Spin : clay::Script` */
struct Script {
    /** what can be set under Properties */
    static std::vector<Prop> props() { return {}; }
    /** the events it hears: "bell"; and "near 3", when the player comes within 3 metres and when they go: "player:near", "player:far" */
    static std::vector<std::string> hears() { return {}; }
    /** once, when Play is pressed */
    void start(Me&) {}
    /** before every picture; `dt` is the seconds since the last one */
    void update(Me&, double /*dt*/) {}
    /** something it hears was sent */
    void heard(Me&, std::string_view /*event*/, double /*data*/) {}
    /** when Play ends, or it is taken off */
    void stop(Me&) {}
    /** what it holds, kept while a new version takes its place, */
    std::vector<double> save() const { return {}; }
    /** and given to the new one, after its `start`. Not called where nothing was saved */
    void load(std::span<const double> /*kept*/) {}
};

template <class T> void put(std::string& o, const T& v, int deep) {
    if constexpr (std::is_same_v<T, bool>) o += v ? "true" : "false";
    else if constexpr (std::is_same_v<T, char>) o += v;
    else if constexpr (std::is_arithmetic_v<T>) { char b[40]; o.append(b, std::to_chars(b, b + sizeof b, v).ptr); }
    else if constexpr (std::is_enum_v<T>) put(o, static_cast<std::underlying_type_t<T>>(v), deep);
    else if constexpr (std::is_convertible_v<const T&, std::string_view>) { const std::string_view t = v; if (deep < 0) o += t; else { o += '"'; o += t.substr(0, 40); o += t.size() > 40 ? "…\"" : "\""; } }
    else if constexpr (std::is_same_v<T, Things>) { put(o, v.size()); o += " things"; }
    else if constexpr (std::is_same_v<T, Place>) { o += "{x: "; put(o, v.x); o += ", y: "; put(o, v.y); o += ", z: "; put(o, v.z); o += ", turn: "; put(o, v.turn); o += '}'; }
    else if constexpr (requires { v.has_value(); *v; }) { if (v.has_value()) put(o, *v, deep); else o += "nothing"; }
    else if constexpr (requires { v.first; v.second; }) { put(o, v.first, 1); o += ": "; put(o, v.second, 1); }
    else if constexpr (requires { v.begin(); v.end(); v.size(); }) {
        if (deep > 0) { put(o, static_cast<std::size_t>(v.size())); o += " in a list"; return; }
        o += '['; std::size_t i = 0;
        for (const auto& x : v) { if (i) o += ", "; if (++i > 4) { o += "…"; break; } using E = std::remove_cvref_t<decltype(x)>; put(o, static_cast<const E&>(x), 1); }
        o += ']'; if (v.size() > 4) { o += ' '; put(o, static_cast<std::size_t>(v.size())); }
    }
    else o += "…";
}

// ---- the boundary, version 1 (clay.rs says it in full)
struct Span { const char* at; std::size_t n; };
/** what the macros below make the exports of. One script of a file runs on each thing it is on, all in one memory */
template <class T, int ON> struct All {
    struct One { Me me; T it; };
    std::vector<One*> all;
    std::vector<double> given;
    std::string kept;
    Span span{};

    const Span* give(std::string t) { kept = std::move(t); span = {kept.data(), kept.size()}; return &span; }
    std::string told(std::size_t n) const { return {reinterpret_cast<const char*>(given.data()), n}; }
    One* one(std::uint32_t at) const { return at < all.size() ? all[at] : nullptr; }
    template <class F> void with(std::uint32_t at, F f) { if (One* o = one(at)) { o->me.look(); f(*o); o->me.show(); } }

    double* room(std::size_t n) { if (given.size() < (n + 7) / 8) given.resize((n + 7) / 8); return given.data(); }
    const Span* about(std::string name) {
        std::string o = "{\"props\":{", h;
        for (const Prop& p : T::props()) { if (o.back() == '}') o += ','; o += quote(p.name) + ":{\"type\":\"" + p.kind + "\",\"start\":" + p.start + p.more + "}"; }
        for (const std::string& t : T::hears()) h += (h.empty() ? "" : ",") + quote(t);
        o += "},\"hears\":[" + h + "]";
        // (NightMarket is put on a block as nightMarket)
        if (ON) { if (name[0] >= 'A' && name[0] <= 'Z') name[0] += 32; o += ",\"block\":" + quote(name); }
        if (ON > 1) o += ON == 2 ? ",\"for\":\"area\"" : ",\"for\":\"game\"";
        return give(o + "}");
    }
    /** what is set was put in the room first: name, kind (n or t) and value, parted by 0x1f, one from the next by 0x1e */
    std::uint32_t start(std::uint32_t id, std::size_t n) {
        One* o = new One{}; const std::string t = told(n);
        for (std::size_t at = 0; at < t.size();) {
            const std::size_t end = std::min(t.find('\x1e', at), t.size()), a = t.find('\x1f', at), b = a == t.npos ? a : t.find('\x1f', a + 1);
            if (b < end) { const std::string v = t.substr(b + 1, end - b - 1); const bool is = t[a + 1] == 'n'; o->me.set.push_back({t.substr(at, a - at), v, is ? std::strtod(v.c_str(), nullptr) : 0, is}); }
            at = end + 1;
        }
        o->me.id = id; o->me.on_block = ON > 0;
        if (ON) raw::clay_ground(id, &o->me.block);
        o->me.look(); o->it.start(o->me); o->me.show();
        for (std::size_t i = 0; i < all.size(); i++) if (!all[i]) { all[i] = o; return i; }
        all.push_back(o);
        return all.size() - 1;
    }
    void update(std::uint32_t at, double dt) { with(at, [&](One& o) { o.it.update(o.me, dt); }); }
    void heard(std::uint32_t at, std::size_t n, double data) { const std::string e = told(n); with(at, [&](One& o) { o.it.heard(o.me, e, data); }); }
    void stop(std::uint32_t at) { with(at, [](One& o) { o.it.stop(o.me); }); if (One* o = one(at)) { all[at] = nullptr; delete o; } }
    const Span* save(std::uint32_t at) { const One* o = one(at); const std::vector<double> l = o ? o->it.save() : std::vector<double>{}; return give({reinterpret_cast<const char*>(l.data()), l.size() * 8}); }
    void load(std::uint32_t at, std::size_t n) { const std::vector<double> l(given.begin(), given.begin() + n); with(at, [&](One& o) { o.it.load(l); }); }
};

/** the fields that are to be seen, by the names they were written with: "a, b" */
template <class... V> std::string tell(std::string_view names, const V&... v) {
    std::string o;
    auto each = [&](const auto& x) { const std::size_t e = std::min(names.find(','), names.size()); std::string_view k = names.substr(0, e); while (!k.empty() && k.front() == ' ') k.remove_prefix(1); while (!k.empty() && k.back() == ' ') k.remove_suffix(1); if (!o.empty()) o += '\x1e'; o += k; o += '\x1f'; put(o, x); names.remove_prefix(std::min(e + 1, names.size())); };
    (each(v), ...);
    return o;
}

}

inline void clay_library_stop(const char* t) { std::string_view s = t; if (const auto at = s.rfind("failed: "); at != s.npos) s.remove_prefix(at + 8); while (!s.empty() && s.back() == '\n') s.remove_suffix(1); clay::fell(s); }
void std::__1::__libcpp_verbose_abort(const char* t, ...) noexcept { clay_library_stop(t); }
extern "C" [[noreturn]] void __abort_message(const char* t, ...) { clay_library_stop(t); }

#define CLAY_GIVE(name) extern "C" __attribute__((export_name(#name)))
#define CLAY_GIVES(T, ON, ...) \
    struct clay_it : T { std::string clay_tell() const { return clay::tell(#__VA_ARGS__ __VA_OPT__(,) __VA_ARGS__); } }; \
    static clay::All<clay_it, ON> clay_all; \
    CLAY_GIVE(clay_version) std::uint32_t clay_version() { return 1; } \
    CLAY_GIVE(clay_room) double* clay_room(std::size_t n) { return clay_all.room(n); } \
    CLAY_GIVE(clay_about) const clay::Span* clay_about() { return clay_all.about(#T); } \
    CLAY_GIVE(clay_start) std::uint32_t clay_start(std::uint32_t id, std::size_t n) { return clay_all.start(id, n); } \
    CLAY_GIVE(clay_update) void clay_update(std::uint32_t at, double dt) { clay_all.update(at, dt); } \
    CLAY_GIVE(clay_heard) void clay_heard(std::uint32_t at, std::size_t n, double data) { clay_all.heard(at, n, data); } \
    CLAY_GIVE(clay_stop) void clay_stop(std::uint32_t at) { clay_all.stop(at); } \
    CLAY_GIVE(clay_save) const clay::Span* clay_save(std::uint32_t at) { return clay_all.save(at); } \
    CLAY_GIVE(clay_load) void clay_load(std::uint32_t at, std::size_t n) { clay_all.load(at, n); } \
    /* only asked while somebody looks at what it holds */ \
    CLAY_GIVE(clay_values) const clay::Span* clay_values(std::uint32_t at) { const auto* o = clay_all.one(at); return clay_all.give(o ? o->it.clay_tell() : std::string()); } \
    static_assert(true)

/** at the end of the file: `CLAY_SCRIPT(Spin, turned, speed);`, the script and then those of its fields that are to be seen while it plays */
#define CLAY_SCRIPT(T, ...) CLAY_GIVES(T, 0 __VA_OPT__(,) __VA_ARGS__)
/** or, for a script that is put on a block: `CLAY_BLOCK(NightMarket);` */
#define CLAY_BLOCK(T, ...) CLAY_GIVES(T, 1 __VA_OPT__(,) __VA_ARGS__)
/** or on an area: `CLAY_AREA(Welcome, came);`. Its `heard` is told "enter" and "leave" without asking: 1 is whoever plays, 0 anybody else */
#define CLAY_AREA(T, ...) CLAY_GIVES(T, 2 __VA_OPT__(,) __VA_ARGS__)
/** or on the whole game: `CLAY_GAME(Rules, score);` */
#define CLAY_GAME(T, ...) CLAY_GIVES(T, 3 __VA_OPT__(,) __VA_ARGS__)
