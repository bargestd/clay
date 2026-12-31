# Packages, scripts, plugins, setup and assets

31 Dec 2026. Read on the web that day by a research helper; nothing here was measured on our own code unless it says so. What we
chose from it is in [`README.md`](README.md).

## Recommendations

**A. Structure: one repo, pnpm workspaces, one Cargo workspace.** Imports go one way:

`contracts` (types, schemas) ← `engine-core` ← `engine-editor` ← `apps/web`, `apps/desktop`

- `game-template` depends only on the published `engine-core` and on `contracts`. The existing city becomes just another project.
- Three guards: package `exports`, TypeScript project references, dependency-cruiser in CI. Add a CI job that builds the blank template with the editor and city packages absent.
- *Turned down:*
  - Separate repos: every cross-cutting change needs several PRs.
  - Staying on npm workspaces: workable, but undeclared imports pass. Moving can be a later step.
  - eslint-plugin-boundaries: a second rule engine for the same job.

**B. Scripts: ES module classes with typed, declared properties**, attachable to an entity, a block or the world.
- Lifecycle: `init`, `postInit`, `update`, `postUpdate`, `enable`, `disable`, `destroy`, plus `onBlockLoad` and `onBlockUnload`.
- Hot reload: declared properties carry over automatically; other state goes through `swap(old)`.
- Declare properties in a runtime schema, not JSDoc, so the editor needs no TypeScript parser. Node graphs read the same schema.
- Rust systems stay inside the engine. Scripts call them in batches.
- *Turned down:* a Bevy-style ECS as the public API (steeper for newcomers), wasm components as the first script format (item 3).

