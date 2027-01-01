// The house playground's dev server (:5423): the train playground's settings (tools/vite.train.config.ts: no reloads, shots saved) with a dependency cache of its own.
import { defineConfig, mergeConfig } from 'vite';
import train from './vite.train.config.ts';
export default defineConfig((env) => mergeConfig(typeof train === 'function' ? train(env) as object : train, { cacheDir: 'node_modules/.vite-home' }));
