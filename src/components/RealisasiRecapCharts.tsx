import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Filter,
  PieChart as PieChartIcon,
  RotateCcw,
  Table2,
} from 'lucide-react';
import {
  REALISASI_KATEGORI_LIST,
  RealisasiKategori,
  RealisasiMonthlyLineRow,
  RealisasiTransaction,
  RealisasiVendor,
} from '../types/realisasi';
import { BudgetItem } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';
import { makeCategoryBadgeClass } from '../utils/realisasiCalc';

export interface RealisasiRecapChartsProps {
  sourceItems: BudgetItem[];
  monthlyRows: RealisasiMonthlyLineRow[];
  transactions: RealisasiTransaction[];
  vendors: RealisasiVendor[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

type GroupByDimension = 'KATEGORI' | 'VENDOR' | 'SNP' | 'PROGRAM';
type ChartViewMode = 'BAR' | 'PIE' | 'TABLE';
type PieMetric = 'REALISASI' | 'RENCANA';

interface RecapGroupRow {
  key: string;
  label: string;
  sublabel?: string;
  color: string;
  rencana: number;
  realisasi: number;
  sisa: number;
  persenSerapan: number;
  countRencana: number;
  countRealisasi: number;
}

const CHART_PALETTE = [
  '#059669', // emerald-600
  '#2563eb', // blue-600
  '#7c3aed', // violet-600
  '#d97706', // amber-600
  '#0891b2', // cyan-600
  '#e11d48', // rose-600
  '#4f46e5', // indigo-600
  '#ea580c', // orange-600
  '#0d9488', // teal-600
  '#c026d3', // fuchsia-600
  '#0284c7', // sky-600
  '#475569', // slate-600
];

const KATEGORI_COLOR_MAP: Record<string, string> = REALISASI_KATEGORI_LIST.reduce(
  (acc, k, idx) => {
    acc[k] = CHART_PALETTE[idx % CHART_PALETTE.length];
    return acc;
  },
  {} as Record<string, string>
);

const UNASSIGNED_VENDOR_LABEL = 'Tanpa Vendor / Lainnya';

function getItemMeta(
  itemId: string,
  itemMap: Map<string, BudgetItem>,
  fallbackKodeKegiatan?: string,
  fallbackUraian?: string
) {
  const item = itemMap.get(itemId);
  const snpCode = (item?.kode_program_snp || '').trim();
  const snpName = (item?.nama_snp || '').trim();
  const snpKey = snpCode || snpName || 'LAINNYA';
  const snpLabel = snpName || (snpCode ? `Standar ${snpCode}` : 'SNP Lainnya');

  const progCode = (item?.kode_kegiatan || fallbackKodeKegiatan || '').trim();
  const progName = (item?.uraian_kegiatan || fallbackUraian || '').trim();
  const progKey = progCode || progName || 'LAINNYA';
  const progLabel = progName || (progCode ? `Kegiatan ${progCode}` : 'Program Lainnya');

  return {
    snpKey,
    snpCode,
    snpLabel,
    progKey,
    progCode,
    progLabel,
  };
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function resolveEffectiveVendorName(
  tx: RealisasiTransaction,
  vendors: RealisasiVendor[]
): string {
  const canonicalByLower = new Map<string, string>();
  const nonSiplahNames: string[] = [];
  for (const v of vendors) {
    const nm = (v.nama || '').trim();
    if (!nm) continue;
    const low = nm.toLowerCase();
    if (!canonicalByLower.has(low)) {
      canonicalByLower.set(low, nm);
    }
    if (!low.includes('siplah')) {
      nonSiplahNames.push(nm);
    }
  }
  const canonicalize = (raw: string): string => {
    const clean = raw.trim();
    return canonicalByLower.get(clean.toLowerCase()) || clean;
  };

  // 1. Explicit SIPLah vendor selected from dropdown
  if (tx.siplahVendorNama && tx.siplahVendorNama.trim()) {
    return canonicalize(tx.siplahVendorNama);
  }

  // 2. Legacy SIPLah pattern inside keterangan: "Pembelanjaan SIPLah - PO: xxx - Nama Vendor"
  const ket = (tx.keterangan || '').trim();
  const m = ket.match(/Pembelanjaan SIPLah\s*-\s*PO:\s*[^-|]+\s*-\s*([^|]+)/i);
  if (m && m[1] && m[1].trim()) {
    return canonicalize(m[1]);
  }

  // 3. Fallback for SIPLah transactions whose keterangan mentions a registered non-SIPLah vendor
  const isSiplahTx =
    (tx.jenisTransaksi || '').toLowerCase().includes('siplah') ||
    (tx.vendorNama || '').toLowerCase().includes('siplah');
  if (isSiplahTx && ket && nonSiplahNames.length > 0) {
    const ketLower = ket.toLowerCase();
    const sorted = [...nonSiplahNames].sort((a, b) => b.length - a.length);
    for (const candidate of sorted) {
      if (candidate.length >= 3 && ketLower.includes(candidate.toLowerCase())) {
        return candidate;
      }
    }
  }

  // 4. Default to transaction vendorNama
  const rawVendor = (tx.vendorNama || '').trim();
  return rawVendor ? canonicalize(rawVendor) : UNASSIGNED_VENDOR_LABEL;
}

export const RealisasiRecapCharts: React.FC<RealisasiRecapChartsProps> = ({
  sourceItems,
  monthlyRows,
  transactions,
  vendors,
  expanded,
  onToggleExpanded,
}) => {
  const [groupBy, setGroupBy] = useState<GroupByDimension>('KATEGORI');
  const [chartMode, setChartMode] = useState<ChartViewMode>('BAR');
  const [pieMetric, setPieMetric] = useState<PieMetric>('REALISASI');
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [vendorFilter, setVendorFilter] = useState<string>('ALL');
  const [snpFilter, setSnpFilter] = useState<string>('ALL');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hideZeroRows, setHideZeroRows] = useState<boolean>(false);

  const itemMap = useMemo(() => {
    const map = new Map<string, BudgetItem>();
    for (const item of sourceItems) {
      map.set(item.id, item);
    }
    return map;
  }, [sourceItems]);

  // Unique filter options derived from live dataset
  const filterOptions = useMemo(() => {
    const vendorSet = new Set<string>();
    for (const v of vendors) {
      const name = (v.nama || '').trim();
      if (name) vendorSet.add(name);
    }
    for (const tx of transactions) {
      vendorSet.add(resolveEffectiveVendorName(tx, vendors));
    }

    const snpMap = new Map<string, { key: string; code: string; label: string }>();
    const progMap = new Map<
      string,
      { key: string; code: string; label: string; snpKey: string }
    >();

    for (const row of monthlyRows) {
      const meta = getItemMeta(row.itemId, itemMap, row.kodeKegiatan, row.uraianKegiatan);
      if (!snpMap.has(meta.snpKey)) {
        snpMap.set(meta.snpKey, {
          key: meta.snpKey,
          code: meta.snpCode,
          label: meta.snpLabel,
        });
      }
      if (!progMap.has(meta.progKey)) {
        progMap.set(meta.progKey, {
          key: meta.progKey,
          code: meta.progCode,
          label: meta.progLabel,
          snpKey: meta.snpKey,
        });
      }
    }

    for (const tx of transactions) {
      for (const ti of tx.items) {
        const meta = getItemMeta(ti.itemId, itemMap, undefined, ti.uraianKegiatan);
        if (!snpMap.has(meta.snpKey)) {
          snpMap.set(meta.snpKey, {
            key: meta.snpKey,
            code: meta.snpCode,
            label: meta.snpLabel,
          });
        }
        if (!progMap.has(meta.progKey)) {
          progMap.set(meta.progKey, {
            key: meta.progKey,
            code: meta.progCode,
            label: meta.progLabel,
            snpKey: meta.snpKey,
          });
        }
      }
    }

    const vendorList = Array.from(vendorSet).sort((a, b) => a.localeCompare(b, 'id'));
    const snpList = Array.from(snpMap.values()).sort((a, b) =>
      (a.code || a.label).localeCompare(b.code || b.label, 'id')
    );
    const progList = Array.from(progMap.values()).sort((a, b) =>
      (a.code || a.label).localeCompare(b.code || b.label, 'id')
    );

    return { vendorList, snpList, progList };
  }, [itemMap, monthlyRows, transactions, vendors]);

  // If SNP changes and selected program doesn't belong to that SNP, keep showing or allow user reset
  const filteredProgramOptions = useMemo(() => {
    if (snpFilter === 'ALL') return filterOptions.progList;
    return filterOptions.progList.filter((p) => p.snpKey === snpFilter);
  }, [filterOptions.progList, snpFilter]);

  const activeFilterCount =
    (kategoriFilter !== 'ALL' ? 1 : 0) +
    (vendorFilter !== 'ALL' ? 1 : 0) +
    (snpFilter !== 'ALL' ? 1 : 0) +
    (programFilter !== 'ALL' ? 1 : 0);

  const handleResetFilters = () => {
    setKategoriFilter('ALL');
    setVendorFilter('ALL');
    setSnpFilter('ALL');
    setProgramFilter('ALL');
    setHoveredKey(null);
  };

  // Filtered planned rows (Rencana doesn't have a vendor attribute before transaction)
  const filteredMonthlyRows = useMemo(() => {
    return monthlyRows.filter((row) => {
      if (kategoriFilter !== 'ALL' && row.kategori !== kategoriFilter) return false;
      const meta = getItemMeta(row.itemId, itemMap, row.kodeKegiatan, row.uraianKegiatan);
      if (snpFilter !== 'ALL' && meta.snpKey !== snpFilter) return false;
      if (programFilter !== 'ALL' && meta.progKey !== programFilter) return false;
      return true;
    });
  }, [monthlyRows, itemMap, kategoriFilter, snpFilter, programFilter]);

  // Filtered transaction line items (supports all 4 cross-filters including Vendor)
  const filteredTxItems = useMemo(() => {
    const rows: Array<{
      vendorName: string;
      txId: string;
      kategori: RealisasiKategori;
      snpKey: string;
      snpCode: string;
      snpLabel: string;
      progKey: string;
      progCode: string;
      progLabel: string;
      jumlahRealisasi: number;
    }> = [];

    for (const tx of transactions) {
      const vName = resolveEffectiveVendorName(tx, vendors);
      if (vendorFilter !== 'ALL' && vName !== vendorFilter) continue;

      for (const ti of tx.items) {
        if (kategoriFilter !== 'ALL' && ti.kategori !== kategoriFilter) continue;
        const meta = getItemMeta(ti.itemId, itemMap, undefined, ti.uraianKegiatan);
        if (snpFilter !== 'ALL' && meta.snpKey !== snpFilter) continue;
        if (programFilter !== 'ALL' && meta.progKey !== programFilter) continue;
        rows.push({
          vendorName: vName,
          txId: tx.id,
          kategori: ti.kategori,
          snpKey: meta.snpKey,
          snpCode: meta.snpCode,
          snpLabel: meta.snpLabel,
          progKey: meta.progKey,
          progCode: meta.progCode,
          progLabel: meta.progLabel,
          jumlahRealisasi: Number(ti.jumlahRealisasi) || 0,
        });
      }
    }
    return rows;
  }, [transactions, vendors, itemMap, kategoriFilter, vendorFilter, snpFilter, programFilter]);

  // Compute global (unfiltered) summary for collapsed header
  const overallTotals = useMemo(() => {
    const totalRencana = monthlyRows.reduce((s, r) => s + r.jumlahRencana, 0);
    const totalRealisasi = monthlyRows.reduce((s, r) => s + r.sudahRealisasi, 0);
    const persen = totalRencana > 0 ? (totalRealisasi / totalRencana) * 100 : 0;
    return { totalRencana, totalRealisasi, persen };
  }, [monthlyRows]);

  // Filtered totals for KPI strip
  const filteredTotals = useMemo(() => {
    const totalRencana = filteredMonthlyRows.reduce((s, r) => s + r.jumlahRencana, 0);
    const totalRealisasi = filteredTxItems.reduce((s, r) => s + r.jumlahRealisasi, 0);
    const totalSisa = Math.max(0, totalRencana - totalRealisasi);
    const persen = totalRencana > 0 ? (totalRealisasi / totalRencana) * 100 : 0;
    return { totalRencana, totalRealisasi, totalSisa, persen };
  }, [filteredMonthlyRows, filteredTxItems]);

  // Group aggregated data according to selected dimension
  const groupedRows = useMemo<RecapGroupRow[]>(() => {
    const bucket = new Map<
      string,
      {
        key: string;
        label: string;
        sublabel?: string;
        rencana: number;
        realisasi: number;
        countRencana: number;
        countRealisasi: number;
        txSet: Set<string>;
      }
    >();

    const ensureBucket = (key: string, label: string, sublabel?: string) => {
      let existing = bucket.get(key);
      if (!existing) {
        existing = {
          key,
          label,
          sublabel,
          rencana: 0,
          realisasi: 0,
          countRencana: 0,
          countRealisasi: 0,
          txSet: new Set<string>(),
        };
        bucket.set(key, existing);
      }
      return existing;
    };

    if (groupBy === 'KATEGORI') {
      // Seed all 12 categories so canonical order stays intact
      const seedCats =
        kategoriFilter === 'ALL'
          ? REALISASI_KATEGORI_LIST
          : REALISASI_KATEGORI_LIST.filter((k) => k === kategoriFilter);
      for (const k of seedCats) {
        ensureBucket(k, k);
      }
      for (const row of filteredMonthlyRows) {
        const b = ensureBucket(row.kategori, row.kategori);
        b.rencana += row.jumlahRencana;
        b.countRencana += 1;
      }
      for (const ti of filteredTxItems) {
        const b = ensureBucket(ti.kategori, ti.kategori);
        b.realisasi += ti.jumlahRealisasi;
        b.countRealisasi += 1;
        b.txSet.add(ti.txId);
      }
    } else if (groupBy === 'VENDOR') {
      for (const ti of filteredTxItems) {
        const b = ensureBucket(ti.vendorName, ti.vendorName);
        b.realisasi += ti.jumlahRealisasi;
        b.countRealisasi += 1;
        b.txSet.add(ti.txId);
      }
    } else if (groupBy === 'SNP') {
      for (const row of filteredMonthlyRows) {
        const meta = getItemMeta(row.itemId, itemMap, row.kodeKegiatan, row.uraianKegiatan);
        const b = ensureBucket(meta.snpKey, meta.snpLabel, meta.snpCode || undefined);
        b.rencana += row.jumlahRencana;
        b.countRencana += 1;
      }
      for (const ti of filteredTxItems) {
        const b = ensureBucket(ti.snpKey, ti.snpLabel, ti.snpCode || undefined);
        b.realisasi += ti.jumlahRealisasi;
        b.countRealisasi += 1;
        b.txSet.add(ti.txId);
      }
    } else {
      for (const row of filteredMonthlyRows) {
        const meta = getItemMeta(row.itemId, itemMap, row.kodeKegiatan, row.uraianKegiatan);
        const b = ensureBucket(meta.progKey, meta.progLabel, meta.progCode || undefined);
        b.rencana += row.jumlahRencana;
        b.countRencana += 1;
      }
      for (const ti of filteredTxItems) {
        const b = ensureBucket(ti.progKey, ti.progLabel, ti.progCode || undefined);
        b.realisasi += ti.jumlahRealisasi;
        b.countRealisasi += 1;
        b.txSet.add(ti.txId);
      }
    }

    const list: RecapGroupRow[] = Array.from(bucket.values()).map((b, idx) => {
      const sisa = Math.max(0, b.rencana - b.realisasi);
      const persenSerapan = b.rencana > 0 ? (b.realisasi / b.rencana) * 100 : 0;
      const color =
        groupBy === 'KATEGORI'
          ? KATEGORI_COLOR_MAP[b.key] || CHART_PALETTE[idx % CHART_PALETTE.length]
          : CHART_PALETTE[idx % CHART_PALETTE.length];
      return {
        key: b.key,
        label: b.label,
        sublabel: b.sublabel,
        color,
        rencana: b.rencana,
        realisasi: b.realisasi,
        sisa,
        persenSerapan,
        countRencana: b.countRencana,
        countRealisasi: groupBy === 'VENDOR' ? b.txSet.size : b.countRealisasi,
      };
    });

    if (groupBy === 'VENDOR') {
      list.sort((a, b) => b.realisasi - a.realisasi || a.label.localeCompare(b.label, 'id'));
    } else if (groupBy === 'SNP' || groupBy === 'PROGRAM') {
      list.sort((a, b) =>
        (a.sublabel || a.label).localeCompare(b.sublabel || b.label, 'id')
      );
    }

    // Reassign consistent palette colors in final sorted order for non-kategori groupings
    if (groupBy !== 'KATEGORI') {
      list.forEach((row, i) => {
        row.color = CHART_PALETTE[i % CHART_PALETTE.length];
      });
    }

    return list;
  }, [groupBy, kategoriFilter, filteredMonthlyRows, filteredTxItems, itemMap]);

  const visibleRows = useMemo(() => {
    if (!hideZeroRows) return groupedRows;
    if (groupBy === 'VENDOR') return groupedRows.filter((r) => r.realisasi > 0);
    return groupedRows.filter((r) => r.rencana > 0 || r.realisasi > 0);
  }, [groupedRows, hideZeroRows, groupBy]);

  const isVendorMode = groupBy === 'VENDOR';
  const effectivePieMetric: PieMetric = isVendorMode ? 'REALISASI' : pieMetric;
  const maxBarValue = useMemo(() => {
    let m = 0;
    for (const r of visibleRows) {
      if (isVendorMode) {
        if (r.realisasi > m) m = r.realisasi;
      } else {
        if (r.rencana > m) m = r.rencana;
        if (r.realisasi > m) m = r.realisasi;
      }
    }
    return m || 1;
  }, [visibleRows, isVendorMode]);

  // SVG Donut chart slices
  const pieData = useMemo(() => {
    const raw = groupedRows
      .map((r) => ({
        ...r,
        value: effectivePieMetric === 'REALISASI' ? r.realisasi : r.rencana,
      }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = raw.reduce((s, r) => s + r.value, 0);
    const radius = 86;
    const circumference = 2 * Math.PI * radius;
    const gap = raw.length > 1 ? 2 : 0;

    let cumulative = 0;
    const slices = raw.map((r) => {
      const fraction = total > 0 ? r.value / total : 0;
      const arcLength = Math.max(0, fraction * circumference - gap);
      const offset = -cumulative;
      cumulative += fraction * circumference;
      return {
        ...r,
        fraction,
        percent: fraction * 100,
        dashArray: `${arcLength} ${circumference}`,
        dashOffset: offset,
      };
    });

    return { slices, total, radius, circumference };
  }, [groupedRows, effectivePieMetric]);

  const activeHoveredSlice = useMemo(
    () => pieData.slices.find((s) => s.key === hoveredKey) || null,
    [pieData.slices, hoveredKey]
  );

  const dimensionTitle: Record<GroupByDimension, string> = {
    KATEGORI: 'Kategori Belanja (12 Kategori)',
    VENDOR: 'Vendor / Penerima',
    SNP: 'Jenis SNP',
    PROGRAM: 'Kode Program / Kegiatan',
  };

  const vendorRealisasiTotal = filteredTotals.totalRealisasi || 1;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={onToggleExpanded}
        aria-expanded={expanded}
        className={`w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors ${
          expanded ? 'border-b border-slate-200' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-sm font-semibold text-slate-900">
            Rekapitulasi Realisasi per {dimensionTitle[groupBy]}
          </h3>
          {activeFilterCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded">
              <Filter className="w-3 h-3" />
              {activeFilterCount} filter aktif
            </span>
          )}
          {!expanded && (
            <span className="text-xs text-slate-500 font-mono-num">
              Realisasi:{' '}
              <strong className="text-emerald-700">
                {formatRupiah(overallTotals.totalRealisasi)}
              </strong>{' '}
              / {formatRupiah(overallTotals.totalRencana)} ({overallTotals.persen.toFixed(1)}%)
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md shrink-0">
          {expanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Sembunyikan</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Tampilkan</span>
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div>
          {/* Toolbar: Group-by + Chart Mode */}
          <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            {/* Group-by Segmented Control */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Rekap:
              </span>
              <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-200/70 rounded-lg">
                {(
                  [
                    { id: 'KATEGORI', label: 'Kategori Belanja' },
                    { id: 'VENDOR', label: 'Vendor' },
                    { id: 'SNP', label: 'Jenis SNP' },
                    { id: 'PROGRAM', label: 'Kode Program' },
                  ] as const
                ).map((opt) => {
                  const active = groupBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setGroupBy(opt.id);
                        setHoveredKey(null);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart Mode Toggle */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setChartMode('BAR')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    chartMode === 'BAR'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Bar Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('PIE')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    chartMode === 'PIE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PieChartIcon className="w-3.5 h-3.5" />
                  <span>Pie Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('TABLE')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    chartMode === 'TABLE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Tabel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="px-5 py-3 border-b border-slate-200 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Filter Kategori */}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Filter Kategori Belanja
                </label>
                <select
                  value={kategoriFilter}
                  onChange={(e) => setKategoriFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="ALL">Semua Kategori (12)</option>
                  {REALISASI_KATEGORI_LIST.map((kat) => (
                    <option key={kat} value={kat}>
                      {kat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter Vendor */}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Filter Vendor / Penerima
                </label>
                <select
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="ALL">
                    Semua Vendor ({filterOptions.vendorList.length})
                  </option>
                  {filterOptions.vendorList.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter Jenis SNP */}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Filter Jenis SNP
                </label>
                <select
                  value={snpFilter}
                  onChange={(e) => {
                    const nextSnp = e.target.value;
                    setSnpFilter(nextSnp);
                    if (
                      nextSnp !== 'ALL' &&
                      programFilter !== 'ALL' &&
                      !filterOptions.progList.some(
                        (p) => p.key === programFilter && p.snpKey === nextSnp
                      )
                    ) {
                      setProgramFilter('ALL');
                    }
                  }}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="ALL">
                    Semua Jenis SNP ({filterOptions.snpList.length})
                  </option>
                  {filterOptions.snpList.map((snp) => (
                    <option key={snp.key} value={snp.key}>
                      {snp.code ? `${snp.code} ` : ''}
                      {truncateText(snp.label, 42)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter Kode Program */}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-slate-500">
                  Filter Kode Program / Kegiatan
                </label>
                <select
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="ALL">
                    Semua Kode Program ({filteredProgramOptions.length})
                  </option>
                  {filteredProgramOptions.map((prog) => (
                    <option key={prog.key} value={prog.key}>
                      {prog.code ? `${prog.code} ` : ''}
                      {truncateText(prog.label, 42)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Active Filter Info + Quick Controls */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-slate-600">
                  <input
                    type="checkbox"
                    checked={hideZeroRows}
                    onChange={(e) => setHideZeroRows(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Sembunyikan baris Rp 0</span>
                </label>
                {vendorFilter !== 'ALL' && (
                  <span className="text-amber-700">
                    Realisasi difilter vendor: <strong>{vendorFilter}</strong> · Rencana RKAS tidak terikat vendor.
                  </span>
                )}
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/40">
            <div className="px-5 py-3">
              <div className="text-[11px] font-medium text-slate-500">
                {vendorFilter !== 'ALL' ? 'Rencana (Tanpa Filter Vendor)' : 'Total Rencana RKAS'}
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900 font-mono-num">
                {formatRupiah(filteredTotals.totalRencana)}
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="text-[11px] font-medium text-slate-500">Total Realisasi</div>
              <div className="mt-0.5 text-sm font-semibold text-emerald-700 font-mono-num">
                {formatRupiah(filteredTotals.totalRealisasi)}
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="text-[11px] font-medium text-slate-500">Sisa Anggaran</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-800 font-mono-num">
                {formatRupiah(filteredTotals.totalSisa)}
              </div>
            </div>
            <div className="px-5 py-3">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>% Serapan</span>
                <span className="font-mono-num text-slate-800 font-semibold">
                  {filteredTotals.persen.toFixed(1)}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, filteredTotals.persen)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Chart / Table Body */}
          <div className="p-5">
            {visibleRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <p className="font-medium text-slate-700">
                  Tidak ada data untuk kombinasi filter ini.
                </p>
                <p className="mt-1">
                  {groupBy === 'VENDOR'
                    ? 'Belum ada transaksi realisasi yang cocok dengan filter aktif.'
                    : 'Coba ubah filter atau matikan opsi "Sembunyikan baris Rp 0".'}
                </p>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Semua Filter</span>
                  </button>
                )}
              </div>
            ) : chartMode === 'BAR' ? (
              <div className="space-y-3">
                {/* Bar Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1 text-[11px] text-slate-600">
                  <div className="flex flex-wrap items-center gap-4">
                    {!isVendorMode && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3 h-2.5 rounded-xs bg-blue-200 border border-blue-300 inline-block" />
                        <span>Rencana RKAS</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                      <span>Realisasi</span>
                    </span>
                  </div>
                  <span className="font-mono-num text-slate-500">
                    Menampilkan {visibleRows.length} kelompok
                  </span>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {visibleRows.map((row) => {
                    const rencanaWidth = isVendorMode
                      ? 0
                      : Math.max(0, (row.rencana / maxBarValue) * 100);
                    const realisasiWidth = Math.max(0, (row.realisasi / maxBarValue) * 100);
                    const sharePct = isVendorMode
                      ? (row.realisasi / vendorRealisasiTotal) * 100
                      : row.persenSerapan;
                    const isHovered = hoveredKey === row.key;

                    return (
                      <div
                        key={row.key}
                        onMouseEnter={() => setHoveredKey(row.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        className={`px-4 py-3 transition-colors ${
                          isHovered ? 'bg-slate-50' : 'bg-white'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                          {/* Label Column */}
                          <div className="sm:w-64 shrink-0 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: row.color }}
                              />
                              <span
                                className="text-xs font-medium text-slate-800 truncate"
                                title={
                                  row.sublabel
                                    ? `${row.sublabel} ${row.label}`
                                    : row.label
                                }
                              >
                                {row.label}
                              </span>
                            </div>
                            <div className="pl-4.5 mt-0.5 text-[11px] text-slate-500 flex items-center gap-1.5 font-mono-num">
                              {row.sublabel && <span>{row.sublabel}</span>}
                              {row.sublabel && <span>·</span>}
                              <span>
                                {isVendorMode
                                  ? `${row.countRealisasi} transaksi`
                                  : `${row.countRencana} jadwal`}
                              </span>
                            </div>
                          </div>

                          {/* Bars Column */}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            {!isVendorMode && (
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-blue-300 rounded-full transition-all duration-300"
                                    style={{ width: `${rencanaWidth}%` }}
                                  />
                                </div>
                                <span className="w-28 text-right font-mono-num text-[11px] text-slate-600 shrink-0">
                                  {formatRupiah(row.rencana)}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${realisasiWidth}%`,
                                    backgroundColor: isVendorMode ? row.color : '#059669',
                                  }}
                                />
                              </div>
                              <span className="w-28 text-right font-mono-num text-[11px] font-semibold text-emerald-700 shrink-0">
                                {formatRupiah(row.realisasi)}
                              </span>
                            </div>
                          </div>

                          {/* Percentage Column */}
                          <div className="sm:w-20 text-right shrink-0">
                            <div className="font-mono-num text-xs font-semibold text-slate-800">
                              {sharePct.toFixed(1)}%
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {isVendorMode ? 'kontribusi' : 'serapan'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : chartMode === 'PIE' ? (
              <div className="space-y-4">
                {/* Pie metric switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Proporsi berdasarkan:
                    </span>
                    <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setPieMetric('REALISASI')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                          effectivePieMetric === 'REALISASI'
                            ? 'bg-white text-emerald-700 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Realisasi
                      </button>
                      {!isVendorMode && (
                        <button
                          type="button"
                          onClick={() => setPieMetric('RENCANA')}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                            effectivePieMetric === 'RENCANA'
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Rencana RKAS
                        </button>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono-num">
                    {pieData.slices.length} segmen aktif
                  </span>
                </div>

                {pieData.total === 0 ? (
                  <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <PieChartIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-medium text-slate-700">
                      Belum ada nominal {effectivePieMetric === 'REALISASI' ? 'realisasi' : 'rencana'} pada filter ini.
                    </p>
                    {!isVendorMode && effectivePieMetric === 'REALISASI' && (
                      <button
                        type="button"
                        onClick={() => setPieMetric('RENCANA')}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
                      >
                        <span>Lihat Proporsi Rencana RKAS</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                    {/* Donut SVG */}
                    <div className="lg:col-span-5 flex flex-col items-center justify-center">
                      <div className="relative w-64 h-64">
                        <svg
                          viewBox="0 0 240 240"
                          className="w-full h-full -rotate-90"
                          role="img"
                          aria-label={`Pie chart ${effectivePieMetric} per ${dimensionTitle[groupBy]}`}
                        >
                          <circle
                            cx="120"
                            cy="120"
                            r={pieData.radius}
                            fill="none"
                            stroke="#f1f5f9"
                            strokeWidth="36"
                          />
                          {pieData.slices.map((slice) => {
                            const isActive = hoveredKey === slice.key;
                            const isDimmed = hoveredKey !== null && !isActive;
                            return (
                              <circle
                                key={slice.key}
                                cx="120"
                                cy="120"
                                r={pieData.radius}
                                fill="none"
                                stroke={slice.color}
                                strokeWidth={isActive ? 42 : 36}
                                strokeDasharray={slice.dashArray}
                                strokeDashoffset={slice.dashOffset}
                                className="cursor-pointer transition-all duration-200"
                                style={{ opacity: isDimmed ? 0.35 : 1 }}
                                onMouseEnter={() => setHoveredKey(slice.key)}
                                onMouseLeave={() => setHoveredKey(null)}
                              />
                            );
                          })}
                        </svg>
                        {/* Center readout */}
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 line-clamp-2">
                            {activeHoveredSlice
                              ? activeHoveredSlice.sublabel || activeHoveredSlice.label
                              : effectivePieMetric === 'REALISASI'
                              ? 'Total Realisasi'
                              : 'Total Rencana'}
                          </span>
                          <span className="mt-1 text-sm font-bold text-slate-900 font-mono-num">
                            {formatRupiah(
                              activeHoveredSlice ? activeHoveredSlice.value : pieData.total
                            )}
                          </span>
                          <span className="mt-0.5 text-[11px] font-medium font-mono-num text-emerald-700">
                            {activeHoveredSlice
                              ? `${activeHoveredSlice.percent.toFixed(1)}%`
                              : '100.0%'}
                          </span>
                        </div>
                      </div>
                      {activeHoveredSlice && (
                        <p className="mt-2 max-w-xs text-center text-[11px] text-slate-600 line-clamp-2">
                          {activeHoveredSlice.label}
                        </p>
                      )}
                    </div>

                    {/* Interactive Legend */}
                    <div className="lg:col-span-7 border border-slate-200 rounded-lg overflow-hidden">
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {pieData.slices.map((slice) => {
                          const isActive = hoveredKey === slice.key;
                          return (
                            <div
                              key={slice.key}
                              onMouseEnter={() => setHoveredKey(slice.key)}
                              onMouseLeave={() => setHoveredKey(null)}
                              className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                isActive ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-xs shrink-0"
                                  style={{ backgroundColor: slice.color }}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-800 truncate">
                                    {slice.label}
                                  </div>
                                  {slice.sublabel && (
                                    <div className="text-[10px] font-mono-num text-slate-500">
                                      {slice.sublabel}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="text-right shrink-0 font-mono-num">
                                <div className="text-xs font-semibold text-slate-900">
                                  {formatRupiah(slice.value)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {slice.percent.toFixed(1)}%
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* TABLE VIEW */
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-semibold">
                        {groupBy === 'KATEGORI'
                          ? 'Kategori Belanja'
                          : groupBy === 'VENDOR'
                          ? 'Nama Vendor / Penerima'
                          : groupBy === 'SNP'
                          ? 'Jenis SNP'
                          : 'Kode Program / Kegiatan'}
                      </th>
                      <th className="px-3 py-2.5 text-center font-semibold w-[70px]">
                        {isVendorMode ? 'Tx' : 'Jadwal'}
                      </th>
                      {!isVendorMode && (
                        <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                          Rencana (Rp)
                        </th>
                      )}
                      <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                        Realisasi (Rp)
                      </th>
                      {!isVendorMode && (
                        <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                          Sisa (Rp)
                        </th>
                      )}
                      <th className="px-4 py-2.5 text-right font-semibold w-[140px]">
                        {isVendorMode ? '% Kontribusi' : '% Serapan'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.map((row) => {
                      const pct = isVendorMode
                        ? (row.realisasi / vendorRealisasiTotal) * 100
                        : row.persenSerapan;
                      return (
                        <tr key={row.key} className="hover:bg-slate-50">
                          <td className="px-4 py-2">
                            {groupBy === 'KATEGORI' ? (
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded border ${makeCategoryBadgeClass(
                                  row.key as RealisasiKategori
                                )}`}
                              >
                                {row.label}
                              </span>
                            ) : (
                              <div className="flex items-start gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                                  style={{ backgroundColor: row.color }}
                                />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800">{row.label}</div>
                                  {row.sublabel && (
                                    <div className="text-[11px] font-mono-num text-slate-500">
                                      {row.sublabel}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center font-mono-num text-slate-600">
                            {isVendorMode ? row.countRealisasi : row.countRencana}
                          </td>
                          {!isVendorMode && (
                            <td className="px-4 py-2 text-right font-mono-num text-slate-800 whitespace-nowrap">
                              {formatRupiah(row.rencana)}
                            </td>
                          )}
                          <td className="px-4 py-2 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                            {formatRupiah(row.realisasi)}
                          </td>
                          {!isVendorMode && (
                            <td className="px-4 py-2 text-right font-mono-num text-slate-700 whitespace-nowrap">
                              {formatRupiah(row.sisa)}
                            </td>
                          )}
                          <td className="px-4 py-2 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-14 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.min(100, pct)}%`,
                                    backgroundColor: isVendorMode ? row.color : '#059669',
                                  }}
                                />
                              </div>
                              <span className="font-mono-num text-[11px] w-11 text-right text-slate-700">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                      <td className="px-4 py-2.5">Total Keseluruhan</td>
                      <td className="px-3 py-2.5 text-center font-mono-num">
                        {isVendorMode
                          ? new Set(filteredTxItems.map((t) => t.txId)).size
                          : filteredMonthlyRows.length}
                      </td>
                      {!isVendorMode && (
                        <td className="px-4 py-2.5 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(filteredTotals.totalRencana)}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right font-mono-num text-emerald-800 whitespace-nowrap">
                        {formatRupiah(filteredTotals.totalRealisasi)}
                      </td>
                      {!isVendorMode && (
                        <td className="px-4 py-2.5 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(filteredTotals.totalSisa)}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {isVendorMode ? '100.0%' : `${filteredTotals.persen.toFixed(1)}%`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
