const fs = require('fs');
const path = require('path');

const DEFAULT_SHORTCUTS = {
  newQr: 'Ctrl+N',
  saveHistory: 'Ctrl+S',
  exportQr: 'Ctrl+E',
  resetDesign: 'Ctrl+Shift+R',
  navDashboard: 'Ctrl+1',
  navCreator: 'Ctrl+2',
  navBulk: 'Ctrl+3',
  navScanner: 'Ctrl+4',
  navHistory: 'Ctrl+5',
  navSettings: 'Ctrl+6'
};

const DEFAULT_SETTINGS = {
  language: 'th',
  theme: 'light',
  accentColor: '#2563EB',
  uiDensity: 'comfortable',
  launchWithWindows: false,
  rememberLastPage: true,
  lastPage: 'dashboard',
  defaultExportDir: '',
  defaultExportFormat: 'png',
  defaultExportSize: 1024,
  defaultJpgQuality: 92,
  defaultPdfPageSize: 'A4',
  defaultQrSize: 320,
  defaultErrorCorrection: 'M',
  defaultMargin: 4,
  shortcuts: { ...DEFAULT_SHORTCUTS }
};

const DEFAULT_HISTORY = {
  items: [],
  categories: ['ทั่วไป', 'งาน', 'การตลาด', 'ส่วนตัว']
};

const DEFAULT_BRANDING = {
  palettes: [],
  styles: [],
  frames: [],
  logos: []
};

class LocalStorage {
  constructor(userDataPath) {
    this.baseDir = path.join(userDataPath, 'qr-studio-data');
    fs.mkdirSync(this.baseDir, { recursive: true });
    this.settingsPath = path.join(this.baseDir, 'settings.json');
    this.historyPath = path.join(this.baseDir, 'history.json');
    this.brandingPath = path.join(this.baseDir, 'branding.json');
  }

