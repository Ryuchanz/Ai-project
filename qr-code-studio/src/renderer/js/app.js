import { setLanguage, t } from './i18n.js';
import { icon } from './icons.js';
import { createDefaultContentFields, createDefaultDesign, mergeDesignWithDefaults, deepClone } from './state.js';
import { renderDashboard } from './views/dashboard.js';
import { renderCreator } from './views/creator.js';
import { renderBulk } from './views/bulk.js';
import { renderScanner } from './views/scanner.js';
import { renderHistory } from './views/history.js';
import { renderSettings } from './views/settings.js';

function darkenHex(hex, amount = 0.14) {
  const clean = String(hex || '#2563EB').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = Math.max(0, Math.round((parseInt(full.slice(0, 2), 16) || 0) * (1 - amount)));
  const g = Math.max(0, Math.round((parseInt(full.slice(2, 4), 16) || 0) * (1 - amount)));
  const b = Math.max(0, Math.round((parseInt(full.slice(4, 6), 16) || 0) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function hexAlpha(hex, alpha) {
  const clean = String(hex || '#2563EB').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 37;
  const g = parseInt(full.slice(2, 4), 16) || 99;
  const b = parseInt(full.slice(4, 6), 16) || 235;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function eventMatchesShortcut(e, comboStr) {
  if (!comboStr) return false;
  const parts = comboStr.split('+').map((p) => p.trim().toLowerCase());
  const needCtrl = parts.includes('ctrl');
  const needShift = parts.includes('shift');
  const needAlt = parts.includes('alt');
  const mainKey = parts.find((p) => !['ctrl', 'shift', 'alt'].includes(p));
  if (!mainKey) return false;

  const hasCtrl = e.ctrlKey || e.metaKey;
  if (hasCtrl !== needCtrl || e.shiftKey !== needShift || e.altKey !== needAlt) {
    return false;
  }
  return e.key.toLowerCase() === mainKey;
}

async function bootstrap() {
  const [settings, history, branding, appInfo] = await Promise.all([
    window.qrStudio.getSettings(),
    window.qrStudio.getHistory(),
    window.qrStudio.getBranding(),
    window.qrStudio.getAppInfo()
  ]);

  let currentView = settings.rememberLastPage && settings.lastPage ? settings.lastPage : 'dashboard';
  let currentUnmount = null;

  const ctx = {
    settings,
    history,
    branding,
    appInfo,
    activeViewActions: {},
    creatorState: {
      activeTab: 'content',
      type: 'url',
      title: '',
      category: (history.categories && history.categories[0]) || 'ทั่วไป',
      editingHistoryId: null,
      contentFields: createDefaultContentFields(),
      design: createDefaultDesign(settings)
    },
    bulkState: {
      rows: [],
      exportFormat: settings.defaultExportFormat || 'png',
      exportSize: Number(settings.defaultExportSize) || 1024,
      processing: false,
      progressPct: 0,
      progressText: ''
    },
    historyFilter: {
      query: '',
      type: '',
      category: '',
      favoritesOnly: false
    },

    applyAppearanceAndLang() {
      setLanguage(ctx.settings.language || 'th');
      const root = document.documentElement;
      root.setAttribute('data-theme', ctx.settings.theme === 'dark' ? 'dark' : 'light');
      root.setAttribute('data-density', ctx.settings.uiDensity === 'compact' ? 'compact' : 'comfortable');

      const accent = ctx.settings.accentColor || '#2563EB';
      root.style.setProperty('--accent', accent);
      root.style.setProperty('--accent-hover', darkenHex(accent, 0.14));
      root.style.setProperty('--accent-soft', hexAlpha(accent, 0.11));
      root.style.setProperty('--accent-border', hexAlpha(accent, 0.3));
    },

    renderSidebar() {
      const sidebar = document.getElementById('sidebar');
      const navItems = [
        { id: 'dashboard', icon: 'home', label: t('navDashboard') },
        { id: 'creator', icon: 'qr', label: t('navCreator') },
        { id: 'bulk', icon: 'bulk', label: t('navBulk') },
        { id: 'scanner', icon: 'scan', label: t('navScanner') },
        { id: 'history', icon: 'history', label: t('navHistory') },
        { id: 'settings', icon: 'settings', label: t('navSettings') }
      ];

      sidebar.innerHTML = `
        <div class="brand-header">
          <div class="brand-mark">${icon('logo')}</div>
          <div style="min-width:0;">
            <div class="brand-title">${t('appName')}</div>
            <div class="brand-sub truncate">v${ctx.appInfo.version || '1.0.0'}</div>
          </div>
        </div>
        <nav class="nav-list">
          ${navItems.map((item) => `
            <button type="button" class="nav-item ${currentView === item.id ? 'active' : ''}" data-view="${item.id}">
              ${icon(item.icon)}
              <span>${item.label}</span>
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-footer">
          <div class="offline-pill">
            <span class="offline-dot"></span>
            <span>${t('offlineBadge')}</span>
          </div>
        </div>
      `;

      sidebar.querySelectorAll('[data-view]').forEach((btn) => {
        btn.addEventListener('click', () => ctx.navigate(btn.dataset.view));
      });
    },

    renderCurrentView() {
      if (typeof currentUnmount === 'function') {
        try { currentUnmount(); } catch { /* ignore */ }
        currentUnmount = null;
      }
      ctx.activeViewActions = {};
      const main = document.getElementById('main-content');
      main.scrollTop = 0;

      const viewMap = {
        dashboard: renderDashboard,
        creator: renderCreator,
        bulk: renderBulk,
        scanner: renderScanner,
        history: renderHistory,
        settings: renderSettings
      };
      const renderer = viewMap[currentView] || renderDashboard;
      const maybeUnmount = renderer(main, ctx);
      if (typeof maybeUnmount === 'function') {
        currentUnmount = maybeUnmount;
      } else if (maybeUnmount && typeof maybeUnmount.then === 'function') {
        maybeUnmount.then((fn) => {
          if (typeof fn === 'function') currentUnmount = fn;
        });
      }
    },

    navigate(viewId) {
      if (!['dashboard', 'creator', 'bulk', 'scanner', 'history', 'settings'].includes(viewId)) {
        viewId = 'dashboard';
      }
      currentView = viewId;
      ctx.renderSidebar();
      ctx.renderCurrentView();
      if (ctx.settings.rememberLastPage) {
        window.qrStudio.saveSettings({ lastPage: viewId }).then((updated) => {
          ctx.settings = updated;
        }).catch(() => {});
      }
    },

    startNewQr() {
      ctx.creatorState = {
        activeTab: 'content',
        type: 'url',
        title: '',
        category: (ctx.history.categories && ctx.history.categories[0]) || 'ทั่วไป',
        editingHistoryId: null,
        contentFields: createDefaultContentFields(),
        design: createDefaultDesign(ctx.settings)
      };
      ctx.navigate('creator');
    },

    loadHistoryItemIntoCreator(item) {
      const fields = createDefaultContentFields();
      if (item.type && item.contentFields) {
        fields[item.type] = { ...fields[item.type], ...deepClone(item.contentFields) };
      }
      ctx.creatorState = {
        activeTab: 'content',
        type: item.type || 'url',
        title: item.title || '',
        category: item.category || (ctx.history.categories && ctx.history.categories[0]) || 'ทั่วไป',
        editingHistoryId: item.id,
        contentFields: fields,
        design: mergeDesignWithDefaults(item.design, ctx.settings)
      };
      ctx.navigate('creator');
    },

    loadScannedIntoCreator(raw, detected) {
      const fields = createDefaultContentFields();
      const targetType = detected.type === 'url' || detected.type === 'social' ? 'url' : 'text';
      if (targetType === 'url') {
        fields.url.url = raw;
      } else {
        fields.text.text = raw;
      }
      ctx.creatorState = {
        activeTab: 'content',
        type: targetType,
        title: raw.slice(0, 48),
        category: (ctx.history.categories && ctx.history.categories[0]) || 'ทั่วไป',
        editingHistoryId: null,
        contentFields: fields,
        design: createDefaultDesign(ctx.settings)
      };
      ctx.navigate('creator');
    }
  };

  // Global customizable keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
    // Allow Ctrl-modified shortcuts even while typing, ignore bare keys while typing
    if (isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) return;

    const sc = ctx.settings.shortcuts || {};
    if (eventMatchesShortcut(e, sc.newQr)) {
      e.preventDefault();
      ctx.startNewQr();
    } else if (eventMatchesShortcut(e, sc.saveHistory) && ctx.activeViewActions.saveHistory) {
      e.preventDefault();
      ctx.activeViewActions.saveHistory();
    } else if (eventMatchesShortcut(e, sc.exportQr) && ctx.activeViewActions.exportQr) {
      e.preventDefault();
      ctx.activeViewActions.exportQr();
    } else if (eventMatchesShortcut(e, sc.resetDesign) && ctx.activeViewActions.resetDesign) {
      e.preventDefault();
      ctx.activeViewActions.resetDesign();
    } else if (eventMatchesShortcut(e, sc.navDashboard)) {
      e.preventDefault();
      ctx.navigate('dashboard');
    } else if (eventMatchesShortcut(e, sc.navCreator)) {
      e.preventDefault();
      ctx.navigate('creator');
    } else if (eventMatchesShortcut(e, sc.navBulk)) {
      e.preventDefault();
      ctx.navigate('bulk');
    } else if (eventMatchesShortcut(e, sc.navScanner)) {
      e.preventDefault();
      ctx.navigate('scanner');
    } else if (eventMatchesShortcut(e, sc.navHistory)) {
      e.preventDefault();
      ctx.navigate('history');
    } else if (eventMatchesShortcut(e, sc.navSettings)) {
      e.preventDefault();
      ctx.navigate('settings');
    }
  });

  ctx.applyAppearanceAndLang();
  ctx.renderSidebar();
  ctx.renderCurrentView();
}

bootstrap().catch((err) => {
  console.error('[app] Fatal bootstrap error:', err);
  document.body.innerHTML = `<div style="padding:32px;font-family:Segoe UI,sans-serif;color:#DC2626;"><h2>Failed to initialize QR Code Studio</h2><pre>${String(err.stack || err)}</pre></div>`;
});
