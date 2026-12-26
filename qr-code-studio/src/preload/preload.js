const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('qrStudio', {
  // App metadata
  getAppInfo: () => ipcRenderer.invoke('app:getInfo'),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),

  // Local storage management
  getStorageStats: () => ipcRenderer.invoke('storage:stats'),
  clearAllData: () => ipcRenderer.invoke('storage:clearAll'),

  // History
  getHistory: () => ipcRenderer.invoke('history:get'),
  saveHistoryItem: (item) => ipcRenderer.invoke('history:save', item),
  deleteHistoryItem: (id) => ipcRenderer.invoke('history:delete', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  addCategory: (name) => ipcRenderer.invoke('history:addCategory', name),
  deleteCategory: (name) => ipcRenderer.invoke('history:deleteCategory', name),

  // Branding presets (user-created custom configurations)
  getBranding: () => ipcRenderer.invoke('branding:get'),
  saveBrandingPreset: (kind, preset) => ipcRenderer.invoke('branding:save', { kind, preset }),
  deleteBrandingPreset: (kind, id) => ipcRenderer.invoke('branding:delete', { kind, id }),

  // Native file/directory pickers
  selectDirectory: () => ipcRenderer.invoke('dialog:selectDirectory'),
  selectLogoImage: () => ipcRenderer.invoke('dialog:selectLogoImage'),
  selectScanImage: () => ipcRenderer.invoke('dialog:selectScanImage'),

  // Bulk import (CSV / Excel)
  importBulkFile: () => ipcRenderer.invoke('bulk:importFile'),

  // Manual file exports (always opens native Save dialog)
  exportSingle: (payload) => ipcRenderer.invoke('export:single', payload),

  // Streaming ZIP export for bulk batches
  zipBegin: (filename) => ipcRenderer.invoke('export:zipBegin', { filename }),
  zipAdd: (sessionId, item) => ipcRenderer.invoke('export:zipAdd', { sessionId, item }),
  zipFinish: (sessionId) => ipcRenderer.invoke('export:zipFinish', { sessionId }),
  zipAbort: (sessionId) => ipcRenderer.invoke('export:zipAbort', { sessionId })
});
