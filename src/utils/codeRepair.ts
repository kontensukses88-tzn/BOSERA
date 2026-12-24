import { REF_KEGIATAN_LIST } from '../data/refKegiatan';
import {
  BudgetItem,
  HonorEntry,
  RefKegiatan,
  SchoolProfile,
} from '../types/rkas';

interface DateParts {
  year: number;
  month: number;
  day: number;
  yy: string;
}

const ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z?)?$/;

const JS_DATE_STR_RE =
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{4})/i;

const MONTH_ABBR_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const KNOWN_KEGIATAN_CODES = new Set<string>(
  REF_KEGIATAN_LIST.map((k) => k.kode_kegiatan)
);
const KNOWN_KOMPONEN_CODES = new Set<string>(
  REF_KEGIATAN_LIST.map((k) => k.kode_komponen)
);
const KNOWN_SNP_CODES = new Set<string>(
  REF_KEGIATAN_LIST.map((k) => k.kode_program_snp)
);
const KEGIATAN_BY_URAIAN = new Map<string, RefKegiatan>(
  REF_KEGIATAN_LIST.map((k) => [k.uraian_kegiatan.trim().toLowerCase(), k])
);

function pad2(n: number | string): string {
  return String(n).trim().padStart(2, '0');
}

export function stripLeadingApostrophe(raw: unknown): string {
  const s = raw === null || raw === undefined ? '' : String(raw).trim();
  return s.startsWith("'") ? s.slice(1).trim() : s;
}

/**
 * Parses ISO date strings (e.g. "2026-03-02T00:00:00.000Z", "2001-03-01T17:00:00.000Z",
 * "2026-03-02") or Date.toString() strings into calendar parts.
 * Adjusts late-UTC timestamps (hour >= 12) forward by 1 day to restore midnight WIB/WITA/WIT dates.
 */
export function parseIsoDateParts(raw: string): DateParts | null {
  const s = stripLeadingApostrophe(raw);
  const isoMatch = s.match(ISO_DATE_RE);
  if (isoMatch) {
    let year = Number(isoMatch[1]);
    let month = Number(isoMatch[2]);
    let day = Number(isoMatch[3]);
    const hour = isoMatch[4] !== undefined ? Number(isoMatch[4]) : 0;
    if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    if (s.endsWith('Z') && hour >= 12) {
      const d = new Date(Date.UTC(year, month - 1, day));
      d.setUTCDate(d.getUTCDate() + 1);
      year = d.getUTCFullYear();
      month = d.getUTCMonth() + 1;
      day = d.getUTCDate();
    }
    return { year, month, day, yy: pad2(year % 100) };
  }

  const jsMatch = s.match(JS_DATE_STR_RE);
  if (jsMatch) {
    const month = MONTH_ABBR_MAP[jsMatch[1].toLowerCase()];
    const day = Number(jsMatch[2]);
    const year = Number(jsMatch[3]);
    if (month && day >= 1 && day <= 31 && Number.isFinite(year)) {
      return { year, month, day, yy: pad2(year % 100) };
    }
  }

  return null;
}

export function isDateCorruptedCode(raw: unknown): boolean {
  const s = stripLeadingApostrophe(raw);
  return s.length > 0 && parseIsoDateParts(s) !== null;
}

function getCleanDotSegments(raw: unknown): string[] | null {
  const s = stripLeadingApostrophe(raw).replace(/\s+/g, '').replace(/\.+$/, '');
  if (!s) return null;
  const parts = s.split('.');
  if (parts.length > 0 && parts.every((p) => /^\d{1,3}$/.test(p))) {
    return parts.map((p) => (p.length === 1 ? p.padStart(2, '0') : p));
  }
  return null;
}

export function repairSnpCode(raw: unknown, fallbackKegiatan?: string): string {
  const s = stripLeadingApostrophe(raw);
  const segs = getCleanDotSegments(s);
  if (segs && segs.length === 1) {
    return `${segs[0]}.`;
  }
  if (segs && segs.length >= 2) {
    return `${segs[0]}.`;
  }

  const kegSegs = fallbackKegiatan ? getCleanDotSegments(fallbackKegiatan) : null;
  if (kegSegs && kegSegs.length >= 1) {
    return `${kegSegs[0]}.`;
  }

  const dp = parseIsoDateParts(s);
  if (dp) {
    const candDay = `${pad2(dp.day)}.`;
    const candMonth = `${pad2(dp.month)}.`;
    if (KNOWN_SNP_CODES.has(candDay)) return candDay;
    if (KNOWN_SNP_CODES.has(candMonth)) return candMonth;
    return candDay;
  }

  return s;
}

