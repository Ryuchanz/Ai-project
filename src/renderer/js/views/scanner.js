import jsQR from 'jsqr';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { detectDecodedContent } from '../qr-encoder.js';
import { notify } from '../notifications.js';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderScanner(container, ctx) {
  let stream = null;
  let rafId = null;
  let scanning = false;
  let lastScanTick = 0;
  let cameras = [];
  let selectedDeviceId = '';
  let decodedResult = null;
  let statusError = '';

  const scanCanvas = document.createElement('canvas');
  const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

  container.innerHTML = `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">${t('scannerTitle')}</h1>
          <p class="page-subtitle">${t('scannerSubtitle')}</p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn" id="sc-scan-img">
            ${icon('image')} <span>${t('btnScanImage')}</span>
          </button>
        </div>
      </div>

      <div class="scanner-grid">
        <div class="card">
          <div class="card-header">
            <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;">
              <select class="select" id="sc-cam-select" style="max-width:280px;"></select>
              <button type="button" class="btn btn-sm btn-ghost" id="sc-refresh-cam" title="${t('btnRefreshCam')}">${icon('reset', 'icon icon-sm')}</button>
            </div>
            <div class="header-actions">
              <button type="button" class="btn btn-primary btn-sm" id="sc-start-btn">${icon('camera', 'icon icon-sm')} <span>${t('btnStartCam')}</span></button>
              <button type="button" class="btn btn-danger btn-sm hidden" id="sc-stop-btn">${icon('x', 'icon icon-sm')} <span>${t('btnStopCam')}</span></button>
            </div>
          </div>
          <div class="card-body">
            <div class="camera-stage" id="sc-stage">
              <video id="sc-video" playsinline muted class="hidden"></video>
              <div class="scan-reticle hidden" id="sc-reticle"></div>
              <div class="camera-overlay-msg" id="sc-overlay-msg">${t('scannerIdleHint')}</div>
            </div>
            <div class="error-box hidden" id="sc-error-box" style="margin-top:12px;"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="card-title">${t('scannerResultTitle')}</span>
            <span class="badge badge-neutral" id="sc-type-badge">-</span>
          </div>
          <div class="card-body" id="sc-result-body">
            <div class="muted" style="padding:24px 0;text-align:center;">${t('scannerNoResult')}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const camSelect = container.querySelector('#sc-cam-select');
  const videoEl = container.querySelector('#sc-video');
  const reticleEl = container.querySelector('#sc-reticle');
  const overlayEl = container.querySelector('#sc-overlay-msg');
  const errBox = container.querySelector('#sc-error-box');
  const startBtn = container.querySelector('#sc-start-btn');
  const stopBtn = container.querySelector('#sc-stop-btn');
  const typeBadge = container.querySelector('#sc-type-badge');
  const resultBody = container.querySelector('#sc-result-body');

  function showError(msg) {
    statusError = msg || '';
    if (statusError) {
      errBox.textContent = statusError;
      errBox.classList.remove('hidden');
    } else {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }
  }

  function renderResult() {
    if (!decodedResult) {
      typeBadge.className = 'badge badge-neutral';
      typeBadge.textContent = '-';
      resultBody.innerHTML = `<div class="muted" style="padding:24px 0;text-align:center;">${t('scannerNoResult')}</div>`;
      return;
    }

    const { raw, detected } = decodedResult;
    typeBadge.className = 'badge badge-info';
    typeBadge.textContent = t(`type_${detected.type}`);

    resultBody.innerHTML = `
      <div class="form-grid-1">
        <div class="field">
          <label>${t('scannerRawContent')}</label>
          <textarea class="textarea mono" rows="4" readonly id="sc-raw-out">${esc(raw)}</textarea>
        </div>

        ${detected.details.length > 0 ? `
          <div style="display:flex;flex-direction:column;gap:6px;padding:10px 12px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);">
            ${detected.details.map((d) => `
              <div style="display:flex;justify-content:space-between;gap:12px;font-size:13px;">
                <span class="muted" style="font-weight:600;">${esc(d.key)}</span>
                <span style="word-break:break-all;text-align:right;">${esc(d.value)}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div style="padding:9px 11px;border-radius:var(--radius-sm);background:var(--info-bg);border:1px solid var(--info-border);color:var(--info);font-size:12.5px;">
          ${t('scannerSafetyNote')}
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="btn btn-primary" id="sc-copy-btn">
            ${icon('copy')} <span>${t('btnCopyDecoded')}</span>
          </button>
          <button type="button" class="btn" id="sc-open-creator">
            ${icon('qr')} <span>${t('btnCreateFromScanned')}</span>
          </button>
        </div>
      </div>
    `;

    resultBody.querySelector('#sc-copy-btn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(raw);
        notify({ type: 'success', message: t('toastCopied') });
      } catch {
        notify({ type: 'error', message: 'Clipboard unavailable' });
      }
    });

    resultBody.querySelector('#sc-open-creator').addEventListener('click', () => {
      stopCamera();
      ctx.loadScannedIntoCreator(raw, detected);
    });
  }

  async function refreshCameras() {
    showError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      camSelect.innerHTML = `<option value="">${t('scannerNoCameras')}</option>`;
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      cameras = devices.filter((d) => d.kind === 'videoinput');
      if (cameras.length === 0) {
        camSelect.innerHTML = `<option value="">${t('scannerNoCameras')}</option>`;
        selectedDeviceId = '';
        return;
      }
      if (!selectedDeviceId || !cameras.some((c) => c.deviceId === selectedDeviceId)) {
        selectedDeviceId = cameras[0].deviceId;
      }
      camSelect.innerHTML = cameras.map((c, idx) => `
        <option value="${esc(c.deviceId)}" ${c.deviceId === selectedDeviceId ? 'selected' : ''}>
          ${esc(c.label || `Camera ${idx + 1}`)}
        </option>
      `).join('');
    } catch (err) {
      showError(err.message || t('scannerNoCameras'));
    }
  }

  function scanLoop(ts) {
    if (!scanning) return;
    rafId = requestAnimationFrame(scanLoop);
    if (ts - lastScanTick < 140) return;
    lastScanTick = ts;

    if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA && videoEl.videoWidth > 0) {
      // Downscale scan frame to max 640px wide for faster decode & 4x lower RGBA memory
      const scale = Math.min(1, 640 / videoEl.videoWidth);
      scanCanvas.width = Math.round(videoEl.videoWidth * scale);
      scanCanvas.height = Math.round(videoEl.videoHeight * scale);
      scanCtx.drawImage(videoEl, 0, 0, scanCanvas.width, scanCanvas.height);
      const imgData = scanCtx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth'
      });

      if (code && code.data) {
        if (!decodedResult || decodedResult.raw !== code.data) {
          decodedResult = {
            raw: code.data,
            detected: detectDecodedContent(code.data)
          };
          renderResult();
          notify({ type: 'success', message: t('toastScannerFound') });
        }
      }
    }
  }

  async function startCamera() {
    showError('');
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError(t('scannerNoCameras'));
      return;
    }

    try {
      const constraints = {
        audio: false,
        video: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
      };
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoEl.srcObject = stream;
      await videoEl.play();

      // Refresh camera labels now that permission was granted
      await refreshCameras();

      scanning = true;
      videoEl.classList.remove('hidden');
      reticleEl.classList.remove('hidden');
      overlayEl.classList.add('hidden');
      startBtn.classList.add('hidden');
      stopBtn.classList.remove('hidden');

      rafId = requestAnimationFrame(scanLoop);
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        showError(t('scannerPermDenied'));
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        showError(t('scannerNoCameras'));
      } else {
        showError(err.message || t('scannerNoCameras'));
      }
      stopCamera();
    }
  }

  function stopCamera() {
    scanning = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
    videoEl.srcObject = null;
    scanCanvas.width = 0;
    scanCanvas.height = 0;
    videoEl.classList.add('hidden');
    reticleEl.classList.add('hidden');
    overlayEl.classList.remove('hidden');
    startBtn.classList.remove('hidden');
    stopBtn.classList.add('hidden');
  }

  async function scanFromImageFile() {
    showError('');
    try {
      const res = await window.qrStudio.selectScanImage();
      if (res.canceled || !res.dataUrl) return;

      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        scanCanvas.width = w;
        scanCanvas.height = h;
        scanCtx.fillStyle = '#FFFFFF';
        scanCtx.fillRect(0, 0, w, h);
        scanCtx.drawImage(img, 0, 0, w, h);
        const imgData = scanCtx.getImageData(0, 0, w, h);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth'
        });
        if (code && code.data) {
          decodedResult = {
            raw: code.data,
            detected: detectDecodedContent(code.data)
          };
          renderResult();
          notify({ type: 'success', message: t('toastScannerFound') });
        } else {
          notify({ type: 'warning', message: t('toastScannerNoQrInImg') });
        }
      };
      img.src = res.dataUrl;
    } catch (err) {
      notify({ type: 'error', message: err.message });
    }
  }

  camSelect.addEventListener('change', () => {
    selectedDeviceId = camSelect.value;
    if (scanning) startCamera();
  });
  container.querySelector('#sc-refresh-cam').addEventListener('click', refreshCameras);
  startBtn.addEventListener('click', startCamera);
  stopBtn.addEventListener('click', stopCamera);
  container.querySelector('#sc-scan-img').addEventListener('click', scanFromImageFile);

  refreshCameras();
  renderResult();

  // Cleanup hook when navigating away
  return () => {
    stopCamera();
  };
}
