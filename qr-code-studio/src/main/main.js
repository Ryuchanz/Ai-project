const { app, BrowserWindow, Menu, session } = require('electron');
const path = require('path');
const { LocalStorage } = require('./storage');
const { registerIpcHandlers } = require('./ipc-handlers');

// ---- Low-RAM Chromium / Electron tuning (100% offline 2D desktop app) ----
// Disable hardware GPU process (saves ~100-140 MB RAM; 2D QR canvas stays crisp & fast)
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-http-cache');
app.commandLine.appendSwitch('disk-cache-size', '1');
app.commandLine.appendSwitch('media-cache-size', '1');
app.commandLine.appendSwitch('renderer-process-limit', '1');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-extensions');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch(
  'disable-features',
  'SpareRendererForSitePerProcess,BackForwardCache,AudioServiceOutOfProcess,MediaRouter,OptimizationHints,Translate'
);
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=96 --optimize-for-size');

let mainWindow = null;
let storage = null;

function createWindow() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'QR Code Studio',
    icon: iconPath,
    backgroundColor: '#F8FAFC',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      backgroundThrottling: true,
      v8CacheOptions: 'none'
    }
  });

  // Never allow unexpected popup windows or external navigation (strict offline & scanner safety)
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const expectedPrefix = `file://${path.join(__dirname, '..', 'renderer').replace(/\\/g, '/')}`;
    const normalizedUrl = decodeURI(url).replace(/^file:\/\/\//, 'file://');
    if (!normalizedUrl.toLowerCase().startsWith(expectedPrefix.toLowerCase())) {
      event.preventDefault();
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (process.env.QR_STUDIO_SMOKE === '1') {
      runSmokeCheck(mainWindow);
    } else {
      mainWindow.show();
    }
  });

  mainWindow.on('minimize', () => {
    session.defaultSession.clearCache().catch(() => {});
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function runSmokeCheck(win) {
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) errors.push(`console(${level}): ${message}`);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    errors.push(`renderer-gone: ${details.reason}`);
  });

  try {
    await new Promise((r) => setTimeout(r, 900));
    const report = await win.webContents.executeJavaScript(`(async () => {
      const hasBridge = Boolean(window.qrStudio && typeof window.qrStudio.exportSingle === 'function');
      const navButtons = Array.from(document.querySelectorAll('#sidebar .nav-item'));
      const viewsVisited = [];
      let qrCanvasOk = false;
      let valDecodeText = '';

      for (const btn of navButtons) {
        const viewId = btn.dataset.view;
        btn.click();
        await new Promise((r) => setTimeout(r, 240));
        viewsVisited.push(viewId);
        if (viewId === 'creator') {
          await new Promise((r) => setTimeout(r, 420));
          const cvs = document.getElementById('qr-preview-canvas');
          qrCanvasOk = Boolean(cvs && cvs.width > 100 && cvs.height > 100);
          valDecodeText = document.getElementById('val-status-badge')?.textContent || '';
        }
      }
      return { hasBridge, viewsVisited, qrCanvasOk, valDecodeText };
    })()`);

    console.log('[smoke-report]', JSON.stringify(report));
    if (!report.hasBridge) throw new Error('Preload bridge missing');
    if (report.viewsVisited.length !== 6) throw new Error(`Expected 6 views, got ${report.viewsVisited.length}`);
    if (!report.qrCanvasOk) throw new Error('Live QR Canvas preview did not render');
    if (errors.length > 0) throw new Error(`Console errors: ${errors.join('; ')}`);

    app.exit(0);
  } catch (err) {
    console.error('[smoke-fail]', err.message || err);
    app.exit(1);
  }
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [{ role: 'quit' }]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    storage = new LocalStorage(app.getPath('userData'));

    // Strictly allow only local media (webcam) permissions when requested by our renderer
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const url = webContents.getURL() || '';
      if (permission === 'media' && url.startsWith('file://')) {
        callback(true);
      } else {
        callback(false);
      }
    });

    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      return permission === 'media';
    });

    registerIpcHandlers(() => mainWindow, storage);
    buildAppMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
