import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { notify } from '../notifications.js';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatKeyCombo(e) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');
  const k = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return null;
  const label = k.length === 1 ? k.toUpperCase() : k;
  parts.push(label);
  return parts.join('+');
}

export async function renderSettings(container, ctx) {
  const s = ctx.settings;
  const stats = await window.qrStudio.getStorageStats();
  let recordingAction = null;

  const shortcutKeys = [
    'newQr',
    'saveHistory',
    'exportQr',
    'resetDesign',
    'navDashboard',
    'navCreator',
    'navBulk',
    'navScanner',
    'navHistory',
    'navSettings'
  ];

  const accentPresets = ['#2563EB', '#0284C7', '#0D9488', '#4F46E5', '#7C3AED', '#DC2626', '#0F172A'];

  container.innerHTML = `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">${t('settingsTitle')}</h1>
          <p class="page-subtitle">${t('settingsSubtitle')}</p>
        </div>
      </div>

      <div class="settings-grid">
        <!-- Appearance -->
        <div class="card">
          <div class="card-header"><span class="card-title">${t('setSecAppearance')}</span></div>
          <div class="card-body form-grid-1">
            <div class="form-grid">
              <div class="field">
                <label>${t('lblTheme')}</label>
                <select class="select" id="set-theme">
                  <option value="light" ${s.theme === 'light' ? 'selected' : ''}>${t('themeLight')}</option>
                  <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>${t('themeDark')}</option>
                </select>
              </div>
              <div class="field">
                <label>${t('lblDensity')}</label>
                <select class="select" id="set-density">
                  <option value="comfortable" ${s.uiDensity !== 'compact' ? 'selected' : ''}>${t('densityComfortable')}</option>
                  <option value="compact" ${s.uiDensity === 'compact' ? 'selected' : ''}>${t('densityCompact')}</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label>${t('lblAccentColor')}</label>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <input type="color" class="color-swatch" id="set-accent" value="${esc(s.accentColor || '#2563EB')}" />
                ${accentPresets.map((hex) => `
                  <button type="button" class="color-swatch" data-accent-pick="${hex}" style="background:${hex};width:26px;height:26px;" title="${hex}"></button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Language & Startup -->
        <div class="card">
          <div class="card-header"><span class="card-title">${t('setSecLanguage')} &amp; ${t('setSecStartup')}</span></div>
          <div class="card-body form-grid-1">
            <div class="field">
              <label>${t('lblLanguage')}</label>
              <select class="select" id="set-lang">
                <option value="th" ${s.language === 'th' ? 'selected' : ''}>ไทย (Thai)</option>
                <option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option>
              </select>
            </div>
            <label class="checkbox-row">
              <input type="checkbox" id="set-launch-win" ${s.launchWithWindows ? 'checked' : ''} />
              <span>${t('lblLaunchWindows')}</span>
            </label>
            <label class="checkbox-row">
              <input type="checkbox" id="set-remember-page" ${s.rememberLastPage ? 'checked' : ''} />
              <span>${t('lblRememberPage')}</span>
            </label>
          </div>
        </div>

        <!-- Export Defaults -->
        <div class="card">
          <div class="card-header"><span class="card-title">${t('setSecExport')}</span></div>
          <div class="card-body form-grid-1">
            <div class="field">
              <label>${t('lblDefaultExportDir')}</label>
              <div style="display:flex;gap:6px;">
                <input type="text" class="input" id="set-exp-dir" readonly value="${esc(s.defaultExportDir)}" placeholder="${esc(t('phDefaultExportDir'))}" />
                <button type="button" class="btn" id="set-browse-dir">${icon('folder', 'icon icon-sm')} <span>${t('btnBrowseFolder')}</span></button>
                <button type="button" class="btn btn-ghost" id="set-clear-dir">${t('btnClearFolder')}</button>
              </div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label>${t('lblDefaultExportFormat')}</label>
                <select class="select" id="set-exp-fmt">
                  <option value="png" ${s.defaultExportFormat === 'png' ? 'selected' : ''}>PNG</option>
                  <option value="jpg" ${s.defaultExportFormat === 'jpg' ? 'selected' : ''}>JPG</option>
                  <option value="svg" ${s.defaultExportFormat === 'svg' ? 'selected' : ''}>SVG</option>
                  <option value="pdf" ${s.defaultExportFormat === 'pdf' ? 'selected' : ''}>PDF</option>
                </select>
              </div>
              <div class="field">
                <label>${t('lblDefaultExportSize')}</label>
                <select class="select" id="set-exp-size">
                  <option value="512" ${Number(s.defaultExportSize) === 512 ? 'selected' : ''}>512 px</option>
                  <option value="1024" ${Number(s.defaultExportSize) === 1024 ? 'selected' : ''}>1024 px</option>
                  <option value="2048" ${Number(s.defaultExportSize) === 2048 ? 'selected' : ''}>2048 px</option>
                  <option value="4096" ${Number(s.defaultExportSize) === 4096 ? 'selected' : ''}>4096 px</option>
                </select>
              </div>
              <div class="field">
                <label>${t('lblDefaultJpgQuality')}</label>
                <input type="number" class="input" id="set-jpg-q" min="20" max="100" value="${s.defaultJpgQuality || 92}" />
              </div>
              <div class="field">
                <label>${t('lblDefaultPdfSize')}</label>
                <select class="select" id="set-pdf-size">
                  <option value="A4" ${s.defaultPdfPageSize === 'A4' ? 'selected' : ''}>A4</option>
                  <option value="A5" ${s.defaultPdfPageSize === 'A5' ? 'selected' : ''}>A5</option>
                  <option value="Letter" ${s.defaultPdfPageSize === 'Letter' ? 'selected' : ''}>Letter</option>
                  <option value="Legal" ${s.defaultPdfPageSize === 'Legal' ? 'selected' : ''}>Legal</option>
                  <option value="Square" ${s.defaultPdfPageSize === 'Square' ? 'selected' : ''}>Square</option>
                  <option value="Fit" ${s.defaultPdfPageSize === 'Fit' ? 'selected' : ''}>${t('pdfFit')}</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <!-- QR Defaults -->
        <div class="card">
          <div class="card-header"><span class="card-title">${t('setSecQrDefaults')}</span></div>
          <div class="card-body form-grid">
            <div class="field">
              <label>${t('lblDefaultQrSize')}</label>
              <input type="number" class="input" id="set-qr-size" min="160" max="520" step="10" value="${s.defaultQrSize || 320}" />
            </div>
            <div class="field">
              <label>${t('lblDefaultEc')}</label>
              <select class="select" id="set-qr-ec">
                <option value="L" ${s.defaultErrorCorrection === 'L' ? 'selected' : ''}>L (7%)</option>
                <option value="M" ${s.defaultErrorCorrection === 'M' ? 'selected' : ''}>M (15%)</option>
                <option value="Q" ${s.defaultErrorCorrection === 'Q' ? 'selected' : ''}>Q (25%)</option>
                <option value="H" ${s.defaultErrorCorrection === 'H' ? 'selected' : ''}>H (30%)</option>
              </select>
            </div>
            <div class="field form-span-2">
              <label>${t('lblDefaultMargin')}</label>
              <input type="number" class="input" id="set-qr-margin" min="0" max="10" value="${s.defaultMargin ?? 4}" />
            </div>
          </div>
        </div>

        <!-- Keyboard Shortcuts -->
        <div class="card">
          <div class="card-header">
            <span class="card-title">${t('setSecShortcuts')}</span>
            <button type="button" class="btn btn-sm btn-ghost" id="set-reset-sc">${t('btnResetShortcuts')}</button>
          </div>
          <div class="card-body">
            <div class="muted" style="font-size:12.5px;margin-bottom:8px;">${t('shortcutHint')}</div>
            ${shortcutKeys.map((k) => `
              <div class="shortcut-row">
                <span>${t(`sc_${k}`)}</span>
                <button type="button" class="shortcut-key-btn" data-sc-action="${k}">${esc(s.shortcuts[k] || '')}</button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Privacy & Local Data -->
        <div class="card">
          <div class="card-header"><span class="card-title">${t('setSecPrivacy')}</span></div>
          <div class="card-body form-grid-1">
            <div style="padding:10px 12px;border-radius:var(--radius-sm);background:var(--success-bg);border:1px solid var(--success-border);color:var(--success);font-size:12.5px;">
              ${t('privacyInfo')}
            </div>
            <div class="form-grid">
              <div class="val-metric">
                <div class="val-metric-label">${t('lblStoredHistory')}</div>
                <div class="val-metric-val">${stats.historyCount}</div>
              </div>
              <div class="val-metric">
                <div class="val-metric-label">${t('lblStoredPresets')}</div>
                <div class="val-metric-val">${stats.brandingCount}</div>
              </div>
              <div class="val-metric form-span-2">
                <div class="val-metric-label">${t('lblStorageSize')}</div>
                <div class="val-metric-val">${formatBytes(stats.totalBytes)}</div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button type="button" class="btn" id="set-clear-hist">${icon('trash', 'icon icon-sm')} <span>${t('btnClearHistory')}</span></button>
              <button type="button" class="btn btn-danger" id="set-clear-all">${icon('alert', 'icon icon-sm')} <span>${t('btnClearAllData')}</span></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const savePartial = async (partial, rerender = false) => {
    ctx.settings = await window.qrStudio.saveSettings(partial);
    ctx.applyAppearanceAndLang();
    notify({ type: 'success', message: t('toastSettingsSaved'), duration: 2200 });
    if (rerender) {
      ctx.renderSidebar();
      ctx.renderCurrentView();
    }
  };

  container.querySelector('#set-theme').addEventListener('change', (e) => savePartial({ theme: e.target.value }));
  container.querySelector('#set-density').addEventListener('change', (e) => savePartial({ uiDensity: e.target.value }));
  container.querySelector('#set-accent').addEventListener('input', (e) => savePartial({ accentColor: e.target.value }));
  container.querySelectorAll('[data-accent-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelector('#set-accent').value = btn.dataset.accentPick;
      savePartial({ accentColor: btn.dataset.accentPick });
    });
  });

  container.querySelector('#set-lang').addEventListener('change', (e) => savePartial({ language: e.target.value }, true));
  container.querySelector('#set-launch-win').addEventListener('change', (e) => savePartial({ launchWithWindows: e.target.checked }));
  container.querySelector('#set-remember-page').addEventListener('change', (e) => savePartial({ rememberLastPage: e.target.checked }));

  container.querySelector('#set-browse-dir').addEventListener('click', async () => {
    const res = await window.qrStudio.selectDirectory();
    if (!res.canceled && res.path) {
      container.querySelector('#set-exp-dir').value = res.path;
      await savePartial({ defaultExportDir: res.path });
    }
  });
  container.querySelector('#set-clear-dir').addEventListener('click', async () => {
    container.querySelector('#set-exp-dir').value = '';
    await savePartial({ defaultExportDir: '' });
  });

  container.querySelector('#set-exp-fmt').addEventListener('change', (e) => savePartial({ defaultExportFormat: e.target.value }));
  container.querySelector('#set-exp-size').addEventListener('change', (e) => savePartial({ defaultExportSize: Number(e.target.value) }));
  container.querySelector('#set-jpg-q').addEventListener('change', (e) => savePartial({ defaultJpgQuality: Math.max(20, Math.min(100, Number(e.target.value) || 92)) }));
  container.querySelector('#set-pdf-size').addEventListener('change', (e) => savePartial({ defaultPdfPageSize: e.target.value }));

  container.querySelector('#set-qr-size').addEventListener('change', (e) => savePartial({ defaultQrSize: Math.max(160, Math.min(520, Number(e.target.value) || 320)) }));
  container.querySelector('#set-qr-ec').addEventListener('change', (e) => savePartial({ defaultErrorCorrection: e.target.value }));
  container.querySelector('#set-qr-margin').addEventListener('change', (e) => savePartial({ defaultMargin: Math.max(0, Math.min(10, Number(e.target.value) || 4)) }));

  // Interactive shortcut recorder
  const onShortcutKey = async (e) => {
    if (!recordingAction) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      recordingAction = null;
      ctx.renderCurrentView();
      return;
    }
    const combo = formatKeyCombo(e);
    if (!combo) return;
    const nextShortcuts = { ...ctx.settings.shortcuts, [recordingAction]: combo };
    recordingAction = null;
    document.removeEventListener('keydown', onShortcutKey, true);
    await savePartial({ shortcuts: nextShortcuts }, true);
  };

  container.querySelectorAll('[data-sc-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      recordingAction = btn.dataset.scAction;
      container.querySelectorAll('[data-sc-action]').forEach((b) => b.classList.remove('recording'));
      btn.classList.add('recording');
      btn.textContent = t('pressShortcutNow');
      document.addEventListener('keydown', onShortcutKey, true);
    });
  });

  container.querySelector('#set-reset-sc').addEventListener('click', async () => {
    const fresh = await window.qrStudio.resetSettings();
    // Preserve non-shortcut settings while resetting only shortcuts
    await savePartial({ shortcuts: fresh.shortcuts }, true);
  });

  container.querySelector('#set-clear-hist').addEventListener('click', async () => {
    if (!window.confirm(t('confirmClearHistory'))) return;
    ctx.history = await window.qrStudio.clearHistory();
    notify({ type: 'info', message: t('toastClearedHistory') });
    ctx.renderCurrentView();
  });

  container.querySelector('#set-clear-all').addEventListener('click', async () => {
    if (!window.confirm(t('confirmClearAllData'))) return;
    const res = await window.qrStudio.clearAllData();
    ctx.settings = res.settings;
    ctx.history = res.history;
    ctx.branding = res.branding;
    ctx.applyAppearanceAndLang();
    notify({ type: 'info', message: t('toastAllDataCleared') });
    ctx.renderSidebar();
    ctx.renderCurrentView();
  });

  return () => {
    document.removeEventListener('keydown', onShortcutKey, true);
  };
}
