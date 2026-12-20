import ExcelJS from 'exceljs';
import { RefRekeningBarang } from '../types/rkas';

export interface ParsedSheetData {
  sheetName: string;
  headers: string[];
  rows: string[][];
}

export interface ColumnMapping {
  kategori: number; // -1 if not mapped
  id_barang: number;
  kode_rekening: number;
  nama_rekening_induk: number;
  nama_barang: number;
  satuan_default: number;
  harga_satuan: number;
}

export type CategoryImportMode = 'AUTO' | 'BARJAS' | 'MODAL';

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('').trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return String(val).trim();
}

export function parseIndonesianPrice(raw: string): number {
  if (!raw) return 0;
  let cleaned = raw.replace(/rp/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return 0;

  // Handle "58.000,00" or "58.000" vs "58,000.00"
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // Indonesian: 1.250.000,50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // English: 1,250,000.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastDot > -1) {
    // Check if dot is thousands separator (e.g. 58.000 or 1.250.000)
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  } else if (lastComma > -1) {
    const parts = cleaned.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(',', '.');
    }
  }

  cleaned = cleaned.replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

function parseCsvLines(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === sep && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

export async function parseSpreadsheetFile(
  file: File,
  extraKeywords: string[] = []
): Promise<ParsedSheetData[]> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    const matrix = parseCsvLines(text);
    if (matrix.length === 0) return [];
    const headers = matrix[0].map((h, i) => h || `Kolom ${i + 1}`);
    return [
      {
        sheetName: 'CSV Data',
        headers,
        rows: matrix.slice(1),
      },
    ];
  }

  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const sheets: ParsedSheetData[] = [];

  wb.eachSheet((ws) => {
    const allRows: string[][] = [];
    let maxColCount = 0;

    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: string[] = [];
      const colCount = Math.max(row.cellCount, row.actualCellCount);
      for (let c = 1; c <= colCount; c++) {
        vals.push(cellToString(row.getCell(c).value));
      }
      if (vals.some((v) => v.length > 0)) {
        maxColCount = Math.max(maxColCount, vals.length);
        allRows.push(vals);
      }
    });

    if (allRows.length < 2) return;

    // Detect header row among first 8 non-empty rows (look for row with >= 2 header keywords)
    let headerIdx = 0;
    const headerKeywords = [
      'rekening',
      'barang',
      'uraian',
      'satuan',
      'harga',
      'kategori',
      'spesifikasi',
      'kode',
      'nama',
      'kegiatan',
      'snp',
      'komponen',
      'penggunaan',
      ...extraKeywords,
    ];
    for (let r = 0; r < Math.min(8, allRows.length - 1); r++) {
      const joined = allRows[r].join(' ').toLowerCase();
      const hits = headerKeywords.filter((kw) => joined.includes(kw)).length;
      if (hits >= 2) {
        headerIdx = r;
        break;
      }
    }

    const rawHeaders = allRows[headerIdx];
    const colTotal = Math.max(maxColCount, rawHeaders.length);
    const headers: string[] = [];
    for (let c = 0; c < colTotal; c++) {
      headers.push(rawHeaders[c] || `Kolom ${c + 1}`);
    }

    const dataRows = allRows.slice(headerIdx + 1).map((r) => {
      const padded = [...r];
      while (padded.length < colTotal) padded.push('');
      return padded;
    });

    sheets.push({
      sheetName: ws.name,
      headers,
      rows: dataRows,
    });
  });

  return sheets;
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const lower = headers.map((h) => h.toLowerCase().trim());

  const findCol = (patterns: string[], exclude: number[] = []): number => {
    for (const pat of patterns) {
      const idx = lower.findIndex(
        (h, i) => !exclude.includes(i) && h.includes(pat)
      );
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const kategori = findCol(['kategori', 'jenis', 'kelompok', 'tipe']);
  const kode_rekening = findCol(
    ['kode rekening', 'kode_rekening', 'kd_rek', 'no rekening', 'rekening', 'kode akun'],
    [kategori]
  );
  const id_barang = findCol(
    ['id barang', 'id_barang', 'kode barang', 'kode_barang', 'id_ssh', 'id item'],
    [kategori, kode_rekening]
  );
  const nama_rekening_induk = findCol(
    ['nama rekening', 'nama_rekening', 'rekening induk', 'uraian rekening', 'nama akun'],
    [kategori, kode_rekening, id_barang]
  );
  const nama_barang = findCol(
    ['nama barang', 'nama_barang', 'spesifikasi', 'uraian barang', 'nama item', 'uraian', 'nama'],
    [kategori, kode_rekening, id_barang, nama_rekening_induk]
  );
  const satuan_default = findCol(
    ['satuan', 'unit', 'sat'],
    [kategori, kode_rekening, id_barang, nama_rekening_induk, nama_barang]
  );
  const harga_satuan = findCol(
    ['harga satuan', 'harga_satuan', 'standar harga', 'harga', 'tarif', 'nominal', 'biaya'],
    [kategori, kode_rekening, id_barang, nama_rekening_induk, nama_barang, satuan_default]
  );

  return {
    kategori,
    id_barang,
    kode_rekening,
    nama_rekening_induk,
    nama_barang,
    satuan_default,
    harga_satuan,
  };
}

export function buildCatalogItemsFromRows(
  rows: string[][],
  mapping: ColumnMapping,
  mode: CategoryImportMode,
  sheetName = ''
): { items: Omit<RefRekeningBarang, 'id' | 'isCustom'>[]; skipped: number } {
  const items: Omit<RefRekeningBarang, 'id' | 'isCustom'>[] = [];
  let skipped = 0;

  const sheetHintModal = sheetName.toLowerCase().includes('modal');
  const sheetHintBarjas =
    sheetName.toLowerCase().includes('barjas') ||
    sheetName.toLowerCase().includes('barang');

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const namaBarang =
      mapping.nama_barang >= 0 ? (row[mapping.nama_barang] || '').trim() : '';
    const kodeRek =
      mapping.kode_rekening >= 0 ? (row[mapping.kode_rekening] || '').trim() : '';

    if (!namaBarang && !kodeRek) {
      skipped++;
      continue;
    }

    if (!namaBarang) {
      skipped++;
      continue;
    }

    const rawKat =
      mapping.kategori >= 0 ? (row[mapping.kategori] || '').toLowerCase() : '';
    let kategori: 'BARJAS' | 'MODAL' = 'BARJAS';

    if (mode === 'BARJAS' || mode === 'MODAL') {
      kategori = mode;
    } else {
      if (
        rawKat.includes('modal') ||
        rawKat.includes('aset') ||
        rawKat.includes('5.2') ||
        kodeRek.startsWith('5.2')
      ) {
        kategori = 'MODAL';
      } else if (rawKat.includes('barjas') || rawKat.includes('jasa') || kodeRek.startsWith('5.1')) {
        kategori = 'BARJAS';
      } else if (sheetHintModal && !sheetHintBarjas) {
        kategori = 'MODAL';
      }
    }

    const finalKodeRek =
      kodeRek || (kategori === 'MODAL' ? '5.2.02.10.01.0001' : '5.1.02.01.01.0024');

    const rawId =
      mapping.id_barang >= 0 ? (row[mapping.id_barang] || '').trim() : '';
    const id_barang =
      rawId ||
      `XLS-${kategori === 'MODAL' ? 'MD' : 'BJ'}-${String(items.length + 1).padStart(5, '0')}`;

    const nama_rekening_induk =
      mapping.nama_rekening_induk >= 0 && row[mapping.nama_rekening_induk]
        ? row[mapping.nama_rekening_induk].trim()
        : kategori === 'MODAL'
        ? 'Belanja Modal Peralatan, Mesin & Aset Tetap'
        : 'Belanja Barang dan Jasa Sekolah';

    const satuan_default =
      mapping.satuan_default >= 0 && row[mapping.satuan_default]
        ? row[mapping.satuan_default].trim()
        : 'Unit';

    const harga_satuan =
      mapping.harga_satuan >= 0
        ? parseIndonesianPrice(row[mapping.harga_satuan] || '')
        : 0;

    items.push({
      kategori,
      id_barang: id_barang.slice(0, 64),
      kode_rekening: finalKodeRek.slice(0, 40),
      nama_rekening_induk: nama_rekening_induk.slice(0, 200),
      nama_barang: namaBarang.slice(0, 300),
      satuan_default: satuan_default.slice(0, 60),
      harga_satuan,
    });
  }

  return { items, skipped };
}