**C. Plugins: one manifest, two trust levels.**
- *Trusted:* in-page ES modules, for first-party and project-local code. Full speed, no isolation; say so on enabling.
- *Community:* logic in a worker, UI in a sandboxed iframe with an opaque origin, manifest permissions enforced by the host API. Bulk data moves as transferred ArrayBuffers.
- A plain worker still has `fetch`, so network limits need content security policy or a separate origin. Prototype this first.
- wasm is an optional compute payload inside the worker.
- *Turned down:* everything in-page (Obsidian's position), QuickJS for all plugins (slower), Extism (item 4).

**D. Setup: `pnpm install && pnpm dev`, no Rust needed.**
- Prebuilt wasm comes from CI, keyed by a hash of the crate sources. `pnpm dev:native` and `pnpm wasm` need Rust, pinned by `rust-toolchain.toml`.
- Large data: a committed manifest (path, SHA-256, size, licence) with blobs on R2. The template needs none of it.
- *Turned down:* just or mise as required installs (fine as extras), xtask as the entry point (needs Rust), Git LFS (cost), DVC (one more tool).

**E. Assets: three places, three meanings.**
- *Drive:* raw files, never referenced directly by a shipped scene.
- *Project:* imported, with a stable id in a committed sidecar file.
- *Library:* a catalogue that is not in the build until used.
- Import copies by default. "Link" is desktop-only, shows a badge, and must be packed before publishing.
- *Turned down:* paths as identity, Unreal-style redirectors.

## Findings

**1. Engine, editor, game**
- Unity: packages split into Editor and Runtime assemblies; "Runtime code cannot reference Editor code". [High](https://docs.unity.com/en-us/engine/6000.3/manual/packages-list/cus-pkg-lp/cus-pkg-development/cus-asmdef). Cyclic references are not allowed. [High](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/script-compilation/assembly-definition-files/assembly-definitions-referencing)
- Unreal: Runtime modules ship; Editor modules load only with the editor; engine modules cannot depend on project modules. [High](https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine). Blank template is an empty project; starter content is optional. [Medium](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-templates-reference)
- Godot: plugins live in `addons/` with a `plugin.cfg` and are switched on per project. [High](https://docs.godotengine.org/en/stable/tutorials/plugins/editor/making_plugins.html). GDExtension version rules: unverified.
- **PlayCanvas is the closest model.** The MIT editor is its own repo with the engine as a dependency. `npm run dev` opens a blank project in the browser, no account or server. [High](https://raw.githubusercontent.com/playcanvas/editor/main/README.md)
- Unity and Bevy blank templates: unverified.

**2. Workspaces and tools**
- pnpm exposes only declared dependencies; npm hoists everything. [High](https://pnpm.io/motivation)
- Vite treats linked packages as source, provided they are ESM. [High](https://vite.dev/guide/dep-pre-bundling.html). Current: [Vite 8.4.6](https://registry.npmjs.org/vite/latest), [pnpm 12.31.0](https://registry.npmjs.org/pnpm/latest). High.
- Project references make dependents read `.d.ts` output, not source. The page does not say a stray import is always an error, hence dependency-cruiser. [High](https://www.typescriptlang.org/docs/handbook/project-references.html)
- Cargo: one lockfile, one `target`, profiles only in the root manifest. [High](https://doc.rust-lang.org/cargo/reference/workspaces.html). Per-package overrides cannot set `panic`, `lto` or `rpath`. [High](https://doc.rust-lang.org/cargo/reference/profiles.html). Crates needing different values need separate named profiles (medium, inferred).
- wasm-bindgen's crate and CLI schema versions must match exactly. [Medium](https://users.rust-lang.org/t/cant-compile-project-for-wasm-some-weird-version-mismatch/79874). Pin both; latest is [0.2.131](https://crates.io/crates/wasm-bindgen) (high).

**TypeScript 7.** 7.0 shipped without an API. [High](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/). 7.1.2 is current, published 17 Dec. [High](https://registry.npmjs.org/typescript). Its new API differs from 6.0's. [Medium](https://tech-insider.org/typescript-7-1-stable-up-to-54-percent-faster-type-checks-compiler-api/)

| Tool | State on TypeScript 7 |
|---|---|
| dependency-cruiser | Supports 7.1+ since 18.8.0. [High](https://github.com/sverweij/dependency-cruiser/releases) |
| typescript-eslint | Needs 6.x installed as `typescript`; 7.1 is experimental and generally not faster. [High](https://github.com/typescript-eslint/typescript-eslint/pull/13500) |
| TypeDoc 0.28.20 | Peer range stops at 6.0. [High](https://registry.npmjs.org/typedoc/latest). Port [open](https://github.com/TypeStrong/typedoc/issues/3098) |
| API Extractor 7.61.3 | Bundles 6.0.3. [High](https://registry.npmjs.org/@microsoft/api-extractor/latest) |

Install 6.x beside 7.x for the lower three.

**3. Script APIs**
- PlayCanvas ESM: `@attribute` members get editor controls, with ranges, enums, asset types and conditional display. [High](https://developer.playcanvas.com/user-manual/scripting/script-attributes/esm/). [Lifecycle, high](https://developer.playcanvas.com/user-manual/scripting/script-lifecycle/).
- Its hot reload: attributes copy automatically, `swap(old)` moves the rest, `initialize` does not rerun. [High](https://developer.playcanvas.com/user-manual/editor/scripting/hot-reloading/)
- Godot: `@export` values are saved with the scene and shown in the inspector. [High](https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html)
- Roblox: named attributes on any object, with change events. [High](https://create.roblox.com/docs/scripting/attributes)
- Bevy: component hooks and required components. [High](https://docs.rs/bevy/latest/bevy/ecs/component/trait.Component.html)
- Unity: with domain reload off (documented as the default), statics and non-serialized fields survive between play sessions, so stopping play needs an explicit reset. [High](https://docs.unity.com/en-us/engine/current/manual/programming-environment/code-reload-serialization/code-reload/code-reloading-editor/domain-reloading)
- Scripts on a region: no direct precedent found; the block hooks are my design.
- Wasm components: WASI 0.3.0 released 11 June 2026. [Medium](https://wasi.dev/releases/wasi-p3). Browsers do not run components natively; jco transpiles them to core wasm plus JS. [Medium](https://bytecodealliance.org/articles/the-road-to-component-model-1-0). jco's README lists its 0.3 shim for Node only. [High](https://raw.githubusercontent.com/bytecodealliance/jco/main/README.md). The shim's own README describes browser behaviour. [High](https://raw.githubusercontent.com/bytecodealliance/jco/main/packages/preview3-shim/README.md). Usable for experiments, not a public contract.

**4. Plugin systems**

| System | Isolation | Lesson |
|---|---|---|
| Figma | Main-thread sandbox without browser APIs, iframe UI, messages. [High](https://developers.figma.com/docs/plugins/how-plugins-run/) | Left Realms for QuickJS in wasm after escapes; "somewhat slower for certain plugins". [High](https://www.figma.com/blog/an-update-on-plugin-security/) |
| VS Code | Extension host, lazy loading. [High](https://code.visualstudio.com/api/advanced-topics/extension-host). Web version runs in a worker. [High](https://code.visualstudio.com/api/extension-guides/web-extensions) | Proposed APIs barred from published extensions. [High](https://code.visualstudio.com/api/advanced-topics/using-proposed-api) |
| Obsidian | None; plugins inherit the app's access. [High](https://obsidian.md/help/plugin-security) | Hard to retrofit (medium, inferred) |
| Blender | Declares files, network, clipboard, camera, microphone. [Medium](https://docs.blender.org/manual/sl/latest/advanced/extensions/getting_started.html) | Developers say online access is not enforced. [Medium](https://devtalk.blender.org/t/extensions-platform/34663?page=9) |
| Godot | Plugin docs mention none. [High](https://docs.godotengine.org/en/stable/tutorials/plugins/editor/making_plugins.html) | Simple to author |
| Zed | Rust to `wasm32-wasip2`. [High](https://zed.dev/docs/extensions/developing-extensions) | Rust needed only for custom code |
| Extism | wasm | JS SDK `latest` is still a release candidate. [High](https://registry.npmjs.org/@extism/extism/latest). Browser background threads need cross-origin isolation. [High](https://raw.githubusercontent.com/extism/js-sdk/main/README.md). Reported `allowedHosts` redirect bypass. [Medium](https://github.com/extism/js-sdk/issues/115) |

- Copy Figma's manifest: `networkAccess.allowedDomains`, `permissions`, a pinned `api` version, a dev-only proposed-API flag. [High](https://developers.figma.com/docs/plugins/manifest/)
- Transferred ArrayBuffers are zero-copy. [High](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects)
- Never combine `allow-scripts` and `allow-same-origin` on same-origin content; the frame can remove its own sandbox. [High](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe)

**5. API docs**
- API Extractor release tags trim the published types to `@public`, or `@public` plus `@beta`. [High](https://api-extractor.com/pages/setup/configure_rollup/)
- Use three labels (stable, beta, internal), a reviewed API report per PR, and TypeDoc for reference pages. Make every example a runnable page that CI builds.

**6. Setup and data**
- `rust-toolchain.toml` sets channel, targets and components. [High](https://rust-lang.github.io/rustup/overrides.html). rustup auto-installs the active toolchain by default. [High](https://rust-lang.github.io/rustup/print.html)
- xtask needs only cargo. [High](https://github.com/matklad/cargo-xtask). just is also on npm as `rust-just`. [High](https://raw.githubusercontent.com/casey/just/master/README.md). mise installs missing tools before a task. [High](https://mise.jdx.dev/tasks/)
- Git LFS: 10 GiB storage and 10 GiB bandwidth on Free and Pro; the owner pays for clones and forks. [High](https://docs.github.com/en/billing/concepts/product-billing/git-lfs). Beyond that, $0.07 storage and $0.0875 bandwidth per GiB. [Medium](https://github.blog/changelog/2024-06-03-new-enterprise-accounts-have-metered-billing-for-git-lfs/). Files cap at 2 GB on Free and Pro. [High](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage)
- **R2 rises tomorrow:** $0.015 to $0.0185 per GB-month on 1 Jan 2027; existing pay-as-you-go keeps $0.015 until 15 March. Egress is free, as are the first 10 GB-months. [High](https://developers.cloudflare.com/r2/pricing/). 50 GB is about $0.74 a month plus operations.

**7. Assets**
- Unity: the `.meta` file holds the id and import settings; lose it and references break. [High](https://docs.unity.com/en-us/engine/6000.3/manual/assets-and-media/import-assets/asset-metadata)
- Godot: commit `.import` files, not the cache; reimports when the MD5 changes. [High](https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/import_process.html). Scripts and shaders use `.uid` files, falling back to the path with a warning. [High](https://godotengine.org/article/uid-changes-coming-to-godot-4-4/)
- Unreal: a rename leaves a redirector that later needs fixing up. [High](https://dev.epicgames.com/documentation/en-us/unreal-engine/asset-redirectors-in-unreal-engine)
- Blender: Link, Append, Append (Reuse Data), Pack. [Medium](https://docs.blender.org/manual/en/dev/editors/preferences/asset_libraries.html). Missing libraries become placeholders and recover when relocated. [Medium](https://docs.blender.org/manual/en/3.6/files/linked_libraries/link_append.html)
- Do: sidecar id plus content hash. If a path is missing, search by hash, then show a placeholder with "Relocate". Reload in place, keeping the id.

**8. Licences**
- MIT: [PlayCanvas](https://github.com/playcanvas/engine), [Godot](https://github.com/godotengine/godot), [three.js](https://github.com/mrdoob/three.js). Apache-2.0: [Babylon.js](https://github.com/BabylonJS/Babylon.js). High.
- Bevy: code is MIT or Apache-2.0; example assets carry their own licences and are not in the published crates. [High](https://raw.githubusercontent.com/bevyengine/bevy/main/README.md)
- REUSE labels binaries through `.license` sidecars or `REUSE.toml`. [High](https://reuse.software/faq/)
- Suggested: MIT or Apache-2.0 for engine and template, assets outside the code packages, a licence field on every manifest row, CI failing where it is missing. The licence is the owner's decision, ideally with legal advice.

## Still open
- Whether worker plus iframe can fully enforce network limits in both desktop shells.
- pnpm and shared-`target` behaviour on this repository: untested.
- Owner's calls: licence, move to pnpm, whether community plugins are in the first release.
