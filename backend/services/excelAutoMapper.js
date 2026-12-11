const zlib = require('zlib');

/**
 * Zero-dependency Messy Excel (.xlsx) & CSV/TSV Auto-Mapper Service.
 * Handles arbitrary client spreadsheets with title banners, merged/blank top rows,
 * Indian date formats, currency-formatted numbers, and heuristic GST column detection.
 */

const CANONICAL_FIELDS = [
  'invoice_date',
  'invoice_number',
  'vendor_name',
  'vendor_gstin',
  'hsn_sac_code',
  'taxable_amount',
  'cgst_amount',
  'sgst_amount',
  'igst_amount',
  'total_amount',
  'voucher_type'
];

const HEADER_SYNONYMS = {
  invoice_date: ['date', 'inv date', 'invoice date', 'bill date', 'bill dt', 'inv dt', 'voucher date', 'doc date', 'dt', 'dated'],
  invoice_number: ['invoice no', 'inv no', 'bill no', 'voucher no', 'doc no', 'invoice number', 'bill number', 'inv #', 'bill #', 'ref no', 'invoice #', 'vch no'],
  vendor_name: ['vendor', 'vendor name', 'party', 'party name', 'supplier', 'supplier name', 'customer', 'customer name', 'particulars', 'ledger', 'account', 'trade name', 'legal name', 'name'],
  vendor_gstin: ['gstin', 'gst no', 'gstin/uin', 'party gstin', 'supplier gstin', 'vendor gstin', 'gst number', 'gstin no', 'uin'],
  hsn_sac_code: ['hsn', 'sac', 'hsn/sac', 'hsn code', 'sac code', 'hsn_sac'],
  taxable_amount: ['taxable', 'taxable value', 'taxable amt', 'taxable amount', 'basic', 'basic amt', 'base amount', 'net amt', 'assessable value', 'sub total', 'subtotal'],
  cgst_amount: ['cgst', 'cgst amt', 'cgst amount', 'central tax', 'input cgst', 'output cgst'],
  sgst_amount: ['sgst', 'sgst amt', 'sgst amount', 'utgst', 'state tax', 'input sgst', 'output sgst'],
  igst_amount: ['igst', 'igst amt', 'igst amount', 'integrated tax', 'input igst', 'output igst'],
  total_amount: ['total', 'grand total', 'invoice value', 'bill value', 'gross', 'gross total', 'total amount', 'net payable', 'bill amt', 'inv value', 'amount'],
  voucher_type: ['type', 'vch type', 'voucher type', 'direction', 'register type']
};

const GSTIN_REGEX = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i;

function normalizeHeaderToken(str) {
  return String(str || '')
    .replace(/\uFEFF/g, '')
    .toLowerCase()
    .replace(/[._\-/\\()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Decode XML entities in XLSX shared strings / inline strings.
 */
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

/**
 * Parse a ZIP buffer (Central Directory) and return a map of filename -> Buffer.
 */
function extractZipEntries(buffer) {
  const entries = {};
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65558); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive: EOCD signature not found');
  }

  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  let ptr = cdOffset;

  for (let e = 0; e < totalEntries && ptr + 46 <= buffer.length; e++) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const compression = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    const fileName = buffer.slice(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (localHeaderOffset + 30 > buffer.length) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedSlice = buffer.slice(dataStart, dataStart + compressedSize);

    if (compression === 0) {
      entries[fileName] = compressedSlice;
    } else if (compression === 8) {
      try {
        entries[fileName] = zlib.inflateRawSync(compressedSlice);
      } catch {
        // Ignore corrupted/unsupported entry
      }
    }
  }
  return entries;
}

function colLettersToIndex(letters) {
  let idx = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function excelSerialToIsoDate(serial) {
  const num = Number(serial);
  if (!Number.isFinite(num) || num < 20000 || num > 80000) return null;
  // Excel epoch: 1899-12-30
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(num) * 86400000;
  return new Date(utcMs).toISOString().slice(0, 10);
}

/**
 * Parse an .xlsx Buffer into a 2D array of cell strings.
 */
function parseXlsxBuffer(buffer) {
  const entries = extractZipEntries(buffer);
  const sharedStrings = [];

  if (entries['xl/sharedStrings.xml']) {
    const ssXml = entries['xl/sharedStrings.xml'].toString('utf8');
    const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
      const text = tMatches
        .map(t => decodeXmlEntities(t.replace(/<t\b[^>]*>|<\/t>/g, '')))
        .join('');
      sharedStrings.push(text);
    }
  }

  const sheetKey = Object.keys(entries)
    .filter(k => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort()[0];
  if (!sheetKey) {
    throw new Error('No worksheet found inside XLSX file');
  }

  const sheetXml = entries[sheetKey].toString('utf8');
  const rows = [];
  const rowMatches = sheetXml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];

  for (const rowXml of rowMatches) {
    const rowCells = [];
    const cellMatches = rowXml.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : rowCells.length;
      const typeMatch = cellXml.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : 'n';

      let val = '';
      if (cellType === 'inlineStr') {
        const tMatches = cellXml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || [];
        val = tMatches.map(t => decodeXmlEntities(t.replace(/<t\b[^>]*>|<\/t>/g, ''))).join('');
      } else {
        const vMatch = cellXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (vMatch) {
          const rawVal = decodeXmlEntities(vMatch[1]);
          if (cellType === 's') {
            val = sharedStrings[Number(rawVal)] ?? '';
          } else {
            val = rawVal;
          }
        }
      }

      while (rowCells.length <= colIdx) rowCells.push('');
      rowCells[colIdx] = String(val ?? '').trim();
    }
    if (rowCells.some(c => c !== '')) {
      rows.push(rowCells);
    }
  }
  return rows;
}

