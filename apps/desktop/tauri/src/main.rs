//! Clay as a desktop app on the system's own web view: a window on clay-host, which it starts and which ends with it. The page is given
//! nothing of this computer: of Tauri's commands it may move its window, and two of our own are open to it (its rows in the menu bar, and the
//! trackpad's feedback). As electron/main.mjs, which leads (docs/research/studio D1).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod host;
mod menu;
// (the one file both desktop apps have it from)
#[path = "../../haptics/src/tap.rs"]
mod tap;

use host::{Host, Where};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

/** folders asked for before clay-host was there */
#[derive(Default)]
struct Asked(Mutex<Vec<PathBuf>>);

fn places(app: &AppHandle) -> Result<Where, String> {
    let exe = if cfg!(windows) { "clay-host.exe" } else { "clay-host" };
    let own = std::env::var_os("CLAY_PROJECTS").map(PathBuf::from);
    if cfg!(debug_assertions) {
        let tree = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../..").canonicalize().map_err(|e| e.to_string())?;
        return Ok(Where { program: tree.join("wasm/target/native").join(exe), page: tree.join("dist-editor"), projects: own.unwrap_or(tree.join("projects")), root: tree, app: None });
    }
    // (Clay.app/Contents/MacOS/clay-tauri)
    let bundle = std::env::current_exe().ok().and_then(|e| e.ancestors().nth(3).map(PathBuf::from)).filter(|a| cfg!(target_os = "macos") && a.extension().is_some_and(|x| x == "app"));
    let c = app.path().resource_dir().map_err(|e| e.to_string())?.join("clay");
    let docs = app.path().document_dir().map_err(|e| e.to_string())?.join("Clay");
    Ok(Where { program: c.join(exe), page: c.join("page"), projects: own.unwrap_or(docs), root: c, app: bundle })
}

