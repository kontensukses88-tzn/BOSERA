import { escapeCellForLegacyGas } from '../utils/codeRepair';
import {
  FullSpreadsheetData,
  MAX_IMPORT_ROWS,
  parseTabsToFullData,
  SHEET_HEADERS,
  SheetTabKey,
  TAB_NAMES,
  TEXT_COLUMNS_1BASED,
} from './sheetsDb';

const MAX_CHUNK_ROWS = 4_000;
const MAX_CHUNK_BYTES = 1_200_000;

export function validateGasUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('URL Google Apps Script belum diisi.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL tidak valid. Pastikan dimulai dengan https://script.google.com/macros/s/...');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('URL harus menggunakan protokol aman https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
    throw new Error('URL harus berasal dari domain resmi script.google.com.');
  }

  return parsed.toString();
}

export const APPS_SCRIPT_TEMPLATE = `/**
 * Web App Penghubung Database SI-RKAS 2027 (Tanpa Login & Tanpa Firebase)
 * Cara pakai:
 * 1. Buka Google Spreadsheet baru -> menu Ekstensi -> Apps Script
 * 2. Hapus kode lama, tempel seluruh kode ini, lalu klik Simpan
 * 3. Klik Deploy -> Deployment baru -> pilih jenis "Aplikasi web"
 * 4. Jalankan sebagai: "Saya" | Yang memiliki akses: "Siapa saja"
 * 5. Salin URL Web App (.../exec) lalu tempel di menu Google Sheets pada aplikasi
 */
const MAX_DATA_ROWS = 100000;
const SCHEMA_VERSION = 2;
const TAB_HEADERS = ${JSON.stringify(
  Object.fromEntries(
    (Object.keys(TAB_NAMES) as SheetTabKey[]).map((k) => [TAB_NAMES[k], SHEET_HEADERS[k]])
  ),
  null,
  2
)};
const TEXT_COLUMNS = ${JSON.stringify(TEXT_COLUMNS_1BASED)};

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatTextColumns(sheet, tabName, startRow, numRows) {
  const cols = TEXT_COLUMNS[tabName] || [];
  if (numRows <= 0 || cols.length === 0) return;
  for (let i = 0; i < cols.length; i++) {
    sheet.getRange(startRow, cols[i], numRows, 1).setNumberFormat('@');
  }
}

function getOrCreateTab(ss, tabName) {
  const headers = TAB_HEADERS[tabName];
  if (!headers) throw new Error('Tab tidak diizinkan: ' + tabName);
  let sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }
  if (sheet.getMaxColumns() < headers.length) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureCapacity(sheet, requiredRows, requiredCols) {
  if (requiredRows > MAX_DATA_ROWS + 1) {
    throw new Error('Maksimal ' + MAX_DATA_ROWS + ' baris data.');
  }
  if (sheet.getMaxColumns() < requiredCols) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), requiredCols - sheet.getMaxColumns());
  }
  if (sheet.getMaxRows() < requiredRows) {
    sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
  }
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = (e && e.parameter && e.parameter.action) || 'ping';

    if (action === 'ping') {
      Object.keys(TAB_HEADERS).forEach(function (name) {
        getOrCreateTab(ss, name);
      });
      return jsonOut({
        ok: true,
        schemaVersion: SCHEMA_VERSION,
        title: ss.getName(),
        url: ss.getUrl(),
      });
    }

    if (action === 'read_all') {
      const tabs = {};
      Object.keys(TAB_HEADERS).forEach(function (name) {
        const sheet = getOrCreateTab(ss, name);
        const lastRow = sheet.getLastRow();
        const cols = TAB_HEADERS[name].length;
        if (lastRow <= 1) {
          tabs[name] = [];
          return;
        }
        const range = sheet.getRange(2, 1, lastRow - 1, cols);
        const rawVals = range.getValues();
        const dispVals = range.getDisplayValues();
        const textSet = {};
        (TEXT_COLUMNS[name] || []).forEach(function (c) { textSet[c - 1] = true; });
        tabs[name] = rawVals.map(function (row, rIdx) {
          return row.map(function (val, cIdx) {
            if (textSet[cIdx]) {
              return val instanceof Date ? val.toISOString() : String(dispVals[rIdx][cIdx] || '');
            }
            return val;
          });
        });
      });
      return jsonOut({
        ok: true,
        schemaVersion: SCHEMA_VERSION,
        title: ss.getName(),
        url: ss.getUrl(),
        tabs: tabs,
      });
    }

    return jsonOut({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = body.action || '';

    if (action === 'clear_tab') {
      const sheet = getOrCreateTab(ss, body.tabName);
      const headers = TAB_HEADERS[body.tabName];
      sheet.clearContents();
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      return jsonOut({ ok: true, schemaVersion: SCHEMA_VERSION });
    }

    if (action === 'write_chunk') {
      const sheet = getOrCreateTab(ss, body.tabName);
      const headers = TAB_HEADERS[body.tabName];
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const startRow = Math.max(2, Number(body.startRow) || 2);
      if (rows.length > 0) {
        const endRow = startRow + rows.length - 1;
        ensureCapacity(sheet, endRow, headers.length);
        // Format text/code columns as plain text (@) BEFORE writing so codes like 02.03. / 02.03.01. never become Dates
        formatTextColumns(sheet, body.tabName, startRow, rows.length);
        sheet.getRange(startRow, 1, rows.length, headers.length).setValues(rows);
      }
      return jsonOut({ ok: true, schemaVersion: SCHEMA_VERSION, written: rows.length });
    }

    return jsonOut({ ok: false, error: 'Aksi POST tidak dikenal.' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}
`;

