# Desktop shells, the web view and the local program

31 Dec 2026. Read on the web that day by a research helper; nothing here was measured on our own code unless it says so. What we
chose from it is in [`README.md`](README.md).

## 1. Tauri 2 and its webviews
- **Versions:** tauri 2.13.1 (12 Dec 2026), wry 0.58.2. High. https://v2.tauri.app/release/
- **WKWebView is capped near 60 fps by default.** The WebKit request for 120 Hz is still open, with no public API. High. https://bugs.webkit.org/show_bug.cgi?id=294338 Tauri closed its own issue as not planned. https://github.com/tauri-apps/tauri/issues/13978
- **A private-API switch lifts the cap** (`PreferPageRenderingUpdatesNear60FPSEnabled`):
  - macOS 27.0.1, M4 Pro: 60 to 120 fps. Medium. https://github.com/leo1oel/lattice/pull/105
  - macOS 27.0.1, 144 Hz screen: 72 to 144. Medium. https://github.com/daimiaopeng/coolapk-desktop/pull/54
  - macOS 26 reports conflict: the plugin's author saw no effect on 26.3.1 (issue 13978), while another developer saw the rate double on 26.0.1. Low Power Mode halves it. https://github.com/saadshahd/roundup/issues/2297
  - The plugin's author calls it not App Store safe (issue 13978).
- **SharedArrayBuffer:** Tauri can send COOP/COEP (since 2.1). https://v2.tauri.app/security/http-headers/ One macOS 26 test found `tauri://localhost` is not a secure context, so isolation stays false. The same page on `http://127.0.0.1:port` was isolated. Medium, but decisive for you. https://github.com/PDFCraftTool/pdfcraft/issues/201
  - The cost: Tauri treats the loopback page as remote, so commands need explicit permissions (same issue). Tauri warns of security risks in its localhost plugin. https://v2.tauri.app/plugin/localhost/
- **WebGL2 limits:**
  - Texture units: about 99% of Safari and macOS reports stop at 16. Medium. https://web3dsurvey.com/webgl2/parameters/MAX_TEXTURE_IMAGE_UNITS
  - Reversed-Z: `EXT_clip_control` left draft in WebKit in Nov 2023. High. https://bugs.webkit.org/show_bug.cgi?id=264365 three.js needs that extension, else it falls back to normal depth. https://raw.githubusercontent.com/mrdoob/three.js/dev/src/renderers/webgl/WebGLCapabilities.js
  - multi_draw: 100% of Safari reports. https://web3dsurvey.com/webgl2/extensions/WEBGL_multi_draw
  - ASTC: 98% of Safari reports. https://web3dsurvey.com/webgl2/extensions/WEBGL_compressed_texture_astc
  - BC formats in WebKit: unverified.
- **WebGPU:**
  - WKWebView: works on macOS 26+, per a Tauri maintainer. Medium. https://github.com/tauri-apps/tauri/issues/6381
  - WebView2: not on Microsoft's list of missing web features; default state unverified. https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/browser-features
  - WebKitGTK: one report of no implementation (2.54.5). Low. https://github.com/zopyx/Search/issues/29
- **WebGL in workers (OffscreenCanvas):** shipped in Safari 17, but not on macOS 13; a sub-worker bug was also filed. Medium. https://bugs.webkit.org/show_bug.cgi?id=183720, https://bugs.webkit.org/show_bug.cgi?id=266825
- **Memory:** WebKit's 64-bit kill thresholds are 7 GB for an active process (15 GB if RAM is over 16 GB), and 3 GB for an inactive one, plus 1 GB per page. High. https://raw.githubusercontent.com/WebKit/WebKit/main/Source/WTF/wtf/MemoryPressureHandler.cpp A never-shown Tauri window was killed at 4.0–4.6 GiB. https://github.com/musetric/musetric/issues/1052
- **3D reports:** a Babylon.js game was smooth in Safari but jittery in Tauri, with no cause found. Low. https://forum.babylonjs.com/t/performance-between-safari-and-wkwebview-tauri/60811
- **Unverified:** wasm SIMD/threads inside WKWebView, and SharedArrayBuffer, limits and refresh rate in WebKitGTK.

**Is WKWebView good enough?** The features appear to be there. Two workarounds are mandatory: a loopback origin and a private API for 120 Hz. I found no benchmark of a heavy WebGL2 renderer in WKWebView, so only your own measurement can answer it.

