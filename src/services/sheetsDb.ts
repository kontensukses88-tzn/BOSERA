import {
  BudgetItem,
  HonorEntry,
  HonorKelompok,
  MonthsMap,
  RaporPbdMeta,
  RaporRkjpRow,
  RaporRktRow,
  RaporRekomRow,
  RefKegiatan,
  RefRekeningBarang,
  SchoolProfile,
  SumberDanaItem,
  UlanganEntry,
} from '../types/rkas';
import { createEmptyMonths } from '../utils/rkasMath';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const MAX_IMPORT_ROWS = 100_000;
const MAX_CHUNK_ROWS = 5_000;
const MAX_CHUNK_BYTES = 1_500_000;
const MAX_RETRY_ATTEMPTS = 3;

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export const TAB_NAMES = {
  SCHOOL: 'school_profile',
  BUDGET_ITEMS: 'budget_items',
  HONOR: 'honor_entries',
  ULANGAN: 'ulangan_entries',
  CUSTOM_REFS: 'custom_refs',
  CATALOG_ITEMS: 'catalog_items',
  KEGIATAN_ITEMS: 'kegiatan_items',
  RAPOR_META: 'rapor_pbd_meta',
  RAPOR_ROWS: 'rapor_pbd_rows',
} as const;

export const SHEET_HEADERS: Record<keyof typeof TAB_NAMES, string[]> = {
  SCHOOL: [
    'id',
    'ownerUid',
    'tahun_anggaran',
    'npsn',
    'nama_sekolah',
    'kecamatan',
    'sumber_dana',
    'sumber_dana_list_json',
    'pagu_tahap_1',
    'pagu_tahap_2',
    'nama_kepsek',
    'nip_kepsek',
    'nama_bendahara',
    'nip_bendahara',
    'nama_pengawas',
    'nip_pengawas',
    'tgl_verifikasi',
    'status_verifikasi',
    'catatan_verifikasi',
    'status_pengesahan',
    'tgl_pengesahan',
    'catalog_prefs_json',
    'updated_at',
  ],
  BUDGET_ITEMS: [
    'id',
    'schoolId',
    'ownerUid',
    'kegiatan_id',
    'kode_program_snp',
    'nama_snp',
    'kode_komponen',
    'nama_komponen',
    'kode_kegiatan',
    'kode_penggunaan',
    'uraian_kegiatan',
    'kode_rekening',
    'nama_rekening_induk',
    'kode_anggaran',
    'barang_id',
    'kategori',
    'nama_barang',
    'uraian_custom',
    'satuan_default',
    'harga_satuan',
    'sumber_dana',
    'total_tahap_1',
    'total_tahap_2',
    'total_tahunan',
    'catatan_revisi',
    'status_revisi',
    'months_json',
    'updated_at',
  ],
  HONOR: [
    'id',
    'schoolId',
    'ownerUid',
    'kelompok',
    'nama',
    'nuptk',
    'jabatan',
    'honor_per_bulan',
    'honor_per_tahun',
    'updated_at',
  ],
  ULANGAN: [
    'id',
    'schoolId',
    'ownerUid',
    'kelas',
    'jumlah_siswa',
    'lembar',
    'jumlah_pelajaran',
    'harga',
    'bulan_aktif_json',
    'total_per_kegiatan',
    'total_tahunan',
    'updated_at',
  ],
  CUSTOM_REFS: [
    'id',
    'schoolId',
    'ownerUid',
    'kategori',
    'id_barang',
    'kode_rekening',
    'nama_rekening_induk',
    'nama_barang',
    'satuan_default',
    'harga_satuan',
    'updated_at',
  ],
  CATALOG_ITEMS: [
    'chunk_id',
    'kategori_batch',
    'file_name',
    'kategori',
    'id_barang',
    'kode_rekening',
    'nama_rekening_induk',
    'nama_barang',
    'satuan_default',
    'harga_satuan',
  ],
  KEGIATAN_ITEMS: [
    'chunk_id',
    'mode',
    'file_name',
    'id',
    'kode_program_snp',
    'nama_snp',
    'kode_komponen',
    'nama_komponen',
    'kode_kegiatan',
    'kode_penggunaan',
    'uraian_kegiatan',
    'source_type',
  ],
  RAPOR_META: ['key', 'value_json'],
  RAPOR_ROWS: ['section', 'id', 'no', 'payload_json'],
};

