# What our own code would need (measured 31 Dec 2026)

Counted in the working tree on an Apple M3 Pro, which held other sessions' unfinished work as well. Lines include comments and blanks.

| What | How much | How it was counted |
|---|---|---|
| Rust | 225,792 lines, 51 crates | `git ls-files wasm` |
| Rust that compiles for a plain Mac, no browser | all 51 crates, no errors | `cargo check --offline --workspace --keep-going` |
| TypeScript that draws (`src/render`) | 61,365 lines | vendored files left out |
| Shader code outside the editor | about 40,700 lines in 228 files | text in templates that holds shader words, and `.glsl`/`.wgsl` files. An estimate |
| Places that change three.js's own shaders (`onBeforeCompile`) | 221, in 126 files | `git grep` |
| Shaders of our own (`ShaderMaterial`) | 117 | `git grep` |
| Files that import three.js | 537 | `git grep`, editor and vendored files included |
| WebGPU shader files | 18 `.wgsl` | `git ls-files` |
| Files outside the editor that touch the page (`document.`) / start a worker / fetch / play sound | 48 / 33 / 126 / 10 | `git grep -l`, `src/human` and playgrounds left out |

**What this says.** Generation, simulation and physics are already in a language every target can take. The drawing is not: it is tied to three.js and to GLSL patched into three.js's own shaders.

**What it does not say.** Compiling is not running. The crates were not run outside the browser, their speed there was not measured, and their calls to and from JavaScript would need a native way in and out. Nothing was built for Windows, Xbox or PS5.
