import ExcelJS from 'exceljs';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import { REALISASI_KATEGORI_LIST, RealisasiMonthlyLineRow } from '../types/realisasi';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeMonthlyItemDetails,
  computeMonthlyRecap,
  computeMonthlyRecapBySnp,
} from './rkasMath';
import { REF_KEGIATAN_LIST } from '../data/refKegiatan';
import { formatTanggalIndo } from './terbilang';

export type ExportMode = 'active' | 'template';

export async function exportRkasToExcel(
  school: SchoolProfile,
  items: BudgetItem[],
  mode: ExportMode = 'active'
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';
  wb.created = new Date();

  // 4 fixed columns + 12 months * 4 sub-columns + 3 summary columns = 55 columns
  const fixedColCount = 4;
  const subColCount = 4;
  const firstMonthCol = fixedColCount + 1; // 5
  const lastMonthCol = fixedColCount + 12 * subColCount; // 52
  const sem1EndCol = fixedColCount + 6 * subColCount; // 28
  const sem2StartCol = sem1EndCol + 1; // 29
  const summaryStartCol = lastMonthCol + 1; // 53
  const totalCols = lastMonthCol + 3; // 55

  const ws = wb.addWorksheet(`RBK RKAS ${school.tahun_anggaran}`, {
    views: [{ state: 'frozen', xSplit: fixedColCount, ySplit: 8 }],
  });

  // Title & Identity block
  ws.mergeCells(1, 1, 1, fixedColCount);
  ws.getCell(1, 1).value = `RENCANA BELANJA KEGIATAN SEKOLAH (RBK) TAHUN ANGGARAN ${school.tahun_anggaran}`;
  ws.getCell(1, 1).font = { name: 'Calibri', size: 14, bold: true };
  ws.getCell(1, 1).alignment = { horizontal: 'left', vertical: 'middle' };

  ws.mergeCells(2, 1, 2, fixedColCount);
  ws.getCell(2, 1).value = `Satuan Pendidikan: ${school.nama_sekolah} (NPSN: ${school.npsn}) · ${school.kecamatan}`;
  ws.getCell(2, 1).font = { name: 'Calibri', size: 11, bold: true };

  ws.mergeCells(3, 1, 3, fixedColCount);
  ws.getCell(3, 1).value = `Sumber Dana: ${school.sumber_dana} | Pagu Tahap 1: Rp ${school.pagu_tahap_1.toLocaleString('id-ID')} | Pagu Tahap 2: Rp ${school.pagu_tahap_2.toLocaleString('id-ID')} | Total Pagu: Rp ${(school.pagu_tahap_1 + school.pagu_tahap_2).toLocaleString('id-ID')}`;
  ws.getCell(3, 1).font = { name: 'Calibri', size: 10 };

  // Row 5: Semester Group Headers
  // Row 6: Month Headers
  // Row 7: Sub-column Headers
  // Row 8: AutoFilter strip
  const fixedHeaders = [
    'Kode Program / Anggaran',
    'Uraian Kegiatan / Rekening / Rincian Barang',
    'Satuan Baku',
    'Harga Satuan (Rp)',
  ];

  fixedHeaders.forEach((title, idx) => {
    const col = idx + 1;
    ws.mergeCells(5, col, 7, col);
    const cell = ws.getCell(5, col);
    cell.value = title;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let r = 5; r <= 7; r++) {
      ws.getCell(r, col).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
  });

  // Semester 1 (Jan-Jun: 6 * 4 = 24 cols: 5..28) & Semester 2 (Jul-Des: 29..52)
  ws.mergeCells(5, firstMonthCol, 5, sem1EndCol);
  const sem1Header = ws.getCell(5, firstMonthCol);
  sem1Header.value = 'SEMESTER 1 / TAHAP 1 (JANUARI - JUNI)';
  sem1Header.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  sem1Header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  sem1Header.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = firstMonthCol; c <= sem1EndCol; c++) {
    ws.getCell(5, c).border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  }

  ws.mergeCells(5, sem2StartCol, 5, lastMonthCol);
  const sem2Header = ws.getCell(5, sem2StartCol);
  sem2Header.value = 'SEMESTER 2 / TAHAP 2 (JULI - DESEMBER)';
  sem2Header.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  sem2Header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
  sem2Header.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = sem2StartCol; c <= lastMonthCol; c++) {
    ws.getCell(5, c).border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  }

  const subLabels = ['Vol', 'Sat', 'Cost (Rp)', 'Jumlah (Rp)'];
  for (let m = 1; m <= 12; m++) {
    const startCol = firstMonthCol + (m - 1) * subColCount;
    const endCol = startCol + subColCount - 1;
    ws.mergeCells(6, startCol, 6, endCol);
    const mCell = ws.getCell(6, startCol);
    mCell.value = MONTH_NAMES[m - 1].toUpperCase();
    mCell.font = { name: 'Calibri', size: 10, bold: true };
    mCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: m <= 6 ? 'FFDBEAFE' : 'FFD1FAE5' } };
    mCell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = startCol; c <= endCol; c++) {
      ws.getCell(6, c).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }

    subLabels.forEach((lbl, sIdx) => {
      const c = ws.getCell(7, startCol + sIdx);
      c.value = lbl;
      c.font = { name: 'Calibri', size: 9, bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
  }

  ['Total Tahap 1 (Rp)', 'Total Tahap 2 (Rp)', 'Total Tahunan (Rp)'].forEach((title, idx) => {
    const col = summaryStartCol + idx;
    ws.mergeCells(5, col, 7, col);
    const cell = ws.getCell(5, col);
    cell.value = title;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let r = 5; r <= 7; r++) {
      ws.getCell(r, col).border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
  });

  // Row 8: Unmerged AutoFilter row matching reference screenshot
  ws.getRow(5).height = 22;
  ws.getRow(6).height = 20;
  ws.getRow(7).height = 20;
  ws.getRow(8).height = 18;
  for (let c = 1; c <= totalCols; c++) {
    const filterCell = ws.getCell(8, c);
    const isFixedOrSummary = c <= fixedColCount || c >= summaryStartCol;
    filterCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isFixedOrSummary ? 'FF0F172A' : 'FFF1F5F9' },
    };
    filterCell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  }
  ws.autoFilter = {
    from: { row: 8, column: 1 },
    to: { row: 8, column: totalCols },
  };

  // Group items hierarchically
  const filteredItems =
    mode === 'active' ? items.filter((i) => i.total_tahunan > 0) : items;

  const snpMap = new Map<string, BudgetItem[]>();
  filteredItems.forEach((item) => {
    const arr = snpMap.get(item.kode_program_snp) || [];
    arr.push(item);
    snpMap.set(item.kode_program_snp, arr);
  });

  let rowIdx = 9;

  const styleHierarchyRow = (
    row: ExcelJS.Row,
    level: 1 | 2 | 3 | 4 | 5 | 'kegiatan_prioritas' | 'prioritas' | 'total'
  ) => {
    const styles: Record<
      1 | 2 | 3 | 4 | 5 | 'kegiatan_prioritas' | 'prioritas' | 'total',
      { fill: string; fontColor: string; borderColor: string; bold: boolean }
    > = {
      1: { fill: 'FF1E3A8A', fontColor: 'FFFFFFFF', borderColor: 'FF1E40AF', bold: true }, // Program (SNP): Deep Navy + White
      2: { fill: 'FFBFDBFE', fontColor: 'FF0F172A', borderColor: 'FF93C5FD', bold: true }, // Sub Program (Komponen): Sky Blue + Dark Slate
      3: { fill: 'FFD1FAE5', fontColor: 'FF064E3B', borderColor: 'FFA7F3D0', bold: true }, // Kegiatan: Mint Emerald + Deep Emerald
      kegiatan_prioritas: { fill: 'FFFDBA74', fontColor: 'FF431407', borderColor: 'FFF97316', bold: true }, // Kegiatan Prioritas PBD: Vivid Orange
      4: { fill: 'FFE2E8F0', fontColor: 'FF1E293B', borderColor: 'FFCBD5E1', bold: true }, // Rekening Induk: Cool Slate + Dark Slate
      5: { fill: 'FFFFFFFF', fontColor: 'FF0F172A', borderColor: 'FFE2E8F0', bold: false }, // Uraian Barang: Crisp White
      prioritas: { fill: 'FFFFEDD5', fontColor: 'FF7C2D12', borderColor: 'FFFB923C', bold: true }, // Uraian Rekom. Prioritas PBD: Soft Orange
      total: { fill: 'FF0F172A', fontColor: 'FFFFFFFF', borderColor: 'FF334155', bold: true }, // Grand Total: Dark Slate + White
    };
    const cfg = styles[level];
    for (let colNumber = 1; colNumber <= totalCols; colNumber++) {
      const cell = row.getCell(colNumber);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cfg.fill } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: cfg.bold,
        color: { argb: cfg.fontColor },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: cfg.borderColor } },
        left: { style: 'thin', color: { argb: cfg.borderColor } },
        bottom: { style: 'thin', color: { argb: cfg.borderColor } },
        right: { style: 'thin', color: { argb: cfg.borderColor } },
      };
    }
  };

  const sumPair = (list: BudgetItem[]) => ({
    t1: list.reduce((a, b) => a + b.total_tahap_1, 0),
    t2: list.reduce((a, b) => a + b.total_tahap_2, 0),
    tot: list.reduce((a, b) => a + b.total_tahunan, 0),
  });

  const writeItemRow = (item: BudgetItem) => {
    const iRow = ws.getRow(rowIdx++);
    iRow.getCell(1).value = item.kode_rekening;
    iRow.getCell(2).value = item.uraian_custom
      ? `${item.nama_barang} (${item.uraian_custom})`
      : item.nama_barang;
    iRow.getCell(3).value = item.satuan_default;
    iRow.getCell(4).value = item.harga_satuan;
    for (let m = 1; m <= 12; m++) {
      const mo = item.months[String(m)];
      const base = firstMonthCol + (m - 1) * subColCount;
      const activeVols = [mo?.vol_1 || 0, mo?.vol_2 || 0, mo?.vol_3 || 0].filter((v) => v > 0);
      const effectiveVol =
        activeVols.length > 0 ? activeVols.reduce((acc, v) => acc * v, 1) : 0;
      iRow.getCell(base).value = effectiveVol;
      iRow.getCell(base + 1).value = mo?.sat_1 || '';
      iRow.getCell(base + 2).value = mo?.cost_rp || 0;
      iRow.getCell(base + 3).value = mo?.jumlah_rp || 0;
    }
    iRow.getCell(summaryStartCol).value = item.total_tahap_1;
    iRow.getCell(summaryStartCol + 1).value = item.total_tahap_2;
    iRow.getCell(summaryStartCol + 2).value = item.total_tahunan;
    const isPrioritas =
      (item.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
      item.id.toLowerCase().includes('pbd_prio');
    styleHierarchyRow(iRow, isPrioritas ? 'prioritas' : 5);
  };

  if (mode === 'template') {
    // Include all reference activities grouped by SNP -> Komponen -> Kegiatan, plus any active items beneath them
    const kegBySnp = new Map<string, typeof REF_KEGIATAN_LIST>();
    REF_KEGIATAN_LIST.forEach((k) => {
      const arr = kegBySnp.get(k.kode_program_snp) || [];
      arr.push(k);
      kegBySnp.set(k.kode_program_snp, arr);
    });

    for (const [snpCode, kegList] of Array.from(kegBySnp.entries()).sort()) {
      const snpItems = filteredItems.filter((i) => i.kode_program_snp === snpCode);
      const snpSum = sumPair(snpItems);
      const snpRow = ws.getRow(rowIdx++);
      snpRow.getCell(1).value = snpCode;
      snpRow.getCell(2).value = kegList[0].nama_snp;
      snpRow.getCell(summaryStartCol).value = snpSum.t1;
      snpRow.getCell(summaryStartCol + 1).value = snpSum.t2;
      snpRow.getCell(summaryStartCol + 2).value = snpSum.tot;
      styleHierarchyRow(snpRow, 1);

      const kompMap = new Map<string, typeof REF_KEGIATAN_LIST>();
      kegList.forEach((k) => {
        const arr = kompMap.get(k.kode_komponen) || [];
        arr.push(k);
        kompMap.set(k.kode_komponen, arr);
      });

      for (const [kompCode, kSub] of Array.from(kompMap.entries()).sort()) {
        const kompItems = snpItems.filter((i) => i.kode_komponen === kompCode);
        const kompSum = sumPair(kompItems);
        const kompRow = ws.getRow(rowIdx++);
        kompRow.getCell(1).value = kompCode;
        kompRow.getCell(2).value = kSub[0].nama_komponen;
        kompRow.getCell(summaryStartCol).value = kompSum.t1;
        kompRow.getCell(summaryStartCol + 1).value = kompSum.t2;
        kompRow.getCell(summaryStartCol + 2).value = kompSum.tot;
        styleHierarchyRow(kompRow, 2);

        for (const keg of kSub) {
          const kegItems = kompItems.filter((i) => i.kode_kegiatan === keg.kode_kegiatan);
          const kegSum = sumPair(kegItems);
          const kegRow = ws.getRow(rowIdx++);
          kegRow.getCell(1).value = keg.kode_kegiatan;
          kegRow.getCell(2).value = keg.uraian_kegiatan;
          kegRow.getCell(summaryStartCol).value = kegSum.t1;
          kegRow.getCell(summaryStartCol + 1).value = kegSum.t2;
          kegRow.getCell(summaryStartCol + 2).value = kegSum.tot;
          const isKegPrioritas = kegItems.some(
            (i) =>
              (i.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
              i.id.toLowerCase().includes('pbd_prio')
          );
          styleHierarchyRow(kegRow, isKegPrioritas ? 'kegiatan_prioritas' : 3);

          // Render active items under this kegiatan
          const rekMap = new Map<string, BudgetItem[]>();
          kegItems.forEach((i) => {
            const arr = rekMap.get(i.kode_anggaran) || [];
            arr.push(i);
            rekMap.set(i.kode_anggaran, arr);
          });
          for (const [kodeAng, rItems] of Array.from(rekMap.entries()).sort()) {
            const rSum = sumPair(rItems);
            const rRow = ws.getRow(rowIdx++);
            rRow.getCell(1).value = kodeAng;
            rRow.getCell(2).value = rItems[0].nama_rekening_induk;
            rRow.getCell(summaryStartCol).value = rSum.t1;
            rRow.getCell(summaryStartCol + 1).value = rSum.t2;
            rRow.getCell(summaryStartCol + 2).value = rSum.tot;
            styleHierarchyRow(rRow, 4);

            for (const item of rItems) {
              writeItemRow(item);
            }
          }
        }
      }
    }
  } else {
    for (const [snpCode, snpItems] of Array.from(snpMap.entries()).sort()) {
      const snpSum = sumPair(snpItems);
      const snpRow = ws.getRow(rowIdx++);
      snpRow.getCell(1).value = snpCode;
      snpRow.getCell(2).value = snpItems[0].nama_snp;
      snpRow.getCell(summaryStartCol).value = snpSum.t1;
      snpRow.getCell(summaryStartCol + 1).value = snpSum.t2;
      snpRow.getCell(summaryStartCol + 2).value = snpSum.tot;
      styleHierarchyRow(snpRow, 1);

      const kompMap = new Map<string, BudgetItem[]>();
      snpItems.forEach((i) => {
        const arr = kompMap.get(i.kode_komponen) || [];
        arr.push(i);
        kompMap.set(i.kode_komponen, arr);
      });

      for (const [kompCode, kompItems] of Array.from(kompMap.entries()).sort()) {
        const kompSum = sumPair(kompItems);
        const kompRow = ws.getRow(rowIdx++);
        kompRow.getCell(1).value = kompCode;
        kompRow.getCell(2).value = kompItems[0].nama_komponen;
        kompRow.getCell(summaryStartCol).value = kompSum.t1;
        kompRow.getCell(summaryStartCol + 1).value = kompSum.t2;
        kompRow.getCell(summaryStartCol + 2).value = kompSum.tot;
        styleHierarchyRow(kompRow, 2);

        const kegMap = new Map<string, BudgetItem[]>();
        kompItems.forEach((i) => {
          const arr = kegMap.get(i.kode_kegiatan) || [];
          arr.push(i);
          kegMap.set(i.kode_kegiatan, arr);
        });

        for (const [kegCode, kegItems] of Array.from(kegMap.entries()).sort()) {
          const kegSum = sumPair(kegItems);
          const kegRow = ws.getRow(rowIdx++);
          kegRow.getCell(1).value = kegCode;
          kegRow.getCell(2).value = kegItems[0].uraian_kegiatan;
          kegRow.getCell(summaryStartCol).value = kegSum.t1;
          kegRow.getCell(summaryStartCol + 1).value = kegSum.t2;
          kegRow.getCell(summaryStartCol + 2).value = kegSum.tot;
          const isKegPrioritas = kegItems.some(
            (i) =>
              (i.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
              i.id.toLowerCase().includes('pbd_prio')
          );
          styleHierarchyRow(kegRow, isKegPrioritas ? 'kegiatan_prioritas' : 3);

          const rekMap = new Map<string, BudgetItem[]>();
          kegItems.forEach((i) => {
            const arr = rekMap.get(i.kode_anggaran) || [];
            arr.push(i);
            rekMap.set(i.kode_anggaran, arr);
          });

          for (const [kodeAng, rItems] of Array.from(rekMap.entries()).sort()) {
            const rSum = sumPair(rItems);
            const rRow = ws.getRow(rowIdx++);
            rRow.getCell(1).value = kodeAng;
            rRow.getCell(2).value = rItems[0].nama_rekening_induk;
            rRow.getCell(summaryStartCol).value = rSum.t1;
            rRow.getCell(summaryStartCol + 1).value = rSum.t2;
            rRow.getCell(summaryStartCol + 2).value = rSum.tot;
            styleHierarchyRow(rRow, 4);

            for (const item of rItems) {
              writeItemRow(item);
            }
          }
        }
      }
    }
  }

  // Grand total row
  const grand = sumPair(filteredItems);
  const grandRow = ws.getRow(rowIdx++);
  grandRow.getCell(2).value = `TOTAL RENCANA BELANJA KEGIATAN SEKOLAH (TAHUN ANGGARAN ${school.tahun_anggaran})`;
  grandRow.getCell(summaryStartCol).value = grand.t1;
  grandRow.getCell(summaryStartCol + 1).value = grand.t2;
  grandRow.getCell(summaryStartCol + 2).value = grand.tot;
  styleHierarchyRow(grandRow, 'total');

  // Signature block (3 columns)
  rowIdx += 2;
  const sigTop = rowIdx;
  ws.getCell(sigTop, 1).value = `Telah diverifikasi\nTanggal ${school.tgl_verifikasi ? formatTanggalIndo(school.tgl_verifikasi) : '[DD Month YYYY]'}\nPengawas Bina`;
  ws.getCell(sigTop, 2).value = `Mengetahui,\nKepala Sekolah,`;
  ws.getCell(sigTop, 4).value = `Bendahara,`;

  ws.getCell(sigTop + 4, 1).value = `${school.nama_pengawas || '[Nama Pengawas Bina]'}\nNIP. ${school.nip_pengawas || '[NIP Pengawas]'}`;
  ws.getCell(sigTop + 4, 2).value = `${school.nama_kepsek || '[Nama Kepala Sekolah]'}\nNIP. ${school.nip_kepsek || '[NIP Kepala Sekolah]'}`;
  ws.getCell(sigTop + 4, 4).value = `${school.nama_bendahara || '[Nama Bendahara]'}\nNIP. ${school.nip_bendahara || '[NIP Bendahara]'}`;

  // Column widths & currency number format
  ws.getColumn(1).width = 26;
  ws.getColumn(2).width = 52;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 18;
  ws.getColumn(4).numFmt = '#,##0';
  for (let c = firstMonthCol; c <= lastMonthCol; c++) {
    const offset = (c - firstMonthCol) % subColCount;
    if (offset === 0) {
      ws.getColumn(c).width = 8;
      ws.getColumn(c).numFmt = '#,##0';
    } else if (offset === 1) {
      ws.getColumn(c).width = 12;
    } else if (offset === 2) {
      ws.getColumn(c).width = 14;
      ws.getColumn(c).numFmt = '#,##0';
    } else {
      ws.getColumn(c).width = 15;
      ws.getColumn(c).numFmt = '#,##0';
    }
  }
  [summaryStartCol, summaryStartCol + 1, summaryStartCol + 2].forEach((c) => {
    ws.getColumn(c).width = 20;
    ws.getColumn(c).numFmt = '#,##0';
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `RBK_RKAS_${school.tahun_anggaran}_${school.npsn}_${mode === 'active' ? 'Aktif' : 'Lengkap'}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportMonthlyRecapToExcel(
  school: SchoolProfile,
  items: BudgetItem[],
  activeSumberDana: string
): Promise<void> {
  const scopedItems =
    activeSumberDana === 'ALL'
      ? items
      : items.filter((it) => it.sumber_dana === activeSumberDana);

  const monthlyRows = computeMonthlyRecap(scopedItems);
  const snpRows = computeMonthlyRecapBySnp(scopedItems);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';
  wb.created = new Date();

  // Sheet 1: Rekap Bulanan per Jenis Belanja
  const ws1 = wb.addWorksheet('Rekap Bulanan (Jan-Des)');
  ws1.mergeCells(1, 1, 1, 8);
  ws1.getCell(1, 1).value = `REKAPITULASI BULANAN RKAS TAHUN ANGGARAN ${school.tahun_anggaran}`;
  ws1.getCell(1, 1).font = { name: 'Calibri', size: 13, bold: true };

  ws1.mergeCells(2, 1, 2, 8);
  ws1.getCell(2, 1).value = `${school.nama_sekolah} (NPSN: ${school.npsn}) · Sumber Dana: ${
    activeSumberDana === 'ALL' ? 'Semua Sumber Dana' : activeSumberDana
  }`;
  ws1.getCell(2, 1).font = { name: 'Calibri', size: 10 };

  const headers1 = [
    'Bulan',
    'Tahap',
    'Item Aktif',
    'Belanja Pegawai (5.1.01)',
    'Barang & Jasa (5.1.02)',
    'Belanja Modal (5.2)',
    'Total Bulan Ini',
    'Akumulasi Tahunan',
  ];
  const headerRow1 = ws1.getRow(4);
  headers1.forEach((h, i) => {
    const cell = headerRow1.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: i >= 2 ? 'right' : 'left', vertical: 'middle' };
  });

  let r1 = 5;
  const pushSummaryRow = (
    label: string,
    tahapLabel: string,
    subset: typeof monthlyRows,
    fillHex: string
  ) => {
    const row = ws1.getRow(r1++);
    row.getCell(1).value = label;
    row.getCell(2).value = tahapLabel;
    row.getCell(3).value = subset.reduce((a, b) => a + b.activeItemCount, 0);
    row.getCell(4).value = subset.reduce((a, b) => a + b.pegawai, 0);
    row.getCell(5).value = subset.reduce((a, b) => a + b.barjas, 0);
    row.getCell(6).value = subset.reduce((a, b) => a + b.modal, 0);
    row.getCell(7).value = subset.reduce((a, b) => a + b.total, 0);
    row.getCell(8).value = subset[subset.length - 1]?.akumulasiTahunan || 0;
    for (let c = 1; c <= 8; c++) {
      row.getCell(c).font = { name: 'Calibri', size: 10, bold: true };
      row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillHex } };
      if (c >= 4) row.getCell(c).numFmt = '#,##0';
    }
  };

  monthlyRows.forEach((mRow) => {
    const row = ws1.getRow(r1++);
    row.getCell(1).value = mRow.namaBulan;
    row.getCell(2).value = `Tahap ${mRow.tahap}`;
    row.getCell(3).value = mRow.activeItemCount;
    row.getCell(4).value = mRow.pegawai;
    row.getCell(5).value = mRow.barjas;
    row.getCell(6).value = mRow.modal;
    row.getCell(7).value = mRow.total;
    row.getCell(8).value = mRow.akumulasiTahunan;
    for (let c = 4; c <= 8; c++) row.getCell(c).numFmt = '#,##0';

    if (mRow.bulan === 6) {
      pushSummaryRow('Subtotal Tahap 1 (Jan–Jun)', 'Tahap 1', monthlyRows.slice(0, 6), 'FFEFF6FF');
    } else if (mRow.bulan === 12) {
      pushSummaryRow('Subtotal Tahap 2 (Jul–Des)', 'Tahap 2', monthlyRows.slice(6, 12), 'FFECFDF5');
    }
  });

  pushSummaryRow('TOTAL KESELURUHAN TAHUNAN', 'Jan–Des', monthlyRows, 'FFE2E8F0');

  [18, 12, 12, 22, 22, 22, 22, 22].forEach((w, idx) => {
    ws1.getColumn(idx + 1).width = w;
  });

  // Sheet 2: Matriks Bulanan per SNP
  const ws2 = wb.addWorksheet('Matriks SNP Bulanan');
  ws2.mergeCells(1, 1, 1, 17);
  ws2.getCell(1, 1).value = `MATRIKS BELANJA BULANAN PER SNP TA ${school.tahun_anggaran}`;
  ws2.getCell(1, 1).font = { name: 'Calibri', size: 13, bold: true };

  const headers2 = [
    'Kode SNP',
    'Standar Nasional Pendidikan',
    ...MONTH_SHORT,
    'Tahap 1',
    'Tahap 2',
    'Total Tahunan',
  ];
  const headerRow2 = ws2.getRow(3);
  headers2.forEach((h, i) => {
    const cell = headerRow2.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: i >= 2 ? 'right' : 'left', vertical: 'middle' };
  });

  let r2 = 4;
  snpRows.forEach((s) => {
    const row = ws2.getRow(r2++);
    row.getCell(1).value = s.kode_program_snp;
    row.getCell(2).value = s.nama_snp;
    s.months.forEach((val, idx) => {
      row.getCell(3 + idx).value = val;
      row.getCell(3 + idx).numFmt = '#,##0';
    });
    row.getCell(15).value = s.tahap_1;
    row.getCell(16).value = s.tahap_2;
    row.getCell(17).value = s.total;
    [15, 16, 17].forEach((c) => {
      row.getCell(c).numFmt = '#,##0';
      row.getCell(c).font = { name: 'Calibri', size: 10, bold: true };
    });
  });

  ws2.getColumn(1).width = 12;
  ws2.getColumn(2).width = 42;
  for (let c = 3; c <= 17; c++) ws2.getColumn(c).width = 15;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap_Bulanan_RKAS_${school.tahun_anggaran}_${school.npsn}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportMonthlyControlToExcel(
  school: SchoolProfile,
  items: BudgetItem[],
  monthFilter: number | 'ALL' | 'T1' | 'T2',
  sumberDanaFilter: string = 'ALL',
  kategoriFilter: 'ALL' | 'BARJAS' | 'MODAL' = 'ALL'
): Promise<void> {
  const scopedItems = items.filter((it) => {
    if (sumberDanaFilter !== 'ALL' && it.sumber_dana !== sumberDanaFilter) return false;
    if (kategoriFilter !== 'ALL' && it.kategori !== kategoriFilter) return false;
    return true;
  });

  const targetMonths: number[] =
    monthFilter === 'ALL'
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : monthFilter === 'T1'
      ? [1, 2, 3, 4, 5, 6]
      : monthFilter === 'T2'
      ? [7, 8, 9, 10, 11, 12]
      : [monthFilter];

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SI-RKAS Sekolah 2027';
  wb.created = new Date();

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  // Ringkasan sheet when exporting multiple months
  if (targetMonths.length > 1) {
    const wsSum = wb.addWorksheet('Ringkasan Kontrol');
    wsSum.mergeCells(1, 1, 1, 6);
    wsSum.getCell(1, 1).value = `RINGKASAN KONTROL BELANJA BULANAN RKAS TA ${school.tahun_anggaran}`;
    wsSum.getCell(1, 1).font = { name: 'Calibri', size: 13, bold: true };
    wsSum.mergeCells(2, 1, 2, 6);
    wsSum.getCell(2, 1).value = `${school.nama_sekolah} (NPSN: ${school.npsn}) · Sumber Dana: ${
      sumberDanaFilter === 'ALL' ? 'Semua' : sumberDanaFilter
    } · Kategori: ${
      kategoriFilter === 'ALL' ? 'Semua' : kategoriFilter === 'MODAL' ? 'Modal' : 'Barang/Jasa'
    }`;
    wsSum.getCell(2, 1).font = { name: 'Calibri', size: 10 };

    const sumHeaders = [
      'Bulan',
      'Jml Item',
      'Barang & Jasa (Rp)',
      'Belanja Modal (Rp)',
      'Total Rencana (Rp)',
      'Keterangan / Status SPJ',
    ];
    const hRow = wsSum.getRow(4);
    sumHeaders.forEach((h, i) => {
      const cell = hRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: i >= 1 && i <= 4 ? 'right' : 'left',
        vertical: 'middle',
      };
    });

    let sr = 5;
    let grandItems = 0;
    let grandBarjas = 0;
    let grandModal = 0;

    for (const m of targetMonths) {
      const rows = computeMonthlyItemDetails(scopedItems, m);
      const barjas = rows
        .filter((r) => r.kategori !== 'MODAL')
        .reduce((a, b) => a + b.jumlah_rp, 0);
      const modal = rows
        .filter((r) => r.kategori === 'MODAL')
        .reduce((a, b) => a + b.jumlah_rp, 0);
      grandItems += rows.length;
      grandBarjas += barjas;
      grandModal += modal;

      const row = wsSum.getRow(sr++);
      row.getCell(1).value = MONTH_NAMES[m - 1];
      row.getCell(2).value = rows.length;
      row.getCell(3).value = barjas;
      row.getCell(4).value = modal;
      row.getCell(5).value = barjas + modal;
      row.getCell(6).value = '';
      for (let c = 1; c <= 6; c++) {
        row.getCell(c).border = thinBorder;
        row.getCell(c).font = { name: 'Calibri', size: 10 };
        if (c >= 3 && c <= 5) row.getCell(c).numFmt = '#,##0';
      }
    }

    const totRow = wsSum.getRow(sr);
    totRow.getCell(1).value = 'TOTAL';
    totRow.getCell(2).value = grandItems;
    totRow.getCell(3).value = grandBarjas;
    totRow.getCell(4).value = grandModal;
    totRow.getCell(5).value = grandBarjas + grandModal;
    totRow.getCell(6).value = '';
    for (let c = 1; c <= 6; c++) {
      totRow.getCell(c).border = thinBorder;
      totRow.getCell(c).font = { name: 'Calibri', size: 10, bold: true };
      totRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
      if (c >= 3 && c <= 5) totRow.getCell(c).numFmt = '#,##0';
    }
    [18, 12, 22, 22, 22, 28].forEach((w, idx) => {
      wsSum.getColumn(idx + 1).width = w;
    });
  }

  // Detail sheets per month
  for (const m of targetMonths) {
    const rows = computeMonthlyItemDetails(scopedItems, m);
    if (targetMonths.length > 1 && rows.length === 0) continue;

    const ws = wb.addWorksheet(MONTH_NAMES[m - 1]);
    ws.pageSetup = {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.59, right: 0.59, top: 0.59, bottom: 0.59, header: 0.3, footer: 0.3 },
    };

    ws.mergeCells(1, 1, 1, 12);
    ws.getCell(1, 1).value = `DAFTAR KONTROL PEMBELANJAAN RKAS — BULAN ${MONTH_NAMES[m - 1].toUpperCase()} TA ${school.tahun_anggaran}`;
    ws.getCell(1, 1).font = { name: 'Calibri', size: 13, bold: true };
    ws.getCell(1, 1).alignment = { horizontal: 'center' };

    ws.mergeCells(2, 1, 2, 12);
    ws.getCell(2, 1).value = `${school.nama_sekolah} (NPSN: ${school.npsn}) · ${school.kecamatan} · Sumber Dana: ${
      sumberDanaFilter === 'ALL' ? 'Semua' : sumberDanaFilter
    }`;
    ws.getCell(2, 1).font = { name: 'Calibri', size: 10 };
    ws.getCell(2, 1).alignment = { horizontal: 'center' };

    const headers = [
      'No',
      'Kode Kegiatan',
      'Kode Rekening',
      'Rincian Barang / Jasa & Uraian',
      'Vol',
      'Satuan',
      'Harga Satuan (Rp)',
      'Rencana (Rp)',
      'Status (☐/☑)',
      'Realisasi (Rp)',
      'Selisih (Rp)',
      'No. Bukti / Catatan',
    ];
    const headerRow = ws.getRow(4);
    headerRow.height = 24;
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 9, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: i >= 4 && i <= 7 ? 'right' : i === 0 || i === 5 || i === 8 ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      };
    });

    let r = 5;
    let totalRencana = 0;

    // Group by kode_kegiatan
    const grouped = new Map<string, { uraian: string; items: typeof rows }>();
    for (const item of rows) {
      const existing = grouped.get(item.kode_kegiatan);
      if (existing) {
        existing.items.push(item);
      } else {
        grouped.set(item.kode_kegiatan, { uraian: item.uraian_kegiatan, items: [item] });
      }
    }

    let seq = 1;
    const dataStartRow = r;
    for (const [kodeKeg, group] of grouped.entries()) {
      ws.mergeCells(r, 1, r, 12);
      const gCell = ws.getCell(r, 1);
      gCell.value = `Kegiatan: ${kodeKeg} — ${group.uraian}`;
      gCell.font = { name: 'Calibri', size: 9.5, bold: true };
      gCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      for (let c = 1; c <= 12; c++) {
        ws.getCell(r, c).border = thinBorder;
      }
      r++;

      for (const item of group.items) {
        totalRencana += item.jumlah_rp;
        const row = ws.getRow(r);
        row.getCell(1).value = seq++;
        row.getCell(2).value = item.kode_kegiatan;
        row.getCell(3).value = item.kode_rekening;
        row.getCell(4).value = item.uraian_custom
          ? `${item.nama_barang} (${item.uraian_custom})`
          : item.nama_barang;
        row.getCell(5).value = item.vol;
        row.getCell(6).value = item.sat;
        row.getCell(7).value = item.cost_rp;
        row.getCell(8).value = item.jumlah_rp;
        row.getCell(9).value = '☐';
        row.getCell(10).value = null;
        row.getCell(11).value = { formula: `IF(J${r}="","",H${r}-J${r})` };
        row.getCell(12).value = '';

        for (let c = 1; c <= 12; c++) {
          const cell = row.getCell(c);
          cell.border = thinBorder;
          cell.font = { name: 'Calibri', size: 9 };
          cell.alignment = {
            vertical: 'middle',
            horizontal:
              c === 1 || c === 6 || c === 9 ? 'center' : c === 5 || c === 7 || c === 8 || c === 10 || c === 11 ? 'right' : 'left',
            wrapText: c === 4 || c === 12,
          };
        }
        row.getCell(7).numFmt = '#,##0';
        row.getCell(8).numFmt = '#,##0';
        row.getCell(10).numFmt = '#,##0';
        row.getCell(11).numFmt = '#,##0';
        r++;
      }
    }

    const totalRow = ws.getRow(r);
    ws.mergeCells(r, 1, r, 7);
    totalRow.getCell(1).value = `TOTAL RENCANA PEMBELANJAAN BULAN ${MONTH_NAMES[m - 1].toUpperCase()}`;
    totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
    totalRow.getCell(8).value = totalRencana;
    totalRow.getCell(8).numFmt = '#,##0';
    totalRow.getCell(10).value =
      r > dataStartRow ? { formula: `SUM(J${dataStartRow}:J${r - 1})` } : 0;
    totalRow.getCell(10).numFmt = '#,##0';
    totalRow.getCell(11).value =
      r > dataStartRow ? { formula: `IF(J${r}=0,"",H${r}-J${r})` } : '';
    totalRow.getCell(11).numFmt = '#,##0';
    for (let c = 1; c <= 12; c++) {
      totalRow.getCell(c).border = thinBorder;
      totalRow.getCell(c).font = { name: 'Calibri', size: 9.5, bold: true };
      totalRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    }

    [5, 14, 18, 42, 7, 10, 14, 15, 10, 15, 14, 24].forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });
  }

  const labelSuffix =
    monthFilter === 'ALL'
      ? 'Semua_Bulan'
      : monthFilter === 'T1'
      ? 'Tahap1_Jan_Jun'
      : monthFilter === 'T2'
      ? 'Tahap2_Jul_Des'
      : MONTH_NAMES[monthFilter - 1];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Kontrol_Belanja_${labelSuffix}_${school.tahun_anggaran}_${school.npsn}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportKategoriListToExcel(
  school: SchoolProfile,
  monthlyRows: RealisasiMonthlyLineRow[],
  periodLabel: string
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BOSERA';
  wb.created = new Date();

  const ws = wb.addWorksheet('List per Kategori', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.59,
        right: 0.59,
        top: 0.59,
        bottom: 0.59,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };

  ws.mergeCells('A1:I1');
  ws.getCell('A1').value = 'RINCIAN LIST ANGGARAN & BARANG PER KATEGORI';
  ws.getCell('A1').font = { name: 'Calibri', size: 13, bold: true };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('A2:I2');
  ws.getCell('A2').value = `${school.nama_sekolah} (NPSN: ${school.npsn || '-'}) · TA ${school.tahun_anggaran} · Periode: ${periodLabel}`;
  ws.getCell('A2').font = { name: 'Calibri', size: 10 };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  let r = 4;
  let grandRencana = 0;
  let grandRealisasi = 0;

  for (const kategori of REALISASI_KATEGORI_LIST) {
    const catRows = monthlyRows.filter((row) => row.kategori === kategori);
    if (catRows.length === 0) continue;

    // Aggregate by itemId
    const map = new Map<
      string,
      {
        namaBarang: string;
        kodeAnggaran: string;
        uraianKegiatan: string;
        sat: string;
        months: Set<number>;
        totalVol: number;
        totalRencana: number;
        totalRealisasi: number;
      }
    >();
    for (const row of catRows) {
      const k = row.itemId || `${row.kodeAnggaran}__${row.namaBarang}`;
      let entry = map.get(k);
      if (!entry) {
        entry = {
          namaBarang: row.namaBarang,
          kodeAnggaran: row.kodeAnggaran || row.kodeRekening,
          uraianKegiatan: row.uraianKegiatan,
          sat: row.sat,
          months: new Set<number>(),
          totalVol: 0,
          totalRencana: 0,
          totalRealisasi: 0,
        };
        map.set(k, entry);
      }
      entry.months.add(row.bulan);
      entry.totalVol += Number(row.volRencana) || 0;
      entry.totalRencana += Number(row.jumlahRencana) || 0;
      entry.totalRealisasi += Number(row.sudahRealisasi) || 0;
    }

    const itemsArr = Array.from(map.values()).sort(
      (a, b) => b.totalRencana - a.totalRencana || a.namaBarang.localeCompare(b.namaBarang, 'id')
    );

    ws.mergeCells(`A${r}:I${r}`);
    const titleCell = ws.getCell(`A${r}`);
    titleCell.value = `KATEGORI: ${kategori.toUpperCase()} (${itemsArr.length} barang/jasa)`;
    titleCell.font = { name: 'Calibri', size: 10.5, bold: true };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    titleCell.border = thinBorder;
    r += 1;

    const headers = [
      'No',
      'Kode Anggaran',
      'Nama Barang / Jasa',
      'Kegiatan',
      'Bulan',
      'Vol & Sat',
      'Rencana (Rp)',
      'Realisasi (Rp)',
      'Sisa (Rp)',
    ];
    const headerRow = ws.getRow(r);
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 9.5, bold: true };
      cell.alignment = {
        horizontal: i >= 6 ? 'right' : i === 0 || i === 4 ? 'center' : 'left',
        vertical: 'middle',
      };
      cell.border = thinBorder;
    });
    r += 1;

    let subRencana = 0;
    let subRealisasi = 0;
    itemsArr.forEach((it, idx) => {
      const sisa = Math.max(0, it.totalRencana - it.totalRealisasi);
      subRencana += it.totalRencana;
      subRealisasi += it.totalRealisasi;
      const bulanStr = Array.from(it.months)
        .sort((a, b) => a - b)
        .map((m) => MONTH_SHORT[m - 1])
        .join(', ');
      const dataRow = ws.getRow(r);
      dataRow.getCell(1).value = idx + 1;
      dataRow.getCell(1).alignment = { horizontal: 'center' };
      dataRow.getCell(2).value = it.kodeAnggaran;
      dataRow.getCell(3).value = it.namaBarang;
      dataRow.getCell(4).value = it.uraianKegiatan;
      dataRow.getCell(5).value = bulanStr;
      dataRow.getCell(5).alignment = { horizontal: 'center', wrapText: true };
      dataRow.getCell(6).value = `${it.totalVol} ${it.sat}`;
      dataRow.getCell(6).alignment = { horizontal: 'right' };
      dataRow.getCell(7).value = it.totalRencana;
      dataRow.getCell(7).numFmt = '#,##0';
      dataRow.getCell(8).value = it.totalRealisasi;
      dataRow.getCell(8).numFmt = '#,##0';
      dataRow.getCell(9).value = sisa;
      dataRow.getCell(9).numFmt = '#,##0';
      for (let c = 1; c <= 9; c++) {
        dataRow.getCell(c).font = { name: 'Calibri', size: 9.5 };
        dataRow.getCell(c).border = thinBorder;
      }
      r += 1;
    });

    ws.mergeCells(`A${r}:F${r}`);
    const subRow = ws.getRow(r);
    subRow.getCell(1).value = `Subtotal ${kategori}`;
    subRow.getCell(1).alignment = { horizontal: 'right' };
    subRow.getCell(7).value = subRencana;
    subRow.getCell(7).numFmt = '#,##0';
    subRow.getCell(8).value = subRealisasi;
    subRow.getCell(8).numFmt = '#,##0';
    subRow.getCell(9).value = Math.max(0, subRencana - subRealisasi);
    subRow.getCell(9).numFmt = '#,##0';
    for (let c = 1; c <= 9; c++) {
      subRow.getCell(c).font = { name: 'Calibri', size: 9.5, bold: true };
      subRow.getCell(c).border = thinBorder;
      subRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
    grandRencana += subRencana;
    grandRealisasi += subRealisasi;
    r += 2;
  }

  ws.mergeCells(`A${r}:F${r}`);
  const grandRow = ws.getRow(r);
  grandRow.getCell(1).value = `GRAND TOTAL (${periodLabel.toUpperCase()})`;
  grandRow.getCell(1).alignment = { horizontal: 'right' };
  grandRow.getCell(7).value = grandRencana;
  grandRow.getCell(7).numFmt = '#,##0';
  grandRow.getCell(8).value = grandRealisasi;
  grandRow.getCell(8).numFmt = '#,##0';
  grandRow.getCell(9).value = Math.max(0, grandRencana - grandRealisasi);
  grandRow.getCell(9).numFmt = '#,##0';
  for (let c = 1; c <= 9; c++) {
    grandRow.getCell(c).font = { name: 'Calibri', size: 10, bold: true };
    grandRow.getCell(c).border = thinBorder;
    grandRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
  }

  [5, 16, 36, 28, 16, 12, 15, 15, 15].forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });

  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `List_Anggaran_Kategori_${safePeriod}_${school.tahun_anggaran}_${school.npsn}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
