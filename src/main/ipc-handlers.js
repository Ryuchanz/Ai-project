const { ipcMain, dialog, app } = require('electron');
const fs = require('fs');
const path = require('path');

let _exporter = null;
let _importer = null;
function getExporter() {
  if (!_exporter) _exporter = require('./exporter');
  return _exporter;
}
function getImporter() {
  if (!_importer) _importer = require('./importer');
  return _importer;
}

const FORMAT_FILTERS = {
  png: { name: 'PNG Image (*.png)', extensions: ['png'] },
  jpg: { name: 'JPEG Image (*.jpg)', extensions: ['jpg', 'jpeg'] },
  jpeg: { name: 'JPEG Image (*.jpg)', extensions: ['jpg', 'jpeg'] },
  svg: { name: 'Scalable Vector Graphics (*.svg)', extensions: ['svg'] },
  pdf: { name: 'PDF Document (*.pdf)', extensions: ['pdf'] },
  zip: { name: 'ZIP Archive (*.zip)', extensions: ['zip'] }
};

function registerIpcHandlers(getMainWindow, storage) {
  let _zipManager = null;
  const getZipManager = () => {
    if (!_zipManager) {
      const { ZipSessionManager } = getExporter();
      _zipManager = new ZipSessionManager();
    }
    return _zipManager;
  };

  // ---- Settings ----
  ipcMain.handle('settings:get', () => storage.getSettings());

  ipcMain.handle('settings:save', (_event, partial) => {
    if (!partial || typeof partial !== 'object') {
      throw new Error('Invalid settings payload');
    }
    const updated = storage.saveSettings(partial);
    if (Object.prototype.hasOwnProperty.call(partial, 'launchWithWindows')) {
      try {
        if (app.isPackaged) {
          app.setLoginItemSettings({
            openAtLogin: Boolean(updated.launchWithWindows),
            path: process.execPath
          });
        }
      } catch (err) {
        console.warn('[ipc] Failed to update Windows login item:', err.message);
      }
    }
    return updated;
  });

  ipcMain.handle('settings:reset', () => storage.resetSettings());

  ipcMain.handle('storage:stats', () => storage.getStorageStats());

  ipcMain.handle('storage:clearAll', () => {
    const res = storage.clearAllData();
    try {
      if (app.isPackaged) {
        app.setLoginItemSettings({ openAtLogin: false });
      }
    } catch {
      // ignore
    }
    return res;
  });

  // ---- History ----
  ipcMain.handle('history:get', () => storage.getHistory());

  ipcMain.handle('history:save', (_event, item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid history item');
    }
    return storage.saveHistoryItem(item);
  });

  ipcMain.handle('history:delete', (_event, id) => {
    if (typeof id !== 'string' || !id) throw new Error('Invalid history ID');
    return storage.deleteHistoryItem(id);
  });

  ipcMain.handle('history:clear', () => storage.clearHistory());

  ipcMain.handle('history:addCategory', (_event, name) => storage.addCategory(name));
  ipcMain.handle('history:deleteCategory', (_event, name) => storage.deleteCategory(name));

  // ---- Branding Presets ----
  ipcMain.handle('branding:get', () => storage.getBranding());

  ipcMain.handle('branding:save', (_event, { kind, preset }) => {
    return storage.saveBrandingPreset(kind, preset);
  });

  ipcMain.handle('branding:delete', (_event, { kind, id }) => {
    return storage.deleteBrandingPreset(kind, id);
  });

  // ---- Native Dialogs ----
  ipcMain.handle('dialog:selectDirectory', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle('dialog:selectLogoImage', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Images (PNG, JPG)', extensions: ['png', 'jpg', 'jpeg'] }]
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };

    const filePath = res.filePaths[0];
    const stat = fs.statSync(filePath);
    if (stat.size > 10 * 1024 * 1024) {
      throw new Error('Logo image exceeds 10 MB limit');
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    const b64 = fs.readFileSync(filePath).toString('base64');
    return {
      canceled: false,
      fileName: path.basename(filePath),
      dataUrl: `data:${mime};base64,${b64}`
    };
  });

  ipcMain.handle('dialog:selectScanImage', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Images (PNG, JPG, WebP)', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };

    const filePath = res.filePaths[0];
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp'
    };
    const mime = mimeMap[ext] || 'image/png';
    const b64 = fs.readFileSync(filePath).toString('base64');
    return {
      canceled: false,
      fileName: path.basename(filePath),
      dataUrl: `data:${mime};base64,${b64}`
    };
  });

  // ---- Import CSV / Excel ----
  ipcMain.handle('bulk:importFile', async () => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [
        { name: 'Spreadsheets & CSV (*.csv, *.xlsx, *.xls)', extensions: ['csv', 'xlsx', 'xls'] },
        { name: 'CSV Files (*.csv)', extensions: ['csv'] },
        { name: 'Excel Files (*.xlsx, *.xls)', extensions: ['xlsx', 'xls'] }
      ]
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };
    const { importTabularFile } = getImporter();
    const imported = importTabularFile(res.filePaths[0]);
    return { canceled: false, ...imported };
  });

  // ---- Single Manual Export (Always opens native Save File dialog) ----
  ipcMain.handle('export:single', async (_event, payload) => {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid export payload');
    }
    const format = String(payload.format || 'png').toLowerCase();
    const ext = format === 'jpeg' ? 'jpg' : format;
    const filter = FORMAT_FILTERS[format];
    if (!filter) throw new Error(`Unsupported format: ${format}`);

    const { sanitizeFilename, writeSingleExport } = getExporter();
    const settings = storage.getSettings();
    const baseName = sanitizeFilename(payload.filename || 'qr-code');
    const defaultDir = settings.defaultExportDir && fs.existsSync(settings.defaultExportDir)
      ? settings.defaultExportDir
      : app.getPath('downloads');

    const win = getMainWindow();
    const saveRes = await dialog.showSaveDialog(win, {
      defaultPath: path.join(defaultDir, `${baseName}.${ext}`),
      filters: [filter]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { canceled: true };
    }

    const result = await writeSingleExport(saveRes.filePath, payload);
    return {
      canceled: false,
      filePath: saveRes.filePath,
      bytes: result.bytes
    };
  });

  // ---- Streaming ZIP Bulk Export ----
  ipcMain.handle('export:zipBegin', async (_event, { filename }) => {
    const { sanitizeFilename } = getExporter();
    const settings = storage.getSettings();
    const baseName = sanitizeFilename(filename || `qr-batch-${Date.now()}`);
    const defaultDir = settings.defaultExportDir && fs.existsSync(settings.defaultExportDir)
      ? settings.defaultExportDir
      : app.getPath('downloads');

    const win = getMainWindow();
    const saveRes = await dialog.showSaveDialog(win, {
      defaultPath: path.join(defaultDir, `${baseName}.zip`),
      filters: [FORMAT_FILTERS.zip]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { canceled: true };
    }

    const sessionId = getZipManager().begin(saveRes.filePath);
    return {
      canceled: false,
      sessionId,
      filePath: saveRes.filePath
    };
  });

  ipcMain.handle('export:zipAdd', async (_event, { sessionId, item }) => {
    return getZipManager().addFile(sessionId, item);
  });

  ipcMain.handle('export:zipFinish', async (_event, { sessionId }) => {
    return getZipManager().finish(sessionId);
  });

  ipcMain.handle('export:zipAbort', async (_event, { sessionId }) => {
    getZipManager().abort(sessionId);
    return { aborted: true };
  });

  // ---- App info ----
  ipcMain.handle('app:getInfo', () => ({
    name: 'QR Code Studio',
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform
  }));
}

module.exports = { registerIpcHandlers };
