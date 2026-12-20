import ExcelJS from 'exceljs';
import { KOMPONEN_BOSP_LIST, SNP_LIST } from '../data/refKegiatan';
import { RefKegiatan } from '../types/rkas';
import {
  repairKegiatanCode,
  repairKomponenCode,
  repairPenggunaanCode,
  repairSnpCode,
} from './codeRepair';

export interface KegiatanColumnMapping {
  kode_program_snp: number;
  nama_snp: number;
  kode_komponen: number;
  nama_komponen: number;
  kode_kegiatan: number;
  kode_penggunaan: number;
  uraian_kegiatan: number;
}

export type KegiatanImportMode = 'MERGE' | 'REPLACE_ALL';

const SNP_FULL_MAP: Record<string, string> = {
  '01.': 'Pengembangan Kompetensi Lulusan',
  ...Object.fromEntries(SNP_LIST.map((s) => [s.kode, s.nama])),
};

const KOMPONEN_MAP: Record<string, string> = Object.fromEntries(
  KOMPONEN_BOSP_LIST.map((k) => [k.kode, k.nama])
);

export function normalizeKodeKegiatan(raw: string): string {
  const repaired = repairKegiatanCode(raw);
  const cleaned = repaired.trim().replace(/\s+/g, '');
  if (!cleaned) return '';
  const withoutTrailingDots = cleaned.replace(/\.+$/, '');
  const parts = withoutTrailingDots.split('.').filter(Boolean);
  if (parts.length >= 2 && parts.every((p) => /^\d{1,3}$/.test(p))) {
    const padded = parts.map((p) => (p.length === 1 ? p.padStart(2, '0') : p));
    return `${padded.join('.')}.`;
  }
  return cleaned;
}

function extractTwoDigitSegment(raw: string): string {
  const m = raw.trim().match(/(\d{1,2})/);
  return m ? m[1].padStart(2, '0') : '';
}

export function normalizeSnpCode(raw: string, kodeKegiatan: string): string {
  const fromRaw = extractTwoDigitSegment(raw);
  if (fromRaw) return `${fromRaw}.`;
  const parts = kodeKegiatan.replace(/\.+$/, '').split('.');
  if (parts[0] && /^\d{1,2}$/.test(parts[0])) {
    return `${parts[0].padStart(2, '0')}.`;
  }
  return '03.';
}

export function normalizeKomponenCode(
  raw: string,
  kodeProgramSnp: string,
  kodeKegiatan: string
): string {
  const trimmed = raw.trim();
  const pairMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})/);
  if (pairMatch) {
    return `${pairMatch[1].padStart(2, '0')}.${pairMatch[2].padStart(2, '0')}.`;
  }
  const parts = kodeKegiatan.replace(/\.+$/, '').split('.');
  if (parts.length >= 2 && /^\d{1,2}$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1])) {
    return `${parts[0].padStart(2, '0')}.${parts[1].padStart(2, '0')}.`;
  }
  const single = extractTwoDigitSegment(trimmed);
  if (single) {
    const snpNum = kodeProgramSnp.replace('.', '') || '03';
    return `${snpNum}.${single}.`;
  }
  return `${kodeProgramSnp}03.`;
}

