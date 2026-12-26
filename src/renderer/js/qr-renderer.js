import QRCode from 'qrcode';
import { mergeDesignWithDefaults } from './state.js';

const logoImageCache = new Map();

function loadImage(dataUrl) {
  if (!dataUrl) return Promise.resolve(null);
  if (logoImageCache.has(dataUrl)) {
    return Promise.resolve(logoImageCache.get(dataUrl));
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (logoImageCache.size >= 3) {
        const firstKey = logoImageCache.keys().next().value;
        logoImageCache.delete(firstKey);
      }
      logoImageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function createQrMatrix(text, errorCorrectionLevel = 'M') {
  const safeText = String(text || '');
  if (!safeText) {
    throw new Error('QR content is empty');
  }
  const qr = QRCode.create(safeText, {
    errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(errorCorrectionLevel)
      ? errorCorrectionLevel
      : 'M'
  });
  return {
    size: qr.modules.size,
    data: qr.modules.data,
    version: qr.version
  };
}

function isFinderModule(row, col, size) {
  const inTL = row < 7 && col < 7;
  const inTR = row < 7 && col >= size - 7;
  const inBL = row >= size - 7 && col < 7;
  return inTL || inTR || inBL;
}

function hexToRgba(hex, alpha = 1) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, Number(alpha)));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function computeLayoutMetrics(design, targetSize) {
  const qrSize = Math.max(128, Number(targetSize) || Number(design.size) || 320);
  const scaleFactor = qrSize / 320;
  const padding = Math.round((Number(design.padding) || 0) * scaleFactor);
  const borderW = Math.round((Number(design.layout.borderWidth) || 0) * scaleFactor);
  const shadowMargin = design.layout.shadowEnabled
    ? Math.round((Number(design.layout.shadowBlur) || 16) * scaleFactor + Math.max(Math.abs(design.layout.shadowOffsetX || 0), Math.abs(design.layout.shadowOffsetY || 0)) * scaleFactor + 8 * scaleFactor)
    : 0;

  const frameStyle = design.layout.frameStyle || 'none';
  const hasFrame = frameStyle !== 'none';
  const framePad = hasFrame ? Math.round(16 * scaleFactor) : 0;
  const frameLabelH = ['bottom-label', 'top-label', 'badge-bottom', 'bubble-bottom'].includes(frameStyle)
    ? Math.round((Number(design.layout.frameFontSize) || 18) * 2.2 * scaleFactor)
    : 0;

  const cardW = qrSize + padding * 2 + framePad * 2 + borderW * 2;
  const cardH = qrSize + padding * 2 + framePad * 2 + frameLabelH + borderW * 2;

  const totalW = cardW + shadowMargin * 2;
  const totalH = cardH + shadowMargin * 2;

  const cardX = shadowMargin;
  const cardY = shadowMargin;

  let qrX = cardX + borderW + framePad + padding;
  let qrY = cardY + borderW + framePad + padding;
  if (frameStyle === 'top-label') {
    qrY += frameLabelH;
  }

  // Horizontal alignment inside padded area if alignment is left/right
  const availInnerW = cardW - borderW * 2 - framePad * 2;
  if (design.alignment === 'left') {
    qrX = cardX + borderW + framePad + Math.round(padding * 0.4);
  } else if (design.alignment === 'right') {
    qrX = cardX + borderW + framePad + availInnerW - qrSize - Math.round(padding * 0.4);
  }

  return {
    qrSize,
    scaleFactor,
    padding,
    borderW,
    shadowMargin,
    frameStyle,
    hasFrame,
    framePad,
    frameLabelH,
    cardX,
    cardY,
    cardW,
    cardH,
    totalW,
    totalH,
    qrX,
    qrY
  };
}

function getCornerConfig(design, key) {
  if (design.corners.syncAll) {
    return design.corners.topLeft;
  }
  return design.corners[key] || design.corners.topLeft;
}

