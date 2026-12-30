import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Search,
} from 'lucide-react';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeMonthlyItemDetails,
  computeMonthlyRecap,
  computeMonthlyRecapBySnp,
  computeRecapByJenisBelanja,
  computeRecapByKegiatan,
  computeRecapByKodeAnggaran,
  computeRecapBySnp,
  formatNumber,
  formatRupiah,
} from '../utils/rkasMath';
import { exportMonthlyRecapToExcel } from '../utils/exportExcel';

interface RecapViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  activeSumberDana: string;
}

type RecapMainTab = 'ALL' | 'MONTHLY' | 'KEGIATAN' | 'DIMENSION';
type MonthlySubTab = 'SUMMARY' | 'SNP_MATRIX' | 'MONTH_DETAIL';
type KegiatanViewMode = 'HIERARCHY' | 'FLAT';

export const RecapView: React.FC<RecapViewProps> = ({
  school,
  items,
  activeSumberDana,
}) => {
  const [mainTab, setMainTab] = useState<RecapMainTab>('ALL');
  const [monthlySubTab, setMonthlySubTab] = useState<MonthlySubTab>('SUMMARY');
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [exportingMonthly, setExportingMonthly] = useState(false);
  const [kegiatanViewMode, setKegiatanViewMode] = useState<KegiatanViewMode>('HIERARCHY');
  const [kegiatanSearch, setKegiatanSearch] = useState<string>('');

  const scopedItems = useMemo(
    () =>
      activeSumberDana === 'ALL'
        ? items
        : items.filter((i) => i.sumber_dana === activeSumberDana),
    [items, activeSumberDana]
  );

  const { totalPagu, paguT1, paguT2 } = useMemo(() => {
    const sources = school.sumber_dana_list || [];
    if (activeSumberDana === 'ALL') {
      if (sources.length > 0) {
        const t1 = sources.reduce((acc, s) => acc + (Number(s.pagu_tahap_1) || 0), 0);
        const t2 = sources.reduce((acc, s) => acc + (Number(s.pagu_tahap_2) || 0), 0);
        return { totalPagu: t1 + t2, paguT1: t1, paguT2: t2 };
      }
      return {
        totalPagu: school.pagu_tahap_1 + school.pagu_tahap_2,
        paguT1: school.pagu_tahap_1,
        paguT2: school.pagu_tahap_2,
      };
    }
    const found = sources.find((s) => s.kode === activeSumberDana);
    const t1 = found ? Number(found.pagu_tahap_1) || 0 : school.pagu_tahap_1;
    const t2 = found ? Number(found.pagu_tahap_2) || 0 : school.pagu_tahap_2;
    return { totalPagu: t1 + t2, paguT1: t1, paguT2: t2 };
  }, [school, activeSumberDana]);

  const bySnp = useMemo(
    () => computeRecapBySnp(scopedItems, totalPagu),
    [scopedItems, totalPagu]
  );
  const byJenis = useMemo(
    () => computeRecapByJenisBelanja(scopedItems, totalPagu),
    [scopedItems, totalPagu]
  );
  const byKodeAnggaran = useMemo(
    () => computeRecapByKodeAnggaran(scopedItems),
    [scopedItems]
  );
  const byKegiatan = useMemo(
    () => computeRecapByKegiatan(scopedItems, totalPagu),
    [scopedItems, totalPagu]
  );
  const filteredKegiatan = useMemo(() => {
    const q = kegiatanSearch.trim().toLowerCase();
    if (!q) return byKegiatan;
    return byKegiatan.filter(
      (r) =>
        r.kode_kegiatan.toLowerCase().includes(q) ||
        r.uraian_kegiatan.toLowerCase().includes(q) ||
        r.kode_komponen.toLowerCase().includes(q) ||
        r.nama_komponen.toLowerCase().includes(q) ||
        r.kode_program_snp.toLowerCase().includes(q) ||
        r.nama_snp.toLowerCase().includes(q)
    );
  }, [byKegiatan, kegiatanSearch]);

  const kegiatanHierarchy = useMemo(() => {
    const progMap = new Map<
      string,
      {
        kode_program_snp: string;
        nama_snp: string;
        item_count: number;
        tahap_1: number;
        tahap_2: number;
        total: number;
        komponenMap: Map<
          string,
          {
            kode_komponen: string;
            nama_komponen: string;
            item_count: number;
            tahap_1: number;
            tahap_2: number;
            total: number;
            rows: typeof filteredKegiatan;
          }
        >;
      }
    >();

    for (const r of filteredKegiatan) {
      const pKey = r.kode_program_snp || '-';
      let p = progMap.get(pKey);
      if (!p) {
        p = {
          kode_program_snp: pKey,
          nama_snp: r.nama_snp || '-',
          item_count: 0,
          tahap_1: 0,
          tahap_2: 0,
          total: 0,
          komponenMap: new Map(),
        };
        progMap.set(pKey, p);
      }
      p.item_count += r.item_count;
      p.tahap_1 += r.tahap_1;
      p.tahap_2 += r.tahap_2;
      p.total += r.total;

      const kKey = r.kode_komponen || '-';
      let k = p.komponenMap.get(kKey);
      if (!k) {
        k = {
          kode_komponen: kKey,
          nama_komponen: r.nama_komponen || '-',
          item_count: 0,
          tahap_1: 0,
          tahap_2: 0,
          total: 0,
          rows: [],
        };
        p.komponenMap.set(kKey, k);
      }
      k.item_count += r.item_count;
      k.tahap_1 += r.tahap_1;
      k.tahap_2 += r.tahap_2;
      k.total += r.total;
      k.rows.push(r);
    }

    return Array.from(progMap.values())
      .sort((a, b) => a.kode_program_snp.localeCompare(b.kode_program_snp))
      .map((p) => ({
        ...p,
        komponens: Array.from(p.komponenMap.values()).sort((a, b) =>
          a.kode_komponen.localeCompare(b.kode_komponen)
        ),
      }));
  }, [filteredKegiatan]);

  const kegiatanTotals = useMemo(
    () => ({
      item_count: filteredKegiatan.reduce((a, b) => a + b.item_count, 0),
      tahap_1: filteredKegiatan.reduce((a, b) => a + b.tahap_1, 0),
      tahap_2: filteredKegiatan.reduce((a, b) => a + b.tahap_2, 0),
      total: filteredKegiatan.reduce((a, b) => a + b.total, 0),
      persen_pagu:
        totalPagu > 0
          ? (filteredKegiatan.reduce((a, b) => a + b.total, 0) / totalPagu) * 100
          : 0,
    }),
    [filteredKegiatan, totalPagu]
  );

  const monthlyRows = useMemo(
    () => computeMonthlyRecap(scopedItems),
    [scopedItems]
  );
  const monthlySnpRows = useMemo(
    () => computeMonthlyRecapBySnp(scopedItems),
    [scopedItems]
  );
  const selectedMonthDetails = useMemo(
    () => computeMonthlyItemDetails(scopedItems, selectedMonth),
    [scopedItems, selectedMonth]
  );

  const monthlyTotals = useMemo(() => {
    const t1Rows = monthlyRows.slice(0, 6);
    const t2Rows = monthlyRows.slice(6, 12);
    const sumCols = (rows: typeof monthlyRows) => ({
      pegawai: rows.reduce((a, b) => a + b.pegawai, 0),
      barjas: rows.reduce((a, b) => a + b.barjas, 0),
      modal: rows.reduce((a, b) => a + b.modal, 0),
      total: rows.reduce((a, b) => a + b.total, 0),
    });
    const t1 = sumCols(t1Rows);
    const t2 = sumCols(t2Rows);
    const all = sumCols(monthlyRows);
    const maxMonthTotal = Math.max(1, ...monthlyRows.map((r) => r.total));
    const peakMonth = monthlyRows.reduce(
      (best, cur) => (cur.total > best.total ? cur : best),
      monthlyRows[0]
    );
    return { t1, t2, all, maxMonthTotal, peakMonth };
  }, [monthlyRows]);

  const honorRow = byJenis.find((j) => j.kelompok === '5.1.01');
  const honorOverLimit = honorRow && honorRow.persen_pagu > 50;

  const handleExportMonthly = async () => {
    setExportingMonthly(true);
    try {
      await exportMonthlyRecapToExcel(school, items, activeSumberDana);
    } finally {
      setExportingMonthly(false);
    }
  };

  const showMonthly = mainTab === 'ALL' || mainTab === 'MONTHLY';
  const showKegiatan = mainTab === 'ALL' || mainTab === 'KEGIATAN';
  const showDimension = mainTab === 'ALL' || mainTab === 'DIMENSION';

  return (
    <div className="p-3.5 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* Header & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Rekapitulasi & Rekap Bulanan RKAS
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ringkasan rencana penarikan dana per bulan (Januari–Desember), Standar Nasional Pendidikan (SNP), Kode Program Kegiatan, Jenis Belanja, dan Kode Anggaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'ALL', label: 'Semua Rekap' },
              { id: 'MONTHLY', label: 'Rekap Bulanan' },
              { id: 'KEGIATAN', label: 'Per Kode Kegiatan' },
              { id: 'DIMENSION', label: 'Jenis, SNP & Kode' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMainTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mainTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={exportingMonthly || scopedItems.length === 0}
            onClick={handleExportMonthly}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>
              {exportingMonthly ? 'Menyiapkan Excel...' : 'Ekspor Rekap Bulanan (.xlsx)'}
            </span>
          </button>
        </div>
      </div>

      {/* SECTION: REKAP BULANAN (JANUARI - DESEMBER) */}
      {showMonthly && (
        <div className="space-y-4">
          {/* KPI Strip: Tahap 1, Tahap 2, Rata-rata / Puncak Bulanan */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Rencana Belanja (Jan–Des)</div>
              <div className="text-lg font-semibold font-mono-num text-slate-900 mt-1">
                {formatRupiah(monthlyTotals.all.total)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                Rata-rata/bln {formatRupiah(monthlyTotals.all.total / 12)} · Puncak{' '}
                {monthlyTotals.peakMonth?.namaBulan || '-'} (
                {formatRupiah(monthlyTotals.peakMonth?.total || 0)})
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Realisasi Rencana Tahap 1 (Jan–Jun)</div>
              <div className="text-lg font-semibold font-mono-num text-blue-950 mt-1">
                {formatRupiah(monthlyTotals.t1.total)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                Pagu T1: {formatRupiah(paguT1)} · Sisa:{' '}
                <span
                  className={
                    paguT1 - monthlyTotals.t1.total < 0
                      ? 'text-red-700 font-semibold'
                      : 'text-slate-700'
                  }
                >
                  {formatRupiah(paguT1 - monthlyTotals.t1.total)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Realisasi Rencana Tahap 2 (Jul–Des)</div>
              <div className="text-lg font-semibold font-mono-num text-emerald-900 mt-1">
                {formatRupiah(monthlyTotals.t2.total)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                Pagu T2: {formatRupiah(paguT2)} · Sisa:{' '}
                <span
                  className={
                    paguT2 - monthlyTotals.t2.total < 0
                      ? 'text-red-700 font-semibold'
                      : 'text-slate-700'
                  }
                >
                  {formatRupiah(paguT2 - monthlyTotals.t2.total)}
                </span>
              </div>
            </div>
          </div>

          {/* Card Utama Rekap Bulanan */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-900 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Rekapitulasi Belanja Bulanan (Januari – Desember)
                </h3>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full overflow-x-auto touch-scroll-x">
                {([
                  { id: 'SUMMARY', label: 'Ringkasan 12 Bulan' },
                  { id: 'SNP_MATRIX', label: 'Matriks SNP × Bulan' },
                  { id: 'MONTH_DETAIL', label: `Rincian ${MONTH_NAMES[selectedMonth - 1]}` },
                ] as const).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setMonthlySubTab(sub.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      monthlySubTab === sub.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grafik Batang Distribusi 12 Bulan (Interactive Selector) */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/50">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-medium text-slate-700">
                  Proporsi Penarikan Dana Bulanan (klik bulan untuk lihat rincian item)
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-sm bg-blue-900 inline-block shrink-0" />
                    Tahap 1 (Jan–Jun)
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700 inline-block shrink-0" />
                    Tahap 2 (Jul–Des)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end">
                {monthlyRows.map((mRow) => {
                  const pct =
                    monthlyTotals.all.total > 0
                      ? (mRow.total / monthlyTotals.maxMonthTotal) * 100
                      : 0;
                  const barHeight = mRow.total > 0 ? Math.max(8, Math.round(pct * 0.64)) : 2;
                  const isActive =
                    monthlySubTab === 'MONTH_DETAIL' && selectedMonth === mRow.bulan;
                  return (
                    <button
                      key={mRow.bulan}
                      type="button"
                      onClick={() => {
                        setSelectedMonth(mRow.bulan);
                        setMonthlySubTab('MONTH_DETAIL');
                      }}
                      title={`${mRow.namaBulan}: ${formatRupiah(mRow.total)} (${mRow.activeItemCount} item)`}
                      className={`group flex flex-col items-center p-1.5 rounded-lg border transition-colors ${
                        isActive
                          ? 'bg-white border-blue-900'
                          : 'border-transparent hover:bg-white hover:border-slate-200'
                      }`}
                    >
                      <div className="h-16 w-full flex items-end justify-center">
                        <div
                          className={`w-full max-w-[26px] rounded-t transition-opacity ${
                            mRow.total === 0
                              ? 'bg-slate-200'
                              : mRow.tahap === 1
                              ? 'bg-blue-900 group-hover:opacity-85'
                              : 'bg-emerald-700 group-hover:opacity-85'
                          }`}
                          style={{ height: `${barHeight}px` }}
                        />
                      </div>
                      <span className="mt-1.5 text-[11px] font-medium text-slate-700">
                        {MONTH_SHORT[mRow.bulan - 1]}
                      </span>
                      <span className="text-[10px] font-mono-num text-slate-500 truncate max-w-full">
                        {mRow.total >= 1000000
                          ? `${(mRow.total / 1000000).toFixed(1)}jt`
                          : mRow.total > 0
                          ? `${Math.round(mRow.total / 1000)}rb`
                          : '0'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sub-tab 1: Ringkasan 12 Bulan */}
            {monthlySubTab === 'SUMMARY' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-semibold">Bulan</th>
                      <th className="px-3 py-2.5 text-center font-semibold">Tahap</th>
                      <th className="px-3 py-2.5 text-center font-semibold">Item Aktif</th>
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Pegawai (5.1.01)
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Barang & Jasa (5.1.02)
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Belanja Modal (5.2)
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold">Total Bulan Ini</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Akumulasi Tahunan</th>
                      <th className="px-3 py-2.5 text-center font-semibold">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyRows.map((mRow) => (
                      <React.Fragment key={mRow.bulan}>
                        <tr className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                            {mRow.namaBulan}
                          </td>
                          <td className="px-3 py-2.5 text-center text-slate-600 whitespace-nowrap">
                            Tahap {mRow.tahap}
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono-num text-slate-600">
                            {mRow.activeItemCount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                            {formatRupiah(mRow.pegawai)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                            {formatRupiah(mRow.barjas)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                            {formatRupiah(mRow.modal)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                            {formatRupiah(mRow.total)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-600">
                            {formatRupiah(mRow.akumulasiTahunan)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMonth(mRow.bulan);
                                setMonthlySubTab('MONTH_DETAIL');
                              }}
                              className="px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-50 rounded transition-colors whitespace-nowrap"
                            >
                              Lihat Item
                            </button>
                          </td>
                        </tr>

                        {mRow.bulan === 6 && (
                          <tr className="bg-blue-50/70 font-semibold text-blue-950 border-t border-b border-blue-200">
                            <td className="px-4 py-2.5" colSpan={3}>
                              Subtotal Tahap 1 (Januari – Juni)
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t1.pegawai)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t1.barjas)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t1.modal)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t1.total)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {totalPagu > 0
                                ? `${((monthlyTotals.t1.total / totalPagu) * 100).toFixed(1)}% Pagu`
                                : '-'}
                            </td>
                            <td />
                          </tr>
                        )}

                        {mRow.bulan === 12 && (
                          <tr className="bg-emerald-50/70 font-semibold text-emerald-950 border-t border-b border-emerald-200">
                            <td className="px-4 py-2.5" colSpan={3}>
                              Subtotal Tahap 2 (Juli – Desember)
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t2.pegawai)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t2.barjas)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t2.modal)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {formatRupiah(monthlyTotals.t2.total)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono-num">
                              {totalPagu > 0
                                ? `${((monthlyTotals.t2.total / totalPagu) * 100).toFixed(1)}% Pagu`
                                : '-'}
                            </td>
                            <td />
                          </tr>
                        )}
                      </React.Fragment>
                    ))}

                    <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                      <td className="px-4 py-3" colSpan={3}>
                        Total Keseluruhan Tahunan (Januari – Desember)
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {formatRupiah(monthlyTotals.all.pegawai)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {formatRupiah(monthlyTotals.all.barjas)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {formatRupiah(monthlyTotals.all.modal)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {formatRupiah(monthlyTotals.all.total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num">
                        {totalPagu > 0
                          ? `${((monthlyTotals.all.total / totalPagu) * 100).toFixed(1)}% Pagu`
                          : '-'}
                      </td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-tab 2: Matriks SNP × 12 Bulan */}
            {monthlySubTab === 'SNP_MATRIX' && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5 text-left font-semibold border-r border-slate-200 min-w-[220px]">
                        Standar Nasional Pendidikan (SNP)
                      </th>
                      {MONTH_SHORT.map((mName, idx) => (
                        <th
                          key={mName}
                          className={`px-3 py-2.5 text-right font-semibold whitespace-nowrap ${
                            idx < 6 ? 'text-blue-950' : 'text-emerald-950'
                          }`}
                        >
                          {mName}
                        </th>
                      ))}
                      <th className="px-3 py-2.5 text-right font-semibold border-l border-slate-200 whitespace-nowrap">
                        Tahap 1
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                        Tahap 2
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                        Total Tahunan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlySnpRows.map((row) => (
                      <tr key={row.kode_program_snp} className="hover:bg-slate-50">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-200">
                          <span className="font-mono-num font-semibold text-blue-900 mr-1.5">
                            {row.kode_program_snp}
                          </span>
                          <span className="text-slate-900 font-medium">{row.nama_snp}</span>
                        </td>
                        {row.months.map((val, mIdx) => (
                          <td
                            key={mIdx}
                            className={`px-3 py-2.5 text-right font-mono-num whitespace-nowrap ${
                              val > 0 ? 'text-slate-900' : 'text-slate-300'
                            }`}
                          >
                            {val > 0 ? formatNumber(val) : '0'}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right font-mono-num font-medium text-blue-950 border-l border-slate-200 whitespace-nowrap">
                          {formatRupiah(row.tahap_1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-medium text-emerald-900 whitespace-nowrap">
                          {formatRupiah(row.tahap_2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(row.total)}
                        </td>
                      </tr>
                    ))}

                    {monthlySnpRows.length > 0 && (
                      <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                        <td className="sticky left-0 z-10 bg-slate-100 px-4 py-2.5 border-r border-slate-200">
                          Total Bulanan Seluruh SNP
                        </td>
                        {monthlyRows.map((mRow) => (
                          <td
                            key={mRow.bulan}
                            className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap"
                          >
                            {formatNumber(mRow.total)}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right font-mono-num border-l border-slate-200 whitespace-nowrap">
                          {formatRupiah(monthlyTotals.t1.total)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(monthlyTotals.t2.total)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num whitespace-nowrap">
                          {formatRupiah(monthlyTotals.all.total)}
                        </td>
                      </tr>
                    )}

                    {monthlySnpRows.length === 0 && (
                      <tr>
                        <td colSpan={16} className="px-4 py-6 text-center text-slate-500">
                          Belum ada data rincian anggaran untuk ditampilkan per bulan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-tab 3: Rincian Belanja Bulan Dipilih */}
            {monthlySubTab === 'MONTH_DETAIL' && (
              <div className="divide-y divide-slate-200">
                <div className="px-5 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {MONTH_NAMES.map((name, idx) => {
                      const mNum = idx + 1;
                      const active = selectedMonth === mNum;
                      return (
                        <button
                          key={mNum}
                          type="button"
                          onClick={() => setSelectedMonth(mNum)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-blue-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {MONTH_SHORT[idx]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-xs text-slate-600 font-mono-num">
                    Total {MONTH_NAMES[selectedMonth - 1]}:{' '}
                    <strong className="text-slate-900">
                      {formatRupiah(
                        selectedMonthDetails.reduce((acc, r) => acc + r.jumlah_rp, 0)
                      )}
                    </strong>{' '}
                    ({selectedMonthDetails.length} item)
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5 text-left font-semibold">Kode Anggaran</th>
                        <th className="px-4 py-2.5 text-left font-semibold">
                          Kegiatan & Rincian Barang / Jasa
                        </th>
                        <th className="px-3 py-2.5 text-left font-semibold">Sumber Dana</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Vol</th>
                        <th className="px-3 py-2.5 text-center font-semibold">Satuan</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Harga (Rp)</th>
                        <th className="px-4 py-2.5 text-right font-semibold">Jumlah (Rp)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedMonthDetails.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono-num font-medium text-blue-900 whitespace-nowrap">
                            {d.kode_anggaran}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{d.nama_barang}</div>
                            <div className="text-[11px] text-slate-500">
                              {d.uraian_kegiatan}
                              {d.uraian_custom ? ` · Catatan: ${d.uraian_custom}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {d.sumber_dana}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-num font-medium text-slate-900">
                            {formatNumber(d.vol)}
                          </td>
                          <td className="px-3 py-2.5 text-center text-slate-600">{d.sat}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                            {formatRupiah(d.cost_rp)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                            {formatRupiah(d.jumlah_rp)}
                          </td>
                        </tr>
                      ))}
                      {selectedMonthDetails.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                            Tidak ada anggaran belanja yang dijadwalkan pada bulan{' '}
                            {MONTH_NAMES[selectedMonth - 1]}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: REKAPITULASI PER KODE PROGRAM KEGIATAN */}
      {showKegiatan && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Rekapitulasi per Kode Program Kegiatan
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {filteredKegiatan.length} kode kegiatan aktif · {kegiatanTotals.item_count} item rincian belanja
                {activeSumberDana !== 'ALL' ? ` · ${activeSumberDana}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={kegiatanSearch}
                  onChange={(e) => setKegiatanSearch(e.target.value)}
                  placeholder="Cari kode / uraian kegiatan..."
                  className="h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 w-56 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {([
                  { id: 'HIERARCHY', label: 'Hierarki Program' },
                  { id: 'FLAT', label: 'Daftar Kegiatan' },
                ] as const).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setKegiatanViewMode(mode.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      kegiatanViewMode === mode.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap w-[124px]">
                    Kode Kegiatan
                  </th>
                  <th className="px-4 py-2.5 text-left font-semibold">
                    Uraian Program, Komponen & Kegiatan
                  </th>
                  <th className="px-3 py-2.5 text-center font-semibold w-[64px]">Item</th>
                  <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                    Tahap 1 (Jan–Jun)
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                    Tahap 2 (Jul–Des)
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                    Total Tahunan
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap w-[78px]">
                    % Pagu
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kegiatanViewMode === 'HIERARCHY' &&
                  kegiatanHierarchy.map((prog) => {
                    const progPct = totalPagu > 0 ? (prog.total / totalPagu) * 100 : 0;
                    return (
                      <React.Fragment key={prog.kode_program_snp}>
                        <tr className="bg-blue-50/80 text-blue-950 font-semibold border-t border-blue-200">
                          <td className="px-4 py-2 font-mono-num whitespace-nowrap">
                            {prog.kode_program_snp}
                          </td>
                          <td className="px-4 py-2">{prog.nama_snp}</td>
                          <td className="px-3 py-2 text-center font-mono-num">
                            {prog.item_count}
                          </td>
                          <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                            {formatRupiah(prog.tahap_1)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                            {formatRupiah(prog.tahap_2)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                            {formatRupiah(prog.total)}
                          </td>
                          <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                            {progPct.toFixed(2)}%
                          </td>
                        </tr>
                        {prog.komponens.map((komp) => {
                          const kompPct = totalPagu > 0 ? (komp.total / totalPagu) * 100 : 0;
                          return (
                            <React.Fragment key={komp.kode_komponen}>
                              <tr className="bg-slate-50/90 text-slate-800 font-medium">
                                <td className="px-4 py-2 pl-6 font-mono-num whitespace-nowrap">
                                  {komp.kode_komponen}
                                </td>
                                <td className="px-4 py-2 pl-6">{komp.nama_komponen}</td>
                                <td className="px-3 py-2 text-center font-mono-num text-slate-600">
                                  {komp.item_count}
                                </td>
                                <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                                  {formatRupiah(komp.tahap_1)}
                                </td>
                                <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                                  {formatRupiah(komp.tahap_2)}
                                </td>
                                <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                                  {formatRupiah(komp.total)}
                                </td>
                                <td className="px-4 py-2 text-right font-mono-num whitespace-nowrap">
                                  {kompPct.toFixed(2)}%
                                </td>
                              </tr>
                              {komp.rows.map((row) => (
                                <tr key={row.kode_kegiatan} className="hover:bg-slate-50">
                                  <td className="px-4 py-2.5 pl-9 font-mono-num font-medium text-blue-900 whitespace-nowrap">
                                    {row.kode_kegiatan}
                                  </td>
                                  <td className="px-4 py-2.5 pl-9 text-slate-900">
                                    {row.uraian_kegiatan}
                                  </td>
                                  <td className="px-3 py-2.5 text-center font-mono-num text-slate-600">
                                    {row.item_count}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                    {formatRupiah(row.tahap_1)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                    {formatRupiah(row.tahap_2)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                                    {formatRupiah(row.total)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                    {row.persen_pagu.toFixed(2)}%
                                  </td>
                                </tr>
                              ))}
                            </React.Fragment>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}

                {kegiatanViewMode === 'FLAT' &&
                  filteredKegiatan.map((row) => (
                    <tr key={row.kode_kegiatan} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono-num font-semibold text-blue-900 whitespace-nowrap">
                        {row.kode_kegiatan}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{row.uraian_kegiatan}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.kode_program_snp} {row.nama_snp} · {row.kode_komponen}{' '}
                          {row.nama_komponen}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono-num text-slate-600">
                        {row.item_count}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatRupiah(row.tahap_1)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatRupiah(row.tahap_2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                        {formatRupiah(row.total)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {row.persen_pagu.toFixed(2)}%
                      </td>
                    </tr>
                  ))}

                {filteredKegiatan.length > 0 && (
                  <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                    <td className="px-4 py-3" colSpan={2}>
                      Total Keseluruhan Kode Program Kegiatan ({filteredKegiatan.length} kegiatan)
                    </td>
                    <td className="px-3 py-3 text-center font-mono-num">
                      {kegiatanTotals.item_count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(kegiatanTotals.tahap_1)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(kegiatanTotals.tahap_2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(kegiatanTotals.total)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num whitespace-nowrap">
                      {kegiatanTotals.persen_pagu.toFixed(2)}%
                    </td>
                  </tr>
                )}

                {filteredKegiatan.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      {kegiatanSearch.trim()
                        ? `Tidak ada kode program kegiatan yang cocok dengan "${kegiatanSearch.trim()}".`
                        : 'Belum ada data rincian anggaran untuk direkapitulasi per kode program kegiatan.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION: REKAPITULASI LINTAS DIMENSI (JENIS BELANJA, SNP, KODE ANGGARAN) */}
      {showDimension && (
        <>
          {/* Section 1: Rekapitulasi per Jenis Belanja */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  1. Rekapitulasi per Jenis Belanja (Terhadap Total Pagu {formatRupiah(totalPagu)})
                </h3>
              </div>
              {honorOverLimit ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Proporsi Belanja Honor ({honorRow?.persen_pagu.toFixed(1)}%) melampaui ambang 50% Juknis BOSP.
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Proporsi belanja sesuai koridor Juknis BOSP.</span>
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Kelompok Akun</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 1 (Jan–Jun)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 2 (Jul–Des)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Total Tahunan</th>
                    <th className="px-4 py-2.5 text-right font-semibold">% Pagu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {byJenis.map((row) => (
                    <tr key={row.kelompok} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{row.label}</td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                        {formatRupiah(row.total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-medium text-slate-800">
                        {row.persen_pagu.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold text-slate-900 border-t border-slate-200">
                    <td className="px-4 py-2.5">Total Keseluruhan Jenis Belanja</td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {formatRupiah(byJenis.reduce((a, b) => a + b.tahap_1, 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {formatRupiah(byJenis.reduce((a, b) => a + b.tahap_2, 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {formatRupiah(byJenis.reduce((a, b) => a + b.total, 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num">
                      {byJenis.reduce((a, b) => a + b.persen_pagu, 0).toFixed(2)}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: Rekapitulasi per Standar Nasional Pendidikan (SNP) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                2. Rekapitulasi per Standar Nasional Pendidikan (SNP)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Kode</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Standar Nasional Pendidikan</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Item</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 1 (Jan–Jun)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 2 (Jul–Des)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Total Tahunan</th>
                    <th className="px-4 py-2.5 text-right font-semibold">% Pagu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bySnp.map((row) => (
                    <tr key={row.kode_program_snp} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono-num font-semibold text-blue-900">
                        {row.kode_program_snp}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{row.nama_snp}</td>
                      <td className="px-4 py-2.5 text-center font-mono-num text-slate-600">
                        {row.item_count}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_1)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                        {formatRupiah(row.total)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                        {row.persen_pagu.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                  {bySnp.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                        Belum ada data rincian anggaran untuk direkapitulasi.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Rekapitulasi per Kode Anggaran (Kode Kegiatan - Kode Rekening) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                3. Rekapitulasi per Kode Anggaran (Kode Kegiatan – Kode Rekening)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Kode Anggaran</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Kegiatan & Akun Induk Rekening</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 1 (Jan–Jun)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tahap 2 (Jul–Des)</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Total Tahunan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {byKodeAnggaran.map((row) => (
                    <tr key={row.kode_anggaran} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono-num font-medium text-blue-900 whitespace-nowrap">
                        {row.kode_anggaran}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{row.nama_rekening_induk}</div>
                        <div className="text-[11px] text-slate-500">{row.uraian_kegiatan}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_1)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-700">
                        {formatRupiah(row.tahap_2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                        {formatRupiah(row.total)}
                      </td>
                    </tr>
                  ))}
                  {byKodeAnggaran.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        Belum ada pasangan kode anggaran aktif.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
