// The page is told what it runs in, and is given nothing else of this computer (src/platform).
require('electron').contextBridge.exposeInMainWorld('__clayShell', 'electron');
