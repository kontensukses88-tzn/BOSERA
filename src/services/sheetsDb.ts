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
import {
  repairBudgetItemCodes,
  repairHonorEntryStrings,
  repairRefKegiatanCodes,
  repairSchoolProfileStrings,
  stripLeadingApostrophe,
} from '../utils/codeRepair';
import { createEmptyMonths } from '../utils/rkasMath';

export const MAX_IMPORT_ROWS = 100_000;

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

export type SheetTabKey = keyof typeof TAB_NAMES;

export const SHEET_HEADERS: Record<SheetTabKey, string[]> = {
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

const NUMERIC_COLUMN_INDICES: Record<SheetTabKey, number[]> = {
  SCHOOL: [2, 8, 9],
  BUDGET_ITEMS: [19, 21, 22, 23],
  HONOR: [7, 8],
  ULANGAN: [4, 5, 6, 7, 9, 10],
  CUSTOM_REFS: [9],
  CATALOG_ITEMS: [9],
  KEGIATAN_ITEMS: [],
  RAPOR_META: [],
  RAPOR_ROWS: [2],
};

export const TEXT_COLUMNS_1BASED: Record<string, number[]> = Object.fromEntries(
  (Object.keys(TAB_NAMES) as SheetTabKey[]).map((key) => {
    const numSet = new Set(NUMERIC_COLUMN_INDICES[key]);
    const textCols: number[] = [];
    for (let i = 0; i < SHEET_HEADERS[key].length; i++) {
      if (!numSet.has(i)) textCols.push(i + 1);
    }
    return [TAB_NAMES[key], textCols];
  })
);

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
  sheetUrl?: string;
  school: SchoolProfile | null;
  items: BudgetItem[];
  honorEntries: HonorEntry[];
  ulanganEntries: UlanganEntry[];
  customRefs: RefRekeningBarang[];
  catalogChunks: CatalogChunkRecord[];
  kegiatanChunks: KegiatanChunkRecord[];
  rapor: RaporSpreadsheetData;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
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

export function parseTabsToFullData(
  tabsByName: Record<string, Array<Array<unknown>>>,
  title = 'Google Sheets SI-RKAS 2027',
  sheetUrl?: string
): FullSpreadsheetData {
  const getRows = (key: SheetTabKey): Array<Array<unknown>> => {
    const raw = tabsByName[TAB_NAMES[key]];
    return Array.isArray(raw) ? raw : [];
  };

  // 1. School profile
  let school: SchoolProfile | null = null;
  const sRow = getRows('SCHOOL').find((r) => r && r[0] && String(r[0]).trim());
  if (sRow) {
    const rawPrefs = safeJsonParse<Record<string, unknown>>(sRow[21], {});
    school = repairSchoolProfileStrings({
      id: stripLeadingApostrophe(sRow[0]),
      ownerUid: stripLeadingApostrophe(sRow[1] || 'local_school'),
      tahun_anggaran: Number(sRow[2]) || 2027,
      npsn: stripLeadingApostrophe(sRow[3]),
      nama_sekolah: stripLeadingApostrophe(sRow[4]),
      kecamatan: stripLeadingApostrophe(sRow[5]),
      sumber_dana: stripLeadingApostrophe(sRow[6] || 'BOSP Reguler'),
      sumber_dana_list: safeJsonParse<SumberDanaItem[]>(sRow[7], []),
      pagu_tahap_1: Number(sRow[8]) || 0,
      pagu_tahap_2: Number(sRow[9]) || 0,
      nama_kepsek: stripLeadingApostrophe(sRow[10]),
      nip_kepsek: stripLeadingApostrophe(sRow[11]),
      nama_bendahara: stripLeadingApostrophe(sRow[12]),
      nip_bendahara: stripLeadingApostrophe(sRow[13]),
      nama_pengawas: stripLeadingApostrophe(sRow[14]),
      nip_pengawas: stripLeadingApostrophe(sRow[15]),
      tgl_verifikasi: stripLeadingApostrophe(sRow[16]),
      status_verifikasi: (sRow[17] === 'revisi' || sRow[17] === 'terverifikasi'
        ? sRow[17]
        : 'belum') as SchoolProfile['status_verifikasi'],
      catatan_verifikasi: stripLeadingApostrophe(sRow[18]),
      status_pengesahan: (sRow[19] === 'diajukan' || sRow[19] === 'disetujui'
        ? sRow[19]
        : 'draft') as SchoolProfile['status_pengesahan'],
      tgl_pengesahan: stripLeadingApostrophe(sRow[20]),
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
    }).school;
  }

  // 2. Budget items
  const items: BudgetItem[] = getRows('BUDGET_ITEMS')
    .filter((r) => r && r[0] && String(r[0]).trim())
    .map((r) => {
      const satDefault = stripLeadingApostrophe(r[18] || 'Unit');
      const harga = Number(r[19]) || 0;
      const parsedMonths = safeJsonParse<MonthsMap>(
        r[26],
        createEmptyMonths(satDefault, harga)
      );
      const rawItem: BudgetItem = {
        id: stripLeadingApostrophe(r[0]),
        schoolId: stripLeadingApostrophe(r[1] || school?.id || 'school_local'),
        ownerUid: stripLeadingApostrophe(r[2] || school?.ownerUid || 'local_school'),
        kegiatan_id: stripLeadingApostrophe(r[3]),
        kode_program_snp: stripLeadingApostrophe(r[4]),
        nama_snp: stripLeadingApostrophe(r[5]),
        kode_komponen: stripLeadingApostrophe(r[6]),
        nama_komponen: stripLeadingApostrophe(r[7]),
        kode_kegiatan: stripLeadingApostrophe(r[8]),
        kode_penggunaan: stripLeadingApostrophe(r[9]),
        uraian_kegiatan: stripLeadingApostrophe(r[10]),
        kode_rekening: stripLeadingApostrophe(r[11]),
        nama_rekening_induk: stripLeadingApostrophe(r[12]),
        kode_anggaran: stripLeadingApostrophe(r[13]),
        barang_id: stripLeadingApostrophe(r[14]),
        kategori: (r[15] === 'MODAL' ? 'MODAL' : 'BARJAS') as 'BARJAS' | 'MODAL',
        nama_barang: stripLeadingApostrophe(r[16]),
        uraian_custom: stripLeadingApostrophe(r[17]),
        satuan_default: satDefault,
        harga_satuan: harga,
        sumber_dana: stripLeadingApostrophe(r[20] || 'BOSP Reguler'),
        total_tahap_1: Number(r[21]) || 0,
        total_tahap_2: Number(r[22]) || 0,
        total_tahunan: Number(r[23]) || 0,
        catatan_revisi: stripLeadingApostrophe(r[24]),
        status_revisi: (r[25] === 'perlu_revisi' || r[25] === 'disetujui'
          ? r[25]
          : 'none') as 'none' | 'perlu_revisi' | 'disetujui',
        months: parsedMonths,
      };
      return repairBudgetItemCodes(rawItem).item;
    })
    .sort((a, b) => a.kode_anggaran.localeCompare(b.kode_anggaran));

  // 3. Honor entries
  const honorEntries: HonorEntry[] = getRows('HONOR')
    .filter((r) => r && r[0] && String(r[0]).trim())
    .map((r) => {
      const honorBulan = Math.max(0, Number(r[7]) || 0);
      return repairHonorEntryStrings({
        id: stripLeadingApostrophe(r[0]),
        schoolId: stripLeadingApostrophe(r[1] || school?.id || 'school_local'),
        ownerUid: stripLeadingApostrophe(r[2] || school?.ownerUid || 'local_school'),
        kelompok: stripLeadingApostrophe(r[3] || 'guru_nuptk') as HonorKelompok,
        nama: stripLeadingApostrophe(r[4]),
        nuptk: stripLeadingApostrophe(r[5]),
        jabatan: stripLeadingApostrophe(r[6]),
        honor_per_bulan: honorBulan,
        honor_per_tahun: Math.round(honorBulan * 12),
      }).entry;
    });

  // 4. Ulangan entries
  const ulanganEntries: UlanganEntry[] = getRows('ULANGAN')
    .filter((r) => r && r[0] && String(r[0]).trim())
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
        schoolId: String(r[1] || school?.id || 'school_local'),
        ownerUid: String(r[2] || school?.ownerUid || 'local_school'),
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
  const customRefs: RefRekeningBarang[] = getRows('CUSTOM_REFS')
    .filter((r) => r && r[0] && String(r[0]).trim())
    .map((r) => ({
      id: stripLeadingApostrophe(r[0]),
      kategori: r[3] === 'MODAL' ? 'MODAL' : 'BARJAS',
      id_barang: stripLeadingApostrophe(r[4]),
      kode_rekening: stripLeadingApostrophe(r[5]),
      nama_rekening_induk: stripLeadingApostrophe(r[6]),
      nama_barang: stripLeadingApostrophe(r[7]),
      satuan_default: stripLeadingApostrophe(r[8] || 'Unit'),
      harga_satuan: Number(r[9]) || 0,
      isCustom: true,
    }));

  // 6. Catalog items grouped into chunks
  const catMap = new Map<string, CatalogChunkRecord>();
  getRows('CATALOG_ITEMS').forEach((r) => {
    const chunkId = stripLeadingApostrophe(r?.[0]);
    if (!chunkId) return;
    let group = catMap.get(chunkId);
    if (!group) {
      const katRaw = stripLeadingApostrophe(r[1] || 'CAMPURAN');
      group = {
        id: chunkId,
        kategori: katRaw === 'BARJAS' || katRaw === 'MODAL' ? katRaw : 'CAMPURAN',
        fileName: stripLeadingApostrophe(r[2] || 'Unggahan Excel'),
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
      id_barang: stripLeadingApostrophe(r[4]),
      kode_rekening: stripLeadingApostrophe(r[5]),
      nama_rekening_induk: stripLeadingApostrophe(r[6]),
      nama_barang: stripLeadingApostrophe(r[7]),
      satuan_default: stripLeadingApostrophe(r[8] || 'Unit'),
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
  getRows('KEGIATAN_ITEMS').forEach((r) => {
    const chunkId = stripLeadingApostrophe(r?.[0]);
    if (!chunkId) return;
    let group = kegMap.get(chunkId);
    if (!group) {
      group = {
        id: chunkId,
        mode: r[1] === 'REPLACE_ALL' ? 'REPLACE_ALL' : 'MERGE',
        fileName: stripLeadingApostrophe(r[2] || 'Unggahan Kegiatan Excel'),
        chunkIndex: 0,
        totalChunks: 1,
        itemCount: 0,
        items: [],
      };
      kegMap.set(chunkId, group);
    }
    const srcRaw = stripLeadingApostrophe(r[11]);
    const sourceType: 'excel' | 'manual' =
      srcRaw === 'manual' || chunkId === 'keg_manual_school' ? 'manual' : 'excel';
    const rawKeg: RefKegiatan = {
      id: stripLeadingApostrophe(r[3] || `${chunkId}_${group.items.length}`),
      kode_program_snp: stripLeadingApostrophe(r[4] || '03.'),
      nama_snp: stripLeadingApostrophe(r[5] || 'Standar Nasional Pendidikan'),
      kode_komponen: stripLeadingApostrophe(r[6] || '03.05.'),
      nama_komponen: stripLeadingApostrophe(r[7] || 'Pelaksanaan Kegiatan Sekolah'),
      kode_kegiatan: stripLeadingApostrophe(r[8]),
      kode_penggunaan: stripLeadingApostrophe(r[9] || '05'),
      uraian_kegiatan: stripLeadingApostrophe(r[10]),
      isCustom: true,
      sourceType,
    };
    group.items.push(repairRefKegiatanCodes(rawKeg).keg);
    group.itemCount = group.items.length;
  });
  const kegiatanChunks = Array.from(kegMap.values()).sort((a, b) =>
    a.id.localeCompare(b.id)
  );

  // 8. Rapor PBD meta & rows
  let raporMeta: RaporPbdMeta | null = null;
  const metaRow = getRows('RAPOR_META').find((r) => String(r?.[0] || '') === 'meta');
  if (metaRow) {
    raporMeta = safeJsonParse<RaporPbdMeta | null>(metaRow[1], null);
  }

  const keseluruhan: RaporRekomRow[] = [];
  const prioritas: RaporRekomRow[] = [];
  const rkjpRows: RaporRkjpRow[] = [];
  const rktRows: RaporRktRow[] = [];

  for (const r of getRows('RAPOR_ROWS')) {
    const sec = String(r?.[0] || '');
    const parsed = safeJsonParse<unknown>(r?.[3], null);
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
    title,
    sheetUrl,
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
