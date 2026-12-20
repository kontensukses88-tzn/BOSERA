import ExcelJS from 'exceljs';
import {
  RaporPbdMeta,
  RaporRekomRow,
  RaporRkjpRow,
  RaporRktRow,
  RefKegiatan,
  RefRekeningBarang,
  SchoolProfile,
} from '../types/rkas';
import { MASTER_CATALOG } from '../data/refRekeningBarang';

function cellToText(cell: ExcelJS.Cell | null | undefined): string {
  if (!cell) return '';
  const target = cell.isMerged && cell.master ? cell.master : cell;
  const val = target.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return String(val);
  if (typeof val === 'boolean') return val ? 'Ya' : 'Tidak';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text.trim();
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => (r && typeof r.text === 'string' ? r.text : ''))
        .join('')
        .trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('hyperlink' in val && typeof val.hyperlink === 'string') {
      return val.hyperlink.trim();
    }
  }
  return '';
}

function cellToNumber(cell: ExcelJS.Cell | null | undefined): number {
  const txt = cellToText(cell);
  if (!txt) return 0;
  const cleaned = txt.replace(/[^0-9.,-]/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(cleaned);
  if (Number.isFinite(num) && num >= 0) return num;
  const rawNum = Number(txt.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(rawNum) && rawNum >= 0 ? rawNum : 0;
}

function cleanStr(raw: string, maxLen: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function parseBoolYaTidak(raw: string): 'Ya' | 'Tidak' {
  const lower = raw.toLowerCase().trim();
  if (!lower) return 'Ya';
  if (lower === 'tidak' || lower === 'no' || lower === 't' || lower.includes('tidak butuh') || lower.includes('tidak perlu')) {
    return 'Tidak';
  }
  return 'Ya';
}

function makeSafeId(prefix: string, idx: number): string {
  return `${prefix}_${idx}_${Math.random().toString(36).slice(2, 7)}`;
}

const STOP_WORDS = new Set([
  'dan', 'yang', 'untuk', 'dengan', 'pada', 'dari', 'atau', 'dalam', 'ke', 'di',
  'ini', 'itu', 'sebagai', 'adalah', 'melalui', 'terkait', 'kegiatan', 'pelaksanaan',
  'penyelenggaraan', 'pengembangan', 'peningkatan', 'satuan', 'pendidikan', 'sekolah',
  'peserta', 'didik', 'guru', 'siswa', 'secara', 'lainnya', 'lain', 'dalam', 'rangka',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

const PBD_KEGIATAN_RULES: Array<{ test: RegExp; preferredCodes: string[] }> = [
  { test: /komunitas belajar|kombel|kelompok kerja|kkg/, preferredCodes: ['04.06.03.', '04.06.01.', '04.06.02.'] },
  { test: /platform merdeka mengajar|\bpmm\b|diferensiasi/, preferredCodes: ['04.06.04.', '04.06.03.', '04.06.05.'] },
  { test: /perpustakaan|minat baca|pojok baca|buku teks|buku pengayaan|gerakan literasi|\bgls\b/, preferredCodes: ['02.02.01.', '05.02.02.', '03.02.01.', '02.03.08.'] },
  { test: /literasi|numerasi|membaca|hitung|matematika/, preferredCodes: ['02.03.08.', '04.06.03.', '03.03.01.', '02.02.01.'] },
  { test: /perundungan|bullying|kekerasan|ramah anak|keamanan|narkoba|rokok|iklim/, preferredCodes: ['03.03.15.', '04.06.12.', '03.05.01.'] },
  { test: /kebinekaan|toleransi|inklusi|abk|karakter|profil pelajar|pancasila|\bp5\b/, preferredCodes: ['02.03.10.', '02.03.04.', '02.03.09.', '03.03.15.'] },
  { test: /supervisi|observasi pembelajaran|umpan balik guru/, preferredCodes: ['04.06.11.', '03.04.01.', '04.06.06.'] },
  { test: /rapor pendidikan|perencanaan berbasis data|\bpbd\b|refleksi|rkjp|rkt|kualitas pembelajaran/, preferredCodes: ['04.06.16.', '04.06.05.', '04.06.06.', '03.04.01.'] },
  { test: /kurikulum|\bksp\b|ktsp|silabus|modul ajar|perangkat ajar/, preferredCodes: ['02.03.01.', '02.03.02.', '02.06.01.'] },
  { test: /asesmen|evaluasi|ujian|ulangan|anbk|diagnostik|formatif|sumatif/, preferredCodes: ['08.04.01.', '08.04.06.', '08.04.05.', '08.04.04.'] },
  { test: /ekstrakurikuler|pramuka|seni|olahraga|pmr|lomba/, preferredCodes: ['03.03.02.', '03.03.03.', '03.03.04.', '03.04.02.'] },
  { test: /media pembelajaran|video edukasi|bahan ajar digital|\btik\b|multimedia/, preferredCodes: ['04.06.05.', '02.06.02.', '05.09.02.'] },
  { test: /sanitasi|kamar mandi|\bwc\b|atap|plafon|meubelair|listrik|pemeliharaan|sarana|prasarana/, preferredCodes: ['05.08.04.', '05.08.01.', '05.08.02.', '05.08.03.'] },
  { test: /pelatihan|workshop|bimtek|diklat|seminar|webinar|\biht\b|peningkatan kompetensi|kepala sekolah/, preferredCodes: ['04.06.10.', '04.06.03.', '04.06.05.', '04.06.06.', '04.06.08.'] },
  { test: /remedial|pengayaan|bimbingan/, preferredCodes: ['03.03.10.', '03.03.21.'] },
  { test: /orang tua|wali murid|komite|keterlibatan/, preferredCodes: ['03.05.04.', '04.06.11.'] },
  { test: /uks|kesehatan|gizi|p3k|imunisasi/, preferredCodes: ['03.05.02.', '03.05.01.'] },
];

const SECONDARY_VOCATIONAL_PATTERN =
  /\bsmk\b|\bsmalb\b|kejuruan|kerja sama industri|skema sertifikasi|bursa kerja|tracer study|budaya kerja|praktik kerja lapangan|\bpkl\b|ujikom|teaching factory|keahlian/;

function scoreKegiatanCandidates(
  rawText: string,
  kegiatanList: RefKegiatan[]
): Array<{ item: RefKegiatan; score: number }> {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const tokens = tokenize(text);
  const mentionsVocational = SECONDARY_VOCATIONAL_PATTERN.test(lower);

  const directCodeMatch = text.match(/(\d{2})\.(\d{2})\.(\d{2})/);
  const directNorm = directCodeMatch
    ? `${directCodeMatch[1]}.${directCodeMatch[2]}.${directCodeMatch[3]}`
    : '';
  const prefixMatch = text.match(/\b(\d{2})\.(\d{2})\b/);
  const prefixNorm = prefixMatch ? `${prefixMatch[1]}.${prefixMatch[2]}` : '';

  // Map preferred codes from matched domain rules with descending bonus
  const preferredScore = new Map<string, number>();
  for (const rule of PBD_KEGIATAN_RULES) {
    if (!rule.test.test(lower)) continue;
    rule.preferredCodes.forEach((code, idx) => {
      const norm = code.replace(/\.+$/, '');
      const bonus = Math.max(10, 26 - idx * 4);
      preferredScore.set(norm, Math.max(preferredScore.get(norm) || 0, bonus));
    });
  }

  return kegiatanList
    .map((item) => {
      const codeNorm = item.kode_kegiatan.replace(/\.+$/, '');
      const kegLower = item.uraian_kegiatan.toLowerCase();
      let score = 0;

      if (directNorm && codeNorm === directNorm) {
        score += 100;
      } else if (prefixNorm && codeNorm.startsWith(`${prefixNorm}.`)) {
        score += 8;
      }

      const prefBonus = preferredScore.get(codeNorm);
      if (prefBonus) {
        score += prefBonus;
      }

      for (const tok of tokens) {
        if (kegLower.includes(tok)) {
          score += tok.length >= 7 ? 4 : 2;
        }
      }

      if (kegLower.length > 10 && lower.includes(kegLower.slice(0, 24))) {
        score += 12;
      }

      // Deprioritize vocational/SMK/SMALB-only activities unless explicitly mentioned
      if (!mentionsVocational && SECONDARY_VOCATIONAL_PATTERN.test(kegLower)) {
        score -= 25;
      }

      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.kode_kegiatan.localeCompare(b.item.kode_kegiatan));
}

export function getRankedKegiatanSuggestions(
  rawText: string,
  selectedKode: string,
  kegiatanList: RefKegiatan[],
  maxSuggestions = 8
): RefKegiatan[] {
  if (!kegiatanList.length) return [];
  const ranked = scoreKegiatanCandidates(rawText, kegiatanList);
  const result: RefKegiatan[] = [];
  const seen = new Set<string>();

  // Always keep currently selected code visible
  const normSelected = (selectedKode || '').replace(/\.+$/, '');
  const selectedItem = kegiatanList.find(
    (k) => k.kode_kegiatan.replace(/\.+$/, '') === normSelected
  );
  if (selectedItem) {
    result.push(selectedItem);
    seen.add(selectedItem.kode_kegiatan.replace(/\.+$/, ''));
  }

  for (const entry of ranked) {
    if (result.length >= maxSuggestions) break;
    const norm = entry.item.kode_kegiatan.replace(/\.+$/, '');
    if (seen.has(norm)) continue;
    // Prefer positively matched items; only backfill if list would be tiny (< 4)
    if (entry.score > 0 || result.length < 4) {
      if (entry.score < -10 && result.length >= 1) continue;
      result.push(entry.item);
      seen.add(norm);
    }
  }

  return result;
}

export function matchRekomToKegiatanArkas(
  rawText: string,
  kegiatanList: RefKegiatan[]
): RefKegiatan | null {
  if (!kegiatanList.length) return null;
  const ranked = scoreKegiatanCandidates(rawText, kegiatanList);
  if (ranked.length > 0 && ranked[0].score > 0) {
    return ranked[0].item;
  }
  return kegiatanList.find((k) => k.kode_kegiatan === '04.06.03.') || kegiatanList[0];
}

export function pickDefaultBarangForRekom(
  rekomText: string,
  catalog: RefRekeningBarang[] = MASTER_CATALOG
): RefRekeningBarang {
  const lower = rekomText.toLowerCase();

  const keywordTargets: Array<{ test: RegExp; rekening: string; nameHint?: string }> = [
    { test: /buku teks|buku bacaan|buku pengayaan|perpustakaan|pojok baca/, rekening: '5.2.05.01.01.0001' },
    { test: /narasumber|workshop|iht|bimtek|pelatihan|seminar|diklat/, rekening: '5.1.02.02.01.0013', nameHint: 'narasumber' },
    { test: /komunitas belajar|kombel|rapat|sosialisasi|koordinasi|wali murid|diskusi/, rekening: '5.1.02.01.01.0052' },
    { test: /cetak|spanduk|baliho|poster|brosur|penggandaan|modul|panduan/, rekening: '5.1.02.01.01.0026' },
    { test: /alat tulis|kertas|\bhvs\b|spidol|pulpen|\batk\b/, rekening: '5.1.02.01.01.0024' },
    { test: /ekstrakurikuler|pramuka|olahraga|seni/, rekening: '5.1.02.02.01.0013', nameHint: 'ekstrakurikuler' },
    { test: /laptop|proyektor|komputer|multimedia|peralatan/, rekening: '5.2.02.10.01.0002' },
  ];

  for (const target of keywordTargets) {
    if (target.test.test(lower)) {
      const candidates = catalog.filter((b) => b.kode_rekening === target.rekening);
      if (candidates.length > 0) {
        if (target.nameHint) {
          const hinted = candidates.find((c) => c.nama_barang.toLowerCase().includes(target.nameHint!));
          if (hinted) return hinted;
        }
        return candidates[0];
      }
    }
  }

  return (
    catalog.find((b) => b.kode_rekening === '5.1.02.01.01.0052') ||
    catalog.find((b) => b.kode_rekening === '5.1.02.01.01.0024') ||
    catalog[0]
  );
}

function findHeaderRow(ws: ExcelJS.Worksheet, keywords: string[]): { rowIdx: number; headers: string[] } {
  const maxScan = Math.min(ws.rowCount || 20, 20);
  let bestRow = -1;
  let bestScore = 0;
  let bestHeaders: string[] = [];

  for (let r = 1; r <= maxScan; r++) {
    const row = ws.getRow(r);
    const colCount = Math.min(Math.max(row.cellCount, ws.columnCount || 12), 25);
    const vals: string[] = [];
    for (let c = 1; c <= colCount; c++) {
      vals.push(cellToText(row.getCell(c)));
    }
    const nonEmpty = vals.filter(Boolean);
    if (nonEmpty.length < 2) continue;

    const joined = nonEmpty.map((v) => v.toLowerCase());
    let score = 0;
    for (const kw of keywords) {
      if (joined.some((h) => h.includes(kw))) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
      bestHeaders = vals;
    }
  }

  return { rowIdx: bestRow, headers: bestHeaders };
}

function findColIdx(headers: string[], patterns: string[], exclude: number[] = []): number {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const pat of patterns) {
    const idx = lower.findIndex((h, i) => !exclude.includes(i) && h.includes(pat));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseRekomSheet(
  ws: ExcelJS.Worksheet,
  sheetType: 'keseluruhan' | 'prioritas',
  kegiatanList: RefKegiatan[]
): RaporRekomRow[] {
  const { rowIdx: headerRowIdx, headers } = findHeaderRow(ws, [
    'identifikasi',
    'akar masalah',
    'kegiatan benahi',
    'kegiatan arkas',
    'inspirasi',
    'implementasi',
    'benahi',
  ]);
  if (headerRowIdx === -1) return [];

  const colNo = findColIdx(headers, ['no.', 'no']);
  const colIdentifikasi = findColIdx(headers, ['identifikasi', 'indikator prioritas', 'nama indikator'], [colNo]);
  const colAkar1 = findColIdx(
    headers,
    ['akar masalah level 1', 'akar masalah (level 1)', 'akar masalah utama', 'akar masalah', 'refleksi'],
    [colNo, colIdentifikasi]
  );
  const colAkar2 = findColIdx(
    headers,
    ['akar masalah level 2', 'akar masalah (level 2)', 'sub indikator', 'sub-indikator', 'akar masalah 2'],
    [colNo, colIdentifikasi, colAkar1]
  );
  const colBenahi = findColIdx(
    headers,
    ['inspirasi kegiatan benahi', 'kegiatan benahi', 'program benahi', 'benahi'],
    [colNo, colIdentifikasi, colAkar1, colAkar2]
  );
  const colImpl = findColIdx(
    headers,
    ['penjelasan implementasi', 'implementasi kegiatan', 'penjelasan kegiatan', 'implementasi'],
    [colNo, colIdentifikasi, colAkar1, colAkar2, colBenahi]
  );
  const colTautan = findColIdx(
    headers,
    ['tautan', 'link', 'referensi benahi', 'url'],
    [colNo, colIdentifikasi, colAkar1, colAkar2, colBenahi, colImpl]
  );
  const colArkas = findColIdx(
    headers,
    ['padanan nama kegiatan arkas', 'kegiatan arkas', 'nama kegiatan arkas', 'rekomendasi arkas', 'arkas'],
    [colNo, colIdentifikasi, colAkar1, colAkar2, colBenahi, colImpl, colTautan]
  );
  const colBiaya = findColIdx(
    headers,
    ['membutuhkan biaya', 'butuh biaya', 'perlu biaya', 'biaya', 'anggaran'],
    [colNo, colIdentifikasi, colAkar1, colAkar2, colBenahi, colImpl, colTautan, colArkas]
  );

  const results: RaporRekomRow[] = [];
  let lastIdent = '';
  let lastAkar1 = '';
  let lastAkar2 = '';
  let lastBenahi = '';

  const startRow = headerRowIdx + 1;
  const maxRow = ws.rowCount;
  const prefix = sheetType === 'prioritas' ? 'prio' : 'kes';

  for (let r = startRow; r <= maxRow && results.length < 250; r++) {
    const row = ws.getRow(r);
    const rawIdent = colIdentifikasi >= 0 ? cellToText(row.getCell(colIdentifikasi + 1)) : '';
    const rawAkar1 = colAkar1 >= 0 ? cellToText(row.getCell(colAkar1 + 1)) : '';
    const rawAkar2 = colAkar2 >= 0 ? cellToText(row.getCell(colAkar2 + 1)) : '';
    const rawBenahi = colBenahi >= 0 ? cellToText(row.getCell(colBenahi + 1)) : '';
    const rawImpl = colImpl >= 0 ? cellToText(row.getCell(colImpl + 1)) : '';
    const rawTautan = colTautan >= 0 ? cellToText(row.getCell(colTautan + 1)) : '';
    const rawArkas = colArkas >= 0 ? cellToText(row.getCell(colArkas + 1)) : '';
    const rawBiaya = colBiaya >= 0 ? cellToText(row.getCell(colBiaya + 1)) : '';

    // Skip completely empty rows or helper/instruction banners
    if (!rawIdent && !rawAkar1 && !rawBenahi && !rawArkas && !rawImpl) continue;
    const joinedLower = `${rawIdent} ${rawAkar1} ${rawBenahi}`.toLowerCase();
    if (
      joinedLower.includes('contoh pengisian') ||
      joinedLower.includes('silakan isi') ||
      joinedLower.includes('diisi dengan') ||
      joinedLower.includes('petunjuk:')
    ) {
      continue;
    }

    // Carry forward merged/grouped cells when adjacent details are present
    const ident = rawIdent || (rawBenahi || rawArkas ? lastIdent : '');
    const akar1 = rawAkar1 || (rawBenahi || rawArkas ? lastAkar1 : '');
    const akar2 = rawAkar2 || (rawBenahi || rawArkas ? lastAkar2 : '');
    const benahi = rawBenahi || (rawArkas || rawImpl ? lastBenahi : '');

    if (rawIdent) lastIdent = rawIdent;
    if (rawAkar1) lastAkar1 = rawAkar1;
    if (rawAkar2) lastAkar2 = rawAkar2;
    if (rawBenahi) lastBenahi = rawBenahi;

    // Require at least a benahi, arkas, or identifikasi text
    if (!benahi && !rawArkas && !ident) continue;

    const matchText = `${rawArkas} ${benahi} ${rawImpl} ${akar1} ${ident}`;
    const matchedKeg = matchRekomToKegiatanArkas(matchText, kegiatanList);

    results.push({
      id: makeSafeId(prefix, results.length + 1),
      no: results.length + 1,
      sheetType,
      identifikasi: cleanStr(ident || '-', 220),
      akar_masalah_1: cleanStr(akar1, 240),
      akar_masalah_2: cleanStr(akar2, 240),
      kegiatan_benahi: cleanStr(benahi || rawArkas || '-', 320),
      implementasi_kegiatan: cleanStr(rawImpl, 380),
      tautan_referensi: cleanStr(rawTautan, 260),
      kegiatan_arkas_text: cleanStr(rawArkas || matchedKeg?.uraian_kegiatan || '', 300),
      kode_kegiatan_arkas: matchedKeg?.kode_kegiatan || '04.06.03.',
      membutuhkan_biaya: parseBoolYaTidak(rawBiaya),
      checked: false,
    });
  }

  return results;
}

function parseRkjpSheet(ws: ExcelJS.Worksheet): RaporRkjpRow[] {
  const { rowIdx: headerRowIdx, headers } = findHeaderRow(ws, [
    'identifikasi',
    'akar masalah',
    'kegiatan benahi',
    'implementasi',
    'biaya',
    'refleksi',
  ]);
  if (headerRowIdx === -1) return [];

  const colNo = findColIdx(headers, ['no.', 'no']);
  const colIdent = findColIdx(headers, ['identifikasi', 'indikator', 'masalah'], [colNo]);
  const colAkar = findColIdx(headers, ['akar masalah', 'refleksi'], [colNo, colIdent]);
  const colBenahi = findColIdx(headers, ['kegiatan benahi', 'benahi'], [colNo, colIdent, colAkar]);
  const colImpl = findColIdx(
    headers,
    ['penjelasan implementasi', 'implementasi kegiatan', 'implementasi', 'rincian'],
    [colNo, colIdent, colAkar, colBenahi]
  );
  const colBiaya = findColIdx(
    headers,
    ['membutuhkan biaya', 'butuh biaya', 'biaya', 'anggaran'],
    [colNo, colIdent, colAkar, colBenahi, colImpl]
  );

  const rows: RaporRkjpRow[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount && rows.length < 250; r++) {
    const row = ws.getRow(r);
    const ident = colIdent >= 0 ? cellToText(row.getCell(colIdent + 1)) : '';
    const akar = colAkar >= 0 ? cellToText(row.getCell(colAkar + 1)) : '';
    const benahi = colBenahi >= 0 ? cellToText(row.getCell(colBenahi + 1)) : '';
    const impl = colImpl >= 0 ? cellToText(row.getCell(colImpl + 1)) : '';
    const biaya = colBiaya >= 0 ? cellToText(row.getCell(colBiaya + 1)) : '';

    if (!ident && !akar && !benahi && !impl) continue;
    const joinedLower = `${ident} ${akar} ${benahi}`.toLowerCase();
    if (
      joinedLower.includes('diisi dengan') ||
      joinedLower.includes('contoh pengisian') ||
      joinedLower.includes('masukkan nama indikator') ||
      joinedLower.includes('[contoh]') ||
      joinedLower.includes('contoh:')
    ) {
      continue;
    }

    rows.push({
      id: makeSafeId('rkjp', rows.length + 1),
      no: rows.length + 1,
      identifikasi: cleanStr(ident, 240),
      akar_masalah: cleanStr(akar, 280),
      kegiatan_benahi: cleanStr(benahi, 320),
      implementasi_kegiatan: cleanStr(impl, 380),
      membutuhkan_biaya: parseBoolYaTidak(biaya),
      sourceType: 'excel',
    });
  }

  return rows;
}

function parseRktSheet(ws: ExcelJS.Worksheet, kegiatanList: RefKegiatan[]): RaporRktRow[] {
  const { rowIdx: headerRowIdx, headers } = findHeaderRow(ws, [
    'kegiatan benahi',
    'kegiatan arkas',
    'uraian kegiatan',
    'bulan',
    'jumlah',
    'satuan',
    'harga satuan',
    'total',
  ]);
  if (headerRowIdx === -1) return [];

  const colNo = findColIdx(headers, ['no.', 'no']);
  const colBenahi = findColIdx(headers, ['kegiatan benahi', 'benahi'], [colNo]);
  const colImpl = findColIdx(
    headers,
    ['penjelasan implementasi', 'implementasi kegiatan', 'implementasi'],
    [colNo, colBenahi]
  );
  const colKodeKeg = findColIdx(
    headers,
    ['kode kegiatan', 'kode_kegiatan', 'kode arkas'],
    [colNo, colBenahi, colImpl]
  );
  const colArkas = findColIdx(
    headers,
    ['kegiatan arkas', 'padanan kegiatan', 'nama kegiatan'],
    [colNo, colBenahi, colImpl, colKodeKeg]
  );
  const colUraian = findColIdx(
    headers,
    ['uraian kegiatan arkas', 'uraian kegiatan', 'uraian', 'rincian barang', 'detail'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas]
  );
  const colBulan = findColIdx(
    headers,
    ['bulan dianggarkan', 'bulan', 'waktu', 'tahap'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas, colUraian]
  );
  const colJumlah = findColIdx(
    headers,
    ['jumlah', 'volume', 'qty', 'jml'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas, colUraian, colBulan]
  );
  const colSatuan = findColIdx(
    headers,
    ['satuan', 'unit'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas, colUraian, colBulan, colJumlah]
  );
  const colHarga = findColIdx(
    headers,
    ['harga satuan', 'harga', 'tarif'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas, colUraian, colBulan, colJumlah, colSatuan]
  );
  const colTotal = findColIdx(
    headers,
    ['total', 'jumlah total', 'subtotal', 'nilai'],
    [colNo, colBenahi, colImpl, colKodeKeg, colArkas, colUraian, colBulan, colJumlah, colSatuan, colHarga]
  );

  const rows: RaporRktRow[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount && rows.length < 250; r++) {
    const row = ws.getRow(r);
    const benahi = colBenahi >= 0 ? cellToText(row.getCell(colBenahi + 1)) : '';
    const impl = colImpl >= 0 ? cellToText(row.getCell(colImpl + 1)) : '';
    const rawKode = colKodeKeg >= 0 ? cellToText(row.getCell(colKodeKeg + 1)) : '';
    const arkas = colArkas >= 0 ? cellToText(row.getCell(colArkas + 1)) : '';
    const uraian = colUraian >= 0 ? cellToText(row.getCell(colUraian + 1)) : '';
    const bulan = colBulan >= 0 ? cellToText(row.getCell(colBulan + 1)) : '';
    const jumlah = colJumlah >= 0 ? cellToNumber(row.getCell(colJumlah + 1)) : 0;
    const satuan = colSatuan >= 0 ? cellToText(row.getCell(colSatuan + 1)) : '';
    const harga = colHarga >= 0 ? cellToNumber(row.getCell(colHarga + 1)) : 0;
    const totalRaw = colTotal >= 0 ? cellToNumber(row.getCell(colTotal + 1)) : 0;

    if (!benahi && !arkas && !uraian) continue;
    const joinedLower = `${benahi} ${arkas} ${uraian}`.toLowerCase();
    if (
      joinedLower.includes('diisi dengan') ||
      joinedLower.includes('contoh pengisian') ||
      joinedLower.includes('[contoh]') ||
      joinedLower.includes('contoh:')
    ) {
      continue;
    }

    const matchedKeg = matchRekomToKegiatanArkas(`${rawKode} ${arkas} ${benahi} ${uraian}`, kegiatanList);
    const total = totalRaw > 0 ? Math.round(totalRaw) : Math.round(jumlah * harga);

    rows.push({
      id: makeSafeId('rkt', rows.length + 1),
      no: rows.length + 1,
      kegiatan_benahi: cleanStr(benahi, 320),
      implementasi_kegiatan: cleanStr(impl, 360),
      kode_kegiatan: cleanStr(rawKode || matchedKeg?.kode_kegiatan || '', 24),
      kegiatan_arkas: cleanStr(arkas || matchedKeg?.uraian_kegiatan || '', 300),
      uraian_kegiatan_arkas: cleanStr(uraian, 320),
      bulan_dianggarkan: cleanStr(bulan || 'Januari', 60),
      jumlah: jumlah || 0,
      satuan: cleanStr(satuan || 'Kegiatan', 40),
      harga_satuan: Math.round(harga),
      total,
      sourceType: 'excel',
    });
  }

  return rows;
}

export interface ParsedRaporPbdResult {
  meta: RaporPbdMeta;
  keseluruhan: RaporRekomRow[];
  prioritas: RaporRekomRow[];
  rkjp: RaporRkjpRow[];
  rkt: RaporRktRow[];
}

export async function parseRaporPbdExcel(
  file: File,
  kegiatanList: RefKegiatan[]
): Promise<ParsedRaporPbdResult> {
  const buf = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);

  const sheetNames = wb.worksheets.map((w) => w.name);

  let wsKeseluruhan: ExcelJS.Worksheet | undefined;
  let wsPrioritas: ExcelJS.Worksheet | undefined;
  let wsRkjp: ExcelJS.Worksheet | undefined;
  let wsRkt: ExcelJS.Worksheet | undefined;

  for (const ws of wb.worksheets) {
    const n = ws.name.toLowerCase();
    if (!wsKeseluruhan && (n.includes('2.1') || (n.includes('rekom') && n.includes('keseluruhan')))) {
      wsKeseluruhan = ws;
    } else if (!wsPrioritas && (n.includes('2.2') || (n.includes('rekom') && n.includes('prioritas')))) {
      wsPrioritas = ws;
    } else if (!wsRkjp && (n.includes('rkjp') || (n.includes('3.') && n.includes('lembar kerja')))) {
      wsRkjp = ws;
    } else if (
      !wsRkt &&
      ((n.includes('4.') && (n.includes('arkas') || n.includes('rkt') || n.includes('lembar kerja'))) ||
        n.includes('lembar kerja arkas') ||
        n.includes('rancangan arkas'))
    ) {
      wsRkt = ws;
    }
  }

  const keseluruhan = wsKeseluruhan ? parseRekomSheet(wsKeseluruhan, 'keseluruhan', kegiatanList) : [];
  const prioritas = wsPrioritas ? parseRekomSheet(wsPrioritas, 'prioritas', kegiatanList) : [];
  const rkjp = wsRkjp ? parseRkjpSheet(wsRkjp) : [];
  const rkt = wsRkt ? parseRktSheet(wsRkt, kegiatanList) : [];

  const yearMatch = file.name.match(/(202\d)/);
  const tahunRapor = yearMatch ? Number(yearMatch[1]) : 2026;

  return {
    meta: {
      fileName: file.name.slice(0, 200),
      tahunRapor,
      uploadedAt: new Date().toISOString(),
      sheetNames,
      countKeseluruhan: keseluruhan.length,
      countPrioritas: prioritas.length,
      countRkjp: rkjp.length,
      countRkt: rkt.length,
    },
    keseluruhan,
    prioritas,
    rkjp,
    rkt,
  };
}

function styleTableHeader(row: ExcelJS.Row, argbFill = 'FF0F172A') {
  row.height = 24;
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbFill } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });
}

function styleBodyRow(row: ExcelJS.Row, altFill = false) {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    if (altFill) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
    cell.alignment = { vertical: 'top', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
}

export async function exportRaporPbdWorkbookExcel(
  school: SchoolProfile,
  meta: RaporPbdMeta | null,
  keseluruhan: RaporRekomRow[],
  prioritas: RaporRekomRow[],
  rkjp: RaporRkjpRow[],
  rkt: RaporRktRow[],
  scope: 'all' | 'rkjp' | 'rkt' = 'all'
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';
  wb.created = new Date();
  const tahun = meta?.tahunRapor || school.tahun_anggaran - 1;

  const addRekomSheet = (name: string, title: string, data: RaporRekomRow[], headerColor: string) => {
    const ws = wb.addWorksheet(name);
    ws.mergeCells(1, 1, 1, 9);
    ws.getCell(1, 1).value = `${title} — ${school.nama_sekolah} (NPSN: ${school.npsn})`;
    ws.getCell(1, 1).font = { name: 'Calibri', size: 12, bold: true };
    ws.mergeCells(2, 1, 2, 9);
    ws.getCell(2, 1).value = `Data Rapor Pendidikan Tahun ${tahun} · Perencanaan RKAS Tahun ${school.tahun_anggaran}`;
    ws.getCell(2, 1).font = { name: 'Calibri', size: 10, italic: true };

    const hRow = ws.getRow(4);
    [
      'No',
      'Identifikasi',
      'Akar Masalah Level 1',
      'Akar Masalah Level 2',
      'Inspirasi Kegiatan Benahi',
      'Penjelasan Implementasi Kegiatan',
      'Kegiatan ARKAS (Padanan)',
      'Kode ARKAS',
      'Masuk RKAS?',
    ].forEach((h, i) => {
      hRow.getCell(i + 1).value = h;
    });
    styleTableHeader(hRow, headerColor);

    data.forEach((item, idx) => {
      const r = ws.getRow(5 + idx);
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = item.identifikasi;
      r.getCell(3).value = item.akar_masalah_1;
      r.getCell(4).value = item.akar_masalah_2;
      r.getCell(5).value = item.kegiatan_benahi;
      r.getCell(6).value = item.implementasi_kegiatan;
      r.getCell(7).value = item.kegiatan_arkas_text;
      r.getCell(8).value = item.kode_kegiatan_arkas;
      r.getCell(9).value = item.checked ? 'Ya (Terceklis)' : 'Tidak';
      styleBodyRow(r, idx % 2 === 1);
    });

    [6, 28, 28, 26, 36, 38, 36, 14, 14].forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });
  };

  if (scope === 'all') {
    addRekomSheet('2.1 REKOM. KESELURUHAN', '2.1 REKOMENDASI KESELURUHAN', keseluruhan, 'FF1E3A8A');
    addRekomSheet('2.2 REKOM. PRIORITAS', '2.2 REKOMENDASI PRIORITAS', prioritas, 'FF065F46');
  }

  if (scope === 'all' || scope === 'rkjp') {
    const wsRkjp = wb.addWorksheet('3. LEMBAR KERJA RKJP');
    wsRkjp.mergeCells(1, 1, 1, 6);
    wsRkjp.getCell(1, 1).value = `3. LEMBAR KERJA RKJP (RENCANA KERJA JANGKA PENDEK) — ${school.nama_sekolah}`;
    wsRkjp.getCell(1, 1).font = { name: 'Calibri', size: 12, bold: true };
    wsRkjp.mergeCells(2, 1, 2, 6);
    wsRkjp.getCell(2, 1).value = `NPSN: ${school.npsn} · ${school.kecamatan} · Berdasarkan Rapor Pendidikan ${tahun}`;
    wsRkjp.getCell(2, 1).font = { name: 'Calibri', size: 10, italic: true };

    const hRow = wsRkjp.getRow(4);
    [
      'No',
      'Identifikasi',
      'Akar Masalah',
      'Kegiatan Benahi',
      'Penjelasan Implementasi Kegiatan',
      'Apakah Kegiatan Membutuhkan Biaya?',
    ].forEach((h, i) => {
      hRow.getCell(i + 1).value = h;
    });
    styleTableHeader(hRow, 'FF0F172A');

    rkjp.forEach((row, idx) => {
      const r = wsRkjp.getRow(5 + idx);
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = row.identifikasi;
      r.getCell(3).value = row.akar_masalah;
      r.getCell(4).value = row.kegiatan_benahi;
      r.getCell(5).value = row.implementasi_kegiatan;
      r.getCell(6).value = row.membutuhkan_biaya;
      styleBodyRow(r, idx % 2 === 1);
      r.getCell(6).alignment = { horizontal: 'center', vertical: 'top' };
    });

    const sigStart = 7 + rkjp.length;
    wsRkjp.getCell(sigStart, 2).value = 'Mengetahui,\nKepala Sekolah,';
    wsRkjp.getCell(sigStart, 5).value = `${school.kecamatan}, ................ ${school.tahun_anggaran}\nTim Perencana / Bendahara,`;
    wsRkjp.getCell(sigStart + 4, 2).value = `${school.nama_kepsek}\nNIP. ${school.nip_kepsek}`;
    wsRkjp.getCell(sigStart + 4, 5).value = `${school.nama_bendahara}\nNIP. ${school.nip_bendahara}`;

    [6, 30, 32, 36, 42, 22].forEach((w, idx) => {
      wsRkjp.getColumn(idx + 1).width = w;
    });
  }

  if (scope === 'all' || scope === 'rkt') {
    const wsRkt = wb.addWorksheet('4. LEMBAR KERJA ARKAS');
    wsRkt.mergeCells(1, 1, 1, 10);
    wsRkt.getCell(1, 1).value = `4. LEMBAR KERJA ARKAS (RENCANA KERJA TAHUNAN / RKT) — ${school.nama_sekolah}`;
    wsRkt.getCell(1, 1).font = { name: 'Calibri', size: 12, bold: true };
    wsRkt.mergeCells(2, 1, 2, 10);
    wsRkt.getCell(2, 1).value = `NPSN: ${school.npsn} · ${school.kecamatan} · Tahun Anggaran ${school.tahun_anggaran}`;
    wsRkt.getCell(2, 1).font = { name: 'Calibri', size: 10, italic: true };

    const hRow = wsRkt.getRow(4);
    [
      'No',
      'Kegiatan Benahi',
      'Penjelasan Implementasi Kegiatan',
      'Kegiatan ARKAS',
      'Uraian Kegiatan ARKAS',
      'Bulan Dianggarkan',
      'Jumlah',
      'Satuan',
      'Harga Satuan (Rp)',
      'Total (Rp)',
    ].forEach((h, i) => {
      hRow.getCell(i + 1).value = h;
    });
    styleTableHeader(hRow, 'FF0F172A');

    let grandTotal = 0;
    rkt.forEach((row, idx) => {
      const r = wsRkt.getRow(5 + idx);
      grandTotal += row.total;
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = row.kegiatan_benahi;
      r.getCell(3).value = row.implementasi_kegiatan;
      r.getCell(4).value = row.kode_kegiatan ? `${row.kode_kegiatan} - ${row.kegiatan_arkas}` : row.kegiatan_arkas;
      r.getCell(5).value = row.uraian_kegiatan_arkas;
      r.getCell(6).value = row.bulan_dianggarkan;
      r.getCell(7).value = row.jumlah;
      r.getCell(8).value = row.satuan;
      r.getCell(9).value = row.harga_satuan;
      r.getCell(10).value = row.total;
      styleBodyRow(r, idx % 2 === 1);
      r.getCell(7).numFmt = '#,##0';
      r.getCell(9).numFmt = '#,##0';
      r.getCell(10).numFmt = '#,##0';
    });

    const totalRow = wsRkt.getRow(5 + rkt.length);
    wsRkt.mergeCells(5 + rkt.length, 1, 5 + rkt.length, 9);
    totalRow.getCell(1).value = 'TOTAL RENCANA ANGGARAN RKT / LEMBAR KERJA ARKAS';
    totalRow.getCell(10).value = grandTotal;
    totalRow.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    });
    totalRow.getCell(10).numFmt = '#,##0';

    const sigStart = 8 + rkt.length;
    wsRkt.getCell(sigStart, 2).value = 'Mengetahui,\nKepala Sekolah,';
    wsRkt.getCell(sigStart, 8).value = `${school.kecamatan}, ................ ${school.tahun_anggaran}\nBendahara,`;
    wsRkt.getCell(sigStart + 4, 2).value = `${school.nama_kepsek}\nNIP. ${school.nip_kepsek}`;
    wsRkt.getCell(sigStart + 4, 8).value = `${school.nama_bendahara}\nNIP. ${school.nip_bendahara}`;

    [6, 30, 34, 34, 32, 18, 10, 12, 18, 20].forEach((w, idx) => {
      wsRkt.getColumn(idx + 1).width = w;
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const suffix =
    scope === 'rkjp' ? 'Lembar_Kerja_RKJP' : scope === 'rkt' ? 'RKT_Lembar_Kerja_ARKAS' : 'Rapor_PBD_RKJP_RKT';
  a.download = `${suffix}_${school.npsn}_${school.tahun_anggaran}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadRaporPbdTemplateExcel(school: SchoolProfile): Promise<void> {
  const sampleKeseluruhan: RaporRekomRow[] = [
    {
      id: 't1',
      no: 1,
      sheetType: 'keseluruhan',
      identifikasi: 'A.1 Kemampuan literasi',
      akar_masalah_1: 'A.1.3 Kompetensi membaca teks sastra',
      akar_masalah_2: 'D.1.3 Metode pembelajaran',
      kegiatan_benahi: 'Peningkatan kompetensi guru dan kepala sekolah terkait literasi melalui PMM dan Kombel',
      implementasi_kegiatan: 'Mengadakan diskusi rutin mingguan komunitas belajar membahas strategi membaca teks sastra.',
      tautan_referensi: 'https://guru.kemendikdasmen.go.id',
      kegiatan_arkas_text: 'Peningkatan Kompetensi Guru Melalui Komunitas Belajar (Kombel) Internal Sekolah',
      kode_kegiatan_arkas: '04.06.03.',
      membutuhkan_biaya: 'Ya',
      checked: false,
    },
    {
      id: 't2',
      no: 2,
      sheetType: 'keseluruhan',
      identifikasi: 'A.2 Kemampuan numerasi',
      akar_masalah_1: 'A.2.1 Kompetensi pada domain Bilangan',
      akar_masalah_2: 'D.1.2 Dukungan psikologis',
      kegiatan_benahi: 'Pengembangan bahan ajar numerasi terintegrasi lintas mata pelajaran',
      implementasi_kegiatan: 'Penyusunan LKPD numerasi kontekstual untuk kelas 1–6.',
      tautan_referensi: 'https://guru.kemendikdasmen.go.id',
      kegiatan_arkas_text: 'Pengembangan Bahan Ajar Literasi dan Numerasi Terintegrasi Lintas Mata Pelajaran',
      kode_kegiatan_arkas: '02.03.08.',
      membutuhkan_biaya: 'Ya',
      checked: false,
    },
  ];
  const samplePrioritas: RaporRekomRow[] = [
    {
      ...sampleKeseluruhan[0],
      id: 'p1',
      sheetType: 'prioritas',
    },
    {
      ...sampleKeseluruhan[1],
      id: 'p2',
      sheetType: 'prioritas',
    },
  ];
  const sampleRkjp: RaporRkjpRow[] = [
    {
      id: 'r1',
      no: 1,
      identifikasi: 'A.1 Kemampuan literasi',
      akar_masalah: 'A.1.3 Kompetensi membaca teks sastra',
      kegiatan_benahi: 'Peningkatan kompetensi guru terkait literasi melalui Komunitas Belajar',
      implementasi_kegiatan: 'Diskusi rutin mingguan dan workshop membaca pemahaman.',
      membutuhkan_biaya: 'Ya',
      sourceType: 'excel',
    },
  ];
  const sampleRkt: RaporRktRow[] = [
    {
      id: 'k1',
      no: 1,
      kegiatan_benahi: 'Peningkatan kompetensi guru terkait literasi melalui Komunitas Belajar',
      implementasi_kegiatan: 'Diskusi rutin mingguan dan workshop membaca pemahaman.',
      kode_kegiatan: '04.06.03.',
      kegiatan_arkas: 'Peningkatan Kompetensi Guru Melalui Komunitas Belajar (Kombel) Internal Sekolah',
      uraian_kegiatan_arkas: 'Konsumsi rapat komunitas belajar dan narasumber',
      bulan_dianggarkan: 'Februari, Agustus',
      jumlah: 2,
      satuan: 'Kegiatan',
      harga_satuan: 500000,
      total: 1000000,
      sourceType: 'excel',
    },
  ];

  await exportRaporPbdWorkbookExcel(
    school,
    {
      fileName: 'Template_Rapor_PBD.xlsx',
      tahunRapor: school.tahun_anggaran - 1,
      uploadedAt: new Date().toISOString(),
      sheetNames: [
        '2.1 REKOM. KESELURUHAN',
        '2.2 REKOM. PRIORITAS',
        '3. LEMBAR KERJA RKJP',
        '4. LEMBAR KERJA ARKAS',
      ],
      countKeseluruhan: sampleKeseluruhan.length,
      countPrioritas: samplePrioritas.length,
      countRkjp: sampleRkjp.length,
      countRkt: sampleRkt.length,
    },
    sampleKeseluruhan,
    samplePrioritas,
    sampleRkjp,
    sampleRkt,
    'all'
  );
}
