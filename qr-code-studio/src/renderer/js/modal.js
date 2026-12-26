import { t } from './i18n.js';
import { icon } from './icons.js';
import { renderQrToCanvas, renderQrToSvg } from './qr-renderer.js';
import { notify } from './notifications.js';

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md', onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};

  const close = () => {
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
    document.removeEventListener('keydown', onEsc);
  };

  const onEsc = (e) => {
    if (e.key === 'Escape') close();
  };

  root.innerHTML = `
    <div class="modal-dialog ${size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3 class="modal-title"></h3>
        <button type="button" class="btn btn-ghost btn-icon" data-modal-close aria-label="Close">${icon('x')}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;
  root.querySelector('.modal-title').textContent = title;
  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');

  root.querySelector('[data-modal-close]')?.addEventListener('click', close);
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });
  document.addEventListener('keydown', onEsc);

  if (typeof onMount === 'function') {
    onMount(root.querySelector('.modal-dialog'), close);
  }
  return close;
}

/**
 * Generates export data (PNG/JPG base64 or SVG string) from encodedData + design.
 */
export async function generateExportPayload({ encodedData, design, format, size, quality = 92, pdfPageSize = 'A4', filename = 'qr-code' }) {
  const fmt = String(format || 'png').toLowerCase();
  const dim = Math.max(128, Math.min(4096, Number(size) || 1024));

  if (fmt === 'svg') {
    const svg = renderQrToSvg(encodedData, design, { size: dim });
    return {
      format: 'svg',
      data: svg,
      filename,
      aspectRatio: 1
    };
  }

  const offscreen = document.createElement('canvas');
  try {
    const meta = await renderQrToCanvas(offscreen, encodedData, design, {
      size: dim,
      dpr: 1,
      forceOpaqueBg: fmt === 'jpg' || fmt === 'jpeg'
    });

    if (fmt === 'jpg' || fmt === 'jpeg') {
      const q = Math.max(0.1, Math.min(1, Number(quality) / 100));
      return {
        format: 'jpg',
        data: offscreen.toDataURL('image/jpeg', q),
        filename,
        aspectRatio: meta.aspectRatio
      };
    }

    // PNG or PDF (PDF embeds high-res PNG via pdfkit in main process)
    return {
      format: fmt === 'pdf' ? 'pdf' : 'png',
      data: offscreen.toDataURL('image/png'),
      filename,
      title: filename,
      pdfPageSize,
      aspectRatio: meta.aspectRatio
    };
  } finally {
    // Release uncompressed RGBA canvas backing store immediately (critical at 2048/4096px)
    offscreen.width = 0;
    offscreen.height = 0;
  }
}

export function openExportModal({ encodedData, design, suggestedFilename, settings }) {
  const defaultFormat = settings.defaultExportFormat || 'png';
  const defaultSize = settings.defaultExportSize || 1024;
  const defaultQuality = settings.defaultJpgQuality || 92;
  const defaultPdfSize = settings.defaultPdfPageSize || 'A4';

  const bodyHtml = `
    <div class="form-grid">
      <div class="field form-span-2">
        <label>${t('lblExportFilename')}</label>
        <input type="text" class="input" id="exp-filename" value="" />
      </div>
      <div class="field">
        <label>${t('lblExportFormat')}</label>
        <select class="select" id="exp-format">
          <option value="png">PNG (.png)</option>
          <option value="jpg">JPG / JPEG (.jpg)</option>
          <option value="svg">SVG Vector (.svg)</option>
          <option value="pdf">PDF Document (.pdf)</option>
        </select>
      </div>
      <div class="field">
        <label>${t('lblExportSize')}</label>
        <select class="select" id="exp-size">
          <option value="256">256 × 256 px</option>
          <option value="512">512 × 512 px</option>
          <option value="1024">1024 × 1024 px</option>
          <option value="2048">2048 × 2048 px</option>
          <option value="4096">4096 × 4096 px</option>
        </select>
      </div>
      <div class="field hidden" id="exp-quality-wrap">
        <label>${t('lblExportQuality')}</label>
        <div class="range-row">
          <input type="range" id="exp-quality" min="20" max="100" value="${defaultQuality}" />
          <span class="range-val" id="exp-quality-val">${defaultQuality}%</span>
        </div>
      </div>
      <div class="field hidden" id="exp-pdf-wrap">
        <label>${t('lblPdfPageSize')}</label>
        <select class="select" id="exp-pdf-size">
          <option value="A4">A4 (210 × 297 mm)</option>
          <option value="A5">A5 (148 × 210 mm)</option>
          <option value="Letter">US Letter</option>
          <option value="Legal">US Legal</option>
          <option value="Square">Square (500 × 500 pt)</option>
          <option value="Fit">${t('pdfFit')}</option>
        </select>
      </div>
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn" data-exp-cancel>${t('btnCancel')}</button>
    <button type="button" class="btn btn-primary" id="exp-confirm">
      ${icon('download')} <span>${t('btnChooseSaveLocation')}</span>
    </button>
  `;

  openModal({
    title: t('exportModalTitle'),
    bodyHtml,
    footerHtml,
    onMount(dialog, close) {
      const filenameEl = dialog.querySelector('#exp-filename');
      const formatEl = dialog.querySelector('#exp-format');
      const sizeEl = dialog.querySelector('#exp-size');
      const qualityWrap = dialog.querySelector('#exp-quality-wrap');
      const qualityEl = dialog.querySelector('#exp-quality');
      const qualityVal = dialog.querySelector('#exp-quality-val');
      const pdfWrap = dialog.querySelector('#exp-pdf-wrap');
      const pdfSizeEl = dialog.querySelector('#exp-pdf-size');
      const confirmBtn = dialog.querySelector('#exp-confirm');

      filenameEl.value = suggestedFilename || 'qr-code';
      formatEl.value = defaultFormat;
      sizeEl.value = String(defaultSize);
      pdfSizeEl.value = defaultPdfSize;

      const syncVisibility = () => {
        const fmt = formatEl.value;
        qualityWrap.classList.toggle('hidden', fmt !== 'jpg');
        pdfWrap.classList.toggle('hidden', fmt !== 'pdf');
      };
      syncVisibility();

      formatEl.addEventListener('change', syncVisibility);
      qualityEl.addEventListener('input', () => {
        qualityVal.textContent = `${qualityEl.value}%`;
      });
      dialog.querySelector('[data-exp-cancel]').addEventListener('click', close);

      confirmBtn.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        try {
          const payload = await generateExportPayload({
            encodedData,
            design,
            format: formatEl.value,
            size: Number(sizeEl.value),
            quality: Number(qualityEl.value),
            pdfPageSize: pdfSizeEl.value,
            filename: filenameEl.value.trim() || 'qr-code'
          });

          const res = await window.qrStudio.exportSingle(payload);
          if (!res.canceled) {
            notify({
              type: 'success',
              message: t('toastExportSuccess', { path: res.filePath })
            });
            close();
          }
        } catch (err) {
          notify({
            type: 'error',
            message: t('toastExportFailed', { error: err.message || String(err) })
          });
        } finally {
          confirmBtn.disabled = false;
        }
      });
    }
  });
}
