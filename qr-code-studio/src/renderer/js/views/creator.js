import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { CONTENT_TYPES, SOCIAL_PLATFORMS, createDefaultDesign, deepClone } from '../state.js';
import { encodeContent } from '../qr-encoder.js';
import { renderQrToCanvas } from '../qr-renderer.js';
import { validateQrQuality } from '../qr-validator.js';
import { notify } from '../notifications.js';
import { openExportModal } from '../modal.js';

function escAttr(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderCreator(container, ctx) {
  const st = ctx.creatorState;
  let activeTab = st.activeTab || 'content';
  let renderSeq = 0;
  let valTimer = null;

  container.innerHTML = `
    <div class="creator-shell">
      <section class="creator-left">
        <div class="creator-left-header">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <h2 style="font-size:16px;font-weight:700;">${t('creatorTitle')}</h2>
            ${st.editingHistoryId ? `
              <div style="display:flex;align-items:center;gap:6px;">
                <span class="badge badge-info">${t('editingHistoryBanner')}</span>
                <button type="button" class="btn btn-sm btn-ghost" id="btn-cancel-edit">${t('btnCancelEdit')}</button>
              </div>
            ` : ''}
          </div>
          <div class="tabs" id="creator-tabs" role="tablist">
            <button type="button" class="tab-btn" data-tab="content">${t('tabContent')}</button>
            <button type="button" class="tab-btn" data-tab="pattern">${t('tabPattern')}</button>
            <button type="button" class="tab-btn" data-tab="color">${t('tabColor')}</button>
            <button type="button" class="tab-btn" data-tab="layout">${t('tabLayout')}</button>
            <button type="button" class="tab-btn" data-tab="logo">${t('tabLogo')}</button>
            <button type="button" class="tab-btn" data-tab="branding">${t('tabBranding')}</button>
          </div>
        </div>
        <div class="creator-left-scroll" id="creator-tab-panel"></div>
      </section>

      <section class="creator-right">
        <div class="preview-card">
          <div class="card-header">
            <span class="card-title">${t('previewTitle')}</span>
            <div class="header-actions">
              <button type="button" class="btn btn-sm" id="btn-copy-data">${icon('copy', 'icon icon-sm')} <span>${t('btnCopyData')}</span></button>
              <button type="button" class="btn btn-sm" id="btn-reset-design">${icon('reset', 'icon icon-sm')} <span>${t('btnResetDesign')}</span></button>
            </div>
          </div>
          <div class="preview-stage" id="preview-stage">
            <canvas id="qr-preview-canvas"></canvas>
            <div class="preview-placeholder hidden" id="preview-placeholder">${t('previewInvalidMsg')}</div>
          </div>
          <div class="preview-actions">
            <button type="button" class="btn" id="btn-save-history">
              ${icon('save')}
              <span>${st.editingHistoryId ? t('btnUpdateHistory') : t('btnSaveHistory')}</span>
            </button>
            <button type="button" class="btn btn-primary" id="btn-export-qr">
              ${icon('download')}
              <span>${t('btnExportQr')}</span>
            </button>
          </div>
        </div>

        <div class="card" id="validation-card">
          <div class="card-header">
            <span class="card-title">${t('valTitle')}</span>
            <span class="badge badge-neutral" id="val-status-badge">-</span>
          </div>
          <div class="card-body" id="val-body"></div>
        </div>
      </section>
    </div>
  `;

  const tabPanel = container.querySelector('#creator-tab-panel');
  const canvas = container.querySelector('#qr-preview-canvas');
  const placeholder = container.querySelector('#preview-placeholder');
  const valBadge = container.querySelector('#val-status-badge');
  const valBody = container.querySelector('#val-body');

  const getEncoded = () => encodeContent(st.type, st.contentFields[st.type] || {});

  async function updatePreviewAndValidation() {
    const seq = ++renderSeq;
    const enc = getEncoded();

    // Update live encoded preview box if currently in content tab
    const encBox = tabPanel.querySelector('#encoded-payload-box');
    const errBox = tabPanel.querySelector('#content-errors-box');
    if (encBox) {
      encBox.textContent = enc.data || '-';
    }
    if (errBox) {
      if (enc.errors.length > 0) {
        errBox.classList.remove('hidden');
        errBox.innerHTML = enc.errors.map((e) => `<div>• ${t(e)}</div>`).join('');
      } else {
        errBox.classList.add('hidden');
        errBox.innerHTML = '';
      }
    }

    const exportBtn = container.querySelector('#btn-export-qr');
    const saveBtn = container.querySelector('#btn-save-history');
    exportBtn.disabled = !enc.valid;
    saveBtn.disabled = !enc.valid;

    if (!enc.valid || !enc.data) {
      canvas.classList.add('hidden');
      placeholder.classList.remove('hidden');
      valBadge.className = 'badge badge-neutral';
      valBadge.textContent = '-';
      valBody.innerHTML = `<div class="muted">${t('previewInvalidMsg')}</div>`;
      return;
    }

    canvas.classList.remove('hidden');
    placeholder.classList.add('hidden');

    try {
      const meta = await renderQrToCanvas(canvas, enc.data, st.design, {
        size: st.design.size,
        dpr: 1
      });
      if (seq !== renderSeq) return;

      // Debounce pixel-level jsQR decode check to avoid RGBA buffer churn during slider drags
      if (valTimer) clearTimeout(valTimer);
      valTimer = setTimeout(() => {
        if (seq !== renderSeq) return;
        const report = validateQrQuality({
          encodedData: enc.data,
          design: st.design,
          renderMeta: meta,
          canvas
        });
        renderValidation(report);
      }, 65);
    } catch (err) {
      canvas.classList.add('hidden');
      placeholder.classList.remove('hidden');
      placeholder.textContent = err.message || 'Render error';
    }
  }

  function renderValidation(report) {
    if (report.status === 'good') {
      valBadge.className = 'badge badge-success';
      valBadge.textContent = `${t('valGood')} (${report.score}/100)`;
    } else if (report.status === 'caution') {
      valBadge.className = 'badge badge-warning';
      valBadge.textContent = `${t('valCaution')} (${report.score}/100)`;
    } else {
      valBadge.className = 'badge badge-danger';
      valBadge.textContent = `${t('valRisk')} (${report.score}/100)`;
    }

    const decodeStr = report.decodeVerified === true
      ? `<span style="color:var(--success)">${t('valDecodePass')}</span>`
      : report.decodeVerified === false
        ? `<span style="color:var(--danger)">${t('valDecodeFail')}</span>`
        : '-';

    const issuesHtml = report.issues.length === 0
      ? `<div class="val-issue" style="background:var(--success-bg);border-color:var(--success-border);color:var(--success);font-weight:600;">${t('valNoIssues')}</div>`
      : report.issues.map((iss) => `
          <div class="val-issue val-issue-${iss.severity}">
            <div class="val-issue-title">${t(iss.code, iss.extra)}</div>
            <div class="val-issue-sug">${t(iss.suggestionCode, iss.extra)}</div>
          </div>
        `).join('');

    valBody.innerHTML = `
      <div class="val-metrics">
        <div class="val-metric">
          <div class="val-metric-label">${t('valContrast')}</div>
          <div class="val-metric-val">${report.minContrast}:1</div>
        </div>
        <div class="val-metric">
          <div class="val-metric-label">${t('valVersion')}</div>
          <div class="val-metric-val">V${report.version || '-'} (${report.matrixSize || '-'}×${report.matrixSize || '-'})</div>
        </div>
        <div class="val-metric">
          <div class="val-metric-label">${t('valLogoCov')}</div>
          <div class="val-metric-val">${report.logoCoveragePct}%</div>
        </div>
        <div class="val-metric">
          <div class="val-metric-label">${t('valSelfDecode')}</div>
          <div class="val-metric-val">${decodeStr}</div>
        </div>
      </div>
      <div class="val-issues">${issuesHtml}</div>
      <div class="val-disclaimer">${t('valDisclaimer')}</div>
    `;
  }

  function renderContentTab() {
    const fields = st.contentFields[st.type] || {};
    const categories = ctx.history.categories || ['ทั่วไป'];

    let specificFieldsHtml = '';
    switch (st.type) {
      case 'url':
        specificFieldsHtml = `
          <div class="field">
            <label>${t('lblUrl')}</label>
            <input type="text" class="input" data-cf="url" placeholder="${escAttr(t('phUrl'))}" value="${escAttr(fields.url)}" />
          </div>
        `;
        break;
      case 'text':
        specificFieldsHtml = `
          <div class="field">
            <label>${t('lblText')}</label>
            <textarea class="textarea" rows="5" data-cf="text" placeholder="${escAttr(t('phText'))}">${escAttr(fields.text)}</textarea>
          </div>
        `;
        break;
      case 'wifi':
        specificFieldsHtml = `
          <div class="form-grid">
            <div class="field form-span-2">
              <label>${t('lblWifiSsid')}</label>
              <input type="text" class="input" data-cf="ssid" placeholder="${escAttr(t('phWifiSsid'))}" value="${escAttr(fields.ssid)}" />
            </div>
            <div class="field">
              <label>${t('lblWifiEnc')}</label>
              <select class="select" data-cf="encryption">
                <option value="WPA" ${fields.encryption === 'WPA' ? 'selected' : ''}>${t('wifiEncWpa')}</option>
                <option value="WEP" ${fields.encryption === 'WEP' ? 'selected' : ''}>${t('wifiEncWep')}</option>
                <option value="nopass" ${fields.encryption === 'nopass' ? 'selected' : ''}>${t('wifiEncNone')}</option>
              </select>
            </div>
            <div class="field">
              <label>${t('lblWifiPass')}</label>
              <input type="text" class="input" data-cf="password" placeholder="${escAttr(t('phWifiPass'))}" value="${escAttr(fields.password)}" ${fields.encryption === 'nopass' ? 'disabled' : ''} />
            </div>
            <div class="field form-span-2">
              <label class="checkbox-row">
                <input type="checkbox" data-cf-bool="hidden" ${fields.hidden ? 'checked' : ''} />
                <span>${t('lblWifiHidden')}</span>
              </label>
            </div>
          </div>
        `;
        break;
      case 'vcard':
        specificFieldsHtml = `
          <div class="form-grid">
            <div class="field"><label>${t('lblFirstName')}</label><input type="text" class="input" data-cf="firstName" value="${escAttr(fields.firstName)}" /></div>
            <div class="field"><label>${t('lblLastName')}</label><input type="text" class="input" data-cf="lastName" value="${escAttr(fields.lastName)}" /></div>
            <div class="field"><label>${t('lblPhone')}</label><input type="text" class="input" data-cf="phone" value="${escAttr(fields.phone)}" /></div>
            <div class="field"><label>${t('lblEmail')}</label><input type="email" class="input" data-cf="email" value="${escAttr(fields.email)}" /></div>
            <div class="field"><label>${t('lblCompany')}</label><input type="text" class="input" data-cf="company" value="${escAttr(fields.company)}" /></div>
            <div class="field"><label>${t('lblJobTitle')}</label><input type="text" class="input" data-cf="title" value="${escAttr(fields.title)}" /></div>
            <div class="field form-span-2"><label>${t('lblAddress')}</label><input type="text" class="input" data-cf="address" value="${escAttr(fields.address)}" /></div>
            <div class="field form-span-2"><label>${t('lblWebsite')}</label><input type="text" class="input" data-cf="website" placeholder="https://..." value="${escAttr(fields.website)}" /></div>
          </div>
        `;
        break;
      case 'email':
        specificFieldsHtml = `
          <div class="form-grid-1">
            <div class="field"><label>${t('lblEmailTo')}</label><input type="email" class="input" data-cf="to" placeholder="name@company.com" value="${escAttr(fields.to)}" /></div>
            <div class="field"><label>${t('lblEmailSubject')}</label><input type="text" class="input" data-cf="subject" value="${escAttr(fields.subject)}" /></div>
            <div class="field"><label>${t('lblEmailBody')}</label><textarea class="textarea" rows="4" data-cf="body">${escAttr(fields.body)}</textarea></div>
          </div>
        `;
        break;
      case 'phone':
        specificFieldsHtml = `
          <div class="form-grid-1">
            <div class="field">
              <label>${t('lblPhoneMode')}</label>
              <select class="select" data-cf="mode">
                <option value="phone" ${fields.mode !== 'sms' ? 'selected' : ''}>${t('modePhone')}</option>
                <option value="sms" ${fields.mode === 'sms' ? 'selected' : ''}>${t('modeSms')}</option>
              </select>
            </div>
            <div class="field">
              <label>${t('lblPhone')}</label>
              <input type="text" class="input" data-cf="number" placeholder="+66812345678" value="${escAttr(fields.number)}" />
            </div>
            ${fields.mode === 'sms' ? `
              <div class="field">
                <label>${t('lblSmsMessage')}</label>
                <textarea class="textarea" rows="3" data-cf="message">${escAttr(fields.message)}</textarea>
              </div>
            ` : ''}
          </div>
        `;
        break;
      case 'location':
        specificFieldsHtml = `
          <div class="form-grid">
            <div class="field"><label>${t('lblLat')}</label><input type="number" step="any" class="input" data-cf="lat" placeholder="13.7563" value="${escAttr(fields.lat)}" /></div>
            <div class="field"><label>${t('lblLng')}</label><input type="number" step="any" class="input" data-cf="lng" placeholder="100.5018" value="${escAttr(fields.lng)}" /></div>
            <div class="field form-span-2"><label>${t('lblLocLabel')}</label><input type="text" class="input" data-cf="label" value="${escAttr(fields.label)}" /></div>
          </div>
        `;
        break;
      case 'social':
        specificFieldsHtml = `
          <div class="form-grid-1">
            <div class="field">
              <label>${t('lblSocialPlatform')}</label>
              <select class="select" data-cf="platform">
                ${SOCIAL_PLATFORMS.map((p) => `<option value="${p.id}" ${fields.platform === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${t('lblSocialHandle')}</label>
              <input type="text" class="input" data-cf="urlOrHandle" placeholder="${escAttr(t('phSocialHandle'))}" value="${escAttr(fields.urlOrHandle)}" />
            </div>
          </div>
        `;
        break;
    }

    tabPanel.innerHTML = `
      <div class="section-block">
        <div class="section-heading">${t('lblContentType')}</div>
        <div class="type-grid">
          ${CONTENT_TYPES.map((tp) => `
            <button type="button" class="type-chip ${st.type === tp ? 'active' : ''}" data-type="${tp}">${t(`type_${tp}`)}</button>
          `).join('')}
        </div>
      </div>

      <div class="section-block">
        ${specificFieldsHtml}
        <div class="error-box hidden" id="content-errors-box" style="margin-top:10px;"></div>
      </div>

      <div class="section-block">
        <div class="form-grid">
          <div class="field">
            <label>${t('lblTitle')}</label>
            <input type="text" class="input" id="qr-entry-title" value="${escAttr(st.title)}" placeholder="My QR Code" />
          </div>
          <div class="field">
            <label>${t('lblCategory')}</label>
            <select class="select" id="qr-entry-cat">
              ${categories.map((c) => `<option value="${escAttr(c)}" ${st.category === c ? 'selected' : ''}>${escAttr(c)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="field">
          <label>${t('lblEncodedPreview')}</label>
          <div class="encoded-box" id="encoded-payload-box"></div>
        </div>
      </div>
    `;

    tabPanel.querySelectorAll('[data-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.type = btn.dataset.type;
        renderActiveTab();
        updatePreviewAndValidation();
      });
    });

    tabPanel.querySelectorAll('[data-cf]').forEach((el) => {
      const handler = () => {
        const key = el.dataset.cf;
        st.contentFields[st.type][key] = el.value;
        if ((st.type === 'wifi' && key === 'encryption') || (st.type === 'phone' && key === 'mode')) {
          renderActiveTab();
        }
        updatePreviewAndValidation();
      };
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', handler);
    });

    tabPanel.querySelectorAll('[data-cf-bool]').forEach((el) => {
      el.addEventListener('change', () => {
        st.contentFields[st.type][el.dataset.cfBool] = el.checked;
        updatePreviewAndValidation();
      });
    });

    tabPanel.querySelector('#qr-entry-title').addEventListener('input', (e) => {
      st.title = e.target.value;
    });
    tabPanel.querySelector('#qr-entry-cat').addEventListener('change', (e) => {
      st.category = e.target.value;
    });
  }

  function renderCornerEditor(key, title) {
    const c = st.design.corners[key];
    return `
      <div class="corner-subcard">
        <div style="font-size:12.5px;font-weight:700;">${title}</div>
        <div class="form-grid">
          <div class="field">
            <label>${t('lblCornerOuterShape')}</label>
            <select class="select" data-corner="${key}" data-cprop="outerShape">
              <option value="square" ${c.outerShape === 'square' ? 'selected' : ''}>${t('cShapeSquare')}</option>
              <option value="rounded" ${c.outerShape === 'rounded' ? 'selected' : ''}>${t('cShapeRounded')}</option>
              <option value="extra-rounded" ${c.outerShape === 'extra-rounded' ? 'selected' : ''}>${t('cShapeExtraRounded')}</option>
              <option value="circle" ${c.outerShape === 'circle' ? 'selected' : ''}>${t('cShapeCircle')}</option>
              <option value="leaf" ${c.outerShape === 'leaf' ? 'selected' : ''}>${t('cShapeLeaf')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblCornerInnerShape')}</label>
            <select class="select" data-corner="${key}" data-cprop="innerShape">
              <option value="square" ${c.innerShape === 'square' ? 'selected' : ''}>${t('cShapeSquare')}</option>
              <option value="rounded" ${c.innerShape === 'rounded' ? 'selected' : ''}>${t('cShapeRounded')}</option>
              <option value="circle" ${c.innerShape === 'circle' ? 'selected' : ''}>${t('cShapeCircle')}</option>
              <option value="diamond" ${c.innerShape === 'diamond' ? 'selected' : ''}>${t('cShapeDiamond')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblCornerOuterColor')}</label>
            <div class="color-input-row">
              <input type="color" class="color-swatch" data-corner-color="${key}" data-cprop="outerColor" value="${escAttr(c.outerColor || st.design.colors.fgColor)}" />
              <button type="button" class="btn btn-sm btn-ghost" data-corner-clear="${key}" data-cprop="outerColor">${t('btnClearColor')}</button>
            </div>
          </div>
          <div class="field">
            <label>${t('lblCornerInnerColor')}</label>
            <div class="color-input-row">
              <input type="color" class="color-swatch" data-corner-color="${key}" data-cprop="innerColor" value="${escAttr(c.innerColor || st.design.colors.fgColor)}" />
              <button type="button" class="btn btn-sm btn-ghost" data-corner-clear="${key}" data-cprop="innerColor">${t('btnClearColor')}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPatternTab() {
    const d = st.design;
    tabPanel.innerHTML = `
      <div class="section-block">
        <div class="section-heading">${t('secQrCore')}</div>
        <div class="field">
          <label>${t('lblErrorCorrection')}</label>
          <select class="select" id="d-ec">
            <option value="L" ${d.errorCorrection === 'L' ? 'selected' : ''}>${t('ecL')}</option>
            <option value="M" ${d.errorCorrection === 'M' ? 'selected' : ''}>${t('ecM')}</option>
            <option value="Q" ${d.errorCorrection === 'Q' ? 'selected' : ''}>${t('ecQ')}</option>
            <option value="H" ${d.errorCorrection === 'H' ? 'selected' : ''}>${t('ecH')}</option>
          </select>
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secPattern')}</div>
        <div class="form-grid">
          <div class="field">
            <label>${t('lblModuleShape')}</label>
            <select class="select" id="d-mod-shape">
              <option value="square" ${d.pattern.moduleShape === 'square' ? 'selected' : ''}>${t('shapeSquare')}</option>
              <option value="rounded" ${d.pattern.moduleShape === 'rounded' ? 'selected' : ''}>${t('shapeRounded')}</option>
              <option value="extra-rounded" ${d.pattern.moduleShape === 'extra-rounded' ? 'selected' : ''}>${t('shapeExtraRounded')}</option>
              <option value="dots" ${d.pattern.moduleShape === 'dots' ? 'selected' : ''}>${t('shapeDots')}</option>
              <option value="classy" ${d.pattern.moduleShape === 'classy' ? 'selected' : ''}>${t('shapeClassy')}</option>
              <option value="classy-rounded" ${d.pattern.moduleShape === 'classy-rounded' ? 'selected' : ''}>${t('shapeClassyRounded')}</option>
              <option value="diamond" ${d.pattern.moduleShape === 'diamond' ? 'selected' : ''}>${t('shapeDiamond')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblElementStyle')}</label>
            <select class="select" id="d-elem-style">
              <option value="standard" ${d.pattern.elementStyle === 'standard' ? 'selected' : ''}>${t('styleStandard')}</option>
              <option value="connected" ${d.pattern.elementStyle === 'connected' ? 'selected' : ''}>${t('styleConnected')}</option>
              <option value="horizontal" ${d.pattern.elementStyle === 'horizontal' ? 'selected' : ''}>${t('styleHorizontal')}</option>
              <option value="vertical" ${d.pattern.elementStyle === 'vertical' ? 'selected' : ''}>${t('styleVertical')}</option>
            </select>
          </div>
          <div class="field form-span-2">
            <label>${t('lblModuleScale')}</label>
            <div class="range-row">
              <input type="range" id="d-mod-scale" min="60" max="100" value="${Math.round(d.pattern.moduleScale * 100)}" />
              <span class="range-val" id="d-mod-scale-v">${Math.round(d.pattern.moduleScale * 100)}%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secCorners')}</div>
        <label class="checkbox-row" style="margin-bottom:10px;">
          <input type="checkbox" id="d-sync-corners" ${d.corners.syncAll ? 'checked' : ''} />
          <span>${t('lblSyncCorners')}</span>
        </label>
        ${d.corners.syncAll
          ? renderCornerEditor('topLeft', `${t('cornerTopLeft')} / ${t('cornerTopRight')} / ${t('cornerBottomLeft')}`)
          : `
            ${renderCornerEditor('topLeft', t('cornerTopLeft'))}
            ${renderCornerEditor('topRight', t('cornerTopRight'))}
            ${renderCornerEditor('bottomLeft', t('cornerBottomLeft'))}
          `
        }
      </div>
    `;

    tabPanel.querySelector('#d-ec').addEventListener('change', (e) => {
      d.errorCorrection = e.target.value;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#d-mod-shape').addEventListener('change', (e) => {
      d.pattern.moduleShape = e.target.value;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#d-elem-style').addEventListener('change', (e) => {
      d.pattern.elementStyle = e.target.value;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#d-mod-scale').addEventListener('input', (e) => {
      d.pattern.moduleScale = Number(e.target.value) / 100;
      tabPanel.querySelector('#d-mod-scale-v').textContent = `${e.target.value}%`;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#d-sync-corners').addEventListener('change', (e) => {
      d.corners.syncAll = e.target.checked;
      renderActiveTab();
      updatePreviewAndValidation();
    });

    tabPanel.querySelectorAll('[data-corner]').forEach((sel) => {
      sel.addEventListener('change', () => {
        d.corners[sel.dataset.corner][sel.dataset.cprop] = sel.value;
        updatePreviewAndValidation();
      });
    });
    tabPanel.querySelectorAll('[data-corner-color]').forEach((inp) => {
      inp.addEventListener('input', () => {
        d.corners[inp.dataset.cornerColor][inp.dataset.cprop] = inp.value;
        updatePreviewAndValidation();
      });
    });
    tabPanel.querySelectorAll('[data-corner-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.corners[btn.dataset.cornerClear][btn.dataset.cprop] = '';
        renderActiveTab();
        updatePreviewAndValidation();
      });
    });
  }

  function renderColorTab() {
    const c = st.design.colors;
    tabPanel.innerHTML = `
      <div class="section-block">
        <div class="section-heading">${t('secFgColor')}</div>
        <div class="form-grid">
          <div class="field form-span-2">
            <label>${t('lblColorMode')}</label>
            <select class="select" id="c-fg-type">
              <option value="solid" ${c.fgType === 'solid' ? 'selected' : ''}>${t('colorSolid')}</option>
              <option value="linear" ${c.fgType === 'linear' ? 'selected' : ''}>${t('colorLinear')}</option>
              <option value="radial" ${c.fgType === 'radial' ? 'selected' : ''}>${t('colorRadial')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblPrimaryColor')}</label>
            <div class="color-input-row">
              <input type="color" class="color-swatch" id="c-fg-1" value="${escAttr(c.fgColor)}" />
              <input type="text" class="input mono" id="c-fg-1-hex" value="${escAttr(c.fgColor)}" />
            </div>
          </div>
          ${c.fgType !== 'solid' ? `
            <div class="field">
              <label>${t('lblSecondaryColor')}</label>
              <div class="color-input-row">
                <input type="color" class="color-swatch" id="c-fg-2" value="${escAttr(c.fgColor2)}" />
                <input type="text" class="input mono" id="c-fg-2-hex" value="${escAttr(c.fgColor2)}" />
              </div>
            </div>
          ` : ''}
          ${c.fgType === 'linear' ? `
            <div class="field form-span-2">
              <label>${t('lblGradientAngle')}</label>
              <div class="range-row">
                <input type="range" id="c-fg-angle" min="0" max="360" value="${c.fgGradientAngle}" />
                <span class="range-val" id="c-fg-angle-v">${c.fgGradientAngle}°</span>
              </div>
            </div>
          ` : ''}
          <div class="field form-span-2">
            <label>${t('lblOpacity')}</label>
            <div class="range-row">
              <input type="range" id="c-fg-op" min="20" max="100" value="${Math.round(c.fgOpacity * 100)}" />
              <span class="range-val" id="c-fg-op-v">${Math.round(c.fgOpacity * 100)}%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secBgColor')}</div>
        <div class="form-grid">
          <div class="field form-span-2">
            <label>${t('lblColorMode')}</label>
            <select class="select" id="c-bg-type">
              <option value="solid" ${c.bgType === 'solid' ? 'selected' : ''}>${t('colorSolid')}</option>
              <option value="gradient" ${c.bgType === 'gradient' ? 'selected' : ''}>${t('colorLinear')}</option>
              <option value="transparent" ${c.bgType === 'transparent' ? 'selected' : ''}>${t('colorTransparent')}</option>
            </select>
          </div>
          ${c.bgType !== 'transparent' ? `
            <div class="field">
              <label>${t('lblPrimaryColor')}</label>
              <div class="color-input-row">
                <input type="color" class="color-swatch" id="c-bg-1" value="${escAttr(c.bgColor)}" />
                <input type="text" class="input mono" id="c-bg-1-hex" value="${escAttr(c.bgColor)}" />
              </div>
            </div>
            ${c.bgType === 'gradient' ? `
              <div class="field">
                <label>${t('lblSecondaryColor')}</label>
                <div class="color-input-row">
                  <input type="color" class="color-swatch" id="c-bg-2" value="${escAttr(c.bgColor2)}" />
                  <input type="text" class="input mono" id="c-bg-2-hex" value="${escAttr(c.bgColor2)}" />
                </div>
              </div>
              <div class="field form-span-2">
                <label>${t('lblGradientAngle')}</label>
                <div class="range-row">
                  <input type="range" id="c-bg-angle" min="0" max="360" value="${c.bgGradientAngle}" />
                  <span class="range-val" id="c-bg-angle-v">${c.bgGradientAngle}°</span>
                </div>
              </div>
            ` : ''}
            <div class="field form-span-2">
              <label>${t('lblOpacity')}</label>
              <div class="range-row">
                <input type="range" id="c-bg-op" min="10" max="100" value="${Math.round(c.bgOpacity * 100)}" />
                <span class="range-val" id="c-bg-op-v">${Math.round(c.bgOpacity * 100)}%</span>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    const bindColorPair = (pickerId, hexId, prop) => {
      const p = tabPanel.querySelector(pickerId);
      const h = tabPanel.querySelector(hexId);
      if (!p || !h) return;
      p.addEventListener('input', () => {
        c[prop] = p.value;
        h.value = p.value;
        updatePreviewAndValidation();
      });
      h.addEventListener('input', () => {
        if (/^#[0-9a-fA-F]{6}$/.test(h.value.trim())) {
          c[prop] = h.value.trim();
          p.value = c[prop];
          updatePreviewAndValidation();
        }
      });
    };

    tabPanel.querySelector('#c-fg-type').addEventListener('change', (e) => {
      c.fgType = e.target.value;
      renderActiveTab();
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#c-bg-type').addEventListener('change', (e) => {
      c.bgType = e.target.value;
      renderActiveTab();
      updatePreviewAndValidation();
    });

    bindColorPair('#c-fg-1', '#c-fg-1-hex', 'fgColor');
    bindColorPair('#c-fg-2', '#c-fg-2-hex', 'fgColor2');
    bindColorPair('#c-bg-1', '#c-bg-1-hex', 'bgColor');
    bindColorPair('#c-bg-2', '#c-bg-2-hex', 'bgColor2');

    tabPanel.querySelector('#c-fg-angle')?.addEventListener('input', (e) => {
      c.fgGradientAngle = Number(e.target.value);
      tabPanel.querySelector('#c-fg-angle-v').textContent = `${c.fgGradientAngle}°`;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#c-fg-op')?.addEventListener('input', (e) => {
      c.fgOpacity = Number(e.target.value) / 100;
      tabPanel.querySelector('#c-fg-op-v').textContent = `${e.target.value}%`;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#c-bg-angle')?.addEventListener('input', (e) => {
      c.bgGradientAngle = Number(e.target.value);
      tabPanel.querySelector('#c-bg-angle-v').textContent = `${c.bgGradientAngle}°`;
      updatePreviewAndValidation();
    });
    tabPanel.querySelector('#c-bg-op')?.addEventListener('input', (e) => {
      c.bgOpacity = Number(e.target.value) / 100;
      tabPanel.querySelector('#c-bg-op-v').textContent = `${e.target.value}%`;
      updatePreviewAndValidation();
    });
  }

  function renderLayoutTab() {
    const d = st.design;
    const l = d.layout;
    tabPanel.innerHTML = `
      <div class="section-block">
        <div class="section-heading">${t('secDimensions')}</div>
        <div class="form-grid">
          <div class="field form-span-2">
            <label>${t('lblQrSize')}</label>
            <div class="range-row">
              <input type="range" id="l-size" min="160" max="520" step="10" value="${d.size}" />
              <span class="range-val" id="l-size-v">${d.size}px</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblQuietMargin')}</label>
            <div class="range-row">
              <input type="range" id="l-margin" min="0" max="10" value="${d.margin}" />
              <span class="range-val" id="l-margin-v">${d.margin}</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblOuterPadding')}</label>
            <div class="range-row">
              <input type="range" id="l-padding" min="0" max="60" value="${d.padding}" />
              <span class="range-val" id="l-padding-v">${d.padding}px</span>
            </div>
          </div>
          <div class="field form-span-2">
            <label>${t('lblAlignment')}</label>
            <select class="select" id="l-align">
              <option value="left" ${d.alignment === 'left' ? 'selected' : ''}>${t('alignLeft')}</option>
              <option value="center" ${d.alignment === 'center' ? 'selected' : ''}>${t('alignCenter')}</option>
              <option value="right" ${d.alignment === 'right' ? 'selected' : ''}>${t('alignRight')}</option>
            </select>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secBgBorder')}</div>
        <div class="form-grid">
          <div class="field">
            <label>${t('lblBgStyle')}</label>
            <select class="select" id="l-bgstyle">
              <option value="flat" ${l.bgStyle === 'flat' ? 'selected' : ''}>${t('bgFlat')}</option>
              <option value="rounded-card" ${l.bgStyle === 'rounded-card' ? 'selected' : ''}>${t('bgRoundedCard')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblBorderStyle')}</label>
            <select class="select" id="l-bstyle">
              <option value="solid" ${l.borderStyle === 'solid' ? 'selected' : ''}>${t('bStyleSolid')}</option>
              <option value="dashed" ${l.borderStyle === 'dashed' ? 'selected' : ''}>${t('bStyleDashed')}</option>
              <option value="dotted" ${l.borderStyle === 'dotted' ? 'selected' : ''}>${t('bStyleDotted')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t('lblBorderWidth')}</label>
            <div class="range-row">
              <input type="range" id="l-bw" min="0" max="16" value="${l.borderWidth}" />
              <span class="range-val" id="l-bw-v">${l.borderWidth}px</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblBorderRadius')}</label>
            <div class="range-row">
              <input type="range" id="l-br" min="0" max="40" value="${l.borderRadius}" />
              <span class="range-val" id="l-br-v">${l.borderRadius}px</span>
            </div>
          </div>
          <div class="field form-span-2">
            <label>${t('lblBorderColor')}</label>
            <input type="color" class="color-swatch" id="l-bc" value="${escAttr(l.borderColor)}" />
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secFrame')}</div>
        <div class="form-grid">
          <div class="field form-span-2">
            <label>${t('lblFrameStyle')}</label>
            <select class="select" id="l-fstyle">
              <option value="none" ${l.frameStyle === 'none' ? 'selected' : ''}>${t('frameNone')}</option>
              <option value="simple" ${l.frameStyle === 'simple' ? 'selected' : ''}>${t('frameSimple')}</option>
              <option value="bottom-label" ${l.frameStyle === 'bottom-label' ? 'selected' : ''}>${t('frameBottomLabel')}</option>
              <option value="top-label" ${l.frameStyle === 'top-label' ? 'selected' : ''}>${t('frameTopLabel')}</option>
              <option value="badge-bottom" ${l.frameStyle === 'badge-bottom' ? 'selected' : ''}>${t('frameBadgeBottom')}</option>
              <option value="bubble-bottom" ${l.frameStyle === 'bubble-bottom' ? 'selected' : ''}>${t('frameBubbleBottom')}</option>
            </select>
          </div>
          ${l.frameStyle !== 'none' ? `
            <div class="field form-span-2">
              <label>${t('lblFrameText')}</label>
              <input type="text" class="input" id="l-ftext" value="${escAttr(l.frameText)}" />
            </div>
            <div class="field">
              <label>${t('lblFrameColor')}</label>
              <input type="color" class="color-swatch" id="l-fcolor" value="${escAttr(l.frameColor)}" />
            </div>
            <div class="field">
              <label>${t('lblFrameTextColor')}</label>
              <input type="color" class="color-swatch" id="l-ftcolor" value="${escAttr(l.frameTextColor)}" />
            </div>
            <div class="field form-span-2">
              <label>${t('lblFrameFontSize')}</label>
              <div class="range-row">
                <input type="range" id="l-ffont" min="12" max="32" value="${l.frameFontSize}" />
                <span class="range-val" id="l-ffont-v">${l.frameFontSize}px</span>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="section-block">
        <div class="section-heading">${t('secShadow')}</div>
        <label class="checkbox-row" style="margin-bottom:10px;">
          <input type="checkbox" id="l-sh-en" ${l.shadowEnabled ? 'checked' : ''} />
          <span>${t('lblShadowEnable')}</span>
        </label>
        ${l.shadowEnabled ? `
          <div class="form-grid">
            <div class="field">
              <label>${t('lblShadowColor')}</label>
              <input type="color" class="color-swatch" id="l-sh-col" value="${escAttr(l.shadowColor)}" />
            </div>
            <div class="field">
              <label>${t('lblShadowOpacity')}</label>
              <div class="range-row">
                <input type="range" id="l-sh-op" min="5" max="60" value="${Math.round(l.shadowOpacity * 100)}" />
                <span class="range-val" id="l-sh-op-v">${Math.round(l.shadowOpacity * 100)}%</span>
              </div>
            </div>
            <div class="field">
              <label>${t('lblShadowBlur')}</label>
              <div class="range-row">
                <input type="range" id="l-sh-blur" min="2" max="50" value="${l.shadowBlur}" />
                <span class="range-val" id="l-sh-blur-v">${l.shadowBlur}px</span>
              </div>
            </div>
            <div class="field">
              <label>${t('lblShadowOffsetY')}</label>
              <div class="range-row">
                <input type="range" id="l-sh-oy" min="-20" max="30" value="${l.shadowOffsetY}" />
                <span class="range-val" id="l-sh-oy-v">${l.shadowOffsetY}px</span>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const bindRange = (id, valId, suffix, setter) => {
      const el = tabPanel.querySelector(id);
      if (!el) return;
      el.addEventListener('input', () => {
        setter(Number(el.value));
        tabPanel.querySelector(valId).textContent = `${el.value}${suffix}`;
        updatePreviewAndValidation();
      });
    };

    bindRange('#l-size', '#l-size-v', 'px', (v) => { d.size = v; });
    bindRange('#l-margin', '#l-margin-v', '', (v) => { d.margin = v; });
    bindRange('#l-padding', '#l-padding-v', 'px', (v) => { d.padding = v; });
    bindRange('#l-bw', '#l-bw-v', 'px', (v) => { l.borderWidth = v; });
    bindRange('#l-br', '#l-br-v', 'px', (v) => { l.borderRadius = v; });
    bindRange('#l-ffont', '#l-ffont-v', 'px', (v) => { l.frameFontSize = v; });
    bindRange('#l-sh-op', '#l-sh-op-v', '%', (v) => { l.shadowOpacity = v / 100; });
    bindRange('#l-sh-blur', '#l-sh-blur-v', 'px', (v) => { l.shadowBlur = v; });
    bindRange('#l-sh-oy', '#l-sh-oy-v', 'px', (v) => { l.shadowOffsetY = v; });

    tabPanel.querySelector('#l-align').addEventListener('change', (e) => { d.alignment = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-bgstyle').addEventListener('change', (e) => { l.bgStyle = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-bstyle').addEventListener('change', (e) => { l.borderStyle = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-bc').addEventListener('input', (e) => { l.borderColor = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-fstyle').addEventListener('change', (e) => { l.frameStyle = e.target.value; renderActiveTab(); updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-ftext')?.addEventListener('input', (e) => { l.frameText = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-fcolor')?.addEventListener('input', (e) => { l.frameColor = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-ftcolor')?.addEventListener('input', (e) => { l.frameTextColor = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-sh-en').addEventListener('change', (e) => { l.shadowEnabled = e.target.checked; renderActiveTab(); updatePreviewAndValidation(); });
    tabPanel.querySelector('#l-sh-col')?.addEventListener('input', (e) => { l.shadowColor = e.target.value; updatePreviewAndValidation(); });
  }

  function renderLogoTab() {
    const lg = st.design.logo;
    tabPanel.innerHTML = `
      <div class="section-block">
        <div class="section-heading">${t('secLogoUpload')}</div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <button type="button" class="btn btn-primary" id="btn-upload-logo">
            ${icon('upload')} <span>${t('btnUploadLogo')}</span>
          </button>
          ${lg.dataUrl ? `
            <button type="button" class="btn btn-danger" id="btn-remove-logo">
              ${icon('trash')} <span>${t('btnRemoveLogo')}</span>
            </button>
          ` : ''}
        </div>
        ${lg.dataUrl ? `
          <div style="display:flex;align-items:center;gap:10px;padding:10px;background:var(--bg-subtle);border:1px solid var(--border);border-radius:var(--radius-sm);">
            <img src="${lg.dataUrl}" alt="Logo" style="width:42px;height:42px;object-fit:contain;border-radius:6px;background:#fff;border:1px solid var(--border);" />
            <div class="truncate" style="font-size:13px;font-weight:600;">${escAttr(lg.fileName || 'logo.png')}</div>
          </div>
        ` : `<div class="muted" style="font-size:13px;">${t('noLogoSelected')}</div>`}
      </div>

      <div class="section-block">
        <div class="form-grid">
          <div class="field form-span-2">
            <label>${t('lblLogoSize')}</label>
            <div class="range-row">
              <input type="range" id="lg-size" min="10" max="36" value="${Math.round(lg.size * 100)}" />
              <span class="range-val" id="lg-size-v">${Math.round(lg.size * 100)}%</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblLogoOffsetX')}</label>
            <div class="range-row">
              <input type="range" id="lg-ox" min="-20" max="20" value="${lg.offsetX}" />
              <span class="range-val" id="lg-ox-v">${lg.offsetX}%</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblLogoOffsetY')}</label>
            <div class="range-row">
              <input type="range" id="lg-oy" min="-20" max="20" value="${lg.offsetY}" />
              <span class="range-val" id="lg-oy-v">${lg.offsetY}%</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblLogoPadding')}</label>
            <div class="range-row">
              <input type="range" id="lg-pad" min="0" max="20" value="${lg.padding}" />
              <span class="range-val" id="lg-pad-v">${lg.padding}px</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblLogoBorderRadius')}</label>
            <div class="range-row">
              <input type="range" id="lg-rad" min="0" max="50" value="${lg.borderRadius}" />
              <span class="range-val" id="lg-rad-v">${lg.borderRadius}px</span>
            </div>
          </div>
          <div class="field">
            <label>${t('lblLogoBgColor')}</label>
            <input type="color" class="color-swatch" id="lg-bg" value="${escAttr(lg.bgColor)}" ${lg.bgTransparent ? 'disabled' : ''} />
          </div>
          <div class="field">
            <label>${t('lblLogoBorderColor')}</label>
            <input type="color" class="color-swatch" id="lg-bc" value="${escAttr(lg.borderColor)}" />
          </div>
          <div class="field form-span-2">
            <label>${t('lblLogoBorderWidth')}</label>
            <div class="range-row">
              <input type="range" id="lg-bw" min="0" max="8" value="${lg.borderWidth}" />
              <span class="range-val" id="lg-bw-v">${lg.borderWidth}px</span>
            </div>
          </div>
          <div class="field form-span-2">
            <label class="checkbox-row">
              <input type="checkbox" id="lg-bg-tr" ${lg.bgTransparent ? 'checked' : ''} />
              <span>${t('lblLogoBgTransparent')}</span>
            </label>
          </div>
          <div class="field form-span-2">
            <label class="checkbox-row">
              <input type="checkbox" id="lg-exc" ${lg.excavate ? 'checked' : ''} />
              <span>${t('lblLogoExcavate')}</span>
            </label>
          </div>
        </div>
      </div>
    `;

    tabPanel.querySelector('#btn-upload-logo').addEventListener('click', async () => {
      try {
        const res = await window.qrStudio.selectLogoImage();
        if (!res.canceled && res.dataUrl) {
          lg.dataUrl = res.dataUrl;
          lg.fileName = res.fileName;
          // Auto-bump Error Correction to H for better scannability when adding a logo
          if (st.design.errorCorrection === 'L' || st.design.errorCorrection === 'M') {
            st.design.errorCorrection = 'H';
          }
          renderActiveTab();
          updatePreviewAndValidation();
        }
      } catch (err) {
        notify({ type: 'error', message: err.message });
      }
    });

    tabPanel.querySelector('#btn-remove-logo')?.addEventListener('click', () => {
      lg.dataUrl = '';
      lg.fileName = '';
      renderActiveTab();
      updatePreviewAndValidation();
    });

    const bindR = (id, vid, suf, fn) => {
      tabPanel.querySelector(id).addEventListener('input', (e) => {
        fn(Number(e.target.value));
        tabPanel.querySelector(vid).textContent = `${e.target.value}${suf}`;
        updatePreviewAndValidation();
      });
    };
    bindR('#lg-size', '#lg-size-v', '%', (v) => { lg.size = v / 100; });
    bindR('#lg-ox', '#lg-ox-v', '%', (v) => { lg.offsetX = v; });
    bindR('#lg-oy', '#lg-oy-v', '%', (v) => { lg.offsetY = v; });
    bindR('#lg-pad', '#lg-pad-v', 'px', (v) => { lg.padding = v; });
    bindR('#lg-rad', '#lg-rad-v', 'px', (v) => { lg.borderRadius = v; });
    bindR('#lg-bw', '#lg-bw-v', 'px', (v) => { lg.borderWidth = v; });

    tabPanel.querySelector('#lg-bg').addEventListener('input', (e) => { lg.bgColor = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#lg-bc').addEventListener('input', (e) => { lg.borderColor = e.target.value; updatePreviewAndValidation(); });
    tabPanel.querySelector('#lg-bg-tr').addEventListener('change', (e) => { lg.bgTransparent = e.target.checked; renderActiveTab(); updatePreviewAndValidation(); });
    tabPanel.querySelector('#lg-exc').addEventListener('change', (e) => { lg.excavate = e.target.checked; updatePreviewAndValidation(); });
  }

  function renderBrandingTab() {
    const br = ctx.branding;
    const renderSection = (kind, heading, items) => `
      <div class="section-block">
        <div class="section-heading">${heading}</div>
        <div style="display:flex;gap:6px;">
          <input type="text" class="input" data-preset-input="${kind}" placeholder="${escAttr(t('phPresetName'))}" />
          <button type="button" class="btn btn-soft" data-preset-save="${kind}">${t('btnSavePreset')}</button>
        </div>
        <div class="preset-list">
          ${items.length === 0 ? `<div class="muted" style="font-size:12.5px;padding:4px 0;">${t('emptyPreset')}</div>` : items.map((item) => `
            <div class="preset-row">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                ${kind === 'palettes' ? `
                  <span class="preset-swatches">
                    <span class="preset-dot" style="background:${escAttr(item.config.fgColor || '#000')}"></span>
                    <span class="preset-dot" style="background:${escAttr(item.config.bgColor || '#fff')}"></span>
                  </span>
                ` : ''}
                <span class="truncate" style="font-size:13px;font-weight:600;">${escAttr(item.name)}</span>
              </div>
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn btn-sm" data-preset-apply="${kind}" data-id="${item.id}">${t('btnApply')}</button>
                <button type="button" class="btn btn-sm btn-ghost" data-preset-del="${kind}" data-id="${item.id}">${icon('trash', 'icon icon-sm')}</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    tabPanel.innerHTML = `
      <div class="muted" style="font-size:12.5px;margin-bottom:12px;">${t('brandingHint')}</div>
      ${renderSection('palettes', t('brPalettes'), br.palettes)}
      ${renderSection('styles', t('brStyles'), br.styles)}
      ${renderSection('frames', t('brFrames'), br.frames)}
      ${renderSection('logos', t('brLogos'), br.logos)}
    `;

    tabPanel.querySelectorAll('[data-preset-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const kind = btn.dataset.presetSave;
        const inp = tabPanel.querySelector(`[data-preset-input="${kind}"]`);
        const name = (inp.value || '').trim() || `${kind}-${Date.now().toString().slice(-4)}`;
        let config;
        if (kind === 'palettes') config = deepClone(st.design.colors);
        else if (kind === 'frames') config = {
          frameStyle: st.design.layout.frameStyle,
          frameColor: st.design.layout.frameColor,
          frameText: st.design.layout.frameText,
          frameTextColor: st.design.layout.frameTextColor,
          frameFontSize: st.design.layout.frameFontSize
        };
        else if (kind === 'logos') config = deepClone(st.design.logo);
        else config = deepClone(st.design);

        ctx.branding = await window.qrStudio.saveBrandingPreset(kind, { name, config });
        notify({ type: 'success', message: t('toastPresetSaved', { name }) });
        renderActiveTab();
      });
    });

    tabPanel.querySelectorAll('[data-preset-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.presetApply;
        const item = (ctx.branding[kind] || []).find((x) => x.id === btn.dataset.id);
        if (!item) return;
        if (kind === 'palettes') {
          st.design.colors = { ...st.design.colors, ...deepClone(item.config) };
        } else if (kind === 'frames') {
          st.design.layout = { ...st.design.layout, ...deepClone(item.config) };
        } else if (kind === 'logos') {
          st.design.logo = { ...st.design.logo, ...deepClone(item.config) };
        } else {
          st.design = deepClone(item.config);
        }
        notify({ type: 'info', message: t('toastPresetApplied', { name: item.name }) });
        updatePreviewAndValidation();
      });
    });

    tabPanel.querySelectorAll('[data-preset-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const kind = btn.dataset.presetDel;
        ctx.branding = await window.qrStudio.deleteBrandingPreset(kind, btn.dataset.id);
        notify({ type: 'info', message: t('toastPresetDeleted') });
        renderActiveTab();
      });
    });
  }

  function renderActiveTab() {
    st.activeTab = activeTab;
    container.querySelectorAll('#creator-tabs .tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
    if (activeTab === 'content') renderContentTab();
    else if (activeTab === 'pattern') renderPatternTab();
    else if (activeTab === 'color') renderColorTab();
    else if (activeTab === 'layout') renderLayoutTab();
    else if (activeTab === 'logo') renderLogoTab();
    else if (activeTab === 'branding') renderBrandingTab();
  }

  // Bind top-level tabs and buttons
  container.querySelectorAll('#creator-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderActiveTab();
      if (activeTab === 'content') updatePreviewAndValidation();
    });
  });

  container.querySelector('#btn-cancel-edit')?.addEventListener('click', () => {
    st.editingHistoryId = null;
    ctx.renderCurrentView();
  });

  container.querySelector('#btn-reset-design').addEventListener('click', () => {
    st.design = createDefaultDesign(ctx.settings);
    notify({ type: 'info', message: t('toastDesignReset') });
    renderActiveTab();
    updatePreviewAndValidation();
  });

  container.querySelector('#btn-copy-data').addEventListener('click', async () => {
    const enc = getEncoded();
    if (!enc.data) return;
    try {
      await navigator.clipboard.writeText(enc.data);
      notify({ type: 'success', message: t('toastCopied') });
    } catch {
      notify({ type: 'error', message: 'Clipboard unavailable' });
    }
  });

  const doSaveHistory = async () => {
    const enc = getEncoded();
    if (!enc.valid) return;
    const saved = await window.qrStudio.saveHistoryItem({
      id: st.editingHistoryId || undefined,
      title: (st.title || '').trim() || enc.summary || enc.suggestedFilename,
      type: st.type,
      contentFields: deepClone(st.contentFields[st.type]),
      encodedData: enc.data,
      design: deepClone(st.design),
      category: st.category || (ctx.history.categories && ctx.history.categories[0]) || 'ทั่วไป'
    });
    ctx.history = await window.qrStudio.getHistory();
    const wasEdit = Boolean(st.editingHistoryId);
    st.editingHistoryId = saved.id;
    notify({ type: 'success', message: wasEdit ? t('toastUpdatedHistory') : t('toastSavedHistory') });
    ctx.renderCurrentView();
  };

  const doExport = () => {
    const enc = getEncoded();
    if (!enc.valid) return;
    openExportModal({
      encodedData: enc.data,
      design: st.design,
      suggestedFilename: (st.title || '').trim() || enc.suggestedFilename,
      settings: ctx.settings
    });
  };

  container.querySelector('#btn-save-history').addEventListener('click', doSaveHistory);
  container.querySelector('#btn-export-qr').addEventListener('click', doExport);

  // Register shortcut callbacks for this active view
  ctx.activeViewActions = {
    saveHistory: doSaveHistory,
    exportQr: doExport,
    resetDesign: () => container.querySelector('#btn-reset-design').click()
  };

  renderActiveTab();
  updatePreviewAndValidation();

  return () => {
    if (valTimer) clearTimeout(valTimer);
    canvas.width = 0;
    canvas.height = 0;
  };
}
