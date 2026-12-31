# Build targets: how engines declare them (to 31 Dec 2026)

**(x)** = I read only a search excerpt, not the page. *Inference* = my own reading. "Unverified" = no source found.

## 1. Declaring targets

**Unreal**
- Project Settings has a Supported Platforms list. Packaging, running or cooking for a platform outside it gives [a warning](https://dev.epicgames.com/documentation/en-us/unreal-engine/project-section-of-the-unreal-engine-project-settings), not a block.
- The Platforms menu separates supported platforms from [those with no SDK set up](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-the-platforms-dropdown-in-unreal-editor).
- Quality: device profiles name a [parent profile](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/UDeviceProfile) (x) and override [settings and texture size limits](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-device-profiles-in-unreal-engine).
- Single values can differ by platform, and are [replaced at cook time](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/CoreUObject/TPerPlatformProperty) (x).
- Plugins list [the platforms they support](https://docs.unrealengine.com/4.26/en-US/API/Runtime/Projects/FPluginDescriptor/SupportedTargetPlatforms/index.html) (x).
- Platform Extensions: all of a platform's files sit in [`[Engine|Project]/Platforms/[Platform]/`](https://forums.unrealengine.com/t/attention-platform-changes-ahead/126005), dropped in beside the engine. This keeps restricted code in one place and makes [access permissions easier](https://forums.unrealengine.com/t/attention-platform-changes-ahead/126005) (x).

**Unity 6**
- A build profile is a named asset kept in version control; [one platform can have several](https://docs.unity.com/en-us/engine/6000.3/manual/building-and-publishing/build-settings/build-profiles).
- A profile can hold its own [scene list and added script defines](https://docs.unity.com/en-us/engine/current/manual/building-and-publishing/build-settings/build-profiles-reference), [quality levels](https://docs.unity.com/en-us/engine/current/manual/building-and-publishing/build-settings/build-profiles-override-settings) and [player settings](https://discussions.unity.com/t/what-you-need-to-know-about-build-profiles-in-unity-6/1605803).
- If a platform module is missing, the platform still shows, with an install button. Consoles are listed too, but need [separate installers](https://docs.unity.com/en-us/engine/current/manual/building-and-publishing/build-settings/platform-browser-reference).
- Switching platform reimports only what has not been imported for it. The platform is part of the cache key, so [switching back is faster](https://docs.unity.com/en-us/engine/6000.5/manual/assets-and-media/asset-database/contents). Different defines cause a recompile, and some settings need an [editor restart](https://discussions.unity.com/t/what-you-need-to-know-about-build-profiles-in-unity-6/1605803).

**Godot**
- Presets live in `export_presets.cfg`, which is safe to commit. Secrets go in a separate credentials file. A missing SDK or template [blocks that export until fixed](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html).
- Any project setting can be overridden by a [feature tag](https://docs.godotengine.org/en/stable/tutorials/export/feature_tags.html), and presets can add their own tags.
- Console templates cannot legally go to unlicensed users. [Third parties supply them](https://docs.godotengine.org/en/4.5/tutorials/platform/consoles.html).

**Defold**
- Texture profiles list [formats and maximum size per platform](https://defold.com/manuals/texture-profiles/). Extensions keep [manifests in per-platform folders](https://defold.com/manuals/extensions/).
- Console code sits in [private repositories](https://defold.com/2023/10/01/How-Defold-works-with-consoles/). Approved developers get a plugin and a build-server token.
- [Xbox support came in October 2026](https://defold.com/2026/10/12/Defold-adds-support-for-Microsoft-Xbox/) (x).

**Bevy**
- I found no project-level target list. Platform choice is by [Cargo features](https://raw.githubusercontent.com/bevyengine/bevy/main/docs/cargo_features.md): `webgpu` overrides `webgl2`, and the texture processor picks BCn for desktop or ASTC for mobile. Console status: unverified.

## 2. How large engines isolate platforms

- **Unreal:** a rendering interface module (RHI) covers the graphics APIs. Code asks for a [feature level](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/RHI/ERHIFeatureLevel__Type) (x), which is not tied to one API.
- **EA SEED's Halcyon** (a research engine, not Frostbite): each API is a [reloadable backend that reports its capabilities](https://media.contentapi.ea.com/content/dam/ea/seed/presentations/wihlidal-halcyonarchitecture.pdf) (x): D3D12, Vulkan, Metal, a proxy and a mock.
- **Frostbite:** moved to DX12, Vulkan and Metal while adding iOS, Android, Stadia and Switch, [in stages, with little disruption to live projects](https://gdcvault.com/play/1034376/Bringing-Frostbite-to-New-Rendering) (abstract only).
- **RAGE:** the GTA V PC version was built mostly by the console team, helped by the new consoles' [likeness to PC](https://www.gamespark.jp/article/2015/04/13/56240.html). It exposed texture, shader, grass, tessellation and population settings (same source). RDR2 on PC runs on Vulkan or DX12 with [no visible difference reported](https://www.shacknews.com/article/114834/should-you-choose-vulkan-or-directx-12-in-red-dead-redemption-2) (x, press). Its per-platform shader and texture conversion: unverified.
- **Decima:** the reported split is DX12 on Windows and Xbox, Metal on Apple ([Wikipedia](https://en.wikipedia.org/wiki/Decima_(game_engine)), x, secondary). No primary source on its abstraction layer.
- **id Tech:** DOOM Eternal's SIGGRAPH deck says a new lighting technique kept [60 fps on consoles at the same resolutions](https://advances.realtimerendering.com/s2020/RenderingDoomEternal.pdf) (x).
- **Call of Duty:** Warzone Mobile is reported as sharing its [rendering approach with console and PC](https://developer.android.com/stories/games/codwzm-vulkan) (x; the page would not open).

**Shaders and pipeline caches**
- Epic says fixed-hardware platforms generally [do not need its bundled pipeline cache](https://dev.epicgames.com/documentation/en-us/unreal-engine/manually-creating-bundled-pso-caches-in-unreal-engine). PC is the hard case.
- Detroit on PC had about 99,500 pipelines. Building them at first launch took from 2 to [over 20 minutes](https://gpuopen.com/learn/porting-detroit-1/).
- Windows stores can now deliver precompiled shaders. Unreal 5.8.4 supports it; [Unity plans to in 2027](https://devblogs.microsoft.com/directx/advanced-shader-delivery-is-available-now-across-hardware).

**One look, different quality**
- Lyra, Epic's sample, keeps shared settings in default files and licensed consoles in [per-platform config folders](https://dev.epicgames.com/documentation/en-us/unreal-engine/scalability-and-device-profiles-in-lyra-sample-game-for-unreal-engine).
- Unreal's dynamic resolution covers Xbox, PlayStation, Switch and Win64 (DX12 or Vulkan). The frame budget is [set per device profile](https://dev.epicgames.com/documentation/en-us/unreal-engine/dynamic-resolution-in-unreal-engine) and defaults to 33.3 ms.
- Spider-Man Remastered on PS5 offers fixed choices: 60 fps, 60 with ray tracing, or [30 at native 4K](https://www.tweaktown.com/news/76738/spider-man-remastered-gets-new-ray-tracing-performance-mode-on-ps5/index.html) (x, press).

## 3. Cooking assets

- Cooking turns source formats into [what each platform reads](https://dev.epicgames.com/documentation/en-us/unreal-engine/cooking-content-in-unreal-engine). Output goes to one folder per platform, several platforms can cook in one command, and `-iterate` redoes only stale items.
- **Shared cache:** derived data can always be remade from source, stays out of source control, and is [shared by the team and build machines](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-derived-data-cache-in-unreal-engine). Zen, Epic's storage server, stores identical cooked bytes [once across projects for a platform](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-zen-storage-server-as-cooked-output-store-for-unreal-engine) (x).
- **Web textures:** Basis Universal converts at load to [BC7, ASTC and others](https://skia.googlesource.com/external/github.com/BinomialLLC/basis_universal/+show/HEAD/README.md) (x). The high-quality mode is described as close to BC7.
- **PS5:** hardware Kraken decoder and a 5.5 GB/s SSD. Oodle Texture outputs BC1–BC7. On one sample set Kraken alone gave 1.82:1, [with Oodle Texture 3.16:1](http://cbloomrants.blogspot.com/2020/09/how-oodle-kraken-and-oodle-texture.html).
- **Windows:** DirectStorage 1.4 adds Zstd, on CPU or GPU, tuned first for [chunks of 256 KB or less](https://devblogs.microsoft.com/directx/directstorage-1-4-release-adds-support-for-zstandard/). That post announced a preview; it has [since been reported as released](https://overclock3d.net/news/software/microsoft-releases-directstorage-1-4-to-reduce-game-sizes/) (x).
- Geometry layout per platform, and Xbox's BCPack: unverified.

## 4. Building and shipping

- **Which machine builds what:** Unity's cloud builds macOS and iOS only on Macs, and PS5 and Xbox [only on Windows](https://docs.unity.com/en-us/build-automation/reference/supported-platforms-on-each-builder-os).
- **Remote build:** Unreal sends iOS builds from Windows to a Mac over SSH. The Mac needs [Xcode, not the engine or project](https://dev.epicgames.com/documentation/en-us/unreal-engine/creating-remote-builds-of-unreal-engine-projects-for-ios).
- **CI:** GitHub hosts [Linux, Windows and macOS runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) (x).
- **Prebuilt by the engine:** Godot's [templates](https://docs.godotengine.org/en/stable/tutorials/export/exporting_projects.html); Defold bundles for all its public platforms [with no external tools](https://defold.com/manuals/bundling/), using a [free build server](https://defold.com/manuals/extensions/) for native code.
- **Xbox access:** the Windows GDK is [public, with no NDA](https://developer.microsoft.com/en-us/games/articles/2026/03/gdc-2026-press-start-get-your-pc-game-ready-for-xbox-in-one-day/). Console builds need GDKX, which comes [after joining ID@Xbox](https://docs.xbox.com/home/setup-install/retail-console-dev-kits). Since 2 December 2026 there is no up-front concept approval, and members can [use a retail console as a dev kit](https://news.xbox.com/en-us/2026/12/02/making-easier-build-and-ship-games-xbox/). Certification remains.
- **PS5 access:** starts with [registering as a PlayStation partner](https://sonyinteractive.com/en/news/blog/complimentary-development-hardware/) (x).
- **Patching:** Unreal compares new cooked content with the [kept release cook](https://dev.epicgames.com/documentation/en-us/unreal-engine/how-to-create-a-patch-in-unreal-engine); some platforms have their own method. Steam splits files into roughly 1 MB chunks, so keep pack order stable, packs around 1–2 GB, and [no build timestamps](https://partner.steamgames.com/doc/sdk/uploading).
- **Signing:** Mac software outside the App Store needs a Developer ID certificate [before Apple will notarize it](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) (x).
- **Symbols:** Unreal's build scripts have a [SymStore task](https://forums.unrealengine.com/t/runuat-how-to-implement-symstore/479933) (x, forum). Official guidance: unverified.

## 5. Moving to several APIs, and the effort

- **Figma (closest match):** took "a year of hard work"; team size not given. They first made draw state explicit behind their own interface, kept one GLSL source and generated WGSL with a tool built partly on naga, share rendering code between web and native through Dawn, and [fall back to WebGL mid-session](https://www.figma.com/blog/figma-rendering-powered-by-webgpu/).
- **Detroit, PS4 to PC Vulkan:** engine work averaged [5 developers for 18 months](https://blog.quanticdream.com/?p=1445).
- **Frostbite on Metal:** first renderer [up in weeks](https://developer.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_niklas_2D00_slides.pdf) (x). First pictures are not a shipped port.
- **Vampire Survivors:** a JavaScript game that ran poorly elsewhere. A new engine was built for Xbox, and changes were [repeated by hand in both versions](https://news.xbox.com/en-us/2023/04/13/vampire-survivors-dlc-2-launch/). This is the outcome to avoid.
- **wgpu:** documented backends are [Vulkan, Metal, DX12, GL and browser WebGPU](https://docs.rs/wgpu-types/29.0.1/src/wgpu_types/backend.rs.html) (x), with no console among them. Dawn lists Xbox as [not supported](https://github.com/google/dawn/blob/main/docs/support.md).

## Proposed minimal `targets` (recommendation)

```json
"targets": {
  "web":     { "enabled": true },
  "windows": { "enabled": true, "profiles": ["low","medium","high","ultra"] },
  "mac":     { "enabled": false },
  "xbox":    { "enabled": true,
               "profiles": ["quality","performance"],
               "overrides": { "textures.maxSize": 2048 },
               "tags": ["console","gamepad"] }
}
```

1. **A committed list, editable any time.** Default: web only. Unreal, Unity and Godot all keep this choice in the project.
2. **Store only differences from shared settings** (Unreal profiles, Godot tags). One generic `overrides` map covers quality, textures and input. Scenes and plugins can wait.
3. **Profiles are named quality sets.** PC lets the player choose; a console gets a short fixed list, each with a frame budget.
4. **The engine, not the project, owns platform facts**: texture formats, compression, graphics API, which machine can build it, whether access is gated.
5. **Show status, never store it**: `ready`, `needs SDK`, `needs licence`, `engine cannot build this yet`. Today's native and console targets must say the last one honestly.
6. **Warn while editing, block only at build.** Warn when a plugin, script or asset does not support an enabled target. An undeclared target warns; a missing SDK or template blocks.
7. **Enabling a target later changes no source asset.** It adds cooked output under a cache key that includes the target; disabling deletes nothing.
8. **Console code lives in a separate private package**, as Defold and Unreal's extensions do. The public engine knows only the name and status.
9. **Secrets stay out of this file** (Godot).

For the renderer: put an explicit, WebGPU-shaped interface with one shader source in place before adding any native backend, as Figma did.

## Not established

- Internals of RAGE, Decima, id Tech and Call of Duty on platform layers and asset conversion. The Frostbite talk is public only as an abstract.
- Whether anyone has shipped wgpu on PS5 or Xbox, and whether Rust has official console compiler targets.
- PS5 SDK rules, certification and patch formats, which are only available to partners.
- Effort for a web engine reaching consoles: no public figure with both team size and duration.
- The exact `.uproject` field name for targets. Epic's shader-stutter blog and the Halcyon PDFs would not open.