export async function downloadCatalogTemplateExcel(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';

  const setupSheet = (
    ws: ExcelJS.Worksheet,
    sampleRows: Array<[string, string, string, string, string, string, number]>
  ) => {
    const headers = [
      'Kategori',
      'ID Barang',
      'Kode Rekening',
      'Nama Rekening Induk',
      'Nama Barang / Spesifikasi',
      'Satuan',
      'Harga Satuan',
    ];
    const headerRow = ws.addRow(headers);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    for (const r of sampleRows) {
      ws.addRow(r);
    }

    ws.getColumn(1).width = 14;
    ws.getColumn(2).width = 16;
    ws.getColumn(3).width = 24;
    ws.getColumn(4).width = 42;
    ws.getColumn(5).width = 48;
    ws.getColumn(6).width = 14;
    ws.getColumn(7).width = 18;
    ws.getColumn(7).numFmt = '#,##0';
  };

  const wsBarjas = wb.addWorksheet('Barang dan Jasa');
  setupSheet(wsBarjas, [
    [
      'BARJAS',
      'SSH-BJ-001',
      '5.1.02.01.01.0024',
      'Belanja Alat/Bahan untuk Kegiatan Kantor-Alat Tulis Kantor',
      'Kertas HVS F4 70 Gram Sinar Dunia',
      'Rim',
      58000,
    ],
    [
      'BARJAS',
      'SSH-BJ-002',
      '5.1.02.04.01.0003',
      'Belanja Perjalanan Dinas Dalam Kota',
      'Transportasi Perjalanan Dinas Dalam Kecamatan Lembang',
      'OH',
      100000,
    ],
  ]);

  const wsModal = wb.addWorksheet('Belanja Modal');
  setupSheet(wsModal, [
    [
      'MODAL',
      'SSH-MD-001',
      '5.2.02.10.01.0002',
      'Belanja Modal Personal Computer (Laptop / PC)',
      'Laptop Operasional Sekolah Core i5 RAM 8GB SSD 512GB',
      'Unit',
      8750000,
    ],
    [
      'MODAL',
      'SSH-MD-002',
      '5.2.05.01.01.0001',
      'Belanja Modal Bahan Perpustakaan-Buku Umum',
      'Buku Pengayaan Literasi & Numerasi Siswa SD',
      'Eksemplar',
      38000,
    ],
  ]);

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Katalog_Barjas_Modal_RKAS_2027.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
