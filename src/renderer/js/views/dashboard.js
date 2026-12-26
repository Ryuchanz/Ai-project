import { t } from '../i18n.js';
import { icon } from '../icons.js';

export function renderDashboard(container, ctx) {
  container.innerHTML = `
    <div class="page-container">
      <section class="dash-hero">
        <div>
          <h1>${t('dashTitle')}</h1>
          <p>${t('dashSubtitle')}</p>
        </div>
        <button type="button" class="btn btn-primary btn-lg" id="dash-create-primary">
          ${icon('plus')}
          <span>${t('dashCreateBtn')}</span>
        </button>
      </section>

      <section class="dash-grid" aria-label="Quick Access">
        <button type="button" class="quick-card" data-nav="creator">
          <div class="quick-card-icon">${icon('qr', 'icon icon-lg')}</div>
          <div class="quick-card-title">${t('dashQuickCreatorTitle')}</div>
          <div class="quick-card-desc">${t('dashQuickCreatorDesc')}</div>
        </button>

        <button type="button" class="quick-card" data-nav="bulk">
          <div class="quick-card-icon">${icon('bulk', 'icon icon-lg')}</div>
          <div class="quick-card-title">${t('dashQuickBulkTitle')}</div>
          <div class="quick-card-desc">${t('dashQuickBulkDesc')}</div>
        </button>

        <button type="button" class="quick-card" data-nav="history">
          <div class="quick-card-icon">${icon('history', 'icon icon-lg')}</div>
          <div class="quick-card-title">${t('dashQuickHistoryTitle')}</div>
          <div class="quick-card-desc">${t('dashQuickHistoryDesc')}</div>
        </button>

        <button type="button" class="quick-card" data-nav="scanner">
          <div class="quick-card-icon">${icon('scan', 'icon icon-lg')}</div>
          <div class="quick-card-title">${t('dashQuickScannerTitle')}</div>
          <div class="quick-card-desc">${t('dashQuickScannerDesc')}</div>
        </button>

        <button type="button" class="quick-card" data-nav="settings">
          <div class="quick-card-icon">${icon('settings', 'icon icon-lg')}</div>
          <div class="quick-card-title">${t('dashQuickSettingsTitle')}</div>
          <div class="quick-card-desc">${t('dashQuickSettingsDesc')}</div>
        </button>
      </section>
    </div>
  `;

  container.querySelector('#dash-create-primary').addEventListener('click', () => {
    ctx.startNewQr();
  });

  container.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => {
      ctx.navigate(el.dataset.nav);
    });
  });
}
