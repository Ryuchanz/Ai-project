const fs = require('fs');
const path = require('path');

// Lazy-loaded heavy modules to keep startup RAM low
let _PDFDocument = null;
let _archiver = null;
function getPDFDocument() {
  if (!_PDFDocument) _PDFDocument = require('pdfkit');
  return _PDFDocument;
}
function getArchiver() {
  if (!_archiver) _archiver = require('archiver');
  return _archiver;
}

const PDF_PAGE_SIZES = {
  A4: [595.28, 841.89],
  A5: [419.53, 595.28],
  Letter: [612, 792],
  Legal: [612, 1008],
  Square: [500, 500]
};

function sanitizeFilename(name, fallback = 'qr-code') {
  const cleaned = String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function dataUrlToBuffer(dataUrl) {
  if (typeof dataUrl !== 'string') {
    throw new Error('Invalid image payload');
  }
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return Buffer.from(match[2], 'base64');
  }
  return Buffer.from(dataUrl, 'base64');
}

function buildPdfBuffer({ pngBuffer, pageSize = 'A4', title = 'QR Code', aspectRatio = 1 }) {
  return new Promise((resolve, reject) => {
    try {
      let size;
      if (pageSize === 'Fit') {
        const w = 480;
        const h = Math.max(240, Math.round(w / (aspectRatio || 1)));
        size = [w + 64, h + 64];
      } else {
        size = PDF_PAGE_SIZES[pageSize] || PDF_PAGE_SIZES.A4;
      }

      const PDFDocument = getPDFDocument();
      const doc = new PDFDocument({
        size,
        margin: 36,
        info: {
          Title: String(title || 'QR Code'),
          Creator: 'QR Code Studio',
          Producer: 'QR Code Studio'
        }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageW = doc.page.width;
      const pageH = doc.page.height;
      const margin = 42;
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;

      const ratio = aspectRatio && aspectRatio > 0 ? aspectRatio : 1;
      let drawW = availW;
      let drawH = drawW / ratio;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * ratio;
      }

      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      doc.image(pngBuffer, x, y, {
        width: drawW,
        height: drawH
      });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function writeSingleExport(filePath, payload) {
  const format = String(payload.format || 'png').toLowerCase();

  if (format === 'png' || format === 'jpg' || format === 'jpeg') {
    const buf = dataUrlToBuffer(payload.data);
    fs.writeFileSync(filePath, buf);
    return { bytes: buf.length };
  }

  if (format === 'svg') {
    if (typeof payload.data !== 'string' || !payload.data.includes('<svg')) {
      throw new Error('Invalid SVG content');
    }
    const buf = Buffer.from(payload.data, 'utf8');
    fs.writeFileSync(filePath, buf);
    return { bytes: buf.length };
  }

  if (format === 'pdf') {
    const pngBuffer = dataUrlToBuffer(payload.data);
    const pdfBuffer = await buildPdfBuffer({
      pngBuffer,
      pageSize: payload.pdfPageSize || 'A4',
      title: payload.title || path.basename(filePath, '.pdf'),
      aspectRatio: Number(payload.aspectRatio) || 1
    });
    fs.writeFileSync(filePath, pdfBuffer);
    return { bytes: pdfBuffer.length };
  }

  throw new Error(`Unsupported export format: ${format}`);
}

/**
 * Streaming ZIP exporter manager so bulk exports of large batches
 * stream directly to disk without holding all images in memory.
 */
class ZipSessionManager {
  constructor() {
    this.sessions = new Map();
  }

  begin(filePath) {
    const sessionId = `zip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const output = fs.createWriteStream(filePath);
    const archiver = getArchiver();
    const archive = archiver('zip', { zlib: { level: 6 } });

    const donePromise = new Promise((resolve, reject) => {
      output.on('close', () => {
        resolve({ bytes: archive.pointer(), filePath });
      });
      output.on('error', reject);
      archive.on('error', reject);
    });

    archive.pipe(output);

    this.sessions.set(sessionId, {
      filePath,
      output,
      archive,
      donePromise,
      usedNames: new Set(),
      count: 0
    });

    return sessionId;
  }

  _uniqueEntryName(session, rawName, ext) {
    const base = sanitizeFilename(rawName, `qr_${session.count + 1}`);
    let candidate = `${base}.${ext}`;
    let counter = 1;
    while (session.usedNames.has(candidate.toLowerCase())) {
      candidate = `${base}_${counter}.${ext}`;
      counter++;
    }
    session.usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  async addFile(sessionId, payload) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('ZIP export session not found');

    const format = String(payload.format || 'png').toLowerCase();
    const ext = format === 'jpeg' ? 'jpg' : format;
    const entryName = this._uniqueEntryName(session, payload.filename, ext);

    let buffer;
    if (format === 'svg') {
      buffer = Buffer.from(String(payload.data || ''), 'utf8');
    } else if (format === 'pdf') {
      const pngBuffer = dataUrlToBuffer(payload.data);
      buffer = await buildPdfBuffer({
        pngBuffer,
        pageSize: payload.pdfPageSize || 'A4',
        title: payload.filename || 'QR Code',
        aspectRatio: Number(payload.aspectRatio) || 1
      });
    } else {
      buffer = dataUrlToBuffer(payload.data);
    }

    session.archive.append(buffer, { name: entryName });
    session.count += 1;
    return { entryName, count: session.count };
  }

  async finish(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('ZIP export session not found');
    try {
      await session.archive.finalize();
      const result = await session.donePromise;
      return { ...result, count: session.count };
    } finally {
      this.sessions.delete(sessionId);
    }
  }

  abort(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    try {
      session.archive.abort();
      session.output.destroy();
      if (fs.existsSync(session.filePath)) {
        fs.unlinkSync(session.filePath);
      }
    } catch {
      // ignore cleanup error
    } finally {
      this.sessions.delete(sessionId);
    }
  }
}

module.exports = {
  sanitizeFilename,
  writeSingleExport,
  buildPdfBuffer,
  ZipSessionManager
};
