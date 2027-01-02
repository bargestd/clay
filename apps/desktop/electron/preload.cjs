// The page is told what it runs in, and is given nothing else of this computer (src/platform).
require('electron').contextBridge.exposeInMainWorld('__clayShell', 'electron');
// (room for the Mac's window buttons, which stand in the page's own bar: src/platform/bar.ts)
if (process.platform === 'darwin') require('electron').contextBridge.exposeInMainWorld('__clayBar', 84);
// (the window's own rows in the bar's right-click menu; main.mjs takes these three words and no others)
require('electron').contextBridge.exposeInMainWorld('__clayWindow', (what) => require('electron').ipcRenderer.send('window', String(what)));
// (the rows it puts in the menu bar: plain words, checked in menu.mjs. Which one was chosen comes back as an event: src/platform/appMenu.ts)
require('electron').contextBridge.exposeInMainWorld('__clayMenu', (slots) => require('electron').ipcRenderer.send('menu', slots));
// (a page that has just come has none yet: what the last one put there goes)
require('electron').ipcRenderer.send('menu', {});
// (a touch of the trackpad's own feedback, where this Mac has one: src/platform/haptics.ts)
if (process.platform === 'darwin') require('electron').contextBridge.exposeInMainWorld('__clayHaptic', (kind) => require('electron').ipcRenderer.send('haptic', String(kind)));