function buildCanvasGradient(ctx, type, c1, c2, angleDeg, opacity, x, y, w, h) {
  if (type === 'solid') {
    return hexToRgba(c1, opacity);
  }
  if (type === 'radial') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.hypot(w, h) / 2;
    const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grad.addColorStop(0, hexToRgba(c1, opacity));
    grad.addColorStop(1, hexToRgba(c2, opacity));
    return grad;
  }
  const rad = ((Number(angleDeg) || 0) * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const dx = Math.cos(rad) * (w / 2);
  const dy = Math.sin(rad) * (h / 2);
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, hexToRgba(c1, opacity));
  grad.addColorStop(1, hexToRgba(c2, opacity));
  return grad;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function customRadiiRectPath(ctx, x, y, w, h, tl, tr, br, bl) {
  const clamp = (v) => Math.max(0, Math.min(v, w / 2, h / 2));
  tl = clamp(tl); tr = clamp(tr); br = clamp(br); bl = clamp(bl);
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function drawModuleCanvas(ctx, x, y, modSize, shape, scale, style, neighbors) {
  const s = modSize * Math.max(0.55, Math.min(1, scale));
  const offset = (modSize - s) / 2;
  let mx = x + offset;
  let my = y + offset;
  let mw = s;
  let mh = s;

  if (style === 'horizontal') {
    if (neighbors.left) { mx = x; mw += offset; }
    if (neighbors.right) { mw += offset; }
  } else if (style === 'vertical') {
    if (neighbors.top) { my = y; mh += offset; }
    if (neighbors.bottom) { mh += offset; }
  } else if (style === 'connected') {
    mx = x; my = y; mw = modSize; mh = modSize;
  }

  switch (shape) {
    case 'dots': {
      ctx.beginPath();
      ctx.arc(x + modSize / 2, y + modSize / 2, s / 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rounded': {
      roundRectPath(ctx, mx, my, mw, mh, s * 0.3);
      ctx.fill();
      break;
    }
    case 'extra-rounded': {
      const r = s * 0.48;
      const tl = (!neighbors.top && !neighbors.left) ? r : 0;
      const tr = (!neighbors.top && !neighbors.right) ? r : 0;
      const br = (!neighbors.bottom && !neighbors.right) ? r : 0;
      const bl = (!neighbors.bottom && !neighbors.left) ? r : 0;
      customRadiiRectPath(ctx, mx, my, mw, mh, tl, tr, br, bl);
      ctx.fill();
      break;
    }
    case 'classy': {
      const r = s * 0.45;
      customRadiiRectPath(ctx, mx, my, mw, mh, r, 0, r, 0);
      ctx.fill();
      break;
    }
    case 'classy-rounded': {
      const r = s * 0.48;
      customRadiiRectPath(ctx, mx, my, mw, mh, r, s * 0.15, r, s * 0.15);
      ctx.fill();
      break;
    }
    case 'diamond': {
      const cx = x + modSize / 2;
      const cy = y + modSize / 2;
      const half = s / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      ctx.lineTo(cx, cy + half);
      ctx.lineTo(cx - half, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'square':
    default: {
      ctx.fillRect(mx, my, mw + 0.25, mh + 0.25);
      break;
    }
  }
}

function drawFinderCanvas(ctx, x, y, modSize, cfg, defaultFill) {
  const outerSize = modSize * 7;
  const strokeW = modSize;
  const innerSize = modSize * 3;
  const innerX = x + modSize * 2;
  const innerY = y + modSize * 2;

  const outerFill = cfg.outerColor || defaultFill;
  const innerFill = cfg.innerColor || defaultFill;

  // Outer ring (stroke centered at +strokeW/2)
  const rx = x + strokeW / 2;
  const ry = y + strokeW / 2;
  const rw = outerSize - strokeW;
  const rh = outerSize - strokeW;

  ctx.save();
  ctx.strokeStyle = outerFill;
  ctx.lineWidth = strokeW;

  switch (cfg.outerShape) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(x + outerSize / 2, y + outerSize / 2, rw / 2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'rounded': {
      roundRectPath(ctx, rx, ry, rw, rh, modSize * 1.4);
      ctx.stroke();
      break;
    }
    case 'extra-rounded': {
      roundRectPath(ctx, rx, ry, rw, rh, modSize * 2.2);
      ctx.stroke();
      break;
    }
    case 'leaf': {
      customRadiiRectPath(ctx, rx, ry, rw, rh, modSize * 2.4, modSize * 0.4, modSize * 2.4, modSize * 0.4);
      ctx.stroke();
      break;
    }
    case 'square':
    default: {
      ctx.strokeRect(rx, ry, rw, rh);
      break;
    }
  }

  // Inner dot
  ctx.fillStyle = innerFill;
  switch (cfg.innerShape) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(innerX + innerSize / 2, innerY + innerSize / 2, innerSize / 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rounded': {
      roundRectPath(ctx, innerX, innerY, innerSize, innerSize, modSize * 0.8);
      ctx.fill();
      break;
    }
    case 'diamond': {
      const cx = innerX + innerSize / 2;
      const cy = innerY + innerSize / 2;
      const half = innerSize * 0.54;
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      ctx.lineTo(cx, cy + half);
      ctx.lineTo(cx - half, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'square':
    default: {
      ctx.fillRect(innerX, innerY, innerSize, innerSize);
      break;
    }
  }
  ctx.restore();
}

export async function renderQrToCanvas(canvas, encodedData, rawDesign, options = {}) {
  const design = mergeDesignWithDefaults(rawDesign);
  const matrix = createQrMatrix(encodedData, design.errorCorrection);
  const m = computeLayoutMetrics(design, options.size || design.size);
  const dpr = options.dpr || 1;
  const forceOpaqueBg = Boolean(options.forceOpaqueBg);

  canvas.width = Math.round(m.totalW * dpr);
  canvas.height = Math.round(m.totalH * dpr);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, m.totalW, m.totalH);

  // If exporting JPG, paint solid white underneath transparent areas
  if (forceOpaqueBg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, m.totalW, m.totalH);
  }

  const cardRadius = design.layout.bgStyle === 'rounded-card'
    ? Math.max(12, Number(design.layout.borderRadius) || 12) * m.scaleFactor
    : (Number(design.layout.borderRadius) || 0) * m.scaleFactor;

  // Card background + shadow + frame container
  ctx.save();
  if (design.layout.shadowEnabled) {
    ctx.shadowColor = hexToRgba(design.layout.shadowColor, design.layout.shadowOpacity);
    ctx.shadowBlur = (Number(design.layout.shadowBlur) || 20) * m.scaleFactor;
    ctx.shadowOffsetX = (Number(design.layout.shadowOffsetX) || 0) * m.scaleFactor;
    ctx.shadowOffsetY = (Number(design.layout.shadowOffsetY) || 8) * m.scaleFactor;
  }

  const bgType = design.colors.bgType;
  if (bgType !== 'transparent' || design.layout.shadowEnabled || m.hasFrame) {
    roundRectPath(ctx, m.cardX, m.cardY, m.cardW, m.cardH, cardRadius);
    if (m.hasFrame && ['bottom-label', 'top-label', 'simple'].includes(m.frameStyle)) {
      ctx.fillStyle = design.layout.frameColor || '#2563EB';
      ctx.fill();
    } else if (bgType !== 'transparent') {
      ctx.fillStyle = buildCanvasGradient(
        ctx,
        bgType === 'gradient' ? 'linear' : 'solid',
        design.colors.bgColor,
        design.colors.bgColor2,
        design.colors.bgGradientAngle,
        design.colors.bgOpacity,
        m.cardX,
        m.cardY,
        m.cardW,
        m.cardH
      );
      ctx.fill();
    } else if (design.layout.shadowEnabled) {
      ctx.fillStyle = 'rgba(255,255,255,0.01)';
      ctx.fill();
    }
  }
  ctx.restore();

  // Inner QR surface when frame wraps the card
  if (m.hasFrame && ['bottom-label', 'top-label', 'simple'].includes(m.frameStyle)) {
    const innerX = m.cardX + m.borderW + m.framePad;
    const innerY = m.cardY + m.borderW + m.framePad + (m.frameStyle === 'top-label' ? m.frameLabelH : 0);
    const innerW = m.cardW - m.borderW * 2 - m.framePad * 2;
    const innerH = m.qrSize + m.padding * 2;
    roundRectPath(ctx, innerX, innerY, innerW, innerH, Math.max(4, cardRadius * 0.65));
    if (bgType !== 'transparent') {
      ctx.fillStyle = buildCanvasGradient(
        ctx,
        bgType === 'gradient' ? 'linear' : 'solid',
        design.colors.bgColor,
        design.colors.bgColor2,
        design.colors.bgGradientAngle,
        design.colors.bgOpacity,
        innerX,
        innerY,
        innerW,
        innerH
      );
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
  }

  // Border around card
  if (m.borderW > 0) {
    ctx.save();
    ctx.strokeStyle = design.layout.borderColor || '#CBD5E1';
    ctx.lineWidth = m.borderW;
    if (design.layout.borderStyle === 'dashed') {
      ctx.setLineDash([m.borderW * 3, m.borderW * 2]);
    } else if (design.layout.borderStyle === 'dotted') {
      ctx.setLineDash([m.borderW, m.borderW * 1.5]);
    }
    roundRectPath(
      ctx,
      m.cardX + m.borderW / 2,
      m.cardY + m.borderW / 2,
      m.cardW - m.borderW,
      m.cardH - m.borderW,
      cardRadius
    );
    ctx.stroke();
    ctx.restore();
  }

  // Badge or speech bubble frame labels
  const frameText = String(design.layout.frameText || '').trim();
  const fontSize = Math.round((Number(design.layout.frameFontSize) || 18) * m.scaleFactor);
  if (m.hasFrame && frameText && m.frameStyle !== 'simple') {
    ctx.save();
    ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (m.frameStyle === 'bottom-label') {
      ctx.fillStyle = design.layout.frameTextColor || '#FFFFFF';
      const ty = m.cardY + m.cardH - m.borderW - (m.frameLabelH + m.framePad) / 2;
      ctx.fillText(frameText, m.cardX + m.cardW / 2, ty, m.cardW - m.framePad * 2);
    } else if (m.frameStyle === 'top-label') {
      ctx.fillStyle = design.layout.frameTextColor || '#FFFFFF';
      const ty = m.cardY + m.borderW + (m.frameLabelH + m.framePad) / 2;
      ctx.fillText(frameText, m.cardX + m.cardW / 2, ty, m.cardW - m.framePad * 2);
    } else if (m.frameStyle === 'badge-bottom' || m.frameStyle === 'bubble-bottom') {
      const pillW = Math.min(m.cardW - m.framePad * 2, Math.max(m.qrSize * 0.65, ctx.measureText(frameText).width + 36 * m.scaleFactor));
      const pillH = Math.round(m.frameLabelH * 0.8);
      const pillX = m.cardX + (m.cardW - pillW) / 2;
      const pillY = m.cardY + m.cardH - m.borderW - m.framePad - pillH;
      ctx.fillStyle = design.layout.frameColor || '#2563EB';
      roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();
      if (m.frameStyle === 'bubble-bottom') {
        const cx = m.cardX + m.cardW / 2;
        const tri = 8 * m.scaleFactor;
        ctx.beginPath();
        ctx.moveTo(cx - tri, pillY + 1);
        ctx.lineTo(cx + tri, pillY + 1);
        ctx.lineTo(cx, pillY - tri);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = design.layout.frameTextColor || '#FFFFFF';
      ctx.fillText(frameText, m.cardX + m.cardW / 2, pillY + pillH / 2 + 1, pillW - 16 * m.scaleFactor);
    }
    ctx.restore();
  }

  // QR matrix positioning
  const quiet = Math.max(0, Number(design.margin) || 0);
  const totalModules = matrix.size + quiet * 2;
  const modSize = m.qrSize / totalModules;
  const originX = m.qrX + quiet * modSize;
  const originY = m.qrY + quiet * modSize;
  const qrInnerW = matrix.size * modSize;

  // Logo excavation bounds (if logo is present & excavate enabled)
  const hasLogo = Boolean(design.logo.dataUrl);
  let logoBox = null;
  let logoCoverageRatio = 0;
  if (hasLogo) {
    const logoRatio = Math.max(0.08, Math.min(0.4, Number(design.logo.size) || 0.2));
    const logoW = qrInnerW * logoRatio;
    const logoH = logoW;
    const logoPad = (Number(design.logo.padding) || 0) * m.scaleFactor;
    const boxW = logoW + logoPad * 2;
    const boxH = logoH + logoPad * 2;
    const ox = ((Number(design.logo.offsetX) || 0) / 100) * qrInnerW;
    const oy = ((Number(design.logo.offsetY) || 0) / 100) * qrInnerW;
    const boxX = originX + (qrInnerW - boxW) / 2 + ox;
    const boxY = originY + (qrInnerW - boxH) / 2 + oy;
    logoBox = { boxX, boxY, boxW, boxH, logoW, logoH, logoPad };
    logoCoverageRatio = (boxW * boxH) / (qrInnerW * qrInnerW);
  }

  const fgFill = buildCanvasGradient(
    ctx,
    design.colors.fgType,
    design.colors.fgColor,
    design.colors.fgColor2,
    design.colors.fgGradientAngle,
    design.colors.fgOpacity,
    originX,
    originY,
    qrInnerW,
    qrInnerW
  );

  // Draw data modules
  ctx.fillStyle = fgFill;
  const getBit = (r, c) => {
    if (r < 0 || c < 0 || r >= matrix.size || c >= matrix.size) return false;
    return Boolean(matrix.data[r * matrix.size + c]);
  };

  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (!getBit(r, c)) continue;
      if (isFinderModule(r, c, matrix.size)) continue;

      const px = originX + c * modSize;
      const py = originY + r * modSize;

      // Excavate modules covered by logo
      if (logoBox && design.logo.excavate) {
        if (
          px + modSize > logoBox.boxX &&
          px < logoBox.boxX + logoBox.boxW &&
          py + modSize > logoBox.boxY &&
          py < logoBox.boxY + logoBox.boxH
        ) {
          continue;
        }
      }

      const neighbors = {
        top: !isFinderModule(r - 1, c, matrix.size) && getBit(r - 1, c),
        bottom: !isFinderModule(r + 1, c, matrix.size) && getBit(r + 1, c),
        left: !isFinderModule(r, c - 1, matrix.size) && getBit(r, c - 1),
        right: !isFinderModule(r, c + 1, matrix.size) && getBit(r, c + 1)
      };

      drawModuleCanvas(
        ctx,
        px,
        py,
        modSize,
        design.pattern.moduleShape,
        design.pattern.moduleScale,
        design.pattern.elementStyle,
        neighbors
      );
    }
  }

  // Draw the 3 corner finder patterns independently
  drawFinderCanvas(ctx, originX, originY, modSize, getCornerConfig(design, 'topLeft'), fgFill);
  drawFinderCanvas(ctx, originX + (matrix.size - 7) * modSize, originY, modSize, getCornerConfig(design, 'topRight'), fgFill);
  drawFinderCanvas(ctx, originX, originY + (matrix.size - 7) * modSize, modSize, getCornerConfig(design, 'bottomLeft'), fgFill);

  // Draw Logo on top
  if (logoBox) {
    const img = await loadImage(design.logo.dataUrl);
    if (img) {
      const lRad = (Number(design.logo.borderRadius) || 0) * m.scaleFactor;
      const lBorderW = (Number(design.logo.borderWidth) || 0) * m.scaleFactor;

      ctx.save();
      if (!design.logo.bgTransparent) {
        roundRectPath(ctx, logoBox.boxX, logoBox.boxY, logoBox.boxW, logoBox.boxH, lRad);
        ctx.fillStyle = design.logo.bgColor || '#FFFFFF';
        ctx.fill();
      }
      if (lBorderW > 0) {
        roundRectPath(ctx, logoBox.boxX, logoBox.boxY, logoBox.boxW, logoBox.boxH, lRad);
        ctx.strokeStyle = design.logo.borderColor || '#E2E8F0';
        ctx.lineWidth = lBorderW;
        ctx.stroke();
      }

      // Clip & fit logo preserving aspect ratio
      const imgX = logoBox.boxX + logoBox.logoPad;
      const imgY = logoBox.boxY + logoBox.logoPad;
      const imgRadius = Math.max(0, lRad - logoBox.logoPad * 0.4);
      roundRectPath(ctx, imgX, imgY, logoBox.logoW, logoBox.logoH, imgRadius);
      ctx.clip();

      const imgRatio = img.width / img.height || 1;
      let dw = logoBox.logoW;
      let dh = logoBox.logoH;
      if (imgRatio > 1) {
        dh = dw / imgRatio;
      } else {
        dw = dh * imgRatio;
      }
      ctx.drawImage(
        img,
        imgX + (logoBox.logoW - dw) / 2,
        imgY + (logoBox.logoH - dh) / 2,
        dw,
        dh
      );
      ctx.restore();
    }
  }

  ctx.restore();

  return {
    matrixSize: matrix.size,
    version: matrix.version,
    totalWidth: m.totalW,
    totalHeight: m.totalH,
    aspectRatio: m.totalW / m.totalH,
    modulePx: modSize,
    logoCoverageRatio
  };
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function svgRoundedRectPath(x, y, w, h, tl, tr, br, bl) {
  const clamp = (v) => Math.max(0, Math.min(v, w / 2, h / 2));
  tl = clamp(tl); tr = clamp(tr); br = clamp(br); bl = clamp(bl);
  const f = (n) => Number(n.toFixed(2));
  return `M${f(x + tl)},${f(y)} H${f(x + w - tr)} Q${f(x + w)},${f(y)} ${f(x + w)},${f(y + tr)} V${f(y + h - br)} Q${f(x + w)},${f(y + h)} ${f(x + w - br)},${f(y + h)} H${f(x + bl)} Q${f(x)},${f(y + h)} ${f(x)},${f(y + h - bl)} V${f(y + tl)} Q${f(x)},${f(y)} ${f(x + tl)},${f(y)} Z`;
}

/**
 * Generates an exact standalone vector SVG matching the Canvas2D preview.
 */
export function renderQrToSvg(encodedData, rawDesign, options = {}) {
  const design = mergeDesignWithDefaults(rawDesign);
  const matrix = createQrMatrix(encodedData, design.errorCorrection);
  const m = computeLayoutMetrics(design, options.size || design.size);

  const f = (n) => Number(n.toFixed(2));
  const defs = [];
  const parts = [];

  const cardRadius = design.layout.bgStyle === 'rounded-card'
    ? Math.max(12, Number(design.layout.borderRadius) || 12) * m.scaleFactor
    : (Number(design.layout.borderRadius) || 0) * m.scaleFactor;

  if (design.layout.shadowEnabled) {
    defs.push(`
      <filter id="qrShadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="${f((design.layout.shadowOffsetX || 0) * m.scaleFactor)}" dy="${f((design.layout.shadowOffsetY || 8) * m.scaleFactor)}" stdDeviation="${f(((design.layout.shadowBlur || 20) * m.scaleFactor) / 2)}" flood-color="${escapeXml(design.layout.shadowColor)}" flood-opacity="${f(design.layout.shadowOpacity)}"/>
      </filter>
    `);
  }

  // Background gradient def
  let bgFillAttr = 'none';
  if (design.colors.bgType === 'solid') {
    bgFillAttr = hexToRgba(design.colors.bgColor, design.colors.bgOpacity);
  } else if (design.colors.bgType === 'gradient') {
    const rad = ((Number(design.colors.bgGradientAngle) || 135) * Math.PI) / 180;
    const x1 = 50 - Math.cos(rad) * 50;
    const y1 = 50 - Math.sin(rad) * 50;
    const x2 = 50 + Math.cos(rad) * 50;
    const y2 = 50 + Math.sin(rad) * 50;
    defs.push(`
      <linearGradient id="bgGrad" x1="${f(x1)}%" y1="${f(y1)}%" x2="${f(x2)}%" y2="${f(y2)}%">
        <stop offset="0%" stop-color="${escapeXml(design.colors.bgColor)}" stop-opacity="${f(design.colors.bgOpacity)}"/>
        <stop offset="100%" stop-color="${escapeXml(design.colors.bgColor2)}" stop-opacity="${f(design.colors.bgOpacity)}"/>
      </linearGradient>
    `);
    bgFillAttr = 'url(#bgGrad)';
  }

  // Foreground gradient def
  let fgFillAttr = hexToRgba(design.colors.fgColor, design.colors.fgOpacity);
  if (design.colors.fgType === 'linear') {
    const rad = ((Number(design.colors.fgGradientAngle) || 45) * Math.PI) / 180;
    const x1 = 50 - Math.cos(rad) * 50;
    const y1 = 50 - Math.sin(rad) * 50;
    const x2 = 50 + Math.cos(rad) * 50;
    const y2 = 50 + Math.sin(rad) * 50;
    defs.push(`
      <linearGradient id="fgGrad" x1="${f(x1)}%" y1="${f(y1)}%" x2="${f(x2)}%" y2="${f(y2)}%">
        <stop offset="0%" stop-color="${escapeXml(design.colors.fgColor)}" stop-opacity="${f(design.colors.fgOpacity)}"/>
        <stop offset="100%" stop-color="${escapeXml(design.colors.fgColor2)}" stop-opacity="${f(design.colors.fgOpacity)}"/>
      </linearGradient>
    `);
    fgFillAttr = 'url(#fgGrad)';
  } else if (design.colors.fgType === 'radial') {
    defs.push(`
      <radialGradient id="fgGrad" cx="50%" cy="50%" r="65%">
        <stop offset="0%" stop-color="${escapeXml(design.colors.fgColor)}" stop-opacity="${f(design.colors.fgOpacity)}"/>
        <stop offset="100%" stop-color="${escapeXml(design.colors.fgColor2)}" stop-opacity="${f(design.colors.fgOpacity)}"/>
      </radialGradient>
    `);
    fgFillAttr = 'url(#fgGrad)';
  }

  const shadowAttr = design.layout.shadowEnabled ? ' filter="url(#qrShadow)"' : '';

  // Outer card / frame background
  if (m.hasFrame && ['bottom-label', 'top-label', 'simple'].includes(m.frameStyle)) {
    parts.push(`<rect x="${f(m.cardX)}" y="${f(m.cardY)}" width="${f(m.cardW)}" height="${f(m.cardH)}" rx="${f(cardRadius)}" fill="${escapeXml(design.layout.frameColor || '#2563EB')}"${shadowAttr}/>`);
    const innerX = m.cardX + m.borderW + m.framePad;
    const innerY = m.cardY + m.borderW + m.framePad + (m.frameStyle === 'top-label' ? m.frameLabelH : 0);
    const innerW = m.cardW - m.borderW * 2 - m.framePad * 2;
    const innerH = m.qrSize + m.padding * 2;
    const innerBg = bgFillAttr === 'none' ? '#FFFFFF' : bgFillAttr;
    parts.push(`<rect x="${f(innerX)}" y="${f(innerY)}" width="${f(innerW)}" height="${f(innerH)}" rx="${f(Math.max(4, cardRadius * 0.65))}" fill="${innerBg}"/>`);
  } else if (bgFillAttr !== 'none') {
    parts.push(`<rect x="${f(m.cardX)}" y="${f(m.cardY)}" width="${f(m.cardW)}" height="${f(m.cardH)}" rx="${f(cardRadius)}" fill="${bgFillAttr}"${shadowAttr}/>`);
  }

  // Border
  if (m.borderW > 0) {
    let dashAttr = '';
    if (design.layout.borderStyle === 'dashed') dashAttr = ` stroke-dasharray="${f(m.borderW * 3)} ${f(m.borderW * 2)}"`;
    if (design.layout.borderStyle === 'dotted') dashAttr = ` stroke-dasharray="${f(m.borderW)} ${f(m.borderW * 1.5)}"`;
    parts.push(`<rect x="${f(m.cardX + m.borderW / 2)}" y="${f(m.cardY + m.borderW / 2)}" width="${f(m.cardW - m.borderW)}" height="${f(m.cardH - m.borderW)}" rx="${f(cardRadius)}" fill="none" stroke="${escapeXml(design.layout.borderColor)}" stroke-width="${f(m.borderW)}"${dashAttr}/>`);
  }

  // Frame text
  const frameText = String(design.layout.frameText || '').trim();
  const fontSize = Math.round((Number(design.layout.frameFontSize) || 18) * m.scaleFactor);
  if (m.hasFrame && frameText && m.frameStyle !== 'simple') {
    const cx = m.cardX + m.cardW / 2;
    if (m.frameStyle === 'bottom-label') {
      const ty = m.cardY + m.cardH - m.borderW - (m.frameLabelH + m.framePad) / 2;
      parts.push(`<text x="${f(cx)}" y="${f(ty)}" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="${fontSize}" fill="${escapeXml(design.layout.frameTextColor)}">${escapeXml(frameText)}</text>`);
    } else if (m.frameStyle === 'top-label') {
      const ty = m.cardY + m.borderW + (m.frameLabelH + m.framePad) / 2;
      parts.push(`<text x="${f(cx)}" y="${f(ty)}" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="${fontSize}" fill="${escapeXml(design.layout.frameTextColor)}">${escapeXml(frameText)}</text>`);
    } else if (m.frameStyle === 'badge-bottom' || m.frameStyle === 'bubble-bottom') {
      const pillW = Math.min(m.cardW - m.framePad * 2, Math.max(m.qrSize * 0.65, frameText.length * fontSize * 0.65 + 36 * m.scaleFactor));
      const pillH = m.frameLabelH * 0.8;
      const pillX = m.cardX + (m.cardW - pillW) / 2;
      const pillY = m.cardY + m.cardH - m.borderW - m.framePad - pillH;
      parts.push(`<rect x="${f(pillX)}" y="${f(pillY)}" width="${f(pillW)}" height="${f(pillH)}" rx="${f(pillH / 2)}" fill="${escapeXml(design.layout.frameColor)}"/>`);
      if (m.frameStyle === 'bubble-bottom') {
        const tri = 8 * m.scaleFactor;
        parts.push(`<polygon points="${f(cx - tri)},${f(pillY + 1)} ${f(cx + tri)},${f(pillY + 1)} ${f(cx)},${f(pillY - tri)}" fill="${escapeXml(design.layout.frameColor)}"/>`);
      }
      parts.push(`<text x="${f(cx)}" y="${f(pillY + pillH / 2 + 1)}" text-anchor="middle" dominant-baseline="central" font-family="Segoe UI, system-ui, sans-serif" font-weight="700" font-size="${fontSize}" fill="${escapeXml(design.layout.frameTextColor)}">${escapeXml(frameText)}</text>`);
    }
  }

  // Matrix modules
  const quiet = Math.max(0, Number(design.margin) || 0);
  const totalModules = matrix.size + quiet * 2;
  const modSize = m.qrSize / totalModules;
  const originX = m.qrX + quiet * modSize;
  const originY = m.qrY + quiet * modSize;
  const qrInnerW = matrix.size * modSize;

  const hasLogo = Boolean(design.logo.dataUrl);
  let logoBox = null;
  if (hasLogo) {
    const logoRatio = Math.max(0.08, Math.min(0.4, Number(design.logo.size) || 0.2));
    const logoW = qrInnerW * logoRatio;
    const logoH = logoW;
    const logoPad = (Number(design.logo.padding) || 0) * m.scaleFactor;
    const boxW = logoW + logoPad * 2;
    const boxH = logoH + logoPad * 2;
    const ox = ((Number(design.logo.offsetX) || 0) / 100) * qrInnerW;
    const oy = ((Number(design.logo.offsetY) || 0) / 100) * qrInnerW;
    const boxX = originX + (qrInnerW - boxW) / 2 + ox;
    const boxY = originY + (qrInnerW - boxH) / 2 + oy;
    logoBox = { boxX, boxY, boxW, boxH, logoW, logoH, logoPad };
  }

  const getBit = (r, c) => {
    if (r < 0 || c < 0 || r >= matrix.size || c >= matrix.size) return false;
    return Boolean(matrix.data[r * matrix.size + c]);
  };

  const modulePaths = [];
  const scale = Math.max(0.55, Math.min(1, Number(design.pattern.moduleScale) || 1));
  const shape = design.pattern.moduleShape || 'square';
  const style = design.pattern.elementStyle || 'standard';

  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (!getBit(r, c) || isFinderModule(r, c, matrix.size)) continue;
      const x = originX + c * modSize;
      const y = originY + r * modSize;

      if (logoBox && design.logo.excavate) {
        if (
          x + modSize > logoBox.boxX &&
          x < logoBox.boxX + logoBox.boxW &&
          y + modSize > logoBox.boxY &&
          y < logoBox.boxY + logoBox.boxH
        ) {
          continue;
        }
      }

      const neighbors = {
        top: !isFinderModule(r - 1, c, matrix.size) && getBit(r - 1, c),
        bottom: !isFinderModule(r + 1, c, matrix.size) && getBit(r + 1, c),
        left: !isFinderModule(r, c - 1, matrix.size) && getBit(r, c - 1),
        right: !isFinderModule(r, c + 1, matrix.size) && getBit(r, c + 1)
      };

      const s = modSize * scale;
      const off = (modSize - s) / 2;
      let mx = x + off;
      let my = y + off;
      let mw = s;
      let mh = s;

      if (style === 'horizontal') {
        if (neighbors.left) { mx = x; mw += off; }
        if (neighbors.right) { mw += off; }
      } else if (style === 'vertical') {
        if (neighbors.top) { my = y; mh += off; }
        if (neighbors.bottom) { mh += off; }
      } else if (style === 'connected') {
        mx = x; my = y; mw = modSize; mh = modSize;
      }

      if (shape === 'dots') {
        const cx = x + modSize / 2;
        const cy = y + modSize / 2;
        const rad = s / 2;
        modulePaths.push(`M${f(cx - rad)},${f(cy)} a${f(rad)},${f(rad)} 0 1,0 ${f(rad * 2)},0 a${f(rad)},${f(rad)} 0 1,0 ${f(-rad * 2)},0`);
      } else if (shape === 'rounded') {
        modulePaths.push(svgRoundedRectPath(mx, my, mw, mh, s * 0.3, s * 0.3, s * 0.3, s * 0.3));
      } else if (shape === 'extra-rounded') {
        const rad = s * 0.48;
        modulePaths.push(svgRoundedRectPath(
          mx, my, mw, mh,
          (!neighbors.top && !neighbors.left) ? rad : 0,
          (!neighbors.top && !neighbors.right) ? rad : 0,
          (!neighbors.bottom && !neighbors.right) ? rad : 0,
          (!neighbors.bottom && !neighbors.left) ? rad : 0
        ));
      } else if (shape === 'classy') {
        modulePaths.push(svgRoundedRectPath(mx, my, mw, mh, s * 0.45, 0, s * 0.45, 0));
      } else if (shape === 'classy-rounded') {
        modulePaths.push(svgRoundedRectPath(mx, my, mw, mh, s * 0.48, s * 0.15, s * 0.48, s * 0.15));
      } else if (shape === 'diamond') {
        const cx = x + modSize / 2;
        const cy = y + modSize / 2;
        const half = s / 2;
        modulePaths.push(`M${f(cx)},${f(cy - half)} L${f(cx + half)},${f(cy)} L${f(cx)},${f(cy + half)} L${f(cx - half)},${f(cy)} Z`);
      } else {
        modulePaths.push(`M${f(mx)},${f(my)} h${f(mw + 0.15)} v${f(mh + 0.15)} h${f(-(mw + 0.15))} Z`);
      }
    }
  }

  parts.push(`<path d="${modulePaths.join(' ')}" fill="${fgFillAttr}"/>`);

  // Finders
  const addFinderSvg = (fx, fy, cfg) => {
    const outerSize = modSize * 7;
    const sw = modSize;
    const rx = fx + sw / 2;
    const ry = fy + sw / 2;
    const rw = outerSize - sw;
    const outerStroke = cfg.outerColor || fgFillAttr;
    const innerFill = cfg.innerColor || fgFillAttr;

    if (cfg.outerShape === 'circle') {
      parts.push(`<circle cx="${f(fx + outerSize / 2)}" cy="${f(fy + outerSize / 2)}" r="${f(rw / 2)}" fill="none" stroke="${outerStroke}" stroke-width="${f(sw)}"/>`);
    } else if (cfg.outerShape === 'rounded') {
      parts.push(`<rect x="${f(rx)}" y="${f(ry)}" width="${f(rw)}" height="${f(rw)}" rx="${f(modSize * 1.4)}" fill="none" stroke="${outerStroke}" stroke-width="${f(sw)}"/>`);
    } else if (cfg.outerShape === 'extra-rounded') {
      parts.push(`<rect x="${f(rx)}" y="${f(ry)}" width="${f(rw)}" height="${f(rw)}" rx="${f(modSize * 2.2)}" fill="none" stroke="${outerStroke}" stroke-width="${f(sw)}"/>`);
    } else if (cfg.outerShape === 'leaf') {
      parts.push(`<path d="${svgRoundedRectPath(rx, ry, rw, rw, modSize * 2.4, modSize * 0.4, modSize * 2.4, modSize * 0.4)}" fill="none" stroke="${outerStroke}" stroke-width="${f(sw)}"/>`);
    } else {
      parts.push(`<rect x="${f(rx)}" y="${f(ry)}" width="${f(rw)}" height="${f(rw)}" fill="none" stroke="${outerStroke}" stroke-width="${f(sw)}"/>`);
    }

    const ix = fx + modSize * 2;
    const iy = fy + modSize * 2;
    const is = modSize * 3;
    if (cfg.innerShape === 'circle') {
      parts.push(`<circle cx="${f(ix + is / 2)}" cy="${f(iy + is / 2)}" r="${f(is / 2)}" fill="${innerFill}"/>`);
    } else if (cfg.innerShape === 'rounded') {
      parts.push(`<rect x="${f(ix)}" y="${f(iy)}" width="${f(is)}" height="${f(is)}" rx="${f(modSize * 0.8)}" fill="${innerFill}"/>`);
    } else if (cfg.innerShape === 'diamond') {
      const cx = ix + is / 2;
      const cy = iy + is / 2;
      const half = is * 0.54;
      parts.push(`<polygon points="${f(cx)},${f(cy - half)} ${f(cx + half)},${f(cy)} ${f(cx)},${f(cy + half)} ${f(cx - half)},${f(cy)}" fill="${innerFill}"/>`);
    } else {
      parts.push(`<rect x="${f(ix)}" y="${f(iy)}" width="${f(is)}" height="${f(is)}" fill="${innerFill}"/>`);
    }
  };

  addFinderSvg(originX, originY, getCornerConfig(design, 'topLeft'));
  addFinderSvg(originX + (matrix.size - 7) * modSize, originY, getCornerConfig(design, 'topRight'));
  addFinderSvg(originX, originY + (matrix.size - 7) * modSize, getCornerConfig(design, 'bottomLeft'));

  // Logo in SVG
  if (logoBox) {
    const lRad = (Number(design.logo.borderRadius) || 0) * m.scaleFactor;
    const lBorderW = (Number(design.logo.borderWidth) || 0) * m.scaleFactor;
    const imgX = logoBox.boxX + logoBox.logoPad;
    const imgY = logoBox.boxY + logoBox.logoPad;
    const imgRad = Math.max(0, lRad - logoBox.logoPad * 0.4);

    defs.push(`
      <clipPath id="logoClip">
        <rect x="${f(imgX)}" y="${f(imgY)}" width="${f(logoBox.logoW)}" height="${f(logoBox.logoH)}" rx="${f(imgRad)}"/>
      </clipPath>
    `);

    if (!design.logo.bgTransparent) {
      parts.push(`<rect x="${f(logoBox.boxX)}" y="${f(logoBox.boxY)}" width="${f(logoBox.boxW)}" height="${f(logoBox.boxH)}" rx="${f(lRad)}" fill="${escapeXml(design.logo.bgColor || '#FFFFFF')}"/>`);
    }
    if (lBorderW > 0) {
      parts.push(`<rect x="${f(logoBox.boxX)}" y="${f(logoBox.boxY)}" width="${f(logoBox.boxW)}" height="${f(logoBox.boxH)}" rx="${f(lRad)}" fill="none" stroke="${escapeXml(design.logo.borderColor)}" stroke-width="${f(lBorderW)}"/>`);
    }
    parts.push(`<image href="${escapeXml(design.logo.dataUrl)}" x="${f(imgX)}" y="${f(imgY)}" width="${f(logoBox.logoW)}" height="${f(logoBox.logoH)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#logoClip)"/>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${f(m.totalW)}" height="${f(m.totalH)}" viewBox="0 0 ${f(m.totalW)} ${f(m.totalH)}">
  <defs>${defs.join('')}</defs>
  ${parts.join('\n  ')}
</svg>`;
}