export interface CatalogChunkRecord {
  id: string;
  kategori: 'BARJAS' | 'MODAL' | 'CAMPURAN';
  fileName: string;
  chunkIndex: number;
  totalChunks: number;
  itemCount: number;
  items: RefRekeningBarang[];
}

export interface KegiatanChunkRecord {
  id: string;
  mode: 'MERGE' | 'REPLACE_ALL';
  fileName: string;
  chunkIndex: number;
  totalChunks: number;
  itemCount: number;
  items: RefKegiatan[];
}

export interface RaporSpreadsheetData {
  meta: RaporPbdMeta | null;
  keseluruhan: RaporRekomRow[];
  prioritas: RaporRekomRow[];
  rkjpRows: RaporRkjpRow[];
  rktRows: RaporRktRow[];
}

export interface FullSpreadsheetData {
  title: string;
  school: SchoolProfile | null;
  items: BudgetItem[];
  honorEntries: HonorEntry[];
  ulanganEntries: UlanganEntry[];
  customRefs: RefRekeningBarang[];
  catalogChunks: CatalogChunkRecord[];
  kegiatanChunks: KegiatanChunkRecord[];
  rapor: RaporSpreadsheetData;
}

export function extractSpreadsheetId(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

export function getSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  for (let attempt = 0; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });

    if (res.ok) {
      return res.json() as Promise<T>;
    }

    if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRY_ATTEMPTS) {
      const retryAfterHeader = res.headers.get('retry-after');
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      const delayMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 15_000)
          : 1500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      continue;
    }

    let message = `Google Sheets API error (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = String(errBody.error.message);
      }
    } catch {
      // Ignore parse error
    }
    throw new SheetsApiError(message, res.status);
  }

  throw new SheetsApiError('Google Sheets API error: melebihi batas percobaan ulang.', 429);
}

interface SpreadsheetMetaResponse {
  spreadsheetId: string;
  properties?: { title?: string };
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
      gridProperties?: { rowCount?: number; columnCount?: number };
    };
  }>;
}

function getInitialRowCount(key: keyof typeof TAB_NAMES): number {
  return key === 'SCHOOL' || key === 'RAPOR_META' ? 20 : 1000;
}

export async function getSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetaResponse> {
  const encodedId = encodeURIComponent(spreadsheetId);
  return sheetsFetch<SpreadsheetMetaResponse>(
    `${SHEETS_API_BASE}/${encodedId}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))`,
    accessToken
  );
}

export async function createRkasSpreadsheet(
  accessToken: string,
  title: string
): Promise<{ spreadsheetId: string; title: string }> {
  const sheetEntries = (Object.keys(TAB_NAMES) as Array<keyof typeof TAB_NAMES>).map(
    (key, idx) => ({
      properties: {
        sheetId: idx + 1,
        title: TAB_NAMES[key],
        gridProperties: {
          frozenRowCount: 1,
          rowCount: getInitialRowCount(key),
          columnCount: SHEET_HEADERS[key].length,
        },
      },
    })
  );

  const created = await sheetsFetch<SpreadsheetMetaResponse>(
    SHEETS_API_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title },
        sheets: sheetEntries,
      }),
    }
  );

  const spreadsheetId = created.spreadsheetId;

  // Populate header rows in a single batchUpdate
  const data = (Object.keys(TAB_NAMES) as Array<keyof typeof TAB_NAMES>).map((key) => ({
    range: `'${TAB_NAMES[key]}'!A1`,
    values: [SHEET_HEADERS[key]],
  }));

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data,
      }),
    }
  );

  return { spreadsheetId, title: created.properties?.title || title };
}

export async function ensureRkasSheets(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetaResponse> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  const existingTitles = new Set(
    (meta.sheets || []).map((s) => s.properties?.title || '').filter(Boolean)
  );

  const missingKeys = (Object.keys(TAB_NAMES) as Array<keyof typeof TAB_NAMES>).filter(
    (k) => !existingTitles.has(TAB_NAMES[k])
  );

  if (missingKeys.length > 0) {
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingKeys.map((k) => ({
            addSheet: {
              properties: {
                title: TAB_NAMES[k],
                gridProperties: {
                  frozenRowCount: 1,
                  rowCount: getInitialRowCount(k),
                  columnCount: SHEET_HEADERS[k].length,
                },
              },
            },
          })),
        }),
      }
    );

    const headerData = missingKeys.map((k) => ({
      range: `'${TAB_NAMES[k]}'!A1`,
      values: [SHEET_HEADERS[k]],
    }));

    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: headerData,
        }),
      }
    );
  }

  return meta;
}

function colLetter(colCount: number): string {
  let n = colCount;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

async function ensureTabGridCapacity(
  accessToken: string,
  spreadsheetId: string,
  tabKey: keyof typeof TAB_NAMES,
  requiredRows: number,
  requiredCols: number
): Promise<void> {
  if (requiredRows > MAX_IMPORT_ROWS + 1) {
    throw new Error(
      `Jumlah baris (${(requiredRows - 1).toLocaleString('id-ID')}) melebihi batas maksimal impor ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris.`
    );
  }

  const tabName = TAB_NAMES[tabKey];
  let meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  let targetSheet = (meta.sheets || []).find((s) => s.properties?.title === tabName);

  if (!targetSheet?.properties || typeof targetSheet.properties.sheetId !== 'number') {
    await ensureRkasSheets(accessToken, spreadsheetId);
    meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
    targetSheet = (meta.sheets || []).find((s) => s.properties?.title === tabName);
  }

  const sheetId = targetSheet?.properties?.sheetId;
  if (typeof sheetId !== 'number') {
    throw new Error(`Tab Google Sheets "${tabName}" tidak ditemukan.`);
  }

  const currentRows = targetSheet?.properties?.gridProperties?.rowCount ?? 1000;
  const currentCols = targetSheet?.properties?.gridProperties?.columnCount ?? 26;

  const needsRowExpand = currentRows < requiredRows;
  const needsColExpand = currentCols < requiredCols;

  if (!needsRowExpand && !needsColExpand) return;

  const nextRowCount = Math.max(currentRows, requiredRows);
  const nextColCount = Math.max(currentCols, requiredCols);

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: {
                sheetId,
                gridProperties: {
                  rowCount: nextRowCount,
                  columnCount: nextColCount,
                },
              },
              fields: 'gridProperties.rowCount,gridProperties.columnCount',
            },
          },
        ],
      }),
    }
  );
}

function splitRowsIntoChunks(
  allRows: Array<Array<string | number>>
): Array<{ startRow: number; values: Array<Array<string | number>> }> {
  const chunks: Array<{ startRow: number; values: Array<Array<string | number>> }> = [];
  let cursor = 0;

  while (cursor < allRows.length) {
    const startRow = cursor + 1;
    const chunk: Array<Array<string | number>> = [];
    let approxBytes = 0;

    while (cursor < allRows.length && chunk.length < MAX_CHUNK_ROWS) {
      const row = allRows[cursor];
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

export async function writeTabRows(
  accessToken: string,
  spreadsheetId: string,
  tabKey: keyof typeof TAB_NAMES,
  rows: Array<Array<string | number>>
): Promise<void> {
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris (${rows.length.toLocaleString('id-ID')}) melebihi batas maksimal impor ${MAX_IMPORT_ROWS.toLocaleString('id-ID')} baris.`
    );
  }

  const tabName = TAB_NAMES[tabKey];
  const headers = SHEET_HEADERS[tabKey];
  const encodedId = encodeURIComponent(spreadsheetId);
  const allRows = [headers, ...rows];

  // Expand Google Sheets grid capacity dynamically before clearing/writing
  await ensureTabGridCapacity(
    accessToken,
    spreadsheetId,
    tabKey,
    allRows.length,
    headers.length
  );

  // Clear existing range first so deleted trailing rows are completely removed
  const clearRange = `'${tabName}'!A:${colLetter(headers.length)}`;
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodedId}/values/${encodeURIComponent(clearRange)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );

  // Chunk large writes by row count and payload size to stay safely within API limits & quota
  const chunks = splitRowsIntoChunks(allRows);
  for (const chunk of chunks) {
    const range = `'${tabName}'!A${chunk.startRow}`;
    await sheetsFetch(
      `${SHEETS_API_BASE}/${encodedId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({
          range,
          majorDimension: 'ROWS',
          values: chunk.values,
        }),
      }
    );
  }
}

export function serializeSchoolRow(school: SchoolProfile): Array<string | number> {
  return [
    school.id,
    school.ownerUid,
    school.tahun_anggaran,
    school.npsn,
    school.nama_sekolah,
    school.kecamatan,
    school.sumber_dana,
    JSON.stringify(school.sumber_dana_list || []),
    school.pagu_tahap_1,
    school.pagu_tahap_2,
    school.nama_kepsek || '',
    school.nip_kepsek || '',
    school.nama_bendahara || '',
    school.nip_bendahara || '',
    school.nama_pengawas || '',
    school.nip_pengawas || '',
    school.tgl_verifikasi || '',
    school.status_verifikasi || 'belum',
    school.catatan_verifikasi || '',
    school.status_pengesahan || 'draft',
    school.tgl_pengesahan || '',
    JSON.stringify(school.catalog_prefs || {}),
    new Date().toISOString(),
  ];
}

export function serializeBudgetItemRow(it: BudgetItem): Array<string | number> {
  return [
    it.id,
    it.schoolId,
    it.ownerUid,
    it.kegiatan_id,
    it.kode_program_snp,
    it.nama_snp,
    it.kode_komponen,
    it.nama_komponen,
    it.kode_kegiatan,
    it.kode_penggunaan,
    it.uraian_kegiatan,
    it.kode_rekening,
    it.nama_rekening_induk,
    it.kode_anggaran,
    it.barang_id,
    it.kategori,
    it.nama_barang,
    it.uraian_custom || '',
    it.satuan_default,
    it.harga_satuan,
    it.sumber_dana,
    it.total_tahap_1,
    it.total_tahap_2,
    it.total_tahunan,
    it.catatan_revisi || '',
    it.status_revisi || 'none',
    JSON.stringify(it.months || {}),
    new Date().toISOString(),
  ];
}

export function serializeHonorRow(e: HonorEntry): Array<string | number> {
  return [
    e.id,
    e.schoolId,
    e.ownerUid,
    e.kelompok,
    e.nama,
    e.nuptk,
    e.jabatan,
    e.honor_per_bulan,
    e.honor_per_tahun,
    new Date().toISOString(),
  ];
}

export function serializeUlanganRow(e: UlanganEntry): Array<string | number> {
  return [
    e.id,
    e.schoolId,
    e.ownerUid,
    e.kelas,
    e.jumlah_siswa,
    e.lembar,
    e.jumlah_pelajaran,
    e.harga,
    JSON.stringify(e.bulan_aktif || []),
    e.total_per_kegiatan,
    e.total_tahunan,
    new Date().toISOString(),
  ];
}

export function serializeCustomRefRow(
  ref: RefRekeningBarang,
  schoolId: string,
  ownerUid: string
): Array<string | number> {
  return [
    ref.id,
    schoolId,
    ownerUid,
    ref.kategori,
    ref.id_barang,
    ref.kode_rekening,
    ref.nama_rekening_induk,
    ref.nama_barang,
    ref.satuan_default,
    ref.harga_satuan,
    new Date().toISOString(),
  ];
}

export function serializeCatalogChunks(chunks: CatalogChunkRecord[]): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [];
  for (const ch of chunks) {
    for (const it of ch.items) {
      rows.push([
        ch.id,
        ch.kategori,
        ch.fileName,
        it.kategori,
        it.id_barang,
        it.kode_rekening,
        it.nama_rekening_induk,
        it.nama_barang,
        it.satuan_default,
        it.harga_satuan,
      ]);
    }
  }
  return rows;
}

export function serializeKegiatanChunks(chunks: KegiatanChunkRecord[]): Array<Array<string | number>> {
  const rows: Array<Array<string | number>> = [];
  for (const ch of chunks) {
    for (const it of ch.items) {
      rows.push([
        ch.id,
        ch.mode,
        ch.fileName,
        it.id,
        it.kode_program_snp,
        it.nama_snp,
        it.kode_komponen,
        it.nama_komponen,
        it.kode_kegiatan,
        it.kode_penggunaan,
        it.uraian_kegiatan,
        it.sourceType || (ch.id === 'keg_manual_school' ? 'manual' : 'excel'),
      ]);
    }
  }
  return rows;
}

export function serializeRaporMetaRows(meta: RaporPbdMeta | null): Array<Array<string | number>> {
  if (!meta) return [];
  return [['meta', JSON.stringify(meta)]];
}

export function serializeRaporRows(rapor: {
  keseluruhan: RaporRekomRow[];
  prioritas: RaporRekomRow[];
  rkjpRows: RaporRkjpRow[];
  rktRows: RaporRktRow[];
}): Array<Array<string | number>> {
  const out: Array<Array<string | number>> = [];
  for (const r of rapor.keseluruhan) {
    out.push(['rekom_keseluruhan', r.id, r.no, JSON.stringify(r)]);
  }
  for (const r of rapor.prioritas) {
    out.push(['rekom_prioritas', r.id, r.no, JSON.stringify(r)]);
  }
  for (const r of rapor.rkjpRows) {
    out.push(['rkjp', r.id, r.no, JSON.stringify(r)]);
  }
  for (const r of rapor.rktRows) {
    out.push(['rkt', r.id, r.no, JSON.stringify(r)]);
  }
  return out;
}

interface BatchGetResponse {
  valueRanges?: Array<{
    range: string;
    values?: Array<Array<string>>;
  }>;
}

export async function loadAllFromSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<FullSpreadsheetData> {
  const meta = await ensureRkasSheets(accessToken, spreadsheetId);
  const encodedId = encodeURIComponent(spreadsheetId);
  const keys = Object.keys(TAB_NAMES) as Array<keyof typeof TAB_NAMES>;
  const rangesParam = keys
    .map((k) => `ranges=${encodeURIComponent(`'${TAB_NAMES[k]}'!A2:${colLetter(SHEET_HEADERS[k].length)}`)}`)
    .join('&');

  const res = await sheetsFetch<BatchGetResponse>(
    `${SHEETS_API_BASE}/${encodedId}/values:batchGet?${rangesParam}&valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );

  const byKey = {} as Record<keyof typeof TAB_NAMES, Array<Array<unknown>>>;
  keys.forEach((k, idx) => {
    byKey[k] = res.valueRanges?.[idx]?.values || [];
  });

  // 1. School profile
  let school: SchoolProfile | null = null;
  const sRow = byKey.SCHOOL.find((r) => r[0] && String(r[0]).trim());
  if (sRow) {
    const rawPrefs = safeJsonParse<Record<string, unknown>>(sRow[21], {});
    school = {
      id: String(sRow[0] || ''),
      ownerUid: String(sRow[1] || ''),
      tahun_anggaran: Number(sRow[2]) || 2027,
      npsn: String(sRow[3] || ''),
      nama_sekolah: String(sRow[4] || ''),
      kecamatan: String(sRow[5] || ''),
      sumber_dana: String(sRow[6] || 'BOSP REGULER'),
      sumber_dana_list: safeJsonParse<SumberDanaItem[]>(sRow[7], []),
      pagu_tahap_1: Number(sRow[8]) || 0,
      pagu_tahap_2: Number(sRow[9]) || 0,
      nama_kepsek: String(sRow[10] || ''),
      nip_kepsek: String(sRow[11] || ''),
      nama_bendahara: String(sRow[12] || ''),
      nip_bendahara: String(sRow[13] || ''),
      nama_pengawas: String(sRow[14] || ''),
      nip_pengawas: String(sRow[15] || ''),
      tgl_verifikasi: String(sRow[16] || ''),
      status_verifikasi: (sRow[17] === 'revisi' || sRow[17] === 'terverifikasi'
        ? sRow[17]
        : 'belum') as SchoolProfile['status_verifikasi'],
      catatan_verifikasi: String(sRow[18] || ''),
      status_pengesahan: (sRow[19] === 'diajukan' || sRow[19] === 'disetujui'
        ? sRow[19]
        : 'draft') as SchoolProfile['status_pengesahan'],
      tgl_pengesahan: String(sRow[20] || ''),
      catalog_prefs:
        rawPrefs && typeof rawPrefs === 'object'
          ? {
              hide_default_barjas: Boolean(rawPrefs.hide_default_barjas),
              hide_default_modal: Boolean(rawPrefs.hide_default_modal),
              hidden_default_ids: Array.isArray(rawPrefs.hidden_default_ids)
                ? rawPrefs.hidden_default_ids.map(String).slice(0, 500)
                : [],
            }
          : undefined,
    };
  }

  // 2. Budget items
  const items: BudgetItem[] = byKey.BUDGET_ITEMS
    .filter((r) => r[0] && String(r[0]).trim())
    .map((r) => {
      const satDefault = String(r[18] || 'Unit');
      const harga = Number(r[19]) || 0;
      const parsedMonths = safeJsonParse<MonthsMap>(
        r[26],
        createEmptyMonths(satDefault, harga)
      );
      return {
        id: String(r[0]),
        schoolId: String(r[1] || school?.id || ''),
        ownerUid: String(r[2] || school?.ownerUid || ''),
        kegiatan_id: String(r[3] || ''),
        kode_program_snp: String(r[4] || ''),
        nama_snp: String(r[5] || ''),
        kode_komponen: String(r[6] || ''),
        nama_komponen: String(r[7] || ''),
        kode_kegiatan: String(r[8] || ''),
        kode_penggunaan: String(r[9] || ''),
        uraian_kegiatan: String(r[10] || ''),
        kode_rekening: String(r[11] || ''),
        nama_rekening_induk: String(r[12] || ''),
        kode_anggaran: String(r[13] || ''),
        barang_id: String(r[14] || ''),
        kategori: (r[15] === 'MODAL' ? 'MODAL' : 'BARJAS') as 'BARJAS' | 'MODAL',
        nama_barang: String(r[16] || ''),
        uraian_custom: String(r[17] || ''),
        satuan_default: satDefault,
        harga_satuan: harga,
        sumber_dana: String(r[20] || 'BOSP REGULER'),
        total_tahap_1: Number(r[21]) || 0,
        total_tahap_2: Number(r[22]) || 0,
        total_tahunan: Number(r[23]) || 0,
        catatan_revisi: String(r[24] || ''),
        status_revisi: (r[25] === 'perlu_revisi' || r[25] === 'disetujui'
          ? r[25]
          : 'none') as 'none' | 'perlu_revisi' | 'disetujui',
        months: parsedMonths,
      };
    })
    .sort((a, b) => a.kode_anggaran.localeCompare(b.kode_anggaran));

  // 3. Honor entries
  const honorEntries: HonorEntry[] = byKey.HONOR
    .filter((r) => r[0] && String(r[0]).trim())
    .map((r) => {
      const honorBulan = Math.max(0, Number(r[7]) || 0);
      return {
        id: String(r[0]),
        schoolId: String(r[1] || school?.id || ''),
        ownerUid: String(r[2] || school?.ownerUid || ''),
        kelompok: String(r[3] || 'guru_nuptk') as HonorKelompok,
        nama: String(r[4] || ''),
        nuptk: String(r[5] || ''),
        jabatan: String(r[6] || ''),
        honor_per_bulan: honorBulan,
        honor_per_tahun: Math.round(honorBulan * 12),
      };
    });

  // 4. Ulangan entries
  const ulanganEntries: UlanganEntry[] = byKey.ULANGAN
    .filter((r) => r[0] && String(r[0]).trim())
    .map((r) => {
      const jumlahSiswa = Math.max(0, Math.round(Number(r[4]) || 0));
      const lembar = Math.max(0, Math.round(Number(r[5]) || 0));
      const jumlahPelajaran = Math.max(0, Math.round(Number(r[6]) || 0));
      const harga = Math.max(0, Math.round(Number(r[7]) || 0));
      const bulanAktif = safeJsonParse<number[]>(r[8], [3]);
      const cleanBulan = Array.from(
        new Set(
          bulanAktif.map((m) => Number(m)).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12)
        )
      )
        .sort((a, b) => a - b)
        .slice(0, 12);
      const totalPerKegiatan = Math.round(jumlahSiswa * lembar * jumlahPelajaran * harga);
      const totalTahunan = Math.round(totalPerKegiatan * cleanBulan.length);
      return {
        id: String(r[0]),
        schoolId: String(r[1] || school?.id || ''),
        ownerUid: String(r[2] || school?.ownerUid || ''),
        kelas: String(r[3] || ''),
        jumlah_siswa: jumlahSiswa,
        lembar,
        jumlah_pelajaran: jumlahPelajaran,
        harga,
        bulan_aktif: cleanBulan,
        total_per_kegiatan: totalPerKegiatan,
        total_tahunan: totalTahunan,
      };
    });

  // 5. Custom refs
  const customRefs: RefRekeningBarang[] = byKey.CUSTOM_REFS
    .filter((r) => r[0] && String(r[0]).trim())
    .map((r) => ({
      id: String(r[0]),
      kategori: r[3] === 'MODAL' ? 'MODAL' : 'BARJAS',
      id_barang: String(r[4] || ''),
      kode_rekening: String(r[5] || ''),
      nama_rekening_induk: String(r[6] || ''),
      nama_barang: String(r[7] || ''),
      satuan_default: String(r[8] || 'Unit'),
      harga_satuan: Number(r[9]) || 0,
      isCustom: true,
    }));

  // 6. Catalog items grouped into chunks
  const catMap = new Map<string, CatalogChunkRecord>();
  byKey.CATALOG_ITEMS.forEach((r) => {
    const chunkId = String(r[0] || '').trim();
    if (!chunkId) return;
    let group = catMap.get(chunkId);
    if (!group) {
      const katRaw = String(r[1] || 'CAMPURAN');
      group = {
        id: chunkId,
        kategori:
          katRaw === 'BARJAS' || katRaw === 'MODAL' ? katRaw : 'CAMPURAN',
        fileName: String(r[2] || 'Unggahan Excel'),
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: 0,
        items: [],
      };
      catMap.set(chunkId, group);
    }
    const idx = group.items.length;
    group.items.push({
      id: `${chunkId}_${idx}`,
      kategori: r[3] === 'MODAL' ? 'MODAL' : 'BARJAS',
      id_barang: String(r[4] || ''),
      kode_rekening: String(r[5] || ''),
      nama_rekening_induk: String(r[6] || ''),
      nama_barang: String(r[7] || ''),
      satuan_default: String(r[8] || 'Unit'),
      harga_satuan: Number(r[9]) || 0,
      isCustom: true,
    });
    group.itemCount = group.items.length;
  });
  const catalogChunks = Array.from(catMap.values()).sort((a, b) =>
    a.fileName.localeCompare(b.fileName)
  );

  // 7. Kegiatan items grouped into chunks
  const kegMap = new Map<string, KegiatanChunkRecord>();
  byKey.KEGIATAN_ITEMS.forEach((r) => {
    const chunkId = String(r[0] || '').trim();
    if (!chunkId) return;
    let group = kegMap.get(chunkId);
    if (!group) {
      group = {
        id: chunkId,
        mode: r[1] === 'REPLACE_ALL' ? 'REPLACE_ALL' : 'MERGE',
        fileName: String(r[2] || 'Unggahan Kegiatan Excel'),
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: 0,
        items: [],
      };
      kegMap.set(chunkId, group);
    }
    const srcRaw = String(r[11] || '');
    const sourceType: 'excel' | 'manual' =
      srcRaw === 'manual' || chunkId === 'keg_manual_school' ? 'manual' : 'excel';
    group.items.push({
      id: String(r[3] || `${chunkId}_${group.items.length}`),
      kode_program_snp: String(r[4] || '03.'),
      nama_snp: String(r[5] || 'Standar Nasional Pendidikan'),
      kode_komponen: String(r[6] || '03.05.'),
      nama_komponen: String(r[7] || 'Pelaksanaan Kegiatan Sekolah'),
      kode_kegiatan: String(r[8] || ''),
      kode_penggunaan: String(r[9] || '05'),
      uraian_kegiatan: String(r[10] || ''),
      isCustom: true,
      sourceType,
    });
    group.itemCount = group.items.length;
  });
  const kegiatanChunks = Array.from(kegMap.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  );

  // 8. Rapor PBD meta & rows
  let raporMeta: RaporPbdMeta | null = null;
  const metaRow = byKey.RAPOR_META.find((r) => String(r[0] || '') === 'meta');
  if (metaRow) {
    raporMeta = safeJsonParse<RaporPbdMeta | null>(metaRow[1], null);
  }

  const keseluruhan: RaporRekomRow[] = [];
  const prioritas: RaporRekomRow[] = [];
  const rkjpRows: RaporRkjpRow[] = [];
  const rktRows: RaporRktRow[] = [];

  for (const r of byKey.RAPOR_ROWS) {
    const sec = String(r[0] || '');
    const parsed = safeJsonParse<unknown>(r[3], null);
    if (!parsed || typeof parsed !== 'object') continue;
    if (sec === 'rekom_keseluruhan') keseluruhan.push(parsed as RaporRekomRow);
    else if (sec === 'rekom_prioritas') prioritas.push(parsed as RaporRekomRow);
    else if (sec === 'rkjp') rkjpRows.push(parsed as RaporRkjpRow);
    else if (sec === 'rkt') rktRows.push(parsed as RaporRktRow);
  }

  keseluruhan.sort((a, b) => a.no - b.no);
  prioritas.sort((a, b) => a.no - b.no);
  rkjpRows.sort((a, b) => a.no - b.no);
  rktRows.sort((a, b) => a.no - b.no);

  return {
    title: meta.properties?.title || 'Database SI-RKAS 2027',
    school,
    items,
    honorEntries,
    ulanganEntries,
    customRefs,
    catalogChunks,
    kegiatanChunks,
    rapor: {
      meta: raporMeta,
      keseluruhan,
      prioritas,
      rkjpRows,
      rktRows,
    },
  };
}
