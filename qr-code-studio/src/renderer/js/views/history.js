import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { CONTENT_TYPES } from '../state.js';
import { renderQrToCanvas } from '../qr-renderer.js';
import { notify } from '../notifications.js';
import { openExportModal } from '../modal.js';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderHistory(container, ctx) {
  const filter = ctx.historyFilter;
  let thumbObserver = null;

  function renderUI() {
    const allItems = ctx.history.items || [];
    const categories = ctx.history.categories || ['ทั่วไป'];

    const filtered = allItems.filter((item) => {
      if (filter.type && item.type !== filter.type) return false;
      if (filter.category && item.category !== filter.category) return false;
      if (filter.favoritesOnly && !item.favorite) return false;
      if (filter.query) {
        const q = filter.query.toLowerCase();
        const hay = `${item.title} ${item.encodedData} ${item.category} ${item.type}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('historyTitle')}</h1>
            <p class="page-subtitle">${t('historySubtitle')}</p>
          </div>
          <div class="header-actions">
            <div style="display:flex;gap:6px;">
              <input type="text" class="input" id="hist-new-cat" placeholder="${esc(t('phNewCategory'))}" style="width:170px;" />
              <button type="button" class="btn" id="hist-add-cat">${icon('plus', 'icon icon-sm')} <span>${t('btnAddCategory')}</span></button>
            </div>
            <button type="button" class="btn btn-danger" id="hist-clear-all" ${allItems.length === 0 ? 'disabled' : ''}>
              ${icon('trash', 'icon icon-sm')} <span>${t('btnClearHistory')}</span>
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-body">
            <div class="history-filters">
              <input type="search" class="input" id="hist-search" placeholder="${esc(t('phSearchHistory'))}" value="${esc(filter.query)}" style="flex:1;min-width:220px;" />
              <select class="select" id="hist-type" style="width:180px;">
                <option value="">${t('filterAllTypes')}</option>
                ${CONTENT_TYPES.map((tp) => `<option value="${tp}" ${filter.type === tp ? 'selected' : ''}>${t(`type_${tp}`)}</option>`).join('')}
              </select>
              <select class="select" id="hist-cat" style="width:170px;">
                <option value="">${t('filterAllCategories')}</option>
                ${categories.map((c) => `<option value="${esc(c)}" ${filter.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
              <label class="checkbox-row">
                <input type="checkbox" id="hist-fav-only" ${filter.favoritesOnly ? 'checked' : ''} />
                <span>${t('filterFavoritesOnly')}</span>
              </label>
            </div>
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="card">
            <div class="card-body" style="padding:48px 20px;text-align:center;" class="muted">
              <div class="muted">${t('historyEmpty')}</div>
            </div>
          </div>
        ` : `
          <div class="history-grid">
            ${filtered.map((item) => {
              const dt = item.updatedAt ? new Date(item.updatedAt).toLocaleString() : '';
              return `
                <article class="history-card" data-hid="${item.id}">
                  <div class="history-card-top">
                    <div class="history-thumb"><canvas data-thumb="${item.id}"></canvas></div>
                    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
                        <div class="truncate" style="font-weight:700;font-size:14.5px;" title="${esc(item.title)}">${esc(item.title)}</div>
                        <button type="button" class="btn btn-ghost btn-icon" data-fav="${item.id}" style="color:${item.favorite ? '#F59E0B' : 'var(--text-muted)'};width:26px;height:26px;">
                          ${item.favorite ? icon('starFilled', 'icon icon-sm') : icon('star', 'icon icon-sm')}
                        </button>
                      </div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <span class="badge badge-info">${t(`type_${item.type}`)}</span>
                        <span class="badge badge-neutral">${esc(item.category)}</span>
                      </div>
                      <div class="truncate muted mono" style="font-size:11.5px;margin-top:2px;" title="${esc(item.encodedData)}">${esc(item.encodedData)}</div>
                      <div class="muted" style="font-size:11px;">${esc(dt)}</div>
                    </div>
                  </div>

                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:8px;border-top:1px solid var(--border);">
                    <button type="button" class="btn btn-soft btn-sm" data-edit="${item.id}">
                      ${icon('edit', 'icon icon-sm')} <span>${t('btnEditRecreate')}</span>
                    </button>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="btn btn-sm btn-ghost btn-icon" data-export="${item.id}" title="${t('btnExportQr')}">${icon('download', 'icon icon-sm')}</button>
                      <button type="button" class="btn btn-sm btn-ghost btn-icon" data-del="${item.id}" title="${t('btnDelete')}">${icon('trash', 'icon icon-sm')}</button>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    // Lazily render compact thumbnails only when visible in viewport
    if (thumbObserver) thumbObserver.disconnect();
    const itemMap = new Map(filtered.map((it) => [it.id, it]));
    thumbObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const cvs = entry.target;
        thumbObserver.unobserve(cvs);
        const item = itemMap.get(cvs.dataset.thumb);
        if (item && item.encodedData) {
          renderQrToCanvas(cvs, item.encodedData, item.design, { size: 96, dpr: 1 }).catch(() => {});
        }
      }
    }, { rootMargin: '120px' });

    container.querySelectorAll('canvas[data-thumb]').forEach((cvs) => thumbObserver.observe(cvs));

    bindEvents();
  }

  function bindEvents() {
    container.querySelector('#hist-search').addEventListener('input', (e) => {
      filter.query = e.target.value;
      renderUI();
    });
    container.querySelector('#hist-type').addEventListener('change', (e) => {
      filter.type = e.target.value;
      renderUI();
    });
    container.querySelector('#hist-cat').addEventListener('change', (e) => {
      filter.category = e.target.value;
      renderUI();
    });
    container.querySelector('#hist-fav-only').addEventListener('change', (e) => {
      filter.favoritesOnly = e.target.checked;
      renderUI();
    });

    container.querySelector('#hist-add-cat').addEventListener('click', async () => {
      const inp = container.querySelector('#hist-new-cat');
      const name = (inp.value || '').trim();
      if (!name) return;
      await window.qrStudio.addCategory(name);
      ctx.history = await window.qrStudio.getHistory();
      renderUI();
    });

    container.querySelector('#hist-clear-all').addEventListener('click', async () => {
      if (!window.confirm(t('confirmClearHistory'))) return;
      ctx.history = await window.qrStudio.clearHistory();
      notify({ type: 'info', message: t('toastClearedHistory') });
      renderUI();
    });

    container.querySelectorAll('[data-fav]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = ctx.history.items.find((x) => x.id === btn.dataset.fav);
        if (!item) return;
        await window.qrStudio.saveHistoryItem({ ...item, favorite: !item.favorite });
        ctx.history = await window.qrStudio.getHistory();
        renderUI();
      });
    });

    container.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = ctx.history.items.find((x) => x.id === btn.dataset.edit);
        if (item) ctx.loadHistoryItemIntoCreator(item);
      });
    });

    container.querySelectorAll('[data-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = ctx.history.items.find((x) => x.id === btn.dataset.export);
        if (!item) return;
        openExportModal({
          encodedData: item.encodedData,
          design: item.design,
          suggestedFilename: item.title || 'qr-code',
          settings: ctx.settings
        });
      });
    });

    container.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(t('confirmDeleteHistory'))) return;
        ctx.history = await window.qrStudio.deleteHistoryItem(btn.dataset.del);
        notify({ type: 'info', message: t('toastDeletedHistory') });
        renderUI();
      });
    });
  }

  renderUI();

  return () => {
    if (thumbObserver) {
      thumbObserver.disconnect();
      thumbObserver = null;
    }
    container.querySelectorAll('canvas[data-thumb]').forEach((c) => {
      c.width = 0;
      c.height = 0;
    });
  };
}
