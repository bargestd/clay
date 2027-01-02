//! The menu bar: the places of ../../menu.json, with what the page puts in them (src/platform/appMenu.ts). Where only ticks and greys are
//! other, the menu that is there is changed; else it is made again. As electron/menu.mjs, which leads.
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::menu::{AboutMetadata, CheckMenuItem, IsMenuItem, Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, Wry};

const LAY: &str = include_str!("../../menu.json");
const MAC: bool = cfg!(target_os = "macos");
/// what a row of the page's is called among the app's own
pub const PAGE: &str = "page:";

/// the rows that are there, by name, and how they stand to each other
#[derive(Default)]
pub struct Bar(Mutex<(String, HashMap<String, MenuItemKind<Wry>>)>);

fn text<'a>(v: &'a Value, k: &str) -> &'a str { v[k].as_str().unwrap_or("") }
fn short(s: &str) -> String { s.chars().take(200).collect::<String>().replace('&', "&&") }
fn rows(v: &Value) -> impl Iterator<Item = &Value> { v.as_array().into_iter().flatten().take(400) }
/// Clay's way of writing a key ('⇧⌘Z') as Tauri's; none where it has no such key
fn accelerator(k: &str) -> Option<String> {
    let last: String = k.chars().filter(|c| !"⇧⌥⌘".contains(*c)).collect();
    let key = match last.as_str() { "Del" => "Delete", "↵" => "Enter", "⇥" => "Tab", "←" => "Left", "→" => "Right", "↑" => "Up", "↓" => "Down", "−" => "-", "+" => "=", o => o };
    let all = format!("{}{}{}{key}", if k.contains('⌘') { "CmdOrCtrl+" } else { "" }, if k.contains('⌥') { "Alt+" } else { "" }, if k.contains('⇧') { "Shift+" } else { "" });
    (!key.is_empty() && key.is_ascii()).then_some(all)
}
/// A Mac's menu takes a key that has no ⌘ in it before the page is asked, in a field one types in too: it is written in the name instead. On
/// Windows a menu's key is taken as well, and what comes after a tab is only shown: all of them are written so
fn title(r: &Value) -> (String, Option<String>) {
    let (name, k) = (short(text(r, "label")), text(r, "key"));
    if k.is_empty() { return (name, None); }
    if MAC { return if k.contains('⌘') { (name, accelerator(k)) } else { (format!("{name} ({k})"), None) }; }
    (format!("{name}\t{}", k.replace('⌘', "Ctrl+").replace('⌥', "Alt+").replace('⇧', "Shift+")), None)
}
/// no rule at an end, and no two together (None is a rule)
fn tidy(app: &AppHandle, l: Vec<Option<MenuItemKind<Wry>>>) -> tauri::Result<Vec<MenuItemKind<Wry>>> {
    let (mut out, mut due) = (Vec::new(), false);
    for x in l { match x { None => due = !out.is_empty(), Some(i) => { if due { out.push(MenuItemKind::Predefined(PredefinedMenuItem::separator(app)?)); due = false; } out.push(i); } } }
    Ok(out)
}
fn sub(app: &AppHandle, id: &str, label: &str, on: bool, l: &[MenuItemKind<Wry>]) -> tauri::Result<Submenu<Wry>> {
    let s = Submenu::with_id(app, id, label, on)?;
    s.append_items(&l.iter().map(|i| i as &dyn IsMenuItem<Wry>).collect::<Vec<_>>())?;
    Ok(s)
}
fn made(app: &AppHandle, r: &Value, deep: u8, by: &mut HashMap<String, MenuItemKind<Wry>>) -> tauri::Result<Option<MenuItemKind<Wry>>> {
    let (id, on) = (format!("{PAGE}{}", text(r, "id")), text(r, "off").is_empty());
    let item = match text(r, "kind") {
        "menu" if deep < 5 => {
            let mut l = Vec::new();
            for x in rows(&r["items"]) { l.push(made(app, x, deep + 1, by)?); }
            let l = tidy(app, l)?;
            MenuItemKind::Submenu(sub(app, &id, &short(text(r, "label")), on && !l.is_empty(), &l)?)
        }
        "tick" => { let (t, k) = title(r); MenuItemKind::Check(CheckMenuItem::with_id(app, &id, t, on, r["on"] == true, k)?) }
        "do" => { let (t, k) = title(r); MenuItemKind::MenuItem(MenuItem::with_id(app, &id, t, on, k)?) }
        _ => return Ok(None),
    };
    by.insert(id, item.clone());
    Ok(Some(item))
}
/// the system's own rows, by Electron's names for them; none where Tauri has no such
fn role(app: &AppHandle, r: &str) -> tauri::Result<Option<MenuItemKind<Wry>>> {
    Ok(Some(MenuItemKind::Predefined(match r {
        "about" => PredefinedMenuItem::about(app, Some("About Clay"), Some(AboutMetadata::default()))?, "services" => PredefinedMenuItem::services(app, None)?,
        "hide" => PredefinedMenuItem::hide(app, Some("Hide Clay"))?, "hideOthers" => PredefinedMenuItem::hide_others(app, None)?, "unhide" => PredefinedMenuItem::show_all(app, None)?, "quit" => PredefinedMenuItem::quit(app, Some(if MAC { "Quit Clay" } else { "Exit" }))?,
        "close" => PredefinedMenuItem::close_window(app, None)?, "undo" => PredefinedMenuItem::undo(app, None)?, "redo" => PredefinedMenuItem::redo(app, None)?, "cut" => PredefinedMenuItem::cut(app, None)?, "copy" => PredefinedMenuItem::copy(app, None)?,
        "paste" => PredefinedMenuItem::paste(app, None)?, "selectAll" => PredefinedMenuItem::select_all(app, None)?, "togglefullscreen" => PredefinedMenuItem::fullscreen(app, None)?,
        "minimize" => PredefinedMenuItem::minimize(app, None)?, "zoom" => PredefinedMenuItem::maximize(app, None)?, "front" => PredefinedMenuItem::bring_all_to_front(app, None)?,
        _ => return Ok(None),
    })))
}
fn whole(app: &AppHandle, slots: &Value, by: &mut HashMap<String, MenuItemKind<Wry>>) -> tauri::Result<Menu<Wry>> {
    let lay: Value = serde_json::from_str(LAY)?;
    let bar = Menu::new(app)?;
    for m in rows(&lay[if MAC { "mac" } else { "other" }]) {
        let mut l = Vec::new();
        for x in rows(&m["items"]) {
            if x["line"].is_number() { l.push(None); continue; }
            if let Some(r) = x["role"].as_str() { l.extend(role(app, r)?.map(Some)); continue; }
            // (the list of projects opened last is Electron's alone: Tauri has no way to it)
            if let Some(own) = x["app"].as_str() { if own != "recent" { l.push(Some(MenuItemKind::MenuItem(MenuItem::with_id(app, own, text(x, "label"), true, accelerator(text(x, "key")))?))); } continue; }
            let theirs = &slots[text(x, "slot")];
            if rows(theirs).next().is_some() { for r in rows(theirs) { l.push(made(app, r, 0, by)?); } } else { for r in rows(&x["else"]) { l.extend(role(app, text(r, "role"))?.map(Some)); } }
        }
        let l = tidy(app, l)?;
        if l.is_empty() && m["help"].is_null() { continue; }
        let s = sub(app, &format!("menu:{}", text(m, "label")), text(m, "label"), true, &l)?;
        bar.append(&s)?;
    }
    Ok(bar)
}
/// how the rows stand, without what can be changed in place
fn shape(v: &Value, out: &mut String) { for r in rows(v) { for k in ["kind", "id", "label", "key"] { out.push_str(text(r, k)); out.push('\n'); } out.push('['); shape(&r["items"], out); out.push(']'); } }
fn change(v: &Value, by: &HashMap<String, MenuItemKind<Wry>>) -> tauri::Result<()> {
    for r in rows(v) {
        let on = text(r, "off").is_empty();
        match by.get(&format!("{PAGE}{}", text(r, "id"))) {
            Some(MenuItemKind::MenuItem(i)) => i.set_enabled(on)?,
            Some(MenuItemKind::Check(i)) => { i.set_enabled(on)?; i.set_checked(r["on"] == true)?; }
            Some(MenuItemKind::Submenu(i)) => i.set_enabled(on && rows(&r["items"]).next().is_some())?,
            _ => {}
        }
        change(&r["items"], by)?;
    }
    Ok(())
}
/// the menu bar with these rows of the page's in it; `Value::Null` for none
pub fn set(app: &AppHandle, slots: &Value) -> tauri::Result<()> {
    let mut now = String::new();
    for (k, v) in slots.as_object().into_iter().flatten() { now.push_str(k); now.push('{'); shape(v, &mut now); }
    let bar = app.state::<Bar>();
    let mut have = bar.0.lock().unwrap_or_else(|e| e.into_inner());
    if have.0 == now && app.menu().is_some() { for v in slots.as_object().into_iter().flatten().map(|x| x.1) { change(v, &have.1)?; } return Ok(()); }
    let mut by = HashMap::new();
    let menu = whole(app, slots, &mut by)?;
    app.set_menu(menu.clone())?;
    // (macOS keeps its list of windows in the one, and the search field in the other)
    #[cfg(target_os = "macos")]
    for m in menu.items()? { if let MenuItemKind::Submenu(s) = m { match s.id().as_ref() { "menu:Window" => s.set_as_windows_menu_for_nsapp()?, "menu:Help" => s.set_as_help_menu_for_nsapp()?, _ => {} } } }
    *have = (now, by);
    Ok(())
}
#[cfg(target_os = "macos")]
#[repr(C)]
struct Point { x: f64, y: f64 }
// SAFETY: AppKit's NSPoint, two doubles
#[cfg(target_os = "macos")]
unsafe impl objc2::Encode for Point { const ENCODING: objc2::Encoding = objc2::Encoding::Struct("CGPoint", &[f64::ENCODING, f64::ENCODING]); }
/// For menucheck.mjs, and only where CLAY_SAYS is set: the menu bar as macOS has it is written out ("show"), or a row of it chosen as a click
/// does it ("File > Save"), or a key pressed with ⌘ as the system hands one over ("key z 6": the letter, and its place on the keyboard). Asked of AppKit itself, so it is what a person would see and get
#[cfg(target_os = "macos")]
pub fn asked(app: &AppHandle, what: &str) {
    let what = what.to_owned();
    let _ = app.run_on_main_thread(move || {
        use objc2::{class, msg_send, rc::Retained, runtime::AnyObject};
        use std::ffi::{c_char, CStr};
        // SAFETY: the main menu, its items and their titles are live while the main thread is here, and each message is as AppKit declares it
        unsafe {
            unsafe fn word(o: *mut AnyObject) -> String { unsafe { if o.is_null() { return String::new(); } let c: *const c_char = msg_send![o, UTF8String]; CStr::from_ptr(c).to_string_lossy().into_owned() } }
            unsafe fn read(m: *mut AnyObject) -> Vec<Value> { unsafe {
                let n: isize = msg_send![m, numberOfItems];
                let _: () = msg_send![m, update];
                // (a Mac adds some of its own, with a second key for a few: those it keeps out of sight are not what is seen)
                (0..n).map(|i| -> *mut AnyObject { msg_send![m, itemAtIndex: i] }).filter(|it| { let (gone, other): (bool, bool) = (msg_send![*it, isHidden], msg_send![*it, isAlternate]); !gone && !other }).map(|it| {
                    let (t, k, sub): (*mut AnyObject, *mut AnyObject, *mut AnyObject) = (msg_send![it, title], msg_send![it, keyEquivalent], msg_send![it, submenu]);
                    let (line, on, state, held): (bool, bool, isize, usize) = (msg_send![it, isSeparatorItem], msg_send![it, isEnabled], msg_send![it, state], msg_send![it, keyEquivalentModifierMask]);
                    serde_json::json!({ "line": line, "label": word(t), "key": word(k), "held": held, "enabled": on, "checked": state == 1, "items": if sub.is_null() { vec![] } else { read(sub) } })
                }).collect()
            } }
            let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let mut at: *mut AnyObject = msg_send![app, mainMenu];
            if what == "show" { println!("menus {}", Value::from(read(at))); return; }
            if let Some((c, code)) = what.strip_prefix("key ").and_then(|k| k.split_once(' ')) {
                let w: *mut AnyObject = msg_send![app, keyWindow];
                if w.is_null() { println!("no window in front"); return; }
                let (n, name): (isize, _) = (msg_send![w, windowNumber], std::ffi::CString::new(c).unwrap_or_default());
                let s: *mut AnyObject = msg_send![class!(NSString), stringWithUTF8String: name.as_ptr()];
                let info: *mut AnyObject = msg_send![class!(NSProcessInfo), processInfo];
                let (code, time): (u16, f64) = (code.trim().parse().unwrap_or(0), msg_send![info, systemUptime]);
                for kind in [10usize, 11] {
                    let none: *mut AnyObject = std::ptr::null_mut();
                    let e: *mut AnyObject = msg_send![class!(NSEvent), keyEventWithType: kind, location: Point { x: 0.0, y: 0.0 }, modifierFlags: 1usize << 20, timestamp: time, windowNumber: n, context: none, characters: s, charactersIgnoringModifiers: s, isARepeat: false, keyCode: code];
                    let _: () = msg_send![app, sendEvent: e];
                }
                return;
            }
            let mut row = -1isize;
            for (k, part) in what.split(" > ").enumerate() {
                if k > 0 { let it: *mut AnyObject = msg_send![at, itemAtIndex: row]; at = msg_send![it, submenu]; if at.is_null() { row = -1; break; } }
                let n: isize = msg_send![at, numberOfItems];
                row = (0..n).find(|i| { let it: *mut AnyObject = msg_send![at, itemAtIndex: *i]; word(msg_send![it, title]) == part }).unwrap_or(-1);
                if row < 0 { break; }
            }
            println!("chose {what} {}", row >= 0);
            if row >= 0 { let _keep: Option<Retained<AnyObject>> = Retained::retain(at); let _: () = msg_send![at, performActionForItemAtIndex: row]; }
        }
    });
}
#[cfg(not(target_os = "macos"))]
pub fn asked(_app: &AppHandle, _what: &str) {}
