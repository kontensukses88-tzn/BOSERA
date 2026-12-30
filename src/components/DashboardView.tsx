import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  FileText,
  Lock,
  LockOpen,
  Printer,
  Table2,
  Wallet,
} from 'lucide-react';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import { RealisasiLockedSnapshot, RealisasiStoreState } from '../types/realisasi';
import { dbGet } from '../services/localDb';
import { MONTH_SHORT, calcMonthJumlah, formatRupiah } from '../utils/rkasMath';

export type DashboardNavTarget =
  | 'worksheet'
  | 'rapor'
  | 'analisis'
  | 'recap'
  | 'referensi'
  | 'profil'
  | 'print'
  | 'dokumen'
  | 'arkas'
  | 'realisasi';

interface DashboardViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  lockedSnapshot: RealisasiLockedSnapshot | null;
  kegiatanCount: number;
  catalogCount: number;
  honorCount: number;
  ulanganCount: number;
  onNavigate: (tab: DashboardNavTarget) => void;
  onLockBudget: () => void;
}

const formatCompactRp = (val: number): string => {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${Math.round(val / 1_000)}rb`;
  return String(val);
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  school,
  items,
  lockedSnapshot,
  kegiatanCount,
  onNavigate,
  onLockBudget,
}) => {
  const [realisasiData, setRealisasiData] = useState<RealisasiStoreState | null>(null);

  useEffect(() => {
    let cancelled = false;
    dbGet<RealisasiStoreState>('realisasiData')
      .then((res) => {
        if (!cancelled && res) setRealisasiData(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const isLocked = school.status_pengesahan === 'disetujui';

  const stats = useMemo(() => {
    const sources = school.sumber_dana_list || [];
    const paguT1 =
      sources.length > 0
        ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0)
        : Number(school.pagu_tahap_1) || 0;
    const paguT2 =
      sources.length > 0
        ? sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0)
        : Number(school.pagu_tahap_2) || 0;
    const totalPagu = paguT1 + paguT2;

    const belanjaT1 = items.reduce((a, b) => a + (Number(b.total_tahap_1) || 0), 0);
    const belanjaT2 = items.reduce((a, b) => a + (Number(b.total_tahap_2) || 0), 0);
    const totalBelanja = belanjaT1 + belanjaT2;
    const selisih = totalPagu - totalBelanja;
    const canLock = totalPagu > 0 && selisih === 0;

    const planSource =
      isLocked && lockedSnapshot && lockedSnapshot.items.length > 0
        ? lockedSnapshot.items
        : items;
    const monthlyPlan = Array(12).fill(0) as number[];
    for (const it of planSource) {
      for (let m = 1; m <= 12; m++) {
        const entry = it.months?.[String(m)];
        if (entry) {
          monthlyPlan[m - 1] += calcMonthJumlah(entry);
        }
      }
    }

    const txs = realisasiData?.transactions || [];
    const penerimaan = realisasiData?.penerimaanDana || [];
    const vendors = realisasiData?.vendors || [];
    const queue = realisasiData?.analysisQueue || [];

    const monthlyReal = Array(12).fill(0) as number[];
    let totalRealisasi = 0;
    let realT1 = 0;
    let realT2 = 0;
    for (const tx of txs) {
      const val = Number(tx.totalRealisasi) || 0;
      totalRealisasi += val;
      const mIdx = Math.min(11, Math.max(0, (Number(tx.bulan) || 1) - 1));
      monthlyReal[mIdx] += val;
      if (tx.bulan <= 6) realT1 += val;
      else realT2 += val;
    }

    const terimaT1 = penerimaan
      .filter((p) => p.tahap === 1)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const terimaT2 = penerimaan
      .filter((p) => p.tahap === 2)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const totalTerima = terimaT1 + terimaT2;
    const saldoKas = totalTerima - totalRealisasi;
    const maxMonthly = Math.max(1, ...monthlyPlan, ...monthlyReal);

    const persenBelanja = totalPagu > 0 ? (totalBelanja / totalPagu) * 100 : 0;
    const baseRealPagu =
      isLocked && lockedSnapshot && lockedSnapshot.totalPagu > 0
        ? lockedSnapshot.totalPagu
        : totalPagu;
    const persenRealisasi = baseRealPagu > 0 ? (totalRealisasi / baseRealPagu) * 100 : 0;

    return {
      paguT1,
      paguT2,
      totalPagu,
      belanjaT1,
      belanjaT2,
      totalBelanja,
      selisih,
      canLock,
      persenBelanja,
      monthlyPlan,
      monthlyReal,
      maxMonthly,
      txs,
      totalRealisasi,
      realT1,
      realT2,
      terimaT1,
      terimaT2,
      totalTerima,
      saldoKas,
      persenRealisasi,
      vendorCount: vendors.length,
      queueCount: queue.length,
      uniqueSiCount: new Set(txs.map((t) => (t.noBukti || t.id).trim().toUpperCase())).size,
    };
  }, [school, items, isLocked, lockedSnapshot, realisasiData]);

  const recentTxs = stats.txs.slice(0, 4);
  const t1PlanPct = stats.paguT1 > 0 ? Math.min(100, (stats.belanjaT1 / stats.paguT1) * 100) : 0;
  const t2PlanPct = stats.paguT2 > 0 ? Math.min(100, (stats.belanjaT2 / stats.paguT2) * 100) : 0;
  const t1TerimaPct = stats.paguT1 > 0 ? Math.min(100, (stats.terimaT1 / stats.paguT1) * 100) : 0;
  const t1RealPct = stats.paguT1 > 0 ? Math.min(100, (stats.realT1 / stats.paguT1) * 100) : 0;
  const t2TerimaPct = stats.paguT2 > 0 ? Math.min(100, (stats.terimaT2 / stats.paguT2) * 100) : 0;
  const t2RealPct = stats.paguT2 > 0 ? Math.min(100, (stats.realT2 / stats.paguT2) * 100) : 0;

  return (
    <div className="min-h-full bg-gradient-to-br from-sky-50/90 via-indigo-50/40 to-emerald-50/70">
      <div className="p-3.5 sm:p-5 lg:p-6 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
          {/* BENTO 1 — Executive Summary Hero (8 cols) */}
          <section className="md:col-span-6 lg:col-span-8 rounded-2xl bg-gradient-to-br from-blue-900 via-indigo-900 to-teal-800 text-white p-5 sm:p-6 lg:p-7 flex flex-col justify-between gap-6 shadow-sm">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sky-200">
                <span>{school.nama_sekolah}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">NPSN {school.npsn || '-'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">TA {school.tahun_anggaran}</span>
                <span aria-hidden="true">·</span>
                <span className={isLocked ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                  {isLocked ? 'Anggaran Terkunci' : 'Draft RKAS'}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
                Ringkasan Anggaran &amp; Realisasi Sekolah
              </h1>

              <p className="text-sm text-sky-100/90 leading-relaxed max-w-2xl">
                {isLocked
                  ? `Kertas Kerja telah dikunci${lockedSnapshot?.lockedAt ? ` pada ${lockedSnapshot.lockedAt}` : ''}. Pilih salah satu kotak menu berwarna di bawah untuk mulai mencatat realisasi atau mencetak dokumen.`
                  : stats.canLock
                  ? 'Total rencana belanja sudah sama dengan pagu anggaran (selisih Rp 0). Kunci anggaran agar siap masuk ke tahap realisasi.'
                  : `Selisih rencana terhadap pagu saat ini ${formatRupiah(stats.selisih)}. Buka menu Perencanaan untuk menyamakan rencana dengan pagu (selisih Rp 0).`}
              </p>
            </div>

            <div className="pt-5 border-t border-white/15 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="grid grid-cols-2 sm:flex sm:items-end gap-x-7 gap-y-3">
                <div className="min-w-0">
                  <div className="text-xs text-sky-200">Total Pagu</div>
                  <div className="text-base sm:text-xl font-bold font-mono-num text-white truncate" title={formatRupiah(stats.totalPagu)}>
                    {formatRupiah(stats.totalPagu)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-sky-200">Saldo Kas</div>
                  <div
                    className={`text-base sm:text-xl font-bold font-mono-num truncate ${
                      stats.saldoKas < 0 ? 'text-rose-200' : 'text-emerald-300'
                    }`}
                    title={formatRupiah(stats.saldoKas)}
                  >
                    {formatRupiah(stats.saldoKas)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!isLocked && stats.canLock && (
                  <button
                    type="button"
                    onClick={onLockBudget}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 text-xs font-semibold bg-emerald-400 text-slate-950 rounded-xl hover:bg-emerald-300 transition-colors whitespace-nowrap"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Kunci Anggaran</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate(isLocked ? 'realisasi' : 'worksheet')}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 text-xs font-semibold bg-white text-blue-950 rounded-xl hover:bg-sky-50 transition-colors whitespace-nowrap shadow-sm"
                >
                  {isLocked ? (
                    <>
                      <Wallet className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Buka Realisasi</span>
                    </>
                  ) : (
                    <>
                      <Table2 className="w-4 h-4 text-blue-700 shrink-0" />
                      <span>Buka Perencanaan</span>
                    </>
                  )}
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </section>

          {/* BENTO 2 — Menu: Profil Sekolah (4 cols, Indigo theme) */}
          <button
            type="button"
            onClick={() => onNavigate('profil')}
            className="md:col-span-6 lg:col-span-4 group text-left bg-gradient-to-br from-indigo-100 via-violet-50 to-indigo-100/80 border border-indigo-200 hover:border-indigo-400 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 min-w-0 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-bold text-indigo-900">Profil Sekolah</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-indigo-950 leading-snug line-clamp-2 pt-1">
                  {school.nama_sekolah}
                </h2>
                <p className="text-xs text-indigo-900/75">
                  Atur identitas, penanda tangan &amp; pagu anggaran.
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-white/80 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>

            <div className="space-y-2 pt-3.5 border-t border-indigo-200/80 w-full text-xs">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-indigo-900/70 shrink-0">Kepala Sekolah</span>
                <span className="font-semibold text-indigo-950 text-right truncate">
                  {school.nama_kepsek || '-'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-indigo-900/70 shrink-0">Bendahara</span>
                <span className="font-semibold text-indigo-950 text-right truncate">
                  {school.nama_bendahara || '-'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-indigo-900/70 shrink-0">Pagu T1 / T2</span>
                <span className="font-mono-num font-bold text-indigo-800 text-right whitespace-nowrap">
                  {formatCompactRp(stats.paguT1)} · {formatCompactRp(stats.paguT2)}
                </span>
              </div>
            </div>
          </button>

          {/* BENTO 3 — Menu: Perencanaan (6 cols, Sky/Blue theme) */}
          <button
            type="button"
            onClick={() => onNavigate('worksheet')}
            className="md:col-span-3 lg:col-span-6 group text-left bg-gradient-to-br from-sky-100 via-blue-50 to-sky-100/90 border border-sky-200 hover:border-blue-400 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 min-w-0 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Table2 className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-bold text-blue-900">Perencanaan</span>
                </div>
                <div className="text-2xl sm:text-3xl font-bold font-mono-num text-blue-950 tracking-tight truncate pt-1" title={formatRupiah(stats.totalBelanja)}>
                  {formatRupiah(stats.totalBelanja)}
                </div>
                <p className="text-xs text-blue-900/80">
                  Isi &amp; atur rencana belanja 12 bulan · {items.length} rincian · {kegiatanCount} kegiatan
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-white/80 text-blue-700 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>

            <div className="w-full space-y-2.5 pt-3.5 border-t border-sky-200/80">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="inline-flex items-center gap-1.5 text-blue-950 font-medium">
                  {isLocked ? (
                    <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <LockOpen className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  )}
                  <span>
                    {stats.selisih === 0 ? 'Seimbang dengan pagu' : `Selisih ${formatCompactRp(stats.selisih)}`}
                  </span>
                </span>
                <span className="font-mono-num font-bold text-blue-800">
                  {stats.persenBelanja.toFixed(1)}% dari pagu
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div className="space-y-1">
                  <div className="flex justify-between gap-1 text-blue-900/75 font-mono-num">
                    <span>Tahap 1</span>
                    <span className="text-blue-950 font-semibold">{formatCompactRp(stats.belanjaT1)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${t1PlanPct}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-1 text-blue-900/75 font-mono-num">
                    <span>Tahap 2</span>
                    <span className="text-blue-950 font-semibold">{formatCompactRp(stats.belanjaT2)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${t2PlanPct}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </button>

          {/* BENTO 4 — Menu: Realisasi (6 cols, Emerald/Teal theme) */}
          <button
            type="button"
            onClick={() => onNavigate('realisasi')}
            className="md:col-span-3 lg:col-span-6 group text-left bg-gradient-to-br from-emerald-100 via-teal-50 to-emerald-100/90 border border-emerald-200 hover:border-emerald-400 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 min-w-0 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 w-full">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-bold text-emerald-900">Realisasi</span>
                </div>
                <div className="text-2xl sm:text-3xl font-bold font-mono-num text-emerald-950 tracking-tight truncate pt-1" title={formatRupiah(stats.totalRealisasi)}>
                  {formatRupiah(stats.totalRealisasi)}
                </div>
                <p className="text-xs text-emerald-900/80">
                  Catat transaksi, bukti fisik &amp; impor SIPLah · {stats.txs.length} transaksi · {stats.uniqueSiCount} SI
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-white/80 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>

            <div className="w-full space-y-2.5 pt-3.5 border-t border-emerald-200/80">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="text-emerald-950">
                  Dana diterima:{' '}
                  <span className="font-mono-num font-bold">
                    {formatRupiah(stats.totalTerima)}
                  </span>
                </span>
                <span className="font-mono-num font-bold text-emerald-800">
                  {stats.persenRealisasi.toFixed(1)}% terserap
                </span>
              </div>
              <div className="h-2.5 bg-white/80 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${Math.min(100, stats.persenRealisasi)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-emerald-900/80 font-mono-num">
                <span>T1 {formatCompactRp(stats.realT1)} · T2 {formatCompactRp(stats.realT2)} · {stats.vendorCount} vendor</span>
                {stats.queueCount > 0 && (
                  <span className="text-amber-800 font-semibold">{stats.queueCount} antrean</span>
                )}
              </div>
            </div>
          </button>

          {/* BENTO 5 — 12-Month Plan vs Realization Chart (7 cols, Soft Sky-Slate tint) */}
          <section className="md:col-span-6 lg:col-span-7 bg-gradient-to-br from-slate-50 via-sky-50/70 to-indigo-50/60 border border-sky-200/80 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Distribusi 12 Bulan
                </h2>
                <p className="text-xs text-slate-600">
                  Perbandingan rencana bulanan terhadap realisasi yang tercatat.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700 font-medium">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block shrink-0" />
                  Rencana T1
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block shrink-0" />
                  Rencana T2
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block shrink-0" />
                  Realisasi
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1 touch-scroll-x">
              <div className="min-w-[540px] grid grid-cols-12 gap-2 items-end h-[170px] pt-4 px-1 border-b border-sky-200/80">
                {MONTH_SHORT.map((mName, idx) => {
                  const plan = stats.monthlyPlan[idx];
                  const real = stats.monthlyReal[idx];
                  const planH = Math.max(plan > 0 ? 4 : 0, (plan / stats.maxMonthly) * 140);
                  const realH = Math.max(real > 0 ? 4 : 0, (real / stats.maxMonthly) * 140);
                  const isT1 = idx < 6;
                  return (
                    <div
                      key={mName}
                      className="flex flex-col items-center gap-1 group"
                      title={`${mName}: Rencana ${formatRupiah(plan)} | Realisasi ${formatRupiah(real)}`}
                    >
                      <div className="w-full flex items-end justify-center gap-1 h-[145px]">
                        <div
                          className={`w-3.5 rounded-t transition-colors ${
                            isT1 ? 'bg-blue-600 group-hover:bg-blue-700' : 'bg-indigo-500 group-hover:bg-indigo-600'
                          }`}
                          style={{ height: `${planH}px` }}
                        />
                        <div
                          className="w-3.5 rounded-t bg-emerald-500 group-hover:bg-emerald-600 transition-colors"
                          style={{ height: `${realH}px` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="min-w-[540px] grid grid-cols-12 gap-2 pt-2 px-1 text-center">
                {MONTH_SHORT.map((mName, idx) => (
                  <div key={mName} className="space-y-0.5">
                    <div className="text-[11px] font-semibold text-slate-800">{mName}</div>
                    <div
                      className={`text-[10px] font-mono-num ${
                        stats.monthlyPlan[idx] > 0
                          ? idx < 6
                            ? 'text-blue-700 font-medium'
                            : 'text-indigo-700 font-medium'
                          : 'text-slate-400'
                      }`}
                    >
                      {stats.monthlyPlan[idx] > 0 ? formatCompactRp(stats.monthlyPlan[idx]) : '-'}
                    </div>
                    {stats.monthlyReal[idx] > 0 && (
                      <div className="text-[10px] font-mono-num font-semibold text-emerald-700">
                        {formatCompactRp(stats.monthlyReal[idx])}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* BENTO 6 — Menu: Cetak & Eksport + Dokumen Pelaporan (5 cols, Rose & Amber themes) */}
          <div className="md:col-span-6 lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => onNavigate('print')}
              className="group text-left bg-gradient-to-br from-rose-100 via-pink-50 to-rose-100/85 border border-rose-200 hover:border-rose-400 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 min-w-0 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                      <Printer className="w-4 h-4" />
                    </span>
                    <span className="text-sm font-bold text-rose-900">Cetak &amp; Eksport</span>
                  </div>
                  <h2 className="text-base font-bold text-rose-950 pt-0.5">
                    Matriks RBK 12 Bulan
                  </h2>
                  <p className="text-xs text-rose-900/80 leading-relaxed">
                    Cetak PDF atau unduh Excel (.xlsx) untuk kontrol belanja per bulan.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-white/80 text-rose-700 group-hover:bg-rose-600 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <div className="text-[11px] font-semibold text-rose-800 font-mono-num">
                Siap cetak PDF A4 &amp; Excel (.xlsx)
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dokumen')}
              className="group text-left bg-gradient-to-br from-amber-100 via-orange-50 to-amber-100/85 border border-amber-200 hover:border-orange-400 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 min-w-0 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-orange-500 text-white flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <span className="text-sm font-bold text-amber-900">Dokumen Pelaporan</span>
                  </div>
                  <h2 className="text-base font-bold text-amber-950 pt-0.5">
                    Paket Dokumen Resmi A4
                  </h2>
                  <p className="text-xs text-amber-900/80 leading-relaxed">
                    Cover, pengesahan, berita acara, analisis belanja, hingga SK PBJ.
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-white/80 text-orange-700 group-hover:bg-orange-500 group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <div className="text-[11px] font-semibold text-orange-800 font-mono-num">
                11 dokumen resmi siap cetak
              </div>
            </button>
          </div>

          {/* BENTO 7 — Recent Realisasi Transactions (7 cols, Teal soft tint) */}
          <section className="md:col-span-6 lg:col-span-7 bg-gradient-to-br from-teal-50/90 via-emerald-50/40 to-cyan-50/60 border border-teal-200/80 rounded-2xl overflow-hidden flex flex-col min-w-0 shadow-sm">
            <div className="px-5 py-4 border-b border-teal-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-teal-950">Transaksi Realisasi Terbaru</h3>
                <p className="text-xs text-teal-900/70">
                  {stats.txs.length > 0
                    ? `${stats.txs.length} transaksi tersimpan · ${stats.uniqueSiCount} dokumen SI`
                    : 'Belum ada transaksi yang tercatat.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('realisasi')}
                className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0"
              >
                Lihat semua
              </button>
            </div>
            <div className="divide-y divide-teal-200/50 flex-1">
              {recentTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-white/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{tx.vendorNama}</div>
                    <div className="text-[11px] text-slate-600 font-mono-num truncate">
                      {tx.noBukti} · {tx.tanggal} · {tx.jenisTransaksi}
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-emerald-800 whitespace-nowrap shrink-0">
                    {formatRupiah(tx.totalRealisasi)}
                  </div>
                </div>
              ))}
              {recentTxs.length === 0 && (
                <div className="px-5 py-9 text-center space-y-3">
                  <div className="text-xs text-teal-900/80">
                    Mulai catat belanja bulanan atau impor SIPLah melalui menu Realisasi.
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('realisasi')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Buka Realisasi</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* BENTO 8 — Serapan per Tahap (5 cols, Lavender/Blue soft tint) */}
          <section className="md:col-span-6 lg:col-span-5 bg-gradient-to-br from-blue-50/90 via-indigo-50/60 to-violet-50/80 border border-indigo-200/80 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0 shadow-sm">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-indigo-950">
                Pencairan &amp; Serapan per Tahap
              </h3>
              <p className="text-xs text-indigo-900/70">
                Dana diterima dan realisasi terhadap pagu Tahap 1 &amp; 2.
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
                  <span className="font-bold text-blue-950">Tahap 1 (Jan–Jun)</span>
                  <span className="font-mono-num text-blue-900/75 text-[11px]">
                    Pagu {formatCompactRp(stats.paguT1)}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-slate-600">Dana Diterima</span>
                    <span className="text-blue-800 font-semibold">{formatRupiah(stats.terimaT1)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${t1TerimaPct}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-slate-600">Realisasi</span>
                    <span className="text-emerald-800 font-semibold">{formatRupiah(stats.realT1)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${t1RealPct}%` }} />
                  </div>
                </div>
              </div>

              <div className="border-t border-indigo-200/70" />

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
                  <span className="font-bold text-indigo-950">Tahap 2 (Jul–Des)</span>
                  <span className="font-mono-num text-indigo-900/75 text-[11px]">
                    Pagu {formatCompactRp(stats.paguT2)}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-slate-600">Dana Diterima</span>
                    <span className="text-indigo-800 font-semibold">{formatRupiah(stats.terimaT2)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${t2TerimaPct}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-slate-600">Realisasi</span>
                    <span className="text-emerald-800 font-semibold">{formatRupiah(stats.realT2)}</span>
                  </div>
                  <div className="h-2 bg-white/80 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${t2RealPct}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
