import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { deepClone, mergeDesignWithDefaults } from '../state.js';
import { detectDecodedContent } from '../qr-encoder.js';
import { createQrMatrix, renderQrToCanvas } from '../qr-renderer.js';
import { notify, notifyProgress } from '../notifications.js';
import { openModal, openExportModal, generateExportPayload } from '../modal.js';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function defaultSlug(text, idx) {
  const s = String(text || '')
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || `qr-${idx + 1}`;
}

export function renderBulk(container, ctx) {
  const bState = ctx.bulkState;
  let cancelRequested = false;

  function makeRow(data, filename = '', idx = bState.rows.length) {
    const cleanData = String(data || '').trim();
    const detected = detectDecodedContent(cleanData);
    const valid = cleanData.length > 0 && cleanData.length <= 2900;
    return {
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      selected: true,
      data: cleanData,
      type: detected.type,
      filename: String(filename || '').trim() || defaultSlug(cleanData, idx),
      status: valid ? 'pending' : 'invalid',
      error: valid ? '' : (cleanData ? t('errTextTooLong') : t('errTextRequired')),
      customDesign: null
    };
  }

  function revalidateRow(row) {
    const clean = String(row.data || '').trim();
    row.type = detectDecodedContent(clean).type;
    if (!clean) {
      row.status = 'invalid';
      row.error = t('errTextRequired');
    } else if (clean.length > 2900) {
      row.status = 'invalid';
      row.error = t('errTextTooLong');
    } else {
      row.status = 'pending';
      row.error = '';
    }
  }

  function getRowDesign(row) {
    return row.customDesign ? row.customDesign : ctx.creatorState.design;
  }

  function renderUI() {
    const selectedRows = bState.rows.filter((r) => r.selected);
    const allSelected = bState.rows.length > 0 && selectedRows.length === bState.rows.length;
    const savedStyles = ctx.branding.styles || [];

    container.innerHTML = `
      <div class="page-container">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('bulkTitle')}</h1>
            <p class="page-subtitle">${t('bulkSubtitle')}</p>
          </div>
          <div class="header-actions">
            <button type="button" class="btn btn-primary" id="bulk-paste-btn">
              ${icon('plus')} <span>${t('btnBulkPaste')}</span>
            </button>
            <button type="button" class="btn" id="bulk-import-btn">
              ${icon('upload')} <span>${t('btnBulkImport')}</span>
            </button>
            <button type="button" class="btn" id="bulk-add-row">
              ${icon('plus')} <span>${t('btnBulkAddRow')}</span>
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="bulk-toolbar" style="width:100%;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="badge badge-info">${t('bulkSelectedCount', { selected: selectedRows.length, total: bState.rows.length })}</span>
                <button type="button" class="btn btn-sm" id="bulk-apply-main" ${selectedRows.length === 0 ? 'disabled' : ''}>${t('btnBulkApplyDesignAll')}</button>
                ${savedStyles.length > 0 ? `
                  <select class="select" id="bulk-preset-sel" style="width:auto;padding:5px 9px;font-size:12.5px;">
                    <option value="">${t('btnBulkApplyPreset')}</option>
                    ${savedStyles.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
                  </select>
                ` : ''}
                <button type="button" class="btn btn-sm" id="bulk-remove-dup" ${bState.rows.length < 2 ? 'disabled' : ''}>${t('btnBulkRemoveDup')}</button>
                <button type="button" class="btn btn-sm btn-danger" id="bulk-clear" ${bState.rows.length === 0 ? 'disabled' : ''}>${t('btnBulkClearAll')}</button>
              </div>

              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="muted" style="font-size:12.5px;">${t('bulkExportFormatLbl')}</span>
                <select class="select" id="bulk-zip-fmt" style="width:auto;padding:5px 8px;font-size:12.5px;">
                  <option value="png" ${bState.exportFormat === 'png' ? 'selected' : ''}>PNG</option>
                  <option value="jpg" ${bState.exportFormat === 'jpg' ? 'selected' : ''}>JPG</option>
                  <option value="svg" ${bState.exportFormat === 'svg' ? 'selected' : ''}>SVG</option>
                  <option value="pdf" ${bState.exportFormat === 'pdf' ? 'selected' : ''}>PDF</option>
                </select>
                <span class="muted" style="font-size:12.5px;">${t('bulkExportSizeLbl')}</span>
                <select class="select" id="bulk-zip-size" style="width:auto;padding:5px 8px;font-size:12.5px;">
                  <option value="512" ${bState.exportSize === 512 ? 'selected' : ''}>512px</option>
                  <option value="1024" ${bState.exportSize === 1024 ? 'selected' : ''}>1024px</option>
                  <option value="2048" ${bState.exportSize === 2048 ? 'selected' : ''}>2048px</option>
                </select>

                ${bState.processing ? `
                  <button type="button" class="btn btn-danger" id="bulk-cancel-gen">${t('btnBulkCancelGen')}</button>
                ` : `
                  <button type="button" class="btn btn-soft" id="bulk-gen-btn" ${selectedRows.length === 0 ? 'disabled' : ''}>
                    ${icon('check')} <span>${t('btnBulkGenerate')}</span>
                  </button>
                  <button type="button" class="btn btn-primary" id="bulk-zip-btn" ${selectedRows.length === 0 ? 'disabled' : ''}>
                    ${icon('zip')} <span>${t('btnBulkExportZip')}</span>
                  </button>
                `}
              </div>
            </div>
          </div>

          <div id="bulk-progress-bar-wrap" class="${bState.processing ? '' : 'hidden'}" style="padding:10px 18px;border-bottom:1px solid var(--border);background:var(--bg-subtle);">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;margin-bottom:5px;">
              <span id="bulk-progress-label">${bState.progressText || ''}</span>
              <span id="bulk-progress-pct">${bState.progressPct || 0}%</span>
            </div>
            <div class="progress-track"><div class="progress-fill" id="bulk-progress-fill" style="width:${bState.progressPct || 0}%"></div></div>
          </div>

          <div class="bulk-table-wrap">
            ${bState.rows.length === 0 ? `
              <div style="padding:52px 24px;text-align:center;" class="muted">${t('bulkEmpty')}</div>
            ` : `
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width:38px;"><input type="checkbox" id="bulk-check-all" ${allSelected ? 'checked' : ''} /></th>
                    <th style="width:46px;">${t('bulkColIndex')}</th>
                    <th style="width:110px;">${t('bulkColStatus')}</th>
                    <th style="width:110px;">${t('bulkColType')}</th>
                    <th>${t('bulkColData')}</th>
                    <th style="width:210px;">${t('bulkColFilename')}</th>
                    <th style="width:105px;">${t('bulkColDesign')}</th>
                    <th style="width:170px;">${t('bulkColActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  ${bState.rows.map((row, idx) => {
                    const badgeCls = row.status === 'ready'
                      ? 'badge-success'
                      : (row.status === 'error' || row.status === 'invalid')
                        ? 'badge-danger'
                        : 'badge-neutral';
                    const statusLbl = t(`bulkStatus${row.status.charAt(0).toUpperCase() + row.status.slice(1)}`);
                    return `
                      <tr data-row-id="${row.id}">
                        <td><input type="checkbox" data-row-sel="${row.id}" ${row.selected ? 'checked' : ''} /></td>
                        <td class="muted">${idx + 1}</td>
                        <td><span class="badge ${badgeCls}" title="${esc(row.error)}">${statusLbl}</span></td>
                        <td><span class="badge badge-neutral">${t(`type_${row.type}`)}</span></td>
                        <td><input type="text" class="inline-input" data-edit-data="${row.id}" value="${esc(row.data)}" /></td>
                        <td><input type="text" class="inline-input mono" data-edit-file="${row.id}" value="${esc(row.filename)}" /></td>
                        <td>
                          <span class="badge ${row.customDesign ? 'badge-info' : 'badge-neutral'}">
                            ${row.customDesign ? t('bulkDesignCustom') : t('bulkDesignDefault')}
                          </span>
                        </td>
                        <td>
                          <div style="display:flex;gap:4px;">
                            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-row-preview="${row.id}" title="${t('bulkRowPreviewTitle')}">${icon('eye', 'icon icon-sm')}</button>
                            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-row-design="${row.id}" title="${t('bulkRowDesignTitle')}">${icon('sliders', 'icon icon-sm')}</button>
                            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-row-export="${row.id}" title="${t('btnExportQr')}">${icon('download', 'icon icon-sm')}</button>
                            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-row-del="${row.id}" title="${t('btnDelete')}">${icon('trash', 'icon icon-sm')}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            `}
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function updateProgressUI(pct, text) {
    bState.progressPct = pct;
    bState.progressText = text;
    const lbl = container.querySelector('#bulk-progress-label');
    const pctEl = container.querySelector('#bulk-progress-pct');
    const fill = container.querySelector('#bulk-progress-fill');
    if (lbl) lbl.textContent = text;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fill) fill.style.width = `${pct}%`;
  }

  function openPasteModal() {
    openModal({
      title: t('bulkPasteModalTitle'),
      bodyHtml: `
        <div class="muted" style="font-size:13px;">${t('bulkPasteHint')}</div>
        <textarea class="textarea mono" id="bulk-paste-area" rows="10" placeholder="https://example.com, homepage&#10;https://google.com, search&#10;Hello World, greeting"></textarea>
      `,
      footerHtml: `
        <button type="button" class="btn" data-p-cancel>${t('btnCancel')}</button>
        <button type="button" class="btn btn-primary" id="bulk-paste-go">${t('btnBulkPasteConfirm')}</button>
      `,
      onMount(dialog, close) {
        dialog.querySelector('[data-p-cancel]').addEventListener('click', close);
        dialog.querySelector('#bulk-paste-go').addEventListener('click', () => {
          const text = dialog.querySelector('#bulk-paste-area').value || '';
          const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          if (lines.length === 0) return;

          lines.forEach((line) => {
            let dataPart = line;
            let filePart = '';
            if (line.includes('\t')) {
              const parts = line.split('\t');
              dataPart = parts[0].trim();
              filePart = (parts[1] || '').trim();
            } else {
              const commaIdx = line.lastIndexOf(',');
              if (commaIdx > 0) {
                const candidateFile = line.slice(commaIdx + 1).trim();
                if (candidateFile && !candidateFile.includes('://') && candidateFile.length <= 64) {
                  dataPart = line.slice(0, commaIdx).trim();
                  filePart = candidateFile;
                }
              }
            }
            bState.rows.push(makeRow(dataPart, filePart, bState.rows.length));
          });
          close();
          renderUI();
        });
      }
    });
  }

  function openRowPreviewModal(row) {
    if (!row.data) return;
    openModal({
      title: `${t('bulkRowPreviewTitle')} — ${row.filename}`,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;">
          <div class="preview-stage" style="width:100%;min-height:280px;border-radius:var(--radius-md);border:1px solid var(--border);">
            <canvas id="bulk-row-preview-canvas"></canvas>
          </div>
          <div class="encoded-box" style="width:100%;">${esc(row.data)}</div>
        </div>
      `,
      onMount(dialog) {
        const cvs = dialog.querySelector('#bulk-row-preview-canvas');
        renderQrToCanvas(cvs, row.data, getRowDesign(row), { size: 280, dpr: 2 }).catch(() => {});
      }
    });
  }

  function openRowDesignModal(row) {
    const working = deepClone(getRowDesign(row));
    openModal({
      title: `${t('bulkRowDesignTitle')} — ${row.filename}`,
      size: 'lg',
      bodyHtml: `
        <div style="display:grid;grid-template-columns:1fr 240px;gap:16px;align-items:start;">
          <div class="form-grid">
            <div class="field">
              <label>${t('lblErrorCorrection')}</label>
              <select class="select" id="rd-ec">
                <option value="L" ${working.errorCorrection === 'L' ? 'selected' : ''}>L</option>
                <option value="M" ${working.errorCorrection === 'M' ? 'selected' : ''}>M</option>
                <option value="Q" ${working.errorCorrection === 'Q' ? 'selected' : ''}>Q</option>
                <option value="H" ${working.errorCorrection === 'H' ? 'selected' : ''}>H</option>
              </select>
            </div>
            <div class="field">
              <label>${t('lblModuleShape')}</label>
              <select class="select" id="rd-shape">
                <option value="square" ${working.pattern.moduleShape === 'square' ? 'selected' : ''}>${t('shapeSquare')}</option>
                <option value="rounded" ${working.pattern.moduleShape === 'rounded' ? 'selected' : ''}>${t('shapeRounded')}</option>
                <option value="dots" ${working.pattern.moduleShape === 'dots' ? 'selected' : ''}>${t('shapeDots')}</option>
                <option value="classy" ${working.pattern.moduleShape === 'classy' ? 'selected' : ''}>${t('shapeClassy')}</option>
                <option value="diamond" ${working.pattern.moduleShape === 'diamond' ? 'selected' : ''}>${t('shapeDiamond')}</option>
              </select>
            </div>
            <div class="field">
              <label>${t('lblPrimaryColor')}</label>
              <input type="color" class="color-swatch" id="rd-fg" value="${esc(working.colors.fgColor)}" />
            </div>
            <div class="field">
              <label>${t('secBgColor')}</label>
              <input type="color" class="color-swatch" id="rd-bg" value="${esc(working.colors.bgColor)}" />
            </div>
            <div class="field">
              <label>${t('lblFrameStyle')}</label>
              <select class="select" id="rd-frame">
                <option value="none" ${working.layout.frameStyle === 'none' ? 'selected' : ''}>${t('frameNone')}</option>
                <option value="bottom-label" ${working.layout.frameStyle === 'bottom-label' ? 'selected' : ''}>${t('frameBottomLabel')}</option>
                <option value="badge-bottom" ${working.layout.frameStyle === 'badge-bottom' ? 'selected' : ''}>${t('frameBadgeBottom')}</option>
              </select>
            </div>
            <div class="field">
              <label>${t('lblFrameText')}</label>
              <input type="text" class="input" id="rd-ftext" value="${esc(working.layout.frameText)}" />
            </div>
            <div class="field form-span-2" style="display:flex;flex-direction:row;gap:8px;margin-top:6px;">
              <button type="button" class="btn btn-sm" id="rd-copy-main">${t('btnUseCurrentCreatorDesign')}</button>
              <button type="button" class="btn btn-sm btn-ghost" id="rd-reset-main">${t('btnResetRowDesign')}</button>
            </div>
          </div>
          <div style="display:flex;justify-content:center;padding:12px;background:var(--bg-subtle);border-radius:var(--radius-md);border:1px solid var(--border);">
            <canvas id="rd-canvas" style="max-width:210px;max-height:240px;"></canvas>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn" data-rd-cancel>${t('btnCancel')}</button>
        <button type="button" class="btn btn-primary" id="rd-save">${t('btnSaveRowDesign')}</button>
      `,
      onMount(dialog, close) {
        const cvs = dialog.querySelector('#rd-canvas');
        const redraw = () => renderQrToCanvas(cvs, row.data || 'https://example.com', working, { size: 200, dpr: 2 }).catch(() => {});
        redraw();

        dialog.querySelector('#rd-ec').addEventListener('change', (e) => { working.errorCorrection = e.target.value; redraw(); });
        dialog.querySelector('#rd-shape').addEventListener('change', (e) => { working.pattern.moduleShape = e.target.value; redraw(); });
        dialog.querySelector('#rd-fg').addEventListener('input', (e) => { working.colors.fgColor = e.target.value; working.colors.fgType = 'solid'; redraw(); });
        dialog.querySelector('#rd-bg').addEventListener('input', (e) => { working.colors.bgColor = e.target.value; working.colors.bgType = 'solid'; redraw(); });
        dialog.querySelector('#rd-frame').addEventListener('change', (e) => { working.layout.frameStyle = e.target.value; redraw(); });
        dialog.querySelector('#rd-ftext').addEventListener('input', (e) => { working.layout.frameText = e.target.value; redraw(); });

        dialog.querySelector('#rd-copy-main').addEventListener('click', () => {
          Object.assign(working, deepClone(ctx.creatorState.design));
          redraw();
        });
        dialog.querySelector('#rd-reset-main').addEventListener('click', () => {
          row.customDesign = null;
          close();
          renderUI();
        });
        dialog.querySelector('[data-rd-cancel]').addEventListener('click', close);
        dialog.querySelector('#rd-save').addEventListener('click', () => {
          row.customDesign = mergeDesignWithDefaults(working);
          close();
          renderUI();
        });
      }
    });
  }

  /**
   * Queue/chunk-based generation verifier that tests and validates every selected record
   * without blocking the UI thread.
   */
  async function runChunkedGeneration() {
    const targets = bState.rows.filter((r) => r.selected);
    if (targets.length === 0) return;

    bState.processing = true;
    cancelRequested = false;
    renderUI();

    const progToast = notifyProgress({
      title: t('bulkTitle'),
      message: t('bulkProgressText', { done: 0, total: targets.length, ok: 0, fail: 0 }),
      percent: 0
    });

    let ok = 0;
    let fail = 0;
    const CHUNK = 25;

    for (let i = 0; i < targets.length; i += CHUNK) {
      if (cancelRequested) break;
      const slice = targets.slice(i, i + CHUNK);
      for (const row of slice) {
        if (cancelRequested) break;
        try {
          if (!row.data || row.data.length > 2900) {
            throw new Error(row.data ? t('errTextTooLong') : t('errTextRequired'));
          }
          const d = getRowDesign(row);
          createQrMatrix(row.data, d.errorCorrection);
          row.status = 'ready';
          row.error = '';
          ok++;
        } catch (err) {
          row.status = 'error';
          row.error = err.message || 'Generation failed';
          fail++;
        }
      }
      const done = Math.min(targets.length, i + slice.length);
      const pct = Math.round((done / targets.length) * 100);
      const txt = t('bulkProgressText', { done, total: targets.length, ok, fail });
      updateProgressUI(pct, txt);
      progToast.update(pct, txt);
      // Yield to event loop so UI stays responsive on huge batches
      await new Promise((r) => setTimeout(r, 0));
    }

    bState.processing = false;
    progToast.done(t('toastBulkGenDone', { ok, fail }));
    renderUI();
  }

  /**
   * Streaming ZIP batch exporter: renders each QR one at a time and streams directly to disk
   * via main-process archiver session to keep memory flat even on 1000+ rows.
   */
  async function runStreamingZipExport() {
    const targets = bState.rows.filter((r) => r.selected && r.data && r.data.length <= 2900);
    if (targets.length === 0) {
      notify({ type: 'warning', message: t('bulkEmpty') });
      return;
    }

    const beginRes = await window.qrStudio.zipBegin(`qr-studio-batch-${Date.now()}`);
    if (beginRes.canceled) return;

    const sessionId = beginRes.sessionId;
    bState.processing = true;
    cancelRequested = false;
    renderUI();

    const progToast = notifyProgress({
      title: t('btnBulkExportZip'),
      message: t('bulkProgressText', { done: 0, total: targets.length, ok: 0, fail: 0 }),
      percent: 0
    });

    let ok = 0;
    let fail = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        if (cancelRequested) {
          await window.qrStudio.zipAbort(sessionId);
          progToast.fail('Cancelled');
          bState.processing = false;
          renderUI();
          return;
        }
        const row = targets[i];
        try {
          const payload = await generateExportPayload({
            encodedData: row.data,
            design: getRowDesign(row),
            format: bState.exportFormat,
            size: bState.exportSize,
            quality: ctx.settings.defaultJpgQuality || 92,
            pdfPageSize: ctx.settings.defaultPdfPageSize || 'A4',
            filename: row.filename || `qr-${i + 1}`
          });
          await window.qrStudio.zipAdd(sessionId, payload);
          row.status = 'ready';
          row.error = '';
          ok++;
        } catch (err) {
          row.status = 'error';
          row.error = err.message || 'Export failed';
          fail++;
        }

        const done = i + 1;
        const pct = Math.round((done / targets.length) * 100);
        const txt = t('bulkProgressText', { done, total: targets.length, ok, fail });
        updateProgressUI(pct, txt);
        progToast.update(pct, txt);
        if (i % 4 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const fin = await window.qrStudio.zipFinish(sessionId);
      progToast.done(t('toastBulkZipDone', { count: fin.count }));
    } catch (err) {
      await window.qrStudio.zipAbort(sessionId);
      progToast.fail(t('toastExportFailed', { error: err.message || String(err) }));
    } finally {
      bState.processing = false;
      renderUI();
    }
  }

  function bindEvents() {
    container.querySelector('#bulk-paste-btn')?.addEventListener('click', openPasteModal);

    container.querySelector('#bulk-import-btn')?.addEventListener('click', async () => {
      try {
        const res = await window.qrStudio.importBulkFile();
        if (res.canceled) return;
        const imported = (res.rows || []).map((r, idx) => makeRow(r.data, r.filename, bState.rows.length + idx));
        bState.rows.push(...imported);
        notify({ type: 'success', message: t('toastBulkImported', { count: imported.length, file: res.fileName }) });
        renderUI();
      } catch (err) {
        notify({ type: 'error', message: t('toastBulkImportFail', { error: err.message }) });
      }
    });

    container.querySelector('#bulk-add-row')?.addEventListener('click', () => {
      bState.rows.push(makeRow('https://example.com', `qr-${bState.rows.length + 1}`, bState.rows.length));
      renderUI();
    });

    container.querySelector('#bulk-check-all')?.addEventListener('change', (e) => {
      bState.rows.forEach((r) => { r.selected = e.target.checked; });
      renderUI();
    });

    container.querySelector('#bulk-apply-main')?.addEventListener('click', () => {
      bState.rows.forEach((r) => {
        if (r.selected) r.customDesign = null;
      });
      notify({ type: 'success', message: t('btnBulkApplyDesignAll') });
      renderUI();
    });

    container.querySelector('#bulk-preset-sel')?.addEventListener('change', (e) => {
      const preset = (ctx.branding.styles || []).find((s) => s.id === e.target.value);
      if (!preset) return;
      bState.rows.forEach((r) => {
        if (r.selected) r.customDesign = mergeDesignWithDefaults(preset.config);
      });
      notify({ type: 'success', message: t('toastPresetApplied', { name: preset.name }) });
      renderUI();
    });

    container.querySelector('#bulk-remove-dup')?.addEventListener('click', () => {
      const seen = new Set();
      bState.rows = bState.rows.filter((r) => {
        const key = r.data.trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      renderUI();
    });

    container.querySelector('#bulk-clear')?.addEventListener('click', () => {
      bState.rows = [];
      renderUI();
    });

    container.querySelector('#bulk-zip-fmt')?.addEventListener('change', (e) => {
      bState.exportFormat = e.target.value;
    });
    container.querySelector('#bulk-zip-size')?.addEventListener('change', (e) => {
      bState.exportSize = Number(e.target.value);
    });

    container.querySelector('#bulk-gen-btn')?.addEventListener('click', runChunkedGeneration);
    container.querySelector('#bulk-zip-btn')?.addEventListener('click', runStreamingZipExport);
    container.querySelector('#bulk-cancel-gen')?.addEventListener('click', () => {
      cancelRequested = true;
    });

    container.querySelectorAll('[data-row-sel]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const row = bState.rows.find((r) => r.id === cb.dataset.rowSel);
        if (row) row.selected = cb.checked;
        renderUI();
      });
    });

    container.querySelectorAll('[data-edit-data]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const row = bState.rows.find((r) => r.id === inp.dataset.editData);
        if (row) {
          row.data = inp.value;
          revalidateRow(row);
          renderUI();
        }
      });
    });

    container.querySelectorAll('[data-edit-file]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const row = bState.rows.find((r) => r.id === inp.dataset.editFile);
        if (row) row.filename = inp.value.trim() || 'qr-code';
      });
    });

    container.querySelectorAll('[data-row-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = bState.rows.find((r) => r.id === btn.dataset.rowPreview);
        if (row) openRowPreviewModal(row);
      });
    });

    container.querySelectorAll('[data-row-design]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = bState.rows.find((r) => r.id === btn.dataset.rowDesign);
        if (row) openRowDesignModal(row);
      });
    });

    container.querySelectorAll('[data-row-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = bState.rows.find((r) => r.id === btn.dataset.rowExport);
        if (!row || !row.data) return;
        openExportModal({
          encodedData: row.data,
          design: getRowDesign(row),
          suggestedFilename: row.filename,
          settings: ctx.settings
        });
      });
    });

    container.querySelectorAll('[data-row-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bState.rows = bState.rows.filter((r) => r.id !== btn.dataset.rowDel);
        renderUI();
      });
    });
  }

  renderUI();
}
