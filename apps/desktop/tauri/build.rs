// (our own commands by name, so that a page may be given them one by one: capabilities/page.json)
fn main() { tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&["menu", "haptic"]))).expect("the app's own commands"); }
