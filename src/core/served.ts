// A server that keeps this page's files is behind it: the dev server (tools/vite.*.ts), or clay-host with the editor built for it
// (tools/vite.host.config.ts). Without one, Saves stay in this browser.
export const SERVED: boolean = import.meta.env.DEV || import.meta.env.VITE_SERVED === '1';
