/**
 * Generates clean, crisp PNG (256x256) and multi-size Windows ICO (256, 64, 48, 32, 16)
 * for QR Code Studio using pure Node.js (zero native/external dependencies).
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const assetsDir = path.join(__dirname, '..', 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

// Minimal CRC32 table for PNG encoding
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function renderIconRGBA(size) {
  const buf = Buffer.alloc(size * size * 4);

  const setPixel = (x, y, r, g, b, a) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    const srcA = a / 255;
    const dstA = buf[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
    buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
    buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
    buf[idx + 3] = Math.round(outA * 255);
  };

  // Rounded blue gradient square background
  const radius = size * 0.22;
  const pad = size * 0.04;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const minX = pad + radius;
      const maxX = size - pad - radius;
      const minY = pad + radius;
      const maxY = size - pad - radius;

      const dx = cx < minX ? minX - cx : (cx > maxX ? cx - maxX : 0);
      const dy = cy < minY ? minY - cy : (cy > maxY ? cy - maxY : 0);
      const dist = Math.hypot(dx, dy) - radius;

      if (dist <= 0.75) {
        const cov = dist <= -0.75 ? 1 : Math.max(0, Math.min(1, (0.75 - dist) / 1.5));
        const t = (x / size) * 0.65 + (y / size) * 0.35;
        // #2563EB -> #1D4ED8 -> #0284C7
        const r = Math.round(37 * (1 - t) + 2 * t);
        const g = Math.round(99 * (1 - t) + 132 * t);
        const b = Math.round(235 * (1 - t) + 199 * t);
        setPixel(x, y, r, g, b, Math.round(cov * 255));
      }
    }
  }

  // Draw crisp white stylized QR grid (9x9 logical grid)
  const grid = [
    [1,1,1,0,1,0,1,1,1],
    [1,0,1,0,0,0,1,0,1],
    [1,1,1,0,1,0,1,1,1],
    [0,0,0,0,1,1,0,0,0],
    [1,0,1,1,0,1,1,0,1],
    [0,0,0,1,1,0,0,1,0],
    [1,1,1,0,1,0,1,0,1],
    [1,0,1,0,0,1,0,1,0],
    [1,1,1,0,1,0,1,1,1]
  ];

  const qrArea = size * 0.62;
  const start = (size - qrArea) / 2;
  const cell = qrArea / 9;
  const gap = cell * 0.12;

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (!grid[row][col]) continue;
      const x0 = Math.floor(start + col * cell + gap);
      const y0 = Math.floor(start + row * cell + gap);
      const x1 = Math.ceil(start + (col + 1) * cell - gap);
      const y1 = Math.ceil(start + (row + 1) * cell - gap);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          setPixel(x, y, 255, 255, 255, 255);
        }
      }
    }
  }

  return buf;
}

function buildICO(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.png)]);
}

const sizes = [256, 64, 48, 32, 16];
const entries = sizes.map((size) => {
  const rgba = renderIconRGBA(size);
  return { size, png: encodePNG(size, size, rgba) };
});

fs.writeFileSync(path.join(assetsDir, 'icon.png'), entries[0].png);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), buildICO(entries));
console.log('[build:icons] Generated assets/icon.png and assets/icon.ico');
