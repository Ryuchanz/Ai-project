import jsQR from 'jsqr';

function parseHexRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  return {
    r: parseInt(full.slice(0, 2), 16) || 0,
    g: parseInt(full.slice(2, 4), 16) || 0,
    b: parseInt(full.slice(4, 6), 16) || 0
  };
}

function relativeLuminance(hex) {
  const { r, g, b } = parseHexRgb(hex);
  const toLin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Evaluates practical QR scannability across contrast, dimensions, error correction,
 * logo coverage, visual interference, and an actual jsQR self-decode check.
 */
export function validateQrQuality({ encodedData, design, renderMeta, canvas }) {
  const issues = [];
  let score = 100;

  const addIssue = (severity, code, suggestionCode, extra = {}) => {
    issues.push({ severity, code, suggestionCode, extra });
    if (severity === 'error') score -= 30;
    else if (severity === 'warning') score -= 14;
    else score -= 4;
  };

  // 1. Contrast & color inversion analysis
  const fgColors = design.colors.fgType === 'solid'
    ? [design.colors.fgColor]
    : [design.colors.fgColor, design.colors.fgColor2];

  const bgColors = design.colors.bgType === 'transparent'
    ? ['#FFFFFF']
    : design.colors.bgType === 'gradient'
      ? [design.colors.bgColor, design.colors.bgColor2]
      : [design.colors.bgColor];

  let minContrast = 21;
  let anyInverted = false;
  for (const fg of fgColors) {
    for (const bg of bgColors) {
      const cr = contrastRatio(fg, bg);
      if (cr < minContrast) minContrast = cr;
      if (relativeLuminance(fg) > relativeLuminance(bg) + 0.05) {
        anyInverted = true;
      }
    }
  }

  if (design.colors.bgType === 'transparent') {
    addIssue('info', 'valTransparentBg', 'sugTransparentBg');
  }

  if (minContrast < 3.0) {
    addIssue('error', 'valLowContrastCritical', 'sugIncreaseContrast', { ratio: minContrast.toFixed(1) });
  } else if (minContrast < 4.5) {
    addIssue('warning', 'valLowContrastWarn', 'sugIncreaseContrast', { ratio: minContrast.toFixed(1) });
  }

  if (anyInverted) {
    addIssue('warning', 'valInvertedColors', 'sugUseDarkOnLight');
  }

  if (Number(design.colors.fgOpacity) < 0.85) {
    addIssue('warning', 'valLowFgOpacity', 'sugRaiseFgOpacity');
  }

  // 2. Quiet zone (margin)
  const margin = Number(design.margin);
  if (margin < 2) {
    addIssue('error', 'valMarginTooSmall', 'sugIncreaseMargin');
  } else if (margin < 4) {
    addIssue('warning', 'valMarginBelowSpec', 'sugIncreaseMargin');
  }

  // 3. Dimensions & module density
  if (renderMeta) {
    if (renderMeta.modulePx < 3.2) {
      addIssue('warning', 'valModulesSmall', 'sugIncreaseSize', { px: renderMeta.modulePx.toFixed(1) });
    }
    if (renderMeta.version >= 15) {
      addIssue('warning', 'valHighDensity', 'sugShortenData', { version: renderMeta.version });
    }
  }
  if (Number(design.size) < 180) {
    addIssue('warning', 'valQrDimensionsSmall', 'sugIncreaseSize');
  }

  // 4. Logo coverage & Error Correction compatibility
  const hasLogo = Boolean(design.logo && design.logo.dataUrl);
  const ec = design.errorCorrection || 'M';
  const maxRecovery = { L: 0.07, M: 0.15, Q: 0.25, H: 0.30 }[ec] || 0.15;

  if (hasLogo) {
    const cov = renderMeta ? renderMeta.logoCoverageRatio : Math.pow(Number(design.logo.size) || 0.2, 2);
    const covPct = Math.round(cov * 100);
    if (ec === 'L' || ec === 'M') {
      addIssue('warning', 'valLogoLowEc', 'sugUseEcH', { ec });
    }
    if (cov > maxRecovery * 0.92 || cov > 0.28) {
      addIssue('error', 'valLogoTooLarge', 'sugShrinkLogo', { pct: covPct });
    } else if (cov > maxRecovery * 0.65 || cov > 0.18) {
      addIssue('warning', 'valLogoModerate', 'sugShrinkLogo', { pct: covPct });
    }
    if (!design.logo.excavate && design.logo.bgTransparent) {
      addIssue('warning', 'valLogoNoExcavate', 'sugEnableExcavate');
    }
  }

  // 5. Pattern & corner interference
  if (Number(design.pattern.moduleScale) < 0.72) {
    addIssue('warning', 'valSmallModuleScale', 'sugIncreaseModuleScale');
  }
  if (design.pattern.moduleShape === 'diamond' && Number(design.pattern.moduleScale) < 0.9) {
    addIssue('info', 'valComplexPattern', 'sugTestPhysical');
  }

  // 6. Practical live self-decode test via jsQR
  let decodeVerified = null;
  if (canvas && canvas.width > 0 && canvas.height > 0 && encodedData) {
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth'
      });
      if (decoded && decoded.data === encodedData) {
        decodeVerified = true;
      } else {
        decodeVerified = false;
        addIssue('error', 'valDecodeFailed', 'sugFixReadability');
      }
    } catch {
      decodeVerified = null;
    }
  }

  score = Math.max(0, Math.min(100, score));
  let status = 'good';
  if (issues.some((i) => i.severity === 'error') || score < 55) {
    status = 'risk';
  } else if (issues.some((i) => i.severity === 'warning') || score < 85) {
    status = 'caution';
  }

  return {
    status,
    score,
    minContrast: Number(minContrast.toFixed(2)),
    version: renderMeta ? renderMeta.version : null,
    matrixSize: renderMeta ? renderMeta.matrixSize : null,
    logoCoveragePct: hasLogo && renderMeta ? Math.round(renderMeta.logoCoverageRatio * 100) : 0,
    decodeVerified,
    issues
  };
}