/**
 * Parse CSV / TSV text into a 2D array of strings.
 */
function parseDelimitedText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Auto-detect delimiter from first 5 non-empty lines
  const sample = lines.slice(0, 5).join('\n');
  const candidates = [',', '\t', ';', '|'];
  let delimiter = ',';
  let bestCount = -1;
  for (const d of candidates) {
    const count = sample.split(d).length - 1;
    if (count > bestCount) {
      bestCount = count;
      delimiter = d;
    }
  }

  const rows = [];
  for (const line of lines) {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    if (cells.some(c => c !== '')) {
      rows.push(cells);
    }
  }
  return rows;
}

/**
 * Parse either .xlsx or .csv/.tsv buffer/text into 2D grid.
 */
function parseTabularInput({ buffer, csvText, fileName = '' }) {
  const lower = String(fileName || '').toLowerCase();
  if (buffer && (lower.endsWith('.xlsx') || (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b))) {
    return parseXlsxBuffer(buffer);
  }
  const text = csvText !== undefined && csvText !== null
    ? String(csvText)
    : (buffer ? buffer.toString('utf8') : '');
  return parseDelimitedText(text);
}

/**
 * Detect the real header row in a messy spreadsheet (skips title banners & blank rows).
 */
function detectHeaderRowIndex(rows) {
  const maxScan = Math.min(rows.length, 15);
  let bestIdx = 0;
  let bestScore = -1;
  const allSynonyms = Object.values(HEADER_SYNONYMS).flat();

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i] || [];
    const nonEmpty = row.filter(c => String(c || '').trim().length > 0);
    if (nonEmpty.length < 2) continue;

    let score = nonEmpty.length * 0.5;
    for (const cell of nonEmpty) {
      const norm = normalizeHeaderToken(cell);
      if (allSynonyms.some(syn => norm === syn || norm.includes(syn))) {
        score += 3;
      }
      // Penalize rows that look like data (GSTINs or pure large numbers)
      if (GSTIN_REGEX.test(cell)) score -= 2;
      if (/^\d+(\.\d+)?$/.test(cell.replace(/[,₹\s]/g, ''))) score -= 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Auto-detect mapping from spreadsheet column headers (+ sample values) to canonical CAP OS fields.
 */
function detectColumnMapping(headers, dataRows = [], savedMapping = null) {
  const mapping = {};
  const confidenceByField = {};
  const usedCols = new Set();

  // 1. Apply saved per-client mapping first if column exists in current sheet
  if (savedMapping && typeof savedMapping === 'object') {
    for (const field of CANONICAL_FIELDS) {
      const savedHeader = savedMapping[field];
      if (savedHeader && headers.includes(savedHeader)) {
        mapping[field] = savedHeader;
        confidenceByField[field] = 0.99;
        usedCols.add(savedHeader);
      }
    }
  }

  // 2. Heuristic header-name matching
  for (const field of CANONICAL_FIELDS) {
    if (mapping[field]) continue;
    const synonyms = HEADER_SYNONYMS[field] || [];
    let bestCol = null;
    let bestScore = 0;

    for (const header of headers) {
      if (!header || usedCols.has(header)) continue;
      const norm = normalizeHeaderToken(header);
      if (!norm) continue;

      let score = 0;
      for (const syn of synonyms) {
        if (norm === syn) {
          score = Math.max(score, 0.96);
        } else if (norm.includes(syn)) {
          score = Math.max(score, 0.82);
        } else if (syn.includes(norm) && norm.length >= 3) {
          score = Math.max(score, 0.72);
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestCol = header;
      }
    }

    if (bestCol && bestScore >= 0.7) {
      mapping[field] = bestCol;
      confidenceByField[field] = bestScore;
      usedCols.add(bestCol);
    }
  }

  // 3. Value-pattern fallback (e.g. find GSTIN column even if header is "Col 4" or "Tax ID")
  if (!mapping.vendor_gstin && dataRows.length > 0) {
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h || usedCols.has(h)) continue;
      const sampleVals = dataRows.slice(0, 10).map(r => String(r[c] || '').trim()).filter(Boolean);
      const gstinHits = sampleVals.filter(v => GSTIN_REGEX.test(v)).length;
      if (sampleVals.length > 0 && gstinHits / sampleVals.length >= 0.4) {
        mapping.vendor_gstin = h;
        confidenceByField.vendor_gstin = 0.88;
        usedCols.add(h);
        break;
      }
    }
  }

  return { mapping, confidence_by_field: confidenceByField };
}

function parseIndianNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val || '')
    .replace(/[₹,\s]/g, '')
    .replace(/^rs\.?/i, '')
    .replace(/^\((.+)\)$/, '-$1')
    .trim();
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

const MONTH_MAP = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};

function normalizeDateString(val) {
  const raw = String(val || '').trim();
  if (!raw) return new Date().toISOString().slice(0, 10);

  // Excel serial date
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const iso = excelSerialToIsoDate(Number(raw));
    if (iso) return iso;
  }
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  // DD-MMM-YYYY or DD MMM YY
  const dMonY = raw.match(/^(\d{1,2})[\s\-\/]([a-zA-Z]{3})[\s\-\/](\d{2,4})$/);
  if (dMonY) {
    const dd = dMonY[1].padStart(2, '0');
    const mm = MONTH_MAP[dMonY[2].toLowerCase()] || '01';
    const yyyy = dMonY[3].length === 2 ? `20${dMonY[3]}` : dMonY[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Normalize raw rows using a column mapping into canonical CAP OS invoice objects.
 */
function normalizeMappedRows(headers, dataRows, mapping, defaultDirection = 'purchase') {
  const headerIndex = {};
  headers.forEach((h, idx) => {
    headerIndex[h] = idx;
  });

  const getCell = (row, field) => {
    const colName = mapping[field];
    if (!colName || headerIndex[colName] === undefined) return '';
    return row[headerIndex[colName]] ?? '';
  };

  const normalized = [];
  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    if (!row || row.every(c => !String(c || '').trim())) continue;

    const vendorName = String(getCell(row, 'vendor_name') || '').trim();
    const invNo = String(getCell(row, 'invoice_number') || '').trim();
    // Skip summary/total footer rows
    if (/^(total|grand total|sub total|subtotal)$/i.test(vendorName) && !invNo) continue;

    const gstinRaw = String(getCell(row, 'vendor_gstin') || '').trim().toUpperCase();
    const gstinMatch = gstinRaw.match(GSTIN_REGEX);
    const vendorGstin = gstinMatch ? gstinMatch[0] : (gstinRaw || null);

    const taxable = parseIndianNumber(getCell(row, 'taxable_amount'));
    const cgst = parseIndianNumber(getCell(row, 'cgst_amount'));
    const sgst = parseIndianNumber(getCell(row, 'sgst_amount'));
    const igst = parseIndianNumber(getCell(row, 'igst_amount'));
    let total = parseIndianNumber(getCell(row, 'total_amount'));
    if (total === 0 && (taxable > 0 || cgst > 0 || sgst > 0 || igst > 0)) {
      total = Math.round((taxable + cgst + sgst + igst) * 100) / 100;
    }

    const rawType = String(getCell(row, 'voucher_type') || defaultDirection).toLowerCase();
    const voucherType = rawType.includes('sale') ? 'sales'
      : rawType.includes('credit') ? 'credit_note'
      : rawType.includes('debit') ? 'debit_note'
      : 'purchase';

    normalized.push({
      row_index: i + 1,
      invoice_date: normalizeDateString(getCell(row, 'invoice_date')),
      invoice_number: invNo || `XLS-${i + 1}`,
      vendor_name: vendorName || 'Unknown Party',
      vendor_gstin: vendorGstin,
      hsn_sac_code: String(getCell(row, 'hsn_sac_code') || '').trim() || null,
      taxable_amount: taxable,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      total_amount: total,
      voucher_type: voucherType
    });
  }

  return normalized;
}

module.exports = {
  CANONICAL_FIELDS,
  parseTabularInput,
  detectHeaderRowIndex,
  detectColumnMapping,
  normalizeMappedRows,
  parseIndianNumber,
  normalizeDateString
};