export function autoDetectKegiatanMapping(headers: string[]): KegiatanColumnMapping {
  const lower = headers.map((h) => h.toLowerCase().trim());

  const findCol = (patterns: string[], exclude: number[] = []): number => {
    for (const pat of patterns) {
      const idx = lower.findIndex((h, i) => !exclude.includes(i) && h.includes(pat));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const kode_kegiatan = findCol([
    'kode kegiatan',
    'kode_kegiatan',
    'kd kegiatan',
    'kd_kegiatan',
    'kode_keg',
    'kd_keg',
  ]);
  const uraian_kegiatan = findCol(
    [
      'uraian kegiatan',
      'uraian_kegiatan',
      'nama kegiatan',
      'nama_kegiatan',
      'deskripsi kegiatan',
      'kegiatan',
      'uraian',
    ],
    [kode_kegiatan]
  );
  const kode_penggunaan = findCol(
    ['kode penggunaan', 'kode_penggunaan', 'kode guna', 'kd guna', 'penggunaan'],
    [kode_kegiatan, uraian_kegiatan]
  );
  const kode_komponen = findCol(
    ['kode komponen', 'kode_komponen', 'kd komponen', 'komponen'],
    [kode_kegiatan, uraian_kegiatan, kode_penggunaan]
  );
  const nama_komponen = findCol(
    ['nama komponen', 'nama_komponen', 'uraian komponen', 'komponen bosp'],
    [kode_kegiatan, uraian_kegiatan, kode_penggunaan, kode_komponen]
  );
  const kode_program_snp = findCol(
    ['kode snp', 'kode_snp', 'kode program', 'kode_program', 'kd snp', 'snp'],
    [kode_kegiatan, uraian_kegiatan, kode_penggunaan, kode_komponen, nama_komponen]
  );
  const nama_snp = findCol(
    ['nama snp', 'nama_snp', 'standar nasional', 'nama program', 'program snp'],
    [
      kode_kegiatan,
      uraian_kegiatan,
      kode_penggunaan,
      kode_komponen,
      nama_komponen,
      kode_program_snp,
    ]
  );

  // Fallback: if generic "kode" exists and kode_kegiatan wasn't found
  const resolvedKodeKegiatan =
    kode_kegiatan !== -1
      ? kode_kegiatan
      : findCol(
          ['kode'],
          [
            uraian_kegiatan,
            kode_penggunaan,
            kode_komponen,
            nama_komponen,
            kode_program_snp,
            nama_snp,
          ]
        );

  return {
    kode_program_snp,
    nama_snp,
    kode_komponen,
    nama_komponen,
    kode_kegiatan: resolvedKodeKegiatan,
    kode_penggunaan,
    uraian_kegiatan,
  };
}

export function buildKegiatanFromRows(
  rows: string[][],
  mapping: KegiatanColumnMapping
): {
  items: Omit<RefKegiatan, 'id'>[];
  skipped: number;
  duplicatesMerged: number;
} {
  const byKode = new Map<string, Omit<RefKegiatan, 'id'>>();
  let skipped = 0;
  let duplicatesMerged = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rawKodeKeg =
      mapping.kode_kegiatan >= 0 ? (row[mapping.kode_kegiatan] || '').trim() : '';
    const rawUraian =
      mapping.uraian_kegiatan >= 0 ? (row[mapping.uraian_kegiatan] || '').trim() : '';

    if (!rawKodeKeg && !rawUraian) {
      skipped++;
      continue;
    }

    if (!rawKodeKeg || !rawUraian) {
      skipped++;
      continue;
    }

    const rawSnp =
      mapping.kode_program_snp >= 0 ? (row[mapping.kode_program_snp] || '').trim() : '';
    const rawKomp =
      mapping.kode_komponen >= 0 ? (row[mapping.kode_komponen] || '').trim() : '';
    const rawPenggunaan =
      mapping.kode_penggunaan >= 0 ? (row[mapping.kode_penggunaan] || '').trim() : '';

    const kode_kegiatan = repairKegiatanCode(
      rawKodeKeg,
      rawSnp,
      rawKomp,
      rawPenggunaan,
      rawUraian
    ).slice(0, 20);
    const kode_program_snp = (
      repairSnpCode(rawSnp, kode_kegiatan) || normalizeSnpCode(rawSnp, kode_kegiatan)
    ).slice(0, 16);

    const rawNamaSnp = mapping.nama_snp >= 0 ? (row[mapping.nama_snp] || '').trim() : '';
    const nama_snp = (
      rawNamaSnp ||
      SNP_FULL_MAP[kode_program_snp] ||
      'Standar Nasional Pendidikan'
    ).slice(0, 200);

    const kode_komponen = (
      repairKomponenCode(rawKomp, kode_program_snp, kode_kegiatan, rawUraian) ||
      normalizeKomponenCode(rawKomp, kode_program_snp, kode_kegiatan)
    ).slice(0, 16);

    const kode_penggunaan = (
      repairPenggunaanCode(rawPenggunaan, kode_komponen, kode_kegiatan) || '05'
    ).slice(0, 16);

    const rawNamaKomp =
      mapping.nama_komponen >= 0 ? (row[mapping.nama_komponen] || '').trim() : '';
    const nama_komponen = (
      rawNamaKomp ||
      KOMPONEN_MAP[kode_penggunaan] ||
      'Pelaksanaan Kegiatan Sekolah'
    ).slice(0, 200);

    const uraian_kegiatan = rawUraian.slice(0, 350);

    const dedupeKey = kode_kegiatan.toLowerCase();
    if (byKode.has(dedupeKey)) {
      duplicatesMerged++;
    }
    byKode.set(dedupeKey, {
      kode_program_snp,
      nama_snp,
      kode_komponen,
      nama_komponen,
      kode_kegiatan,
      kode_penggunaan,
      uraian_kegiatan,
      isCustom: true,
    });
  }

  return {
    items: Array.from(byKode.values()),
    skipped,
    duplicatesMerged,
  };
}

export async function downloadKegiatanTemplateExcel(
  currentKegiatan: RefKegiatan[]
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';

  const ws = wb.addWorksheet('Referensi Kegiatan');
  const headers = [
    'Kode SNP',
    'Nama Standar Nasional (SNP)',
    'Kode Komponen',
    'Nama Komponen BOSP',
    'Kode Kegiatan',
    'Kode Penggunaan',
    'Uraian Kegiatan ARKAS',
  ];

  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  for (const k of currentKegiatan) {
    ws.addRow([
      k.kode_program_snp,
      k.nama_snp,
      k.kode_komponen,
      k.nama_komponen,
      k.kode_kegiatan,
      k.kode_penggunaan,
      k.uraian_kegiatan,
    ]);
  }

  ws.getColumn(1).width = 12;
  ws.getColumn(2).width = 38;
  ws.getColumn(3).width = 16;
  ws.getColumn(4).width = 44;
  ws.getColumn(5).width = 16;
  ws.getColumn(6).width = 16;
  ws.getColumn(7).width = 64;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Referensi_Kegiatan_RKAS_2027.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
