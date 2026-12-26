const fs = require('fs');
const path = require('path');

// Lazy-loaded parsers (xlsx alone uses ~18 MB RAM when loaded eagerly)
let _Papa = null;
let _XLSX = null;

function normalizeRows(rawRows) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], rows: [] };
  }

  // Check if first row looks like headers
  const firstRow = rawRows[0].map((cell) => String(cell == null ? '' : cell).trim());
  const headerKeywords = [
    'url', 'link', 'text', 'data', 'content', 'value', 'qr',
    'name', 'filename', 'file', 'label', 'title', 'type',
    'ลิงก์', 'ข้อความ', 'ชื่อไฟล์', 'ข้อมูล'
  ];
  const looksLikeHeader = firstRow.some((cell) =>
    headerKeywords.some((kw) => cell.toLowerCase().includes(kw))
  );

  let headers;
  let dataRows;
  if (looksLikeHeader && rawRows.length > 1) {
    headers = firstRow.map((h, i) => h || `Column ${i + 1}`);
    dataRows = rawRows.slice(1);
  } else {
    const maxCols = rawRows.reduce((m, r) => Math.max(m, r.length), 0);
    headers = Array.from({ length: maxCols }, (_, i) => `Column ${i + 1}`);
    dataRows = rawRows;
  }

  // Guess primary data column & filename column
  let dataCol = 0;
  let filenameCol = headers.length > 1 ? 1 : -1;

  headers.forEach((h, i) => {
    const low = h.toLowerCase();
    if (/(url|link|text|data|content|value|qr|ลิงก์|ข้อความ|ข้อมูล)/.test(low)) {
      dataCol = i;
    }
    if (/(file|filename|name|label|title|ชื่อ)/.test(low) && i !== dataCol) {
      filenameCol = i;
    }
  });

  const rows = [];
  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    if (!Array.isArray(r)) continue;
    const cells = r.map((c) => String(c == null ? '' : c).trim());
    if (cells.every((c) => c === '')) continue;

    const dataVal = cells[dataCol] || '';
    const fileVal = filenameCol >= 0 ? (cells[filenameCol] || '') : '';

    rows.push({
      rowNumber: i + (looksLikeHeader ? 2 : 1),
      data: dataVal,
      filename: fileVal,
      raw: cells
    });
  }

  return { headers, dataCol, filenameCol, rows };
}

function importTabularFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Selected file does not exist');
  }

  const ext = path.extname(filePath).toLowerCase();
  const fileName = path.basename(filePath);

  if (ext === '.csv' || ext === '.txt') {
    if (!_Papa) _Papa = require('papaparse');
    const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = _Papa.parse(text, {
      skipEmptyLines: 'greedy',
      dynamicTyping: false
    });
    if (parsed.errors && parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new Error(`CSV parse error: ${parsed.errors[0].message}`);
    }
    const normalized = normalizeRows(parsed.data || []);
    return {
      fileName,
      format: 'csv',
      ...normalized
    };
  }

  if (ext === '.xlsx' || ext === '.xls') {
    if (!_XLSX) _XLSX = require('xlsx');
    const workbook = _XLSX.readFile(filePath, { cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Excel workbook contains no sheets');
    }
    const sheet = workbook.Sheets[firstSheetName];
    const aoa = _XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const normalized = normalizeRows(aoa);
    return {
      fileName,
      sheetName: firstSheetName,
      format: 'excel',
      ...normalized
    };
  }

  throw new Error(`Unsupported file type: ${ext}`);
}

module.exports = {
  importTabularFile
};
