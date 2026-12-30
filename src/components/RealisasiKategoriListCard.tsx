import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileSpreadsheet,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  REALISASI_KATEGORI_LIST,
  RealisasiKategori,
  RealisasiMonthlyLineRow,
} from '../types/realisasi';
import { SchoolProfile } from '../types/rkas';
import { MONTH_SHORT, formatRupiah } from '../utils/rkasMath';
import { formatAngkaId, formatTanggalIndo, formatTanggalRealisasiList } from '../utils/terbilang';
import { makeCategoryBadgeClass } from '../utils/realisasiCalc';
import { exportKategoriListToExcel } from '../utils/exportExcel';

interface RealisasiKategoriListCardProps {
  school: SchoolProfile;
  monthlyRows: RealisasiMonthlyLineRow[];
  periodLabel?: string;
  printTrigger?: number;
}

type ItemStatusFilter = 'ALL' | 'SELESAI' | 'SEBAGIAN' | 'BELUM';

interface AggregatedKategoriItem {
  groupKey: string;
  namaBarang: string;
  uraianCustom: string;
  kodeAnggaran: string;
  kodeRekening: string;
  uraianKegiatan: string;
  sat: string;
  hargaSatuan: number;
  hargaMin: number;
  hargaMax: number;
  totalVol: number;
  totalRencana: number;
  totalRealisasi: number;
  totalSisa: number;
  months: number[];
  tanggalRealisasiList: string[];
  status: 'SELESAI' | 'SEBAGIAN' | 'BELUM';
}

interface KategoriGroupSummary {
  kategori: RealisasiKategori;
  items: AggregatedKategoriItem[];
  jadwalCount: number;
  totalRencana: number;
  totalRealisasi: number;
  totalSisa: number;
  persen: number;
}

function formatMonthList(months: number[]): string {
  const uniq = Array.from(new Set(months)).sort((a, b) => a - b);
  if (uniq.length === 0) return '-';
  if (uniq.length === 12) return 'Jan–Des (12 bln)';
  // Detect contiguous range
  let contiguous = true;
  for (let i = 1; i < uniq.length; i++) {
    if (uniq[i] !== uniq[i - 1] + 1) {
      contiguous = false;
      break;
    }
  }
  if (contiguous && uniq.length >= 3) {
    return `${MONTH_SHORT[uniq[0] - 1]}–${MONTH_SHORT[uniq[uniq.length - 1] - 1]} (${uniq.length} bln)`;
  }
  if (uniq.length <= 4) {
    return uniq.map((m) => MONTH_SHORT[m - 1]).join(', ');
  }
  return `${uniq.slice(0, 3).map((m) => MONTH_SHORT[m - 1]).join(', ')} +${uniq.length - 3}`;
}

