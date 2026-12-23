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
const MAX_CHUNK_BYTES = 250_000;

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

export const LATEST_GAS_SCHEMA_VERSION = 3;

export type RealisasiSheetTabKey =
  | 'REALISASI_TX'
  | 'REALISASI_VENDOR'
  | 'REALISASI_DANA'
  | 'REALISASI_META';

export const REALISASI_TAB_KEYS: RealisasiSheetTabKey[] = [
  'REALISASI_TX',
  'REALISASI_VENDOR',
  'REALISASI_DANA',
  'REALISASI_META',
];

export const APPS_SCRIPT_TEMPLATE = `/**
 * Web App Penghubung Database SI-RKAS 2027 (Tanpa Login & Tanpa Firebase)
 * Versi Skema: v3 (13 Tab: 9 Tab RKAS & Rapor + 4 Tab Realisasi Anggaran)
 * Tab Realisasi: realisasi_transaksi, realisasi_vendor, realisasi_penerimaan, realisasi_meta
 *
 * Cara pakai / perbarui script lama:
 * 1. Buka Google Spreadsheet Anda -> menu Ekstensi -> Apps Script
 * 2. Hapus kode lama, tempel seluruh kode ini, lalu klik Simpan (Ctrl+S)
 * 3. Untuk script baru: klik Deploy -> Deployment baru -> pilih jenis "Aplikasi web"
 *    (Jalankan sebagai: "Saya" | Yang memiliki akses: "Siapa saja")
 *    Untuk update script lama: klik Deploy -> Kelola deployment -> ikon pensil -> Versi baru -> Deploy
 * 4. Salin URL Web App (.../exec) lalu tempel di menu Sinkron Sheets pada aplikasi
 */
const MAX_DATA_ROWS = 100000;
const SCHEMA_VERSION = 3;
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
  const bodyStr = JSON.stringify(payload);
  const tabLabel = typeof payload.tabName === 'string' ? payload.tabName : '';
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      // Use text/plain to keep request CORS-simple so Apps Script Web Apps do not fail OPTIONS preflight.
      const res = await fetch(safeUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: bodyStr,
      });
      if (!res.ok) {
        throw new Error(
          `Gagal menulis${tabLabel ? ` tab ${tabLabel}` : ''} ke Google Apps Script (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as { ok?: boolean; error?: string } & T;
      if (!data.ok) {
        throw new Error(data.error || 'Penyimpanan ke Google Sheets gagal.');
      }
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isNetworkErr =
        err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg);
      if (isNetworkErr && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      if (isNetworkErr) {
        throw new Error(
          `Koneksi terputus saat menulis${
            tabLabel ? ` tab ${tabLabel}` : ''
          } ke Google Apps Script. Pastikan koneksi stabil dan ukuran data tidak melebihi batas sel Spreadsheet (50.000 karakter).`
        );
      }
      throw err;
    }
  }
  throw new Error('Penyimpanan ke Google Sheets gagal.');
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

export async function pushRealisasiTabsToGas(
  rawUrl: string,
  tabRows: Pick<
    Record<SheetTabKey, Array<Array<string | number>>>,
    'REALISASI_TX' | 'REALISASI_VENDOR' | 'REALISASI_DANA' | 'REALISASI_META'
  >,
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{ ok: boolean; needsScriptUpdate?: boolean; message: string }> {
  const normalizedUrl = validateGasUrl(rawUrl);

  let schemaVersion = 1;
  try {
    const ping = await pingGasEndpoint(normalizedUrl);
    schemaVersion = ping.schemaVersion;
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : 'Gagal menghubungi URL Google Apps Script.',
    };
  }

  if (schemaVersion < 3) {
    return {
      ok: false,
      needsScriptUpdate: true,
      message:
        'Kode Apps Script di Spreadsheet Anda masih versi lama (v' +
        schemaVersion +
        ') sehingga belum memiliki tab Realisasi Anggaran. Klik tombol "Kode GS", salin kode v3 terbaru, tempel di Ekstensi → Apps Script, lalu Deploy versi baru.',
    };
  }

  try {
    for (let i = 0; i < REALISASI_TAB_KEYS.length; i++) {
      const key = REALISASI_TAB_KEYS[i];
      onProgress?.(TAB_NAMES[key], i + 1, REALISASI_TAB_KEYS.length);
      await pushTabToGas(normalizedUrl, key, tabRows[key] || [], schemaVersion);
    }
    return {
      ok: true,
      message: 'Data Realisasi Anggaran berhasil disimpan ke Google Spreadsheet (4 tab).',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menyimpan ke Google Spreadsheet.';
    const isOldTabErr = /Tab tidak diizinkan/i.test(msg);
    return {
      ok: false,
      needsScriptUpdate: isOldTabErr,
      message: isOldTabErr
        ? 'Tab Realisasi belum dikenali oleh Apps Script lama Anda. Silakan perbarui Kode GS ke versi v3 lalu Deploy versi baru.'
        : msg,
    };
  }
}

export async function pushAllTabsToGas(
  rawUrl: string,
  tabRows: Record<SheetTabKey, Array<Array<string | number>>>,
  onProgress?: (label: string, current: number, total: number) => void
): Promise<{ schemaVersion: number; skippedRealisasiTabs: boolean }> {
  // Detect endpoint schemaVersion so we know whether Apps Script applies setNumberFormat('@') and supports Realisasi tabs
  let schemaVersion = 1;
  try {
    const ping = await pingGasEndpoint(rawUrl);
    schemaVersion = ping.schemaVersion;
  } catch {
    schemaVersion = 1;
  }

  const realisasiSet = new Set<SheetTabKey>(REALISASI_TAB_KEYS);
  const allKeys = Object.keys(TAB_NAMES) as SheetTabKey[];
  const keysToPush =
    schemaVersion >= 3 ? allKeys : allKeys.filter((k) => !realisasiSet.has(k));

  for (let i = 0; i < keysToPush.length; i++) {
    const key = keysToPush[i];
    onProgress?.(TAB_NAMES[key], i + 1, keysToPush.length);
    await pushTabToGas(rawUrl, key, tabRows[key] || [], schemaVersion);
  }

  return {
    schemaVersion,
    skippedRealisasiTabs: schemaVersion < 3,
  };
}