export function repairKomponenCode(
  raw: unknown,
  hintSnp?: string,
  hintKegiatan?: string,
  uraian?: string
): string {
  const s = stripLeadingApostrophe(raw);

  // Exact uraian match from reference catalog takes highest priority when corrupted
  if (isDateCorruptedCode(s) && uraian) {
    const matched = KEGIATAN_BY_URAIAN.get(uraian.trim().toLowerCase());
    if (matched) return matched.kode_komponen;
  }

  const segs = getCleanDotSegments(s);
  if (segs && segs.length >= 2) {
    return `${segs[0]}.${segs[1]}.`;
  }

  const kegSegs = hintKegiatan ? getCleanDotSegments(hintKegiatan) : null;
  if (kegSegs && kegSegs.length >= 2) {
    return `${kegSegs[0]}.${kegSegs[1]}.`;
  }

  const dp = parseIsoDateParts(s);
  if (dp) {
    const candDDMM = `${pad2(dp.day)}.${pad2(dp.month)}.`;
    const candMMDD = `${pad2(dp.month)}.${pad2(dp.day)}.`;
    const snpSegs = hintSnp ? getCleanDotSegments(hintSnp) : null;
    const snpPrefix = snpSegs?.[0];

    if (snpPrefix) {
      if (pad2(dp.day) === snpPrefix && pad2(dp.month) !== snpPrefix) return candDDMM;
      if (pad2(dp.month) === snpPrefix && pad2(dp.day) !== snpPrefix) return candMMDD;
    }

    const validDDMM = KNOWN_KOMPONEN_CODES.has(candDDMM);
    const validMMDD = KNOWN_KOMPONEN_CODES.has(candMMDD);
    if (validDDMM && !validMMDD) return candDDMM;
    if (validMMDD && !validDDMM) return candMMDD;

    // Default to DD.MM (Indonesian Google Sheets locale: "02.03." -> 2 Mar 2026)
    return candDDMM;
  }

  if (segs && segs.length === 1) {
    const snpSegs = hintSnp ? getCleanDotSegments(hintSnp) : null;
    if (snpSegs?.[0]) return `${snpSegs[0]}.${segs[0]}.`;
  }

  return s;
}

export function repairKegiatanCode(
  raw: unknown,
  hintSnp?: string,
  hintKomp?: string,
  hintPenggunaan?: string,
  uraian?: string
): string {
  const s = stripLeadingApostrophe(raw);

  // If corrupted as a date, first check exact match by uraian_kegiatan
  if (isDateCorruptedCode(s) && uraian) {
    const matched = KEGIATAN_BY_URAIAN.get(uraian.trim().toLowerCase());
    if (matched) return matched.kode_kegiatan;
  }

  const segs = getCleanDotSegments(s);
  if (segs && segs.length >= 2) {
    return `${segs.join('.')}.`;
  }

  const dp = parseIsoDateParts(s);
  if (dp) {
    // 3-segment ARKAS code parsed by Google Sheets as DD.MM.YY (e.g. "02.03.01." -> 2001-03-02)
    // vs 2-segment code parsed with current year (e.g. "02.03." -> 2026-03-02)
    const candDDMMYY = `${pad2(dp.day)}.${pad2(dp.month)}.${dp.yy}.`;
    const candMMDDYY = `${pad2(dp.month)}.${pad2(dp.day)}.${dp.yy}.`;

    const kompSegs = hintKomp ? getCleanDotSegments(hintKomp) : null;
    if (kompSegs && kompSegs.length >= 2) {
      if (pad2(dp.day) === kompSegs[0] && pad2(dp.month) === kompSegs[1]) return candDDMMYY;
      if (pad2(dp.month) === kompSegs[0] && pad2(dp.day) === kompSegs[1]) return candMMDDYY;
    }

    const snpSegs = hintSnp ? getCleanDotSegments(hintSnp) : null;
    if (snpSegs?.[0]) {
      if (pad2(dp.day) === snpSegs[0] && pad2(dp.month) !== snpSegs[0]) return candDDMMYY;
      if (pad2(dp.month) === snpSegs[0] && pad2(dp.day) !== snpSegs[0]) return candMMDDYY;
    }

    const gunaSegs = hintPenggunaan ? getCleanDotSegments(hintPenggunaan) : null;
    if (gunaSegs?.[0]) {
      if (pad2(dp.month) === gunaSegs[0] && pad2(dp.day) !== gunaSegs[0]) return candDDMMYY;
      if (pad2(dp.day) === gunaSegs[0] && pad2(dp.month) !== gunaSegs[0]) return candMMDDYY;
    }

    const validDDMMYY = KNOWN_KEGIATAN_CODES.has(candDDMMYY);
    const validMMDDYY = KNOWN_KEGIATAN_CODES.has(candMMDDYY);
    if (validDDMMYY && !validMMDDYY) return candDDMMYY;
    if (validMMDDYY && !validDDMMYY) return candMMDDYY;

    // Default to DD.MM.YY (Indonesian Google Sheets locale: "02.03.01." -> 2001-03-02)
    return candDDMMYY;
  }

  return s;
}

