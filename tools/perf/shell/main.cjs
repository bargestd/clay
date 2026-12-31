// The window tools/perf/shell.mjs measures in: Electron with nothing of Clay's round the page, not shown unless asked, and drawing all the same.
const { BrowserWindow, app } = require('electron');
const [w, h] = process.env.SHELL_SIZE.split('x').map(Number);
app.setPath('userData', process.env.SHELL_HOME);
app.whenReady().then(() => {
  const win = new BrowserWindow({ width: w, height: h, useContentSize: true, enableLargerThanScreen: true, frame: false, show: false,
  webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true } });
  void win.loadURL('about:blank');
  if (process.env.SHELL_SHOWN) win.showInactive();
});