async function gasGet<T>(url: string, action: 'ping' | 'read_all'): Promise<T> {
  const safeUrl = validateGasUrl(url);
  const sep = safeUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${safeUrl}${sep}action=${encodeURIComponent(action)}`, {
    method: 'GET',
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Gagal menghubungi Google Apps Script (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (!data.ok) {
    throw new Error(data.error || 'Respons Google Apps Script tidak berhasil.');
  }
  return data;
}

async function gasPost<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const safeUrl = validateGasUrl(url);
  // Use text/plain to keep request CORS-simple so Apps Script Web Apps do not fail OPTIONS preflight.
  const res = await fetch(safeUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Gagal menulis ke Google Apps Script (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (!data.ok) {
    throw new Error(data.error || 'Penyimpanan ke Google Sheets gagal.');
  }
  return data;
}

export async function pingGasEndpoint(
  rawUrl: string
): Promise<{ title: string; url: string; normalizedUrl: string; schemaVersion: number }> {
  const normalizedUrl = validateGasUrl(rawUrl);
  const res = await gasGet<{ title?: string; url?: string; schemaVersion?: number }>(
    normalizedUrl,
    'ping'
  );
  return {
    title: res.title || 'Google Sheets SI-RKAS 2027',
    url: res.url || '',
    normalizedUrl,
    schemaVersion: Number(res.schemaVersion) || 1,
  };
}

export async function pullAllFromGas(rawUrl: string): Promise<FullSpreadsheetData> {
  const normalizedUrl = validateGasUrl(rawUrl);
  const res = await gasGet<{
    title?: string;
    url?: string;
    tabs?: Record<string, Array<Array<unknown>>>;
  }>(normalizedUrl, 'read_all');

  return parseTabsToFullData(
    res.tabs || {},
    res.title || 'Google Sheets SI-RKAS 2027',
    res.url
  );
}

function splitDataRows(
  rows: Array<Array<string | number>>
): Array<{ startRow: number; values: Array<Array<string | number>> }> {
  const chunks: Array<{ startRow: number; values: Array<Array<string | number>> }> = [];
  let cursor = 0;

  while (cursor < rows.length) {
    const startRow = cursor + 2; // Row 1 is always header
    const chunk: Array<Array<string | number>> = [];
    let approxBytes = 0;

    while (cursor < rows.length && chunk.length < MAX_CHUNK_ROWS) {
      const row = rows[cursor];
      let rowBytes = 4;
      for (let i = 0; i < row.length; i++) {
        const cell = row[i];
        rowBytes += typeof cell === 'string' ? cell.length + 3 : 10;
      }
      if (chunk.length > 0 && approxBytes + rowBytes > MAX_CHUNK_BYTES) {
        break;
      }
      chunk.push(row);
      approxBytes += rowBytes;
      cursor++;
    }

    chunks.push({ startRow, values: chunk });
  }

  return chunks;
}

function prepareRowsForGas(
  tabKey: SheetTabKey,
  rows: Array<Array<string | number>>,
  schemaVersion: number
): Array<Array<string | number>> {
  if (schemaVersion >= 2) return rows;
  // Legacy v1 Apps Script does not call setNumberFormat('@'), so escape code-like strings with leading apostrophe
  const textColSet = new Set(
    (TEXT_COLUMNS_1BASED[TAB_NAMES[tabKey]] || []).map((c) => c - 1)
  );
  return rows.map((row) =>
    row.map((val, cIdx) => (textColSet.has(cIdx) ? escapeCellForLegacyGas(val) : val))
  );
}

export async function pushTabToGas(
  rawUrl: string,
  tabKey: SheetTabKey,
  rows: Array<Array<string | number>>,
  schemaVersion = 1
): Promise<void> {
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris tab ${TAB_NAMES[tabKey]} (${rows.length.toLocaleString('id-ID')}) melebihi batas maksimal ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris.`
    );
  }

  const normalizedUrl = validateGasUrl(rawUrl);
  const tabName = TAB_NAMES[tabKey];

  await gasPost(normalizedUrl, {
    action: 'clear_tab',
    tabName,
  });

  const safeRows = prepareRowsForGas(tabKey, rows, schemaVersion);
  const chunks = splitDataRows(safeRows);
  for (const ch of chunks) {
    await gasPost(normalizedUrl, {
      action: 'write_chunk',
      tabName,
      startRow: ch.startRow,
      rows: ch.values,
    });
  }
}

export async function pushAllTabsToGas(
  rawUrl: string,
  tabRows: Record<SheetTabKey, Array<Array<string | number>>>,
  onProgress?: (label: string, current: number, total: number) => void
): Promise<void> {
  // Detect endpoint schemaVersion so we know whether Apps Script applies setNumberFormat('@') natively
  let schemaVersion = 1;
  try {
    const ping = await pingGasEndpoint(rawUrl);
    schemaVersion = ping.schemaVersion;
  } catch {
    schemaVersion = 1;
  }

  const keys = Object.keys(TAB_NAMES) as SheetTabKey[];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    onProgress?.(TAB_NAMES[key], i + 1, keys.length);
    await pushTabToGas(rawUrl, key, tabRows[key] || [], schemaVersion);
  }
}