## 2. What Tauri's native speed covers
- It covers Rust work: files, baking, watching. The page is still drawn by the webview (inference from the architecture).
- **IPC, 50 MiB to a parsed array (M1 Pro):** `ipc::Response` 112 ms, Electron string 108 ms, plain `Vec<u8>` 1,080 ms. Medium. https://wolinski.com/blog/tauri-vs-electron-ipc-memory.html
- **Windows may be far slower:** about 200 ms for 10 MB against 5 ms on macOS, second-hand and informal. Low. https://github.com/Acero-AD/quiro/issues/35
- **Shared memory:** WebView2 can share a buffer under 2 GB with the page. High. https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2.postsharedbuffertoscript I found no WKWebView equivalent (unverified). Assume one copy.

## 3. Chromium in Tauri, native surfaces
- **CEF runtime:** `tauri-runtime-cef` 3.0.0-alpha.8 (13 Dec), CEF 156, built for Tauri 3 alpha. High. https://github.com/tauri-apps/tauri/releases/tag/tauri-runtime-cef-v3.0.0-alpha.8 Its 120 Hz behaviour on macOS is unmeasured. https://github.com/tauri-apps/tauri/issues/16928
- **Verso:** archived 8 Oct 2025. High. https://github.com/versotile-org/verso
- **wgpu under a transparent webview:** wry ships an example. https://github.com/tauri-apps/wry/blob/dev/examples/wgpu.rs On iOS the order was wrong. https://github.com/tauri-apps/tauri/issues/10155 It would mean a second renderer, not a port of three.js.

## 4. Electron
- **Version:** 45.8.3 (29 Dec 2026), Chromium 156, Node 24.24. Version 46 is due 5 Jan 2027. High. https://releases.electronjs.org/releases.json, https://releases.electronjs.org/schedule
- **WebGPU:** follows Chromium; reported on by default since Electron 25. Medium. https://www.utsubo.com/blog/webgpu-threejs-migration-guide
- **Switches:** `--js-flags` and `--force_high_performance_gpu`. High. https://www.electronjs.org/docs/latest/api/command-line-switches Chromium's `--use-angle=metal` exists. https://chromium.googlesource.com/angle/angle/+/main/doc/MetalBackendShaders.md
- **120 Hz on ProMotion:** no source for Electron itself; measure it.
- **SharedArrayBuffer:** needs isolation. Electron 41 broke it; fixed April 2026. High. https://github.com/electron/electron/issues/50242
- **Custom schemes:** `standard`, `secure`, `supportFetchAPI`, `stream`, `codeCache`. High. https://www.electronjs.org/docs/latest/api/protocol
- **Memory cage:** V8 heap capped at 4 GB, ArrayBuffers counted separately. Native memory cannot be wrapped as an ArrayBuffer; copy it or allocate through V8. High. https://www.electronjs.org/blog/v8-memory-cage
- **MessagePort:** sending an ArrayBuffer in the transfer list to a main or utility process fails, so it is copied. Medium. https://github.com/electron/electron/issues/34905
- **Size and RAM, empty app:** Tauri 7.3 MiB and 59.5 MiB; Electron 268.7 MiB and 86.0 MiB. Medium (Wolinski, section 2). Against gigabytes of packs, neither gap decides much.

## 5. How shipped apps do it
- **Figma:** the desktop app is Electron and hosts the web app in BrowserViews. High. https://www.figma.com/blog/introducing-browserview-for-electron/ In a browser, a local agent supplies fonts, spell check and "Open in Desktop", through Chrome's permission. High. https://help.figma.com/hc/en-us/articles/34458998159511-Local-network-access-in-Figma
- **VS Code:** code is split into `common`, `browser`, `node`, `electron-browser`, `electron-utility` and `electron-main`; a desktop-only service needs a web counterpart. High. https://github.com/microsoft/vscode/wiki/Source-Code-Organization Lint rules check the layers. https://raw.githubusercontent.com/microsoft/vscode/main/eslint.config.js The web version has no terminal or debugger, and opens local folders only in Chrome and Edge. https://code.visualstudio.com/docs/setup/vscode-web
- **GitButler:** one Rust API behind Tauri, a CLI and an axum server. Medium. https://deepwiki.com/gitbutlerapp/gitbutler It deleted its napi layer in Oct 2026. High. https://github.com/gitbutlerapp/gitbutler/pull/16658
- **Copy:** VS Code's layers with lint, Figma's optional agent, GitButler's single Rust API.

