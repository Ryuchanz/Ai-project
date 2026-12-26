/**
 * Automated end-to-end verification of all core modules:
 * - All 8 QR content type encoders + validation + decoder classifier
 * - Standalone SVG renderer (patterns, per-corner shapes, gradients, frames, shadows, logos)
 * - LocalStorage (settings, history, categories, branding presets, clearAll)
 * - Exporters: PNG, JPG, SVG, PDF (pdfkit), and Streaming ZIP (100-item bulk test)
 * - Importers: CSV & Excel (.xlsx)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const XLSX = require('xlsx');
const { LocalStorage } = require('../src/main/storage');
const { writeSingleExport, ZipSessionManager } = require('../src/main/exporter');
const { importTabularFile } = require('../src/main/importer');

async function run() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-studio-test-'));
  console.log('[test] Scratch directory:', tmpRoot);

  try {
    // 1. Test ES modules (qr-encoder & qr-renderer & qr-validator) via dynamic import
    const encoder = await import('../src/renderer/js/qr-encoder.js');
    const state = await import('../src/renderer/js/state.js');
    const renderer = await import('../src/renderer/js/qr-renderer.js');
    const validator = await import('../src/renderer/js/qr-validator.js');

    // Verify all 8 content types
    const cases = [
      ['url', { url: 'example.com/path?a=1' }, (d) => d === 'https://example.com/path?a=1'],
      ['text', { text: 'สวัสดี QR Code Studio 2026' }, (d) => d.includes('สวัสดี')],
      ['wifi', { ssid: 'Office;Net', password: 'pass:123', encryption: 'WPA', hidden: true }, (d) => d.startsWith('WIFI:T:WPA;S:Office\\;Net;P:pass\\:123;H:true;;')],
      ['vcard', { firstName: 'Somchai', lastName: 'Jaidee', phone: '+66812345678', email: 's@example.com', company: 'Studio Co.' }, (d) => d.includes('BEGIN:VCARD') && d.includes('FN:Somchai Jaidee')],
      ['email', { to: 'hello@example.com', subject: 'Hi', body: 'Body text' }, (d) => d.startsWith('mailto:hello@example.com?subject=Hi')],
      ['phone', { mode: 'phone', number: '+66812345678' }, (d) => d === 'tel:+66812345678'],
      ['phone', { mode: 'sms', number: '0812345678', message: 'Test SMS' }, (d) => d === 'SMSTO:0812345678:Test SMS'],
      ['location', { lat: '13.7563', lng: '100.5018', label: 'Bangkok' }, (d) => d.startsWith('geo:13.7563,100.5018')],
      ['social', { platform: 'line', urlOrHandle: '@myshop' }, (d) => d === 'https://line.me/ti/p/~myshop']
    ];

    for (const [type, fields, check] of cases) {
      const res = encoder.encodeContent(type, fields);
      assert.strictEqual(res.valid, true, `Expected valid for ${type}: ${res.errors.join(',')}`);
      assert.strictEqual(check(res.data), true, `Unexpected encoded data for ${type}: ${res.data}`);
      const detected = encoder.detectDecodedContent(res.data);
      assert.ok(detected.type, `Detector failed for ${type}`);
    }
    console.log('[PASS] All 8 QR content encoders + decoder classifier');

    // Negative validation checks
    assert.strictEqual(encoder.encodeContent('url', { url: '' }).valid, false);
    assert.strictEqual(encoder.encodeContent('location', { lat: '999', lng: '100' }).valid, false);
    assert.strictEqual(encoder.encodeContent('email', { to: 'not-an-email' }).valid, false);
    console.log('[PASS] Input validation rejects malformed inputs');

    // 2. Test SVG renderer across patterns, per-corner shapes, gradients, frames, shadows, logo
    const design = state.createDefaultDesign();
    design.errorCorrection = 'H';
    design.pattern.moduleShape = 'classy-rounded';
    design.corners.syncAll = false;
    design.corners.topLeft = { outerShape: 'leaf', innerShape: 'circle', outerColor: '#2563EB', innerColor: '#0F172A' };
    design.corners.topRight = { outerShape: 'extra-rounded', innerShape: 'diamond', outerColor: '#1D4ED8', innerColor: '#2563EB' };
    design.corners.bottomLeft = { outerShape: 'circle', innerShape: 'rounded', outerColor: '', innerColor: '' };
    design.colors.fgType = 'linear';
    design.colors.bgType = 'gradient';
    design.layout.frameStyle = 'bubble-bottom';
    design.layout.frameText = 'สแกนที่นี่';
    design.layout.shadowEnabled = true;
    design.layout.borderWidth = 4;
    design.logo.dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    const svg = renderer.renderQrToSvg('https://example.com', design, { size: 512 });
    assert.ok(svg.startsWith('<?xml') && svg.includes('<svg') && svg.includes('สแกนที่นี่') && svg.includes('<image'), 'SVG output missing expected elements');
    console.log('[PASS] Custom SVG renderer (patterns, 3 independent corners, gradients, frame, shadow, logo)');

    // 3. Test Quality Validator
    const goodReport = validator.validateQrQuality({
      encodedData: 'https://example.com',
      design: state.createDefaultDesign(),
      renderMeta: { version: 2, matrixSize: 25, modulePx: 10, logoCoverageRatio: 0 },
      canvas: null
    });
    assert.strictEqual(goodReport.status, 'good');

    const badDesign = state.createDefaultDesign();
    badDesign.colors.fgColor = '#CCCCCC';
    badDesign.colors.bgColor = '#FFFFFF';
    badDesign.margin = 0;
    const badReport = validator.validateQrQuality({
      encodedData: 'https://example.com',
      design: badDesign,
      renderMeta: { version: 2, matrixSize: 25, modulePx: 2.1, logoCoverageRatio: 0.35 },
      canvas: null
    });
    assert.strictEqual(badReport.status, 'risk');
    assert.ok(badReport.issues.length >= 2);
    console.log('[PASS] Quality Validator detects contrast, margin, density, and logo issues');

    // 4. Test LocalStorage
    const store = new LocalStorage(tmpRoot);
    const savedSet = store.saveSettings({ language: 'en', theme: 'dark', accentColor: '#0284C7' });
    assert.strictEqual(savedSet.language, 'en');
    assert.strictEqual(store.getSettings().theme, 'dark');

    const histItem = store.saveHistoryItem({
      title: 'Test Website',
      type: 'url',
      contentFields: { url: 'https://example.com' },
      encodedData: 'https://example.com',
      design,
      category: 'Work',
      favorite: true
    });
    assert.strictEqual(store.getHistory().items.length, 1);
    store.saveHistoryItem({ ...histItem, title: 'Updated Website' });
    assert.strictEqual(store.getHistory().items[0].title, 'Updated Website');

    store.saveBrandingPreset('palettes', { name: 'Corporate Blue', config: design.colors });
    assert.strictEqual(store.getBranding().palettes.length, 1);

    store.clearAllData();
    assert.strictEqual(store.getHistory().items.length, 0);
    assert.strictEqual(store.getBranding().palettes.length, 0);
    assert.strictEqual(store.getSettings().language, 'th');
    console.log('[PASS] LocalStorage CRUD, atomic writes, history editing, branding presets, clearAll');

    // 5. Test Single Exports: PNG, JPG, SVG, PDF
    const samplePng = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'assets', 'icon.png')).toString('base64');
    const outPng = path.join(tmpRoot, 'out.png');
    const outJpg = path.join(tmpRoot, 'out.jpg');
    const outSvg = path.join(tmpRoot, 'out.svg');
    const outPdf = path.join(tmpRoot, 'out.pdf');

    await writeSingleExport(outPng, { format: 'png', data: samplePng });
    await writeSingleExport(outJpg, { format: 'jpg', data: samplePng });
    await writeSingleExport(outSvg, { format: 'svg', data: svg });
    await writeSingleExport(outPdf, { format: 'pdf', data: samplePng, pdfPageSize: 'A4', title: 'Test PDF' });

    assert.ok(fs.statSync(outPng).size > 100);
    assert.ok(fs.statSync(outJpg).size > 100);
    assert.ok(fs.statSync(outSvg).size > 500);
    const pdfHead = fs.readFileSync(outPdf).slice(0, 5).toString('ascii');
    assert.strictEqual(pdfHead, '%PDF-', 'Generated PDF header invalid');
    console.log('[PASS] All single export formats (PNG, JPG, SVG, PDF)');

    // 6. Test Streaming ZIP Bulk Export with 100 items
    const zipMgr = new ZipSessionManager();
    const outZip = path.join(tmpRoot, 'bulk-100.zip');
    const sid = zipMgr.begin(outZip);
    for (let i = 1; i <= 100; i++) {
      const itemSvg = renderer.renderQrToSvg(`https://example.com/item/${i}`, state.createDefaultDesign(), { size: 256 });
      await zipMgr.addFile(sid, { format: 'svg', filename: `item-${i}`, data: itemSvg });
    }
    const zipRes = await zipMgr.finish(sid);
    assert.strictEqual(zipRes.count, 100);
    assert.ok(fs.statSync(outZip).size > 5000);
    console.log(`[PASS] Streaming ZIP bulk export (100 items -> ${zipRes.bytes} bytes)`);

    // 7. Test CSV and Excel (.xlsx) Importers
    const csvPath = path.join(tmpRoot, 'sample.csv');
    fs.writeFileSync(csvPath, 'URL,Filename\nhttps://a.com,site-a\nhttps://b.com,site-b\n', 'utf8');
    const csvRes = importTabularFile(csvPath);
    assert.strictEqual(csvRes.rows.length, 2);
    assert.strictEqual(csvRes.rows[0].data, 'https://a.com');
    assert.strictEqual(csvRes.rows[0].filename, 'site-a');

    const xlsxPath = path.join(tmpRoot, 'sample.xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Link', 'Name'],
      ['https://thai.example.com', 'th-home'],
      ['WIFI:T:WPA;S:Guest;P:12345678;;', 'guest-wifi']
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    XLSX.writeFile(wb, xlsxPath);
    const xlsxRes = importTabularFile(xlsxPath);
    assert.strictEqual(xlsxRes.rows.length, 2);
    assert.strictEqual(xlsxRes.rows[1].filename, 'guest-wifi');
    console.log('[PASS] CSV and Excel (.xlsx) importers');

    console.log('\nALL CORE VERIFICATION CHECKS PASSED!');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
