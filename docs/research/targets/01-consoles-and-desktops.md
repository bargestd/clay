# Build targets: Xbox, PS5, Windows, Mac (as of 31 Dec 2026)

"(snippet)" means I saw the claim only in search results, not on the page itself. "Inference" means my conclusion, not a source's.

## 1. Xbox

**Getting in**
- ID@Xbox asks for age 18+ (or a guardian), a signed NDA, and a country Microsoft can do business with ([Microsoft](https://developer.microsoft.com/en-us/games/publish)).
- Applying, certifying, publishing and updating are free; there may be a small one-time Partner Center cost ([Microsoft](https://developer.microsoft.com/en-NZ/games/publish), snippet).
- **Changed 2 Dec 2026:** up-front concept approval was dropped ([Inven Global](https://www.invenglobal.com/articles/29419/xbox-turns-retail-consoles-into-devkits-and-scraps-concept-approval-wait), snippet).
- All ID@Xbox partners can now turn a shop-bought Xbox into a dev kit ("XRAD"), even if not eligible for dedicated kits. It needs GDKX and does less than a real kit ([Xbox docs](https://docs.xbox.com/home/setup-install/retail-console-dev-kits.md)).
- Dedicated kit price: unverified.

**Public and private parts**
- The public GDK is free and covers Windows PC. Console tools, the Xbox graphics driver and the DX12 parts are only in GDKX, for licensed partners ([GDK GitHub](https://github.com/microsoft/GDK)).

**Graphics**
- On console the GDK supports only D3D12.x. Games must target a restricted Win32 subset and use the Gaming Runtime, MSIXVC packaging and Connected Storage ([Microsoft Learn](https://learn.microsoft.com/en-us/gaming/gdk/docs/gdk-dev/intro/introduction)).

**Web views, UWP and JIT**
- UWP games are "no longer accepted in the Xbox Store". The same page still has an older line saying they can be published, but the notice at the top is explicit ([Microsoft Learn](https://learn.microsoft.com/windows/uwp/xbox-apps/frequently-asked-questions)).
- Old retail Developer Mode can still build and test UWP games ([same page](https://learn.microsoft.com/windows/uwp/xbox-apps/frequently-asked-questions)). It is a different thing from XRAD.
- WebView2 on Xbox was UWP only. A reply in Microsoft's feedback forum said there were "no current plans" for the GDK ([thread](https://github.com/MicrosoftEdge/WebView2Feedback/discussions/4149)). It dates from Nov 2023, and the replier's Microsoft role is not shown. I found nothing newer.
- So a web-view game has no visible route to an Xbox console listing (inference).
- V8's team says game consoles prohibit writing to executable memory, which ruled out normal V8 ([V8, 2019](https://v8.dev/blog/jitless)). Microsoft's own GDK rule on JIT: unverified.

**Next Xbox**
- "Project Helix" is designed to play Xbox console and PC games. Alpha hardware goes to developers from 2027 ([Xbox Wire](https://news.xbox.com/en-us/2026/03/11/project-helix-building-next-generation-of-xbox/)).
- Whether an ordinary Win32, Electron or Steam build will run on it: unverified.

## 2. PS5

**Getting in**
- Register with PlayStation Partners. Once approved, you get DevNet access ([Defold manual](https://www.defold.com/llms/manuals/sony-playstation/)).
- A static IP and a company-domain email are reported by third parties (snippets only): unverified.
- New partners with an accepted concept can borrow one dev kit and one test kit free, to be returned within 2 years or sooner on request ([Sony, July 2022](https://sonyinteractive.com/en/news/blog/complimentary-development-hardware/)). Whether the offer still runs, and purchase prices: unverified.

**Graphics**
- Sony's job adverts name AGC/GNM as the PS4/PS5 hardware APIs, and PSSL as the shader language ([Sony careers](https://careers.playstation.com/senior-graphics-engineer/job/5535617004), snippet). I found no public specification.
- A porting studio lists AGC/Gnm as its PS5 back end ([General Arcade](https://generalarcade.com/runtimes/)).
- Vulkan, OpenGL or WebGPU for PS5 games: no public evidence found, unverified.

**JIT**
- No public Sony statement found. Indirect evidence agrees it is barred: the V8 post above, and General Arcade, which runs JavaScript games on the QuickJS interpreter because "consoles prohibit" JIT ([vendor page](https://generalarcade.com/runtimes/)).

**NDA**
- FNA's docs say console runtimes are under NDA and most SDK documentation is private ([FNA](https://fna-xna.github.io/docs/appendix/Appendix-B%3A-FNA-on-Consoles/)).

## 3. How open engines do it

The common pattern is a public engine with a clean platform layer, and a private add-on given only to people the console maker has licensed.

| Project | How |
|---|---|
| SDL | PS4, PS5 and Switch are NDA-only forks ([SDL](https://github.com/libsdl-org/SDL/blob/main/docs/README-platforms.md)). Xbox code is public, but needs GDKX to build and leaves shader blobs out because of the NDA ([SDL GDK](https://wiki.libsdl.org/SDL3/README-gdk)). |
| FNA | No private branches: platform code sits in SDL and the NativeAOT bootstrap. Console builds are ahead-of-time compiled ([FNA](https://fna-xna.github.io/docs/appendix/Appendix-B%3A-FNA-on-Consoles/)). |
| MonoGame | Closed repositories for registered developers. AOT only, no runtime code generation ([MonoGame](https://docs.monogame.net/articles/getting_started/preparing_for_consoles.html)). |
| Defold | Checks licence status in Sony's DevNet, then gives source access and a command-line bundler. The editor cannot bundle for PlayStation ([Defold](https://www.defold.com/llms/manuals/sony-playstation/)). |
| Godot | On 4 Dec 2026 W4 Games donated its console middleware to the Godot Foundation. It will be free to licensed developers "sometime in 2027" ([Godot](https://godotengine.org/article/godot-foundation-receives-donation-of-console-porting-technology-from-w4-games)). W4's 2023 price started at $800 a year ([W4](https://w4games.com/2023/12/11/w4-games-announces-pricing-model-for-console-ports/), snippet). Lone Wolf and others are listed porters ([Godot](https://godotengine.org/consoles)). |
| Bevy | Its 0.15 notes say modern consoles lack tier 1 support because of NDAs, and present `no_std` as a help ([Bevy](https://bevy.org/news/bevy-0-15/), snippet). |

MIT permits private add-ons. GPL-type dependencies could conflict with them (general licensing knowledge, unverified).

**Rust**
- rustc lists no PS4, PS5 or Xbox console target. Switch, Vita, PSP, PS1, PS3 and UWP targets are tier 3 ([rustc](https://doc.rust-lang.org/nightly/rustc/platform-support.html)).
- Tier 3 carries no guarantee of building ([policy](https://doc.rust-lang.org/rustc/target-tier-policy.html), snippet).
- A studio thread says console Rust work cannot be opened unless the console maker allows it ([Embark](https://github.com/EmbarkStudios/rust-ecosystem/issues/18)).
- I found no named studio publicly confirming a shipped PS5 or Xbox game using Rust. The results are swamped by the game called *Rust*, so this is weak evidence of absence.
- A way round it: `wasm2c` turns wasm into C, which needs only a small runtime ([WABT](https://github.com/WebAssembly/wabt/blob/main/wasm2c/README.md), snippet), so a console's own C compiler could build it (inference). Speed and console use: unverified.

## 4. Windows, Mac, Linux

**Windows**
- *Cross-building:* Tauri supports it from a Mac with cargo-xwin, but calls it a "last resort" and less tested. NSIS installers work; MSI needs Windows; signing needs an external tool ([Tauri](https://v2.tauri.app/distribute/windows-installer/)).
- *Licence:* xwin asks you to accept Microsoft's licence ([xwin](https://github.com/Jake-Shadle/xwin)). Microsoft's SDK list allows its .lib files to be shipped only as built into your program ([Microsoft](https://learn.microsoft.com/en-us/legal/windows-sdk/redist)). So do not bundle the SDK; let each user fetch it (inference). Whether the terms allow use on a Mac: unverified.
- *Build Tools:* proprietary C++ still needs a Visual Studio licence; open-source dependencies do not ([Microsoft](https://devblogs.microsoft.com/cppblog/updates-to-visual-studio-build-tools-license-for-c-and-cpp-open-source-projects/), snippet).
- *Signing:* Azure Artifact Signing is $9.99 a month for 5,000 signatures ([Azure](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/), snippet). Public certificates go only to organisations in listed countries (US, Canada, EU, UK, Japan and others) and individuals in the US or Canada ([Microsoft](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart)). SmartScreen warnings can continue until downloads build reputation ([FAQ](https://learn.microsoft.com/en-us/azure/artifact-signing/faq)).
- *Store:* registration is now free for individuals ([2025](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/), snippet) and companies ([May 2026](https://blogs.windows.com/windowsdeveloper/2026/05/07/publish-to-microsoft-store-as-a-company-now-with-free-registration-and-faster-onboarding/), snippet).

**Mac**
- Apple's programme is $99 a year ([Apple](https://developer.apple.com/programs/whats-included/)). A free account cannot notarise, and Developer ID distribution requires notarising ([Tauri](https://v2.tauri.app/distribute/sign/macos/)).
- Game Porting Toolkit 4 runs an unmodified Windows game to evaluate it, and converts DXIL shaders to Metal ([Apple](https://developer.apple.com/games/game-porting-toolkit/)). It is an aid to porting, not a way to ship (inference). Its redistribution terms: unverified.

**Steam and Steam Deck**
- $100 per app, recouped after $1,000 of adjusted gross revenue ([Steamworks](https://partner.steamgames.com/doc/gettingstarted/appfee), snippet).
- Mac builds must be 64-bit and notarised, without the App Store sandbox ([Steamworks](https://partner.steamgames.com/doc/store/application/platforms)).
- Windows-only games run on Deck through Proton. "Verified" needs full controller access, matching button prompts, readable text, and 30 fps at 800p by default ([Steamworks](https://partner.steamgames.com/doc/steamhardware/compat)).
- Valve recommends Vulkan as the main API ([Steamworks](https://partner.steamgames.com/doc/steamdeck/recommendations)).
- How an Electron game with WebGL2 or WebGPU behaves under Proton: unverified. Test it.

## 5. Certification: what the engine must provide

**Xbox.** On 11 Dec 2026 the rules went from 40 to 24, in one reference for console and PC ([Microsoft](https://developer.microsoft.com/en-us/games/articles/2026/12/simplifying-xbox-requirements/)). The details below come from the archived [v16.10 page](https://learn.microsoft.com/en-us/gaming/gdk/docs/store/policies/console/certification-requirements) (17 Nov 2026), so recheck the numbers.
- **Suspend and resume** (XR-001, 074): no crash, hang or lost progress; restore connections; survive service outages.
- **Saves** (XR-003, 052, 130): tied to the right user, roam between devices of a generation, survive updates, and handle a save newer than the build.
- **Users** (XR-112, 115): set an active user and controller, check both again on resume, and handle sign-out and user changes.
- **Controllers** (XR-115): a removed controller must be replaceable.
- **Services** (XR-045, 046, 055): privilege checks, gamertag display, and at least 10 achievements totalling 1000G at launch.
- **Mods** (XR-018): console mods cannot contain executables or script output that becomes one, or have direct network or file access.

**PS5.** I found no public copy of Sony's requirements. Assume the same areas apply; the specifics are unverified.

## Five findings that should most change the design

1. **Consoles need a native player, not a wrapped browser.** Electron and Tauri serve Windows, Mac and Linux only. Treat "desktop" and "console" as two different kinds of target.
2. **Assume no JIT.** Game code in TypeScript needs an interpreter or ahead-of-time compiling. V8's no-JIT mode ran about 40% slower on one benchmark and 80% on another, and had no wasm when announced in 2019 ([V8](https://v8.dev/blog/jitless)). Moving per-frame logic into Rust helps every target.
3. **The renderer needs a back-end boundary.** Xbox means D3D12.x and PS5 appears to mean AGC, so three.js and raw GLSL will not carry over. Shaders need one source compiled offline to several outputs.
4. **Keep console code out of the public repository from the start.** Publish the platform interface and a stub. Deliver private add-ons only after licence checks, as Defold and SDL do. The editor can show Xbox and PS5 as "needs a licensed add-on".
5. **Xbox is now the cheaper first console.** Free entry, no concept approval, retail consoles as kits, and a next console meant to play PC games. Do Windows, Mac and Deck first, with a platform layer for users, saves, suspend and controllers that desktop builds already use.

## What I could not establish

- Any official Microsoft or Sony wording on JIT in games.
- Dev kit purchase prices, and whether Sony's 2022 loan offer still runs.
- Whether WebView2 has reached the GDK since 2023.
- What PC packaging Helix will accept, and whether it will run Steam games.
- Any confirmed commercial PS5 or Xbox release using Rust.
- Whether the Xbox Creators Program currently covers consoles.
- Sony's certification rules, and the final text of Microsoft's 24 rules.
- The Microsoft SDK terms for use on a Mac.