## 6. Local backend binary
- **Shape (my recommendation):** one Rust library with a thin axum binary. Tauri runs it in-process or as a sidecar (https://v2.tauri.app/develop/sidecar/), Electron spawns it, and a browser connects to it. Skip napi at first: it adds a build per platform and still copies.
- **It also solves section 1:** the same server gives WKWebView its isolated loopback origin. Keep the port fixed, because IndexedDB belongs to an origin and the port is part of it.
- **Security:** Vite's advisory shows the holes: no Host check (DNS rebinding), no WebSocket Origin check, open CORS. High. https://osv.dev/vulnerability/GHSA-vg6x-rcgg-rjx6 So bind to 127.0.0.1, check Host and Origin, and require a per-launch token.
- **Chrome:** prompts since version 142. https://developer.chrome.com/blog/local-network-access The permission is now `loopback-network`. `ws://` to loopback is exempt from mixed-content blocking, and service or shared workers cannot trigger the prompt. High. https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access
- **Safari:** an https page cannot fetch `http://127.0.0.1`; opening that address directly works. Medium. https://github.com/reliant-labs/reliant/pull/4617 The bug is still open. https://bugs.webkit.org/show_bug.cgi?id=171934 So let the binary serve the editor itself.

## 7. Native extras
- **Watching:** notify 9.0.1 (FSEvents, inotify). Watch the parent folder, debounce, and poll on network drives. High. https://docs.rs/notify/latest/notify/
- **Browser:** FileSystemObserver is in Chrome and Edge 133+, not Safari or Firefox. High. https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/FileSystemObserver.json File System Access is likewise missing from both. https://caniuse.com/native-filesystem-api
- **Haptics:** three patterns: `generic`, `alignment` (snapping, reaching a limit), `levelChange`. High. https://developer.apple.com/documentation/appkit/nshapticfeedbackmanager/feedbackpattern It fires only while a finger is on a Force Touch trackpad. Tauri plugin: https://lib.rs/crates/tauri-plugin-macos-haptics Node addon for Electron: https://github.com/martynaskre/node-mac-haptics
- **Native dialogs:** not researched.
- **Signing:** Developer ID plus notarisation, $99 a year. High. https://v2.tauri.app/distribute/sign/macos/
- **Updaters:** Tauri's always requires its own signature. https://v2.tauri.app/plugin/updater/ Electron's covers macOS (signed) and Windows, not Linux. https://www.electronjs.org/docs/latest/api/auto-updater

## 8. Trimming Electron (later)
- **Without rebuilding:** one app's locales went from 51 MB to 1.2 MB, and dropping stray node_modules cut 863 MB to 325 MB. Medium. https://github.com/mtlh/olantis/pull/209 Fuses are security switches; the docs claim no size saving. https://www.electronjs.org/docs/latest/tutorial/fuses Removing SwiftShader or ffmpeg safely, and any RAM saved by `disable-features`: unverified.
- **Custom build:** Electron exposes `enable_pdf_viewer`, `enable_electron_extensions`, `enable_builtin_spellchecker` and `enable_prompt_api`. High. https://raw.githubusercontent.com/electron/electron/main/buildflags/buildflags.gni One such flag saved only 1.6 MiB. https://github.com/electron/electron/pull/56262 The git cache alone is about 16 GB. https://www.electronjs.org/docs/latest/development/build-instructions-gn You would repeat the build for each security update (inference).
- **Scanners:** electron-build-slim ships only the node_modules an app loads. https://github.com/bcong/electron-build-slim I found none that maps an app to Chromium features.

## Recommendation
1. Build the Rust backend and a platform interface first; every shell needs both.
2. Make Electron the reference desktop shell: it is Chromium like Chrome, with no private API needed. Keep Tauri as a second thin shell on the same loopback server, and promote it if the measurements pass. Revisit Tauri with CEF once it leaves alpha.
3. Do not start a native wgpu renderer for this.

**Measure first**, same Mac, same scene, all presets, on mains power, in Chrome, Electron, Tauri as shipped, and Tauri with the 120 Hz switch:
1. Frame times and real refresh rate, with WebGL2 alone and with the WebGPU water device.
2. `crossOriginIsolated`, wasm threads and SIMD on the loopback origin.
3. First-use shader stalls and texture upload time.
4. Memory after a long session, against WebKit's kill limits.
5. Pack loading: loopback HTTP, custom protocol and IPC, in MB/s.
6. A signed, notarised Tauri build that still reaches 120 Hz.