fn go(app: &AppHandle, page: &str) -> Result<(), String> {
    let host = app.state::<Host>();
    let says = std::env::var_os("CLAY_SAYS").is_some();
    if let Some(w) = app.get_webview_window("main") {
        let url = format!("{}/project.html{page}", host.base).parse().map_err(|_| "not an address")?;
        w.navigate(url).map_err(|e| e.to_string())?;
        let _ = w.set_focus();
        return Ok(());
    }
    // (the first page brings the key, which becomes a cookie, and the address goes on without it)
    let url = format!("{}{}", host.url, page.replacen('?', "&", 1)).parse().map_err(|_| "not an address")?;
    let base = host.base.clone();
    let w = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url)).title("Clay").inner_size(1440.0, 900.0).min_inner_size(900.0, 600.0)
        .initialization_script("Object.defineProperty(window, '__clayShell', { value: 'tauri' });")
        // (what it may ask, and no more: the rows it puts in the menu bar, and the trackpad's feedback. capabilities/page.json)
        .initialization_script("Object.defineProperty(window, '__clayMenu', { value: (slots) => void window.__TAURI_INTERNALS__.invoke('menu', { slots }) });")
        // (a page that has just come has no rows yet: what the last one put in the menu bar goes)
        .on_page_load(|w, p| { if p.event() == PageLoadEvent::Started { let _ = menu::set(w.app_handle(), &serde_json::Value::Null); } full(&w); });
    // (the page's bar is the window's: src/platform/bar.ts. Moving it is all the page may ask of Tauri: capabilities/bar.json)
    #[cfg(target_os = "macos")]
    let w = w.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true).traffic_light_position(tauri::LogicalPosition::new(18.0, 21.0))
        .initialization_script("Object.defineProperty(window, '__clayBar', { value: 84 }); Object.defineProperty(window, '__clayHaptic', { value: (kind) => window.__TAURI_INTERNALS__.invoke('haptic', { kind }) });");
    let w = w
        // (only clay-host's own pages in here)
        .on_navigation(move |u| u.origin().ascii_serialization() == base || u.scheme() == "about" || u.scheme() == "blob")
        .on_document_title_changed(move |w, t| { if says { println!("title {t}"); if let Some(what) = t.strip_prefix("menucheck ") { menu::asked(w.app_handle(), what); } } let _ = w.set_title(&t); again(&w); })
        .build().map_err(|e| e.to_string())?;
    // (check.mjs asks what the page came to: there is no other way into this web view)
    if let Some(ask) = std::env::var("CLAY_ASK").ok().filter(|_| says) {
        std::thread::spawn(move || loop { std::thread::sleep(std::time::Duration::from_millis(500)); if w.eval(&ask).is_err() { return; } });
    }
    Ok(())
}
/// macOS puts the window's buttons back in its own place when the title changes; Tauri puts them in ours as it draws the view round the page
fn again(w: &tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    let _ = w.with_webview(|v| {
        use objc2::{msg_send, runtime::AnyObject};
        // SAFETY: a live WKWebView, on the main thread, where with_webview runs this; its parent may be nil, and a message to nil does nothing
        unsafe { let page = v.inner() as *mut AnyObject; let round: *mut AnyObject = msg_send![page, superview]; if !round.is_null() { let _: () = msg_send![round, setNeedsDisplay: true]; } }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = w;
}
/// the window fills the screen or not: its buttons are gone from the bar, or back
fn full(w: &tauri::WebviewWindow) { let _ = w.eval(format!("document.documentElement?.toggleAttribute('data-full', {})", w.is_fullscreen().unwrap_or(false))); }
/// the page asking is clay-host's own
fn ours(w: &tauri::WebviewWindow) -> bool { w.url().is_ok_and(|u| u.origin().ascii_serialization() == w.state::<Host>().base) }
#[tauri::command]
fn menu(w: tauri::WebviewWindow, slots: serde_json::Value) { if ours(&w) { let _ = menu::set(w.app_handle(), &slots); } }
/// true where the system was asked (it gives nothing where no finger rests on such a trackpad)
#[tauri::command]
fn haptic(w: tauri::WebviewWindow, kind: String) -> bool { ours(&w) && w.is_focused().unwrap_or(false) && tap::tap(&kind) }
fn open(app: &AppHandle, path: PathBuf) {
    let Some(host) = app.try_state::<Host>() else { app.state::<Asked>().0.lock().unwrap_or_else(|e| e.into_inner()).push(path); return };
    if let Err(e) = host.open(&path).and_then(|id| go(app, &format!("?p={id}"))) { say(app, "This folder could not be opened", &e); }
}
fn say(app: &AppHandle, what: &str, why: &str) {
    eprintln!("{what}: {why}");
    if app.get_webview_window("main").is_none() { let _ = go(app, ""); }
    app.dialog().message(why).title(what).kind(MessageDialogKind::Error).show(|_| {});
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Asked::default())
        .manage(menu::Bar::default())
        .invoke_handler(tauri::generate_handler![menu, haptic])
        .on_menu_event(|app, e| match e.id().as_ref() {
            "projects" => { let _ = go(app, ""); }
            "open" => { let a = app.clone(); app.dialog().file().set_title("Open a project").pick_folder(move |p| if let Some(p) = p.and_then(|p| p.into_path().ok()) { open(&a, p); }); }
            "reload" => if let Some(w) = app.get_webview_window("main") { let _ = w.eval("location.reload()"); },
            // (a row of the page's: told to it, and it does what it does)
            id => if let (Some(id), Some(w)) = (id.strip_prefix(menu::PAGE), app.get_webview_window("main")) { let _ = w.eval(format!("dispatchEvent(new CustomEvent('clay-menu', {{ detail: {} }}))", serde_json::Value::from(id))); },
        })
        .setup(|app| {
            menu::set(app.handle(), &serde_json::Value::Null)?;
            let w = places(app.handle())?;
            std::fs::create_dir_all(&w.projects)?;
            let a = app.handle().clone();
            app.manage(Host::start(&w, move || a.exit(0))?);
            Ok(())
        })
        .build(tauri::generate_context!()).expect("Clay could not start");
    app.run(|app, e| match e {
        RunEvent::Ready => {
            let mut l: Vec<PathBuf> = std::mem::take(&mut *app.state::<Asked>().0.lock().unwrap_or_else(|e| e.into_inner()));
            l.extend(std::env::args_os().skip(1).map(PathBuf::from).filter(|p| p.exists()));
            match l.pop() { Some(p) => open(app, p), None => if app.get_webview_window("main").is_none() { let _ = go(app, ""); } }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Opened { urls } => for p in urls.iter().filter_map(|u| u.to_file_path().ok()) { open(app, p); },
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { has_visible_windows: false, .. } => { let _ = go(app, ""); }
        RunEvent::WindowEvent { event: tauri::WindowEvent::Resized(_), .. } => if let Some(w) = app.get_webview_window("main") { full(&w); },
        _ => {}
    });
}