export const RealisasiKategoriListCard: React.FC<RealisasiKategoriListCardProps> = ({
  school,
  monthlyRows,
  periodLabel,
  printTrigger,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ItemStatusFilter>('ALL');
  const [hideEmptyKategori, setHideEmptyKategori] = useState(true);
  const [selectedJumpKategori, setSelectedJumpKategori] = useState<string>('ALL');
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    if (printTrigger && printTrigger > 0) {
      setShowPrintModal(true);
    }
  }, [printTrigger]);

  // Enforce clean PDF A4 Portrait, margin 1,5 cm (15mm), fit all columns on one page, pure white background
  useEffect(() => {
    if (!showPrintModal) return;
    const styleId = 'rkas-kategori-list-print-style';
    document.body.classList.add('printing-kategori-list');
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @media print {
        @page { size: A4 portrait; margin: 15mm; }
        html, body {
          background: #ffffff !important;
          color: #000000 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        body.printing-kategori-list #root {
          display: none !important;
        }
        body.printing-kategori-list .kategori-print-portal {
          position: static !important;
          inset: auto !important;
          display: block !important;
          background: #ffffff !important;
          padding: 0 !important;
          margin: 0 !important;
          overflow: visible !important;
        }
        body.printing-kategori-list .kategori-print-card {
          box-shadow: none !important;
          border: 0 !important;
          border-radius: 0 !important;
          max-width: none !important;
          max-height: none !important;
          width: 100% !important;
          overflow: visible !important;
          background: #ffffff !important;
        }
        body.printing-kategori-list .kategori-print-scroll {
          padding: 0 !important;
          margin: 0 !important;
          background: #ffffff !important;
          overflow: visible !important;
        }
        body.printing-kategori-list .kategori-print-sheet {
          width: 100% !important;
          max-width: none !important;
          min-height: 0 !important;
          padding: 0 !important;
          margin: 0 !important;
          border: 0 !important;
          box-shadow: none !important;
          background: #ffffff !important;
          box-sizing: border-box !important;
        }
        body.printing-kategori-list .kategori-print-sheet * {
          box-sizing: border-box !important;
        }
        body.printing-kategori-list .kategori-print-table {
          width: 100% !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
        }
        body.printing-kategori-list .kategori-print-table thead {
          display: table-header-group !important;
        }
        body.printing-kategori-list .kategori-print-table tr {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        body.printing-kategori-list .kategori-print-table th,
        body.printing-kategori-list .kategori-print-table td {
          border: 1px solid #000000 !important;
          background: #ffffff !important;
          color: #000000 !important;
          overflow-wrap: anywhere !important;
          word-break: break-word !important;
        }
        body.printing-kategori-list .kategori-print-block-title {
          break-after: avoid !important;
          page-break-after: avoid !important;
        }
        body.printing-kategori-list .no-print {
          display: none !important;
        }
      }
    `;
    return () => {
      document.body.classList.remove('printing-kategori-list');
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, [showPrintModal]);

  const groups = useMemo<KategoriGroupSummary[]>(() => {
    const q = search.trim().toLowerCase();

    return REALISASI_KATEGORI_LIST.map((kategori) => {
      const catRows = monthlyRows.filter((r) => r.kategori === kategori);
      const itemMap = new Map<
        string,
        {
          groupKey: string;
          namaBarang: string;
          uraianCustom: string;
          kodeAnggaran: string;
          kodeRekening: string;
          uraianKegiatan: string;
          sat: string;
          hargaSatuan: number;
          hargaMin: number;
          hargaMax: number;
          totalVol: number;
          totalRencana: number;
          totalRealisasi: number;
          totalSisa: number;
          months: number[];
          tanggalRealisasiSet: Set<string>;
          jadwalCount: number;
        }
      >();

      for (const r of catRows) {
        const key = r.itemId || `${r.kodeAnggaran}__${r.namaBarang}`;
        const rowHarga = Number(r.hargaSatuan) || 0;
        let entry = itemMap.get(key);
        if (!entry) {
          entry = {
            groupKey: key,
            namaBarang: r.namaBarang,
            uraianCustom: r.uraianCustom || '',
            kodeAnggaran: r.kodeAnggaran,
            kodeRekening: r.kodeRekening,
            uraianKegiatan: r.uraianKegiatan,
            sat: r.sat,
            hargaSatuan: rowHarga,
            hargaMin: rowHarga > 0 ? rowHarga : Infinity,
            hargaMax: rowHarga,
            totalVol: 0,
            totalRencana: 0,
            totalRealisasi: 0,
            totalSisa: 0,
            months: [],
            tanggalRealisasiSet: new Set<string>(),
            jadwalCount: 0,
          };
          itemMap.set(key, entry);
        } else if (rowHarga > 0) {
          if (rowHarga < entry.hargaMin) entry.hargaMin = rowHarga;
          if (rowHarga > entry.hargaMax) entry.hargaMax = rowHarga;
          if (entry.hargaSatuan === 0) entry.hargaSatuan = rowHarga;
        }
        entry.totalVol += Number(r.volRencana) || 0;
        entry.totalRencana += Number(r.jumlahRencana) || 0;
        entry.totalRealisasi += Number(r.sudahRealisasi) || 0;
        entry.totalSisa += Number(r.sisa) || 0;
        entry.months.push(r.bulan);
        if (r.tanggalRealisasiList) {
          for (const d of r.tanggalRealisasiList) {
            if (d && d.trim()) entry.tanggalRealisasiSet.add(d.trim());
          }
        }
        entry.jadwalCount += 1;
      }

      const items: AggregatedKategoriItem[] = [];
      let jadwalCount = 0;

      for (const entry of itemMap.values()) {
        const status: 'SELESAI' | 'SEBAGIAN' | 'BELUM' =
          entry.totalRencana > 0 && entry.totalRealisasi >= entry.totalRencana
            ? 'SELESAI'
            : entry.totalRealisasi > 0
            ? 'SEBAGIAN'
            : 'BELUM';

        if (statusFilter !== 'ALL' && status !== statusFilter) continue;

        if (q) {
          const hay = `${kategori} ${entry.namaBarang} ${entry.uraianCustom} ${entry.kodeAnggaran} ${entry.kodeRekening} ${entry.uraianKegiatan}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }

        const effectiveHarga =
          entry.hargaSatuan > 0
            ? entry.hargaMin !== Infinity && entry.hargaMin !== entry.hargaMax && entry.totalVol > 0
              ? Math.round(entry.totalRencana / entry.totalVol)
              : entry.hargaSatuan
            : entry.totalVol > 0
            ? Math.round(entry.totalRencana / entry.totalVol)
            : 0;
        const resolvedMin = entry.hargaMin === Infinity ? effectiveHarga : entry.hargaMin;
        const resolvedMax = entry.hargaMax > 0 ? entry.hargaMax : effectiveHarga;

        jadwalCount += entry.jadwalCount;
        items.push({
          groupKey: entry.groupKey,
          namaBarang: entry.namaBarang,
          uraianCustom: entry.uraianCustom,
          kodeAnggaran: entry.kodeAnggaran,
          kodeRekening: entry.kodeRekening,
          uraianKegiatan: entry.uraianKegiatan,
          sat: entry.sat,
          hargaSatuan: effectiveHarga,
          hargaMin: resolvedMin,
          hargaMax: resolvedMax,
          totalVol: entry.totalVol,
          totalRencana: entry.totalRencana,
          totalRealisasi: entry.totalRealisasi,
          totalSisa: Math.max(0, entry.totalRencana - entry.totalRealisasi),
          months: entry.months,
          tanggalRealisasiList: Array.from(entry.tanggalRealisasiSet).sort(),
          status,
        });
      }

      items.sort((a, b) => b.totalRencana - a.totalRencana || a.namaBarang.localeCompare(b.namaBarang, 'id'));

      const totalRencana = items.reduce((s, it) => s + it.totalRencana, 0);
      const totalRealisasi = items.reduce((s, it) => s + it.totalRealisasi, 0);
      const totalSisa = Math.max(0, totalRencana - totalRealisasi);
      const persen = totalRencana > 0 ? (totalRealisasi / totalRencana) * 100 : 0;

      return {
        kategori,
        items,
        jadwalCount,
        totalRencana,
        totalRealisasi,
        totalSisa,
        persen,
      };
    });
  }, [monthlyRows, search, statusFilter]);

  // Default expand the first category that has items (e.g. Habis Pakai)
  const [expandedSet, setExpandedSet] = useState<Set<RealisasiKategori>>(() => {
    const firstNonEmpty = REALISASI_KATEGORI_LIST.find((k) =>
      monthlyRows.some((r) => r.kategori === k)
    );
    return new Set(firstNonEmpty ? [firstNonEmpty] : ['Habis Pakai']);
  });

  const visibleGroups = useMemo(() => {
    return groups.filter((g) => {
      if (selectedJumpKategori !== 'ALL' && g.kategori !== selectedJumpKategori) return false;
      if (hideEmptyKategori && g.items.length === 0) return false;
      return true;
    });
  }, [groups, selectedJumpKategori, hideEmptyKategori]);

  const toggleExpand = (kat: RealisasiKategori) => {
    setExpandedSet((prev) => {
      const next = new Set(prev);
      if (next.has(kat)) next.delete(kat);
      else next.add(kat);
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedSet(new Set(visibleGroups.map((g) => g.kategori)));
  };

  const handleCollapseAll = () => {
    setExpandedSet(new Set());
  };

  const allExpanded =
    visibleGroups.length > 0 && visibleGroups.every((g) => expandedSet.has(g.kategori));

  const grandTotals = useMemo(() => {
    const itemCount = visibleGroups.reduce((s, g) => s + g.items.length, 0);
    const totalRencana = visibleGroups.reduce((s, g) => s + g.totalRencana, 0);
    const totalRealisasi = visibleGroups.reduce((s, g) => s + g.totalRealisasi, 0);
    const totalSisa = Math.max(0, totalRencana - totalRealisasi);
    return { itemCount, totalRencana, totalRealisasi, totalSisa };
  }, [visibleGroups]);

  const handleExportExcel = async () => {
    if (visibleGroups.length === 0 || grandTotals.itemCount === 0) return;
    setExportingExcel(true);
    try {
      const allowedKeys = new Set<string>();
      for (const g of visibleGroups) {
        for (const it of g.items) {
          allowedKeys.add(`${g.kategori}__${it.groupKey}`);
        }
      }
      const filteredRows = monthlyRows.filter((row) => {
        const key = row.itemId || `${row.kodeAnggaran}__${row.namaBarang}`;
        return allowedKeys.has(`${row.kategori}__${key}`);
      });
      const filterParts: string[] = [];
      if (selectedJumpKategori !== 'ALL') {
        filterParts.push(`Kategori: ${selectedJumpKategori}`);
      }
      if (statusFilter !== 'ALL') {
        filterParts.push(
          `Status: ${
            statusFilter === 'SELESAI'
              ? 'Sudah Terealisasi'
              : statusFilter === 'SEBAGIAN'
              ? 'Realisasi Sebagian'
              : 'Belum Terealisasi'
          }`
        );
      }
      if (search.trim()) {
        filterParts.push(`Cari: "${search.trim()}"`);
      }
      const labelPeriod =
        selectedJumpKategori !== 'ALL'
          ? `${periodLabel || 'Tahunan'} - ${selectedJumpKategori}`
          : periodLabel || 'Tahunan';
      await exportKategoriListToExcel(
        school,
        filteredRows,
        labelPeriod,
        filterParts.length > 0 ? filterParts.join(' · ') : undefined
      );
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Rincian List Anggaran &amp; Barang per Kategori
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Daftar lengkap barang/jasa yang dianggarkan pada tiap kategori belanja (Habis Pakai, Modal, Buku, ATK, dll.) beserta progres realisasinya.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={allExpanded ? handleCollapseAll : handleExpandAll}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5" />
                <span>Tutup Semua</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5" />
                <span>Buka Semua</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={exportingExcel || grandTotals.itemCount === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span>{exportingExcel ? 'Menyiapkan...' : 'Export Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Cetak PDF</span>
          </button>
        </div>
      </div>

      {/* Category Quick Filter Pills & Controls */}
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/60 space-y-3">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedJumpKategori('ALL')}
            className={`h-7 px-2.5 text-xs font-medium rounded-md border transition-colors ${
              selectedJumpKategori === 'ALL'
                ? 'bg-blue-900 text-white border-blue-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Semua Kategori ({groups.filter((g) => g.items.length > 0).length})
          </button>
          {groups.map((g) => {
            if (hideEmptyKategori && g.items.length === 0 && selectedJumpKategori !== g.kategori) {
              return null;
            }
            const active = selectedJumpKategori === g.kategori;
            return (
              <button
                key={g.kategori}
                type="button"
                onClick={() => {
                  if (active) {
                    setSelectedJumpKategori('ALL');
                  } else {
                    setSelectedJumpKategori(g.kategori);
                    setExpandedSet((prev) => {
                      const next = new Set(prev);
                      next.add(g.kategori);
                      return next;
                    });
                  }
                }}
                className={`h-7 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white border-blue-900'
                    : g.items.length > 0
                    ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}
              >
                {g.kategori}{' '}
                <span className="font-mono-num text-[10px] opacity-80">({g.items.length})</span>
              </button>
            );
          })}
        </div>

        {/* Search + Status + Empty toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang, kegiatan, kode anggaran..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ItemStatusFilter)}
            aria-label="Filter Status Barang"
            className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Semua Status Barang</option>
            <option value="SELESAI">Sudah Terealisasi</option>
            <option value="SEBAGIAN">Realisasi Sebagian</option>
            <option value="BELUM">Belum Terealisasi</option>
          </select>

          <label className="inline-flex items-center gap-1.5 px-2 text-[11px] text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={hideEmptyKategori}
              onChange={(e) => setHideEmptyKategori(e.target.checked)}
              className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
            />
            <span>Sembunyikan kategori kosong</span>
          </label>
        </div>
      </div>

      {/* Grand Summary Bar */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600">
          Menampilkan <strong>{visibleGroups.length}</strong> kategori ·{' '}
          <strong className="font-mono-num">{grandTotals.itemCount}</strong> jenis barang/jasa
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono-num">
          <span className="text-slate-600">
            Rencana: <strong className="text-slate-900">{formatRupiah(grandTotals.totalRencana)}</strong>
          </span>
          <span className="text-slate-600">
            Realisasi: <strong className="text-emerald-700">{formatRupiah(grandTotals.totalRealisasi)}</strong>
          </span>
          <span className="text-slate-600">
            Sisa: <strong className="text-slate-800">{formatRupiah(grandTotals.totalSisa)}</strong>
          </span>
        </div>
      </div>

      {/* Category Accordions */}
      <div className="divide-y divide-slate-200">
        {visibleGroups.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500">
            Tidak ada barang atau kategori yang cocok dengan filter aktif.
          </div>
        ) : (
          visibleGroups.map((g) => {
            const isOpen = expandedSet.has(g.kategori) || selectedJumpKategori === g.kategori;
            return (
              <div key={g.kategori} className="bg-white">
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => toggleExpand(g.kategori)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span
                      className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border whitespace-nowrap ${makeCategoryBadgeClass(
                        g.kategori
                      )}`}
                    >
                      {g.kategori}
                    </span>
                    <span className="text-xs text-slate-500 font-mono-num whitespace-nowrap">
                      {g.items.length} barang · {g.jadwalCount} jadwal
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-sans">Rencana</div>
                      <div className="font-semibold text-slate-900">
                        {formatRupiah(g.totalRencana)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-sans">Realisasi</div>
                      <div className="font-semibold text-emerald-700">
                        {formatRupiah(g.totalRealisasi)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-sans">Sisa</div>
                      <div className="font-medium text-slate-700">
                        {formatRupiah(g.totalSisa)}
                      </div>
                    </div>
                    <div className="w-20 flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[11px] font-semibold text-slate-700">
                        {g.persen.toFixed(1)}%
                      </span>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${Math.min(100, g.persen)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </button>

                {/* Expanded Items Table */}
                {isOpen && (
                  <div className="border-t border-slate-100 overflow-x-auto bg-slate-50/30">
                    {g.items.length === 0 ? (
                      <div className="px-10 py-4 text-xs text-slate-400 italic">
                        Belum ada item anggaran pada kategori {g.kategori}.
                      </div>
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 text-center w-[42px] font-semibold">No</th>
                            <th className="px-3 py-2 text-left font-semibold min-w-[240px]">
                              Nama Barang / Jasa &amp; Kegiatan
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap w-[115px]">
                              Jadwal Bulan
                            </th>
                            <th className="px-3 py-2 text-left font-semibold whitespace-nowrap w-[135px]">
                              Tgl Realisasi
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap w-[100px]">
                              Total Vol
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap w-[125px]">
                              Harga Satuan (Rp)
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap w-[125px]">
                              Rencana (Rp)
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap w-[125px]">
                              Realisasi (Rp)
                            </th>
                            <th className="px-3 py-2 text-right font-semibold whitespace-nowrap w-[125px]">
                              Sisa (Rp)
                            </th>
                            <th className="px-3 py-2 text-center font-semibold w-[110px]">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {g.items.map((it, idx) => (
                            <tr key={it.groupKey} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-center text-slate-400 font-mono-num">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2">
                                <div className="font-medium text-slate-900">{it.namaBarang}</div>
                                {it.uraianCustom && it.uraianCustom !== it.namaBarang && (
                                  <div className="text-[11px] text-slate-600 italic">
                                    {it.uraianCustom}
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-500 font-mono-num mt-0.5">
                                  {it.kodeAnggaran || it.kodeRekening}
                                  {it.uraianKegiatan ? ` · ${it.uraianKegiatan}` : ''}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-slate-600 whitespace-nowrap text-[11px]">
                                {formatMonthList(it.months)}
                              </td>
                              <td
                                className={`px-3 py-2 whitespace-nowrap text-[11px] font-mono-num ${
                                  it.tanggalRealisasiList.length > 0
                                    ? 'text-slate-700'
                                    : 'text-slate-400'
                                }`}
                                title={
                                  it.tanggalRealisasiList.length > 0
                                    ? formatTanggalRealisasiList(it.tanggalRealisasiList)
                                    : 'Belum ada transaksi realisasi'
                                }
                              >
                                {formatTanggalRealisasiList(it.tanggalRealisasiList, 2)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                {it.totalVol} {it.sat}
                              </td>
                              <td
                                className="px-3 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap"
                                title={
                                  it.hargaMin !== it.hargaMax
                                    ? `Harga bervariasi: ${formatRupiah(it.hargaMin)} – ${formatRupiah(it.hargaMax)} (rata-rata tertimbang ditampilkan)`
                                    : undefined
                                }
                              >
                                {formatRupiah(it.hargaSatuan)}
                                {it.hargaMin !== it.hargaMax && (
                                  <span className="block text-[9px] text-slate-400 font-sans">
                                    rata-rata
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num text-slate-900 whitespace-nowrap">
                                {formatRupiah(it.totalRencana)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                                {formatRupiah(it.totalRealisasi)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                {formatRupiah(it.totalSisa)}
                              </td>
                              <td className="px-3 py-2 text-center whitespace-nowrap">
                                {it.status === 'SELESAI' ? (
                                  <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded border bg-emerald-50 text-emerald-700 border-emerald-200">
                                    Terealisasi
                                  </span>
                                ) : it.status === 'SEBAGIAN' ? (
                                  <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded border bg-amber-50 text-amber-800 border-amber-200">
                                    Sebagian
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 text-[10px] font-semibold rounded border bg-slate-100 text-slate-600 border-slate-200">
                                    Belum
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                          <tr className="bg-slate-50 font-semibold text-slate-900 border-t border-slate-200">
                            <td colSpan={6} className="px-3 py-2 text-right">
                              Subtotal {g.kategori}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num whitespace-nowrap">
                              {formatRupiah(g.totalRencana)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num text-emerald-800 whitespace-nowrap">
                              {formatRupiah(g.totalRealisasi)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num whitespace-nowrap">
                              {formatRupiah(g.totalSisa)}
                            </td>
                            <td className="px-3 py-2 text-center font-mono-num text-[11px] text-slate-700">
                              {g.persen.toFixed(1)}%
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Print Preview Modal (A4 Portrait, margin 1,5 cm, fit all columns on one page) */}
      {showPrintModal &&
        createPortal(
          <div className="kategori-print-portal fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
            <div className="kategori-print-card bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-[920px] max-h-[94vh] flex flex-col overflow-hidden">
              {/* Action bar */}
              <div className="no-print px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    Pratinjau Cetak — Rincian List Anggaran &amp; Barang per Kategori
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {visibleGroups.length} kategori · {grandTotals.itemCount} barang/jasa ·{' '}
                    <span className="font-semibold text-blue-900">
                      A4 Portrait · Margin 1,5 cm · Fit all columns on one page
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPrintModal(false)}
                    aria-label="Tutup pratinjau cetak"
                    className="p-1.5 text-slate-500 hover:bg-slate-200/70 rounded-md"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Printable Sheet */}
              <div className="kategori-print-scroll overflow-auto touch-scroll-x flex-1 bg-slate-200/70 p-2.5 sm:p-6">
                <section className="kategori-print-sheet bg-white mx-auto w-[210mm] min-w-[640px] sm:min-w-0 max-w-none sm:max-w-full p-4 sm:p-[15mm] border border-slate-200 text-black font-sans text-[8pt] leading-[1.3]">
                  {/* Header */}
                  <div className="text-center border-b-2 border-black pb-2 mb-3">
                    <div className="text-[11pt] font-bold uppercase tracking-wide">
                      RINCIAN LIST ANGGARAN &amp; BARANG PER KATEGORI
                    </div>
                    <div className="text-[10pt] font-bold uppercase mt-0.5">
                      {school.nama_sekolah || 'NAMA SEKOLAH'}
                    </div>
                    <div className="text-[8pt] mt-0.5">
                      NPSN: {school.npsn || '-'}
                      {school.kecamatan ? ` · Kec. ${school.kecamatan}` : ''} · Tahun Anggaran{' '}
                      {school.tahun_anggaran}
                    </div>
                    <div className="text-[7.5pt] mt-0.5">
                      {periodLabel ? <>Periode: <strong>{periodLabel}</strong> · </> : null}
                      Filter: {selectedJumpKategori === 'ALL' ? 'Semua Kategori' : selectedJumpKategori}
                      {' · '}Status:{' '}
                      {statusFilter === 'ALL'
                        ? 'Semua Status'
                        : statusFilter === 'SELESAI'
                        ? 'Sudah Terealisasi'
                        : statusFilter === 'SEBAGIAN'
                        ? 'Realisasi Sebagian'
                        : 'Belum Terealisasi'}
                      {search.trim() ? ` · Pencarian: "${search.trim()}"` : ''}
                    </div>
                  </div>

                  {/* Grand Total Summary */}
                  <table className="kategori-print-table w-full table-fixed border-collapse border border-black text-[7.5pt] mb-3">
                    <thead>
                      <tr>
                        <th className="border border-black px-1.5 py-1 text-center w-[20%] font-bold bg-white">
                          Jumlah Kategori
                        </th>
                        <th className="border border-black px-1.5 py-1 text-center w-[20%] font-bold bg-white">
                          Jenis Barang/Jasa
                        </th>
                        <th className="border border-black px-1.5 py-1 text-right w-[20%] font-bold bg-white">
                          Total Rencana (Rp)
                        </th>
                        <th className="border border-black px-1.5 py-1 text-right w-[20%] font-bold bg-white">
                          Total Realisasi (Rp)
                        </th>
                        <th className="border border-black px-1.5 py-1 text-right w-[20%] font-bold bg-white">
                          Total Sisa (Rp)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold">
                        <td className="border border-black px-1.5 py-1 text-center font-mono-num">
                          {visibleGroups.length}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-center font-mono-num">
                          {grandTotals.itemCount}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-right font-mono-num">
                          {formatAngkaId(grandTotals.totalRencana)}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-right font-mono-num">
                          {formatAngkaId(grandTotals.totalRealisasi)}
                        </td>
                        <td className="border border-black px-1.5 py-1 text-right font-mono-num">
                          {formatAngkaId(grandTotals.totalSisa)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Tables per Category */}
                  {visibleGroups.map((g, gIdx) => (
                    <div key={`print-${g.kategori}`} className="mb-3.5">
                      <div className="kategori-print-block-title flex items-baseline justify-between border border-black border-b-0 px-2 py-1 font-bold text-[8.2pt]">
                        <span>
                          {gIdx + 1}. {g.kategori} ({g.items.length} barang · {g.jadwalCount} jadwal)
                        </span>
                        <span className="font-mono-num text-[7.6pt]">
                          Serapan: {g.persen.toFixed(1)}%
                        </span>
                      </div>
                      <table className="kategori-print-table w-full table-fixed border-collapse border border-black text-[7pt]">
                        <thead>
                          <tr className="font-bold text-center bg-white">
                            <th className="border border-black px-0.5 py-1 w-[3%]">No</th>
                            <th className="border border-black px-1 py-1 w-[25%]">
                              Nama Barang / Jasa &amp; Kegiatan
                            </th>
                            <th className="border border-black px-1 py-1 w-[8%]">Bulan</th>
                            <th className="border border-black px-1 py-1 w-[10%]">Tgl Realisasi</th>
                            <th className="border border-black px-0.5 py-1 w-[7%]">Vol</th>
                            <th className="border border-black px-1 py-1 w-[10%]">Harga Satuan (Rp)</th>
                            <th className="border border-black px-1 py-1 w-[10%]">Rencana (Rp)</th>
                            <th className="border border-black px-1 py-1 w-[10%]">Realisasi (Rp)</th>
                            <th className="border border-black px-1 py-1 w-[10%]">Sisa (Rp)</th>
                            <th className="border border-black px-0.5 py-1 w-[7%]">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.items.length === 0 ? (
                            <tr>
                              <td
                                colSpan={10}
                                className="border border-black px-2 py-1.5 text-center italic"
                              >
                                Tidak ada item pada kategori ini.
                              </td>
                            </tr>
                          ) : (
                            g.items.map((it, idx) => (
                              <tr key={`p-${g.kategori}-${it.groupKey}`}>
                                <td className="border border-black px-0.5 py-1 text-center font-mono-num align-top">
                                  {idx + 1}
                                </td>
                                <td className="border border-black px-1 py-1 align-top leading-tight">
                                  <div className="font-semibold">{it.namaBarang}</div>
                                  {it.uraianCustom && it.uraianCustom !== it.namaBarang && (
                                    <div className="italic text-[6.5pt]">{it.uraianCustom}</div>
                                  )}
                                  <div className="text-[6.2pt] mt-0.5">
                                    {it.kodeAnggaran || it.kodeRekening}
                                    {it.uraianKegiatan ? ` · ${it.uraianKegiatan}` : ''}
                                  </div>
                                </td>
                                <td className="border border-black px-1 py-1 text-center align-top text-[6.4pt]">
                                  {formatMonthList(it.months)}
                                </td>
                                <td className="border border-black px-1 py-1 text-center align-top text-[6.2pt] leading-tight">
                                  {formatTanggalRealisasiList(it.tanggalRealisasiList)}
                                </td>
                                <td className="border border-black px-0.5 py-1 text-right font-mono-num align-top">
                                  {it.totalVol} {it.sat}
                                </td>
                                <td className="border border-black px-1 py-1 text-right font-mono-num align-top">
                                  {formatAngkaId(it.hargaSatuan)}
                                  {it.hargaMin !== it.hargaMax && (
                                    <div className="text-[5.5pt] italic">rata-rata</div>
                                  )}
                                </td>
                                <td className="border border-black px-1 py-1 text-right font-mono-num align-top">
                                  {formatAngkaId(it.totalRencana)}
                                </td>
                                <td className="border border-black px-1 py-1 text-right font-mono-num align-top">
                                  {formatAngkaId(it.totalRealisasi)}
                                </td>
                                <td className="border border-black px-1 py-1 text-right font-mono-num align-top">
                                  {formatAngkaId(it.totalSisa)}
                                </td>
                                <td className="border border-black px-0.5 py-1 text-center align-top text-[6.5pt] font-semibold">
                                  {it.status === 'SELESAI'
                                    ? 'Selesai'
                                    : it.status === 'SEBAGIAN'
                                    ? 'Sebagian'
                                    : 'Belum'}
                                </td>
                              </tr>
                            ))
                          )}
                          <tr className="font-bold">
                            <td colSpan={6} className="border border-black px-1.5 py-1 text-right">
                              Subtotal {g.kategori}
                            </td>
                            <td className="border border-black px-1 py-1 text-right font-mono-num">
                              {formatAngkaId(g.totalRencana)}
                            </td>
                            <td className="border border-black px-1 py-1 text-right font-mono-num">
                              {formatAngkaId(g.totalRealisasi)}
                            </td>
                            <td className="border border-black px-1 py-1 text-right font-mono-num">
                              {formatAngkaId(g.totalSisa)}
                            </td>
                            <td className="border border-black px-0.5 py-1 text-center font-mono-num">
                              {g.persen.toFixed(1)}%
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ))}

                  {/* Signatures */}
                  <div className="mt-6 grid grid-cols-2 gap-8 text-[8.2pt] text-center break-inside-avoid">
                    <div>
                      <div>Mengetahui,</div>
                      <div>Kepala Sekolah</div>
                      <div className="h-[52px]" />
                      <div className="font-bold underline">{school.nama_kepsek || '-'}</div>
                      <div>NIP. {school.nip_kepsek || '-'}</div>
                    </div>
                    <div>
                      <div>
                        {school.kecamatan ? `${school.kecamatan}, ` : ''}
                        {formatTanggalIndo(new Date().toISOString().slice(0, 10))}
                      </div>
                      <div>Bendahara BOS</div>
                      <div className="h-[52px]" />
                      <div className="font-bold underline">{school.nama_bendahara || '-'}</div>
                      <div>NIP. {school.nip_bendahara || '-'}</div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