function isValidPenggunaanSeg(seg?: string): seg is string {
  if (!seg) return false;
  const n = Number(seg);
  return Number.isInteger(n) && n >= 1 && n <= 12;
}

export function repairPenggunaanCode(
  raw: unknown,
  fallbackKomp?: string,
  fallbackKeg?: string
): string {
  const kegSegs = fallbackKeg ? getCleanDotSegments(fallbackKeg) : null;
  if (kegSegs && kegSegs.length >= 2 && isValidPenggunaanSeg(kegSegs[1])) {
    return kegSegs[1];
  }
  const kompSegs = fallbackKomp ? getCleanDotSegments(fallbackKomp) : null;
  if (kompSegs && kompSegs.length >= 2 && isValidPenggunaanSeg(kompSegs[1])) {
    return kompSegs[1];
  }
  const s = stripLeadingApostrophe(raw);
  const segs = getCleanDotSegments(s);
  if (segs && segs.length === 1 && isValidPenggunaanSeg(segs[0])) {
    return segs[0];
  }
  if (kompSegs && kompSegs.length >= 2) return kompSegs[1];
  if (kegSegs && kegSegs.length >= 2) return kegSegs[1];
  return s;
}

export function repairDateStringField(raw: unknown): string {
  const s = stripLeadingApostrophe(raw);
  if (!s) return '';
  const dp = parseIsoDateParts(s);
  if (dp) {
    return `${dp.year}-${pad2(dp.month)}-${pad2(dp.day)}`;
  }
  return s;
}

export function repairBudgetItemCodes(item: BudgetItem): {
  item: BudgetItem;
  changed: boolean;
} {
  const uraian = stripLeadingApostrophe(item.uraian_kegiatan);
  const matchedByUraian =
    (isDateCorruptedCode(item.kode_program_snp) ||
      isDateCorruptedCode(item.kode_komponen) ||
      isDateCorruptedCode(item.kode_kegiatan)) &&
    uraian
      ? KEGIATAN_BY_URAIAN.get(uraian.toLowerCase())
      : undefined;

  const cleanRek = stripLeadingApostrophe(item.kode_rekening);
  const cleanBarangId = stripLeadingApostrophe(item.barang_id);

  // Extract hints from non-corrupted parts (including kode_anggaran if clean)
  let rawKegHint = stripLeadingApostrophe(item.kode_kegiatan);
  const rawAnggaran = stripLeadingApostrophe(item.kode_anggaran);
  if (isDateCorruptedCode(rawKegHint) && rawAnggaran.includes(' - ')) {
    const left = rawAnggaran.split(' - ')[0].trim();
    if (!isDateCorruptedCode(left) && getCleanDotSegments(left)) {
      rawKegHint = left;
    }
  }

  const nextKegiatan = matchedByUraian
    ? matchedByUraian.kode_kegiatan
    : repairKegiatanCode(
        rawKegHint,
        item.kode_program_snp,
        item.kode_komponen,
        item.kode_penggunaan,
        uraian
      );

  const nextKomponen = matchedByUraian
    ? matchedByUraian.kode_komponen
    : repairKomponenCode(
        item.kode_komponen,
        item.kode_program_snp,
        nextKegiatan,
        uraian
      );

  const nextSnp = matchedByUraian
    ? matchedByUraian.kode_program_snp
    : repairSnpCode(item.kode_program_snp, nextKegiatan || nextKomponen);

  const nextPenggunaan = matchedByUraian
    ? matchedByUraian.kode_penggunaan
    : repairPenggunaanCode(item.kode_penggunaan, nextKomponen, nextKegiatan);

  const nextAnggaran =
    rawAnggaran &&
    !rawAnggaran.includes('T00:00:00') &&
    !rawAnggaran.includes('T17:00:00') &&
    !rawAnggaran.includes('T16:00:00') &&
    !rawAnggaran.includes('T15:00:00') &&
    !isDateCorruptedCode(rawAnggaran.split(' - ')[0]) &&
    !rawAnggaran.startsWith("'") &&
    nextKegiatan === item.kode_kegiatan
      ? rawAnggaran
      : `${nextKegiatan} - ${cleanRek}`.slice(0, 80);

  const changed =
    nextSnp !== item.kode_program_snp ||
    nextKomponen !== item.kode_komponen ||
    nextKegiatan !== item.kode_kegiatan ||
    nextPenggunaan !== item.kode_penggunaan ||
    nextAnggaran !== item.kode_anggaran ||
    cleanRek !== item.kode_rekening ||
    cleanBarangId !== item.barang_id;

  if (!changed) return { item, changed: false };

  return {
    item: {
      ...item,
      kode_program_snp: nextSnp,
      kode_komponen: nextKomponen,
      kode_kegiatan: nextKegiatan,
      kode_penggunaan: nextPenggunaan,
      kode_anggaran: nextAnggaran,
      kode_rekening: cleanRek,
      barang_id: cleanBarangId,
    },
    changed: true,
  };
}

