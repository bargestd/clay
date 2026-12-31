// Clay.app by Tauri, in tauri/target/[<an Intel Mac's>/]release/bundle/macos.   npm run tauri:pack [-- --arch=x64]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { ARCH, TRIPLE, carry } from '../carry.mjs';

carry();
execFileSync('npx', ['tauri', 'build', ...(ARCH === process.arch ? [] : ['--target', TRIPLE])], { cwd: resolve(import.meta.dirname, '..'), stdio: 'inherit' });