  _readJson(filePath, fallback) {
    try {
      if (!fs.existsSync(filePath)) {
        return JSON.parse(JSON.stringify(fallback));
      }
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed;
    } catch (err) {
      console.error(`[storage] Failed reading ${filePath}:`, err.message);
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  _writeJsonAtomic(filePath, data) {
    fs.mkdirSync(this.baseDir, { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  }

  // Settings
  getSettings() {
    const stored = this._readJson(this.settingsPath, DEFAULT_SETTINGS);
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      shortcuts: {
        ...DEFAULT_SHORTCUTS,
        ...(stored && stored.shortcuts ? stored.shortcuts : {})
      }
    };
  }

  saveSettings(partial) {
    const current = this.getSettings();
    const next = {
      ...current,
      ...partial,
      shortcuts: {
        ...current.shortcuts,
        ...(partial && partial.shortcuts ? partial.shortcuts : {})
      }
    };
    this._writeJsonAtomic(this.settingsPath, next);
    return next;
  }

  resetSettings() {
    const fresh = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    this._writeJsonAtomic(this.settingsPath, fresh);
    return fresh;
  }

  // History
  getHistory() {
    const data = this._readJson(this.historyPath, DEFAULT_HISTORY);
    if (!Array.isArray(data.items)) data.items = [];
    if (!Array.isArray(data.categories)) data.categories = [...DEFAULT_HISTORY.categories];
    return data;
  }

  saveHistoryItem(item) {
    const data = this.getHistory();
    const now = new Date().toISOString();
    const idx = item.id ? data.items.findIndex((x) => x.id === item.id) : -1;

    if (idx >= 0) {
      data.items[idx] = {
        ...data.items[idx],
        ...item,
        updatedAt: now
      };
      this._writeJsonAtomic(this.historyPath, data);
      return data.items[idx];
    }

    const created = {
      id: item.id || `qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      title: String(item.title || 'Untitled QR').slice(0, 120),
      type: String(item.type || 'url'),
      contentFields: item.contentFields || {},
      encodedData: String(item.encodedData || ''),
      design: item.design || {},
      category: String(item.category || data.categories[0] || 'ทั่วไป'),
      favorite: Boolean(item.favorite),
      createdAt: now,
      updatedAt: now
    };
    data.items.unshift(created);
    if (created.category && !data.categories.includes(created.category)) {
      data.categories.push(created.category);
    }
    this._writeJsonAtomic(this.historyPath, data);
    return created;
  }

  deleteHistoryItem(id) {
    const data = this.getHistory();
    data.items = data.items.filter((x) => x.id !== id);
    this._writeJsonAtomic(this.historyPath, data);
    return data;
  }

  clearHistory() {
    const current = this.getHistory();
    const cleared = {
      items: [],
      categories: current.categories.length ? current.categories : [...DEFAULT_HISTORY.categories]
    };
    this._writeJsonAtomic(this.historyPath, cleared);
    return cleared;
  }

  addCategory(name) {
    const clean = String(name || '').trim().slice(0, 50);
    const data = this.getHistory();
    if (clean && !data.categories.includes(clean)) {
      data.categories.push(clean);
      this._writeJsonAtomic(this.historyPath, data);
    }
    return data.categories;
  }

  deleteCategory(name) {
    const data = this.getHistory();
    data.categories = data.categories.filter((c) => c !== name);
    if (data.categories.length === 0) {
      data.categories = ['ทั่วไป'];
    }
    const fallback = data.categories[0];
    data.items = data.items.map((item) => (
      item.category === name ? { ...item, category: fallback } : item
    ));
    this._writeJsonAtomic(this.historyPath, data);
    return data;
  }

  // Branding presets (user-created only, zero built-in templates)
  getBranding() {
    const data = this._readJson(this.brandingPath, DEFAULT_BRANDING);
    return {
      palettes: Array.isArray(data.palettes) ? data.palettes : [],
      styles: Array.isArray(data.styles) ? data.styles : [],
      frames: Array.isArray(data.frames) ? data.frames : [],
      logos: Array.isArray(data.logos) ? data.logos : []
    };
  }

  saveBrandingPreset(kind, preset) {
    const validKinds = ['palettes', 'styles', 'frames', 'logos'];
    if (!validKinds.includes(kind)) {
      throw new Error(`Invalid branding preset kind: ${kind}`);
    }
    const data = this.getBranding();
    const record = {
      id: preset.id || `br_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: String(preset.name || 'Custom Preset').trim().slice(0, 80),
      config: preset.config || {},
      createdAt: new Date().toISOString()
    };
    const idx = data[kind].findIndex((x) => x.id === record.id);
    if (idx >= 0) {
      data[kind][idx] = record;
    } else {
      data[kind].unshift(record);
    }
    this._writeJsonAtomic(this.brandingPath, data);
    return data;
  }

  deleteBrandingPreset(kind, id) {
    const validKinds = ['palettes', 'styles', 'frames', 'logos'];
    if (!validKinds.includes(kind)) {
      throw new Error(`Invalid branding preset kind: ${kind}`);
    }
    const data = this.getBranding();
    data[kind] = data[kind].filter((x) => x.id !== id);
    this._writeJsonAtomic(this.brandingPath, data);
    return data;
  }

  // Clear all local application data
  clearAllData() {
    const settings = this.resetSettings();
    const history = JSON.parse(JSON.stringify(DEFAULT_HISTORY));
    const branding = JSON.parse(JSON.stringify(DEFAULT_BRANDING));
    this._writeJsonAtomic(this.historyPath, history);
    this._writeJsonAtomic(this.brandingPath, branding);
    return { settings, history, branding };
  }

  getStorageStats() {
    const history = this.getHistory();
    const branding = this.getBranding();
    let totalBytes = 0;
    for (const p of [this.settingsPath, this.historyPath, this.brandingPath]) {
      try {
        if (fs.existsSync(p)) totalBytes += fs.statSync(p).size;
      } catch {
        // ignore
      }
    }
    return {
      historyCount: history.items.length,
      brandingCount:
        branding.palettes.length +
        branding.styles.length +
        branding.frames.length +
        branding.logos.length,
      totalBytes,
      dataDir: this.baseDir
    };
  }
}

module.exports = {
  LocalStorage,
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS
};