export function repairRefKegiatanCodes(keg: RefKegiatan): {
  keg: RefKegiatan;
  changed: boolean;
} {
  const uraian = stripLeadingApostrophe(keg.uraian_kegiatan);
  const matchedByUraian =
    (isDateCorruptedCode(keg.kode_program_snp) ||
      isDateCorruptedCode(keg.kode_komponen) ||
      isDateCorruptedCode(keg.kode_kegiatan)) &&
    uraian
      ? KEGIATAN_BY_URAIAN.get(uraian.toLowerCase())
      : undefined;

  const nextKegiatan = matchedByUraian
    ? matchedByUraian.kode_kegiatan
    : repairKegiatanCode(
        keg.kode_kegiatan,
        keg.kode_program_snp,
        keg.kode_komponen,
        keg.kode_penggunaan,
        uraian
      );

  const nextKomponen = matchedByUraian
    ? matchedByUraian.kode_komponen
    : repairKomponenCode(
        keg.kode_komponen,
        keg.kode_program_snp,
        nextKegiatan,
        uraian
      );

  const nextSnp = matchedByUraian
    ? matchedByUraian.kode_program_snp
    : repairSnpCode(keg.kode_program_snp, nextKegiatan || nextKomponen);

  const nextPenggunaan = matchedByUraian
    ? matchedByUraian.kode_penggunaan
    : repairPenggunaanCode(keg.kode_penggunaan, nextKomponen, nextKegiatan);

  const changed =
    nextSnp !== keg.kode_program_snp ||
    nextKomponen !== keg.kode_komponen ||
    nextKegiatan !== keg.kode_kegiatan ||
    nextPenggunaan !== keg.kode_penggunaan;

  if (!changed) return { keg, changed: false };

  return {
    keg: {
      ...keg,
      kode_program_snp: nextSnp,
      kode_komponen: nextKomponen,
      kode_kegiatan: nextKegiatan,
      kode_penggunaan: nextPenggunaan,
    },
    changed: true,
  };
}

export function repairSchoolProfileStrings(school: SchoolProfile): {
  school: SchoolProfile;
  changed: boolean;
} {
  const npsn = stripLeadingApostrophe(school.npsn);
  const nip_kepsek = stripLeadingApostrophe(school.nip_kepsek || '');
  const nip_bendahara = stripLeadingApostrophe(school.nip_bendahara || '');
  const nip_pengawas = stripLeadingApostrophe(school.nip_pengawas || '');
  const tgl_verifikasi = repairDateStringField(school.tgl_verifikasi || '');
  const tgl_pengesahan = repairDateStringField(school.tgl_pengesahan || '');

  const changed =
    npsn !== school.npsn ||
    nip_kepsek !== (school.nip_kepsek || '') ||
    nip_bendahara !== (school.nip_bendahara || '') ||
    nip_pengawas !== (school.nip_pengawas || '') ||
    tgl_verifikasi !== (school.tgl_verifikasi || '') ||
    tgl_pengesahan !== (school.tgl_pengesahan || '');

  if (!changed) return { school, changed: false };

  return {
    school: {
      ...school,
      npsn,
      nip_kepsek,
      nip_bendahara,
      nip_pengawas,
      tgl_verifikasi,
      tgl_pengesahan,
    },
    changed: true,
  };
}

export function repairHonorEntryStrings(e: HonorEntry): {
  entry: HonorEntry;
  changed: boolean;
} {
  const nuptk = stripLeadingApostrophe(e.nuptk);
  if (nuptk === e.nuptk) return { entry: e, changed: false };
  return { entry: { ...e, nuptk }, changed: true };
}

/**
 * Escapes strings that Google Sheets would auto-parse as Dates, Numbers, or Formulas
 * when writing via legacy Apps Script deployments that do not setNumberFormat('@').
 */
export function escapeCellForLegacyGas(val: string | number): string | number {
  if (typeof val !== 'string' || !val) return val;
  if (val.startsWith("'")) return val;

  const isFormulaRisk = /^[=+\-@]/.test(val);
  const isCodeLike = /^\d{1,3}(?:\.\d{1,3}){1,5}\.?$/.test(val) || /^\d{1,2}\.$/.test(val);
  const isLeadingZeroDigits = /^0\d+$/.test(val);
  const isLongDigits = /^\d{10,}$/.test(val);

  if (isFormulaRisk || isCodeLike || isLeadingZeroDigits || isLongDigits) {
    return `'${val}`;
  }
  return val;
}
