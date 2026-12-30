import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardCopy,
  FileText,
  Lock,
  LockOpen,
  PieChart,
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
  catalogCount,
  honorCount,
  ulanganCount,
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

    // Monthly planned values (from locked snapshot if locked, else current worksheet)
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

    // Realisasi metrics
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

  const moduleCards: Array<{
    id: DashboardNavTarget;
    title: string;
    desc: string;
    metric: string;
    icon: typeof Table2;
    iconWrap: string;
    accentText: string;
    hoverBorder: string;
  }> = [
    {
      id: 'worksheet',
      title: 'Kertas Kerja RKAS',
      desc: 'Susun rincian kegiatan, volume 12 bulan, dan harga satuan.',
      metric: `${items.length} baris rincian`,
      icon: Table2,
      iconWrap: 'bg-blue-600 text-white',
      accentText: 'text-blue-700',
      hoverBorder: 'hover:border-blue-400',
    },
    {
      id: 'rapor',
      title: 'Rapor Pendidikan',
      desc: 'Petakan rekomendasi PBD ke RKJP, RKT, dan kegiatan RKAS.',
      metric: 'Perencanaan berbasis data',
      icon: ClipboardCheck,
      iconWrap: 'bg-violet-600 text-white',
      accentText: 'text-violet-700',
      hoverBorder: 'hover:border-violet-400',
    },
    {
      id: 'analisis',
      title: 'Analisis Belanja',
      desc: 'Kontrol batas honor, buku, sarpras, dan ulangan semester.',
      metric: `${honorCount} honor · ${ulanganCount} ulangan`,
      icon: PieChart,
      iconWrap: 'bg-pink-600 text-white',
      accentText: 'text-pink-700',
      hoverBorder: 'hover:border-pink-400',
    },
    {
      id: 'recap',
      title: 'Rekapitulasi',
      desc: 'Ringkasan anggaran per SNP, komponen, rekening, dan kode kegiatan.',
      metric: `${formatCompactRp(stats.totalBelanja)} teralokasi`,
      icon: BarChart3,
      iconWrap: 'bg-teal-600 text-white',
      accentText: 'text-teal-700',
      hoverBorder: 'hover:border-teal-400',
    },
    {
      id: 'referensi',
      title: 'Master Referensi',
      desc: 'Kelola katalog rekening barang SSH/SIPLah dan daftar kode kegiatan.',
      metric: `${kegiatanCount} kegiatan · ${catalogCount} katalog`,
      icon: BookOpen,
      iconWrap: 'bg-amber-500 text-white',
      accentText: 'text-amber-700',
      hoverBorder: 'hover:border-amber-400',
    },
    {
      id: 'profil',
      title: 'Profil & Pagu',
      desc: 'Identitas sekolah, pejabat penanda tangan, pagu & cadangan JSON.',
      metric: `Pagu ${formatCompactRp(stats.totalPagu)}`,
      icon: Building2,
      iconWrap: 'bg-indigo-600 text-white',
      accentText: 'text-indigo-700',
      hoverBorder: 'hover:border-indigo-400',
    },
    {
      id: 'print',
      title: 'Cetak & Ekspor RBK',
      desc: 'Matriks rincian 12 bulan dengan filter per bulan untuk kontrol belanja.',
      metric: 'Siap cetak & Excel',
      icon: Printer,
      iconWrap: 'bg-rose-600 text-white',
      accentText: 'text-rose-700',
      hoverBorder: 'hover:border-rose-400',
    },
    {
      id: 'dokumen',
      title: 'Dokumen Pelaporan',
      desc: 'Cover, pengesahan, berita acara, analisis, hingga SK PBJ 4 halaman.',
      metric: '11 dokumen resmi A4',
      icon: FileText,
      iconWrap: 'bg-orange-500 text-white',
      accentText: 'text-orange-700',
      hoverBorder: 'hover:border-orange-400',
    },
    {
      id: 'arkas',
      title: 'Input ARKAS',
      desc: 'Asisten penyalinan cepat uraian, volume, dan harga ke aplikasi ARKAS 4.',
      metric: `${items.length} baris siap salin`,
      icon: ClipboardCopy,
      iconWrap: 'bg-cyan-600 text-white',
      accentText: 'text-cyan-700',
      hoverBorder: 'hover:border-cyan-400',
    },
    {
      id: 'realisasi',
      title: 'Realisasi Anggaran',
      desc: 'Belanja bulanan, SIPLah/PO, vendor, Standing Instruction & dana masuk.',
      metric: `${stats.txs.length} transaksi · ${stats.uniqueSiCount} SI`,
      icon: Wallet,
      iconWrap: 'bg-emerald-600 text-white',
      accentText: 'text-emerald-700',
      hoverBorder: 'hover:border-emerald-400',
    },
  ];

  const recentTxs = stats.txs.slice(0, 5);

  return (
    <div className="p-3.5 sm:p-5 lg:p-6 max-w-7xl mx-auto space-y-5 sm:space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-teal-900 text-white p-4 sm:p-6 lg:p-7">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sky-200">
              <span>{school.nama_sekolah}</span>
              <span aria-hidden="true">·</span>
              <span>NPSN {school.npsn || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>Tahun Anggaran {school.tahun_anggaran}</span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Pusat Pengelolaan RKAS &amp; Realisasi Anggaran
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed">
              {isLocked
                ? `Anggaran telah dikunci${lockedSnapshot?.lockedAt ? ` pada ${lockedSnapshot.lockedAt}` : ''}. Seluruh data perencanaan terlindungi dan siap digunakan untuk realisasi, Standing Instruction, serta pelaporan.`
                : stats.canLock
                ? 'Total Pagu sudah sama dengan total anggaran Kertas Kerja (selisih Rp 0). Anda dapat langsung mengunci Kertas Kerja RKAS agar siap masuk ke tahap Realisasi Anggaran.'
                : `Selisih total anggaran saat ini ${formatRupiah(stats.selisih)}. Samakan total anggaran Kertas Kerja dengan Total Pagu (selisih Rp 0) sebelum mengunci anggaran.`}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto shrink-0">
            {!isLocked && stats.canLock && (
              <button
                type="button"
                onClick={onLockBudget}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold bg-emerald-500 text-white rounded-lg hover:bg-emerald-400 transition-colors whitespace-nowrap"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>Kunci Anggaran</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate(isLocked ? 'realisasi' : 'worksheet')}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              {isLocked ? (
                <>
                  <Wallet className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Buka Realisasi Anggaran</span>
                </>
              ) : (
                <>
                  <Table2 className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>Buka Kertas Kerja RKAS</span>
                </>
              )}
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Financial KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-start justify-between gap-1 text-[11px] sm:text-xs text-slate-500">
            <span className="leading-snug">Total Pagu Anggaran</span>
            <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 shrink-0 mt-0.5" />
          </div>
          <div className="text-[13px] sm:text-xl font-bold font-mono-num text-slate-900 tracking-tight truncate" title={formatRupiah(stats.totalPagu)}>
            {formatRupiah(stats.totalPagu)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 font-mono-num truncate">
            T1 {formatCompactRp(stats.paguT1)} · T2 {formatCompactRp(stats.paguT2)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-start justify-between gap-1 text-[11px] sm:text-xs text-slate-500">
            <span className="leading-snug">Rencana Belanja RKAS</span>
            {isLocked ? (
              <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <LockOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
          </div>
          <div className="text-[13px] sm:text-xl font-bold font-mono-num text-slate-900 tracking-tight truncate" title={formatRupiah(stats.totalBelanja)}>
            {formatRupiah(stats.totalBelanja)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-1 text-[10px] sm:text-[11px]">
            <span className={stats.selisih === 0 ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {stats.selisih === 0 ? 'Seimbang' : `Selisih ${formatCompactRp(stats.selisih)}`}
            </span>
            <span className="text-slate-500 font-mono-num">{stats.persenBelanja.toFixed(1)}%</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-start justify-between gap-1 text-[11px] sm:text-xs text-slate-500">
            <span className="leading-snug">Realisasi Belanja</span>
            <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0 mt-0.5" />
          </div>
          <div className="text-[13px] sm:text-xl font-bold font-mono-num text-emerald-800 tracking-tight truncate" title={formatRupiah(stats.totalRealisasi)}>
            {formatRupiah(stats.totalRealisasi)}
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{ width: `${Math.min(100, stats.persenRealisasi)}%` }}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-x-1 text-[10px] sm:text-[11px] text-slate-500 font-mono-num">
              <span>{stats.txs.length} trx · {stats.vendorCount} vendor</span>
              <span>{stats.persenRealisasi.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-start justify-between gap-1 text-[11px] sm:text-xs text-slate-500">
            <span className="leading-snug">Saldo Kas Tersedia</span>
            <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 shrink-0 mt-0.5" />
          </div>
          <div
            className={`text-[13px] sm:text-xl font-bold font-mono-num tracking-tight truncate ${
              stats.saldoKas < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
            title={formatRupiah(stats.saldoKas)}
          >
            {formatRupiah(stats.saldoKas)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 font-mono-num truncate">
            Diterima: {formatCompactRp(stats.totalTerima)}
          </div>
        </div>
      </section>

      {/* All Sidebar Modules Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Seluruh Menu &amp; Fitur Aplikasi
            </h2>
            <p className="text-xs text-slate-500">
              Akses cepat ke semua 10 modul perencanaan, analisis, pelaporan, dan realisasi anggaran.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
          {moduleCards.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className={`group text-left bg-white border border-slate-200 ${mod.hoverBorder} rounded-xl p-3 sm:p-4 flex flex-col gap-2 sm:gap-3 hover:shadow-md transition-all min-w-0`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 ${mod.iconWrap}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                    {mod.title}
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                    {mod.desc}
                  </p>
                </div>
                <div className={`text-[10px] sm:text-[11px] font-medium font-mono-num pt-1.5 sm:pt-2 border-t border-slate-100 truncate ${mod.accentText}`}>
                  {mod.metric}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 12-Month Plan vs Realization Visual Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Distribusi Anggaran &amp; Realisasi 12 Bulan
            </h2>
            <p className="text-[11px] text-slate-500">
              Perbandingan rencana bulanan RKAS terhadap transaksi realisasi yang sudah tercatat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block shrink-0" />
              Rencana Tahap 1
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block shrink-0" />
              Rencana Tahap 2
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block shrink-0" />
              Realisasi
            </span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[640px] grid grid-cols-12 gap-2.5 items-end h-[180px] pt-6 px-1 border-b border-slate-200">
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
                      className={`w-3.5 rounded-t transition-all ${
                        isT1 ? 'bg-blue-600 group-hover:bg-blue-700' : 'bg-indigo-500 group-hover:bg-indigo-600'
                      }`}
                      style={{ height: `${planH}px` }}
                    />
                    <div
                      className="w-3.5 rounded-t bg-emerald-500 group-hover:bg-emerald-600 transition-all"
                      style={{ height: `${realH}px` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="min-w-[640px] grid grid-cols-12 gap-2.5 pt-2 px-1 text-center">
            {MONTH_SHORT.map((mName, idx) => (
              <div key={mName} className="space-y-0.5">
                <div className="text-[11px] font-semibold text-slate-700">{mName}</div>
                <div
                  className={`text-[10px] font-mono-num ${
                    stats.monthlyPlan[idx] > 0
                      ? idx < 6
                        ? 'text-blue-700'
                        : 'text-indigo-700'
                      : 'text-slate-400'
                  }`}
                >
                  {stats.monthlyPlan[idx] > 0 ? formatCompactRp(stats.monthlyPlan[idx]) : '-'}
                </div>
                {stats.monthlyReal[idx] > 0 && (
                  <div className="text-[10px] font-mono-num font-medium text-emerald-700">
                    {formatCompactRp(stats.monthlyReal[idx])}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Balanced Split: Recent Transactions & Tahap 1/2 Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Recent Realisasi Transactions */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Transaksi Realisasi Terbaru</h3>
              <p className="text-[11px] text-slate-500">
                {stats.queueCount > 0
                  ? `${stats.queueCount} item masih berada di antrean Analisis Belanja`
                  : `${stats.txs.length} transaksi tersimpan · ${stats.uniqueSiCount} dokumen SI`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('realisasi')}
              className="text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap shrink-0"
            >
              Lihat semua
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {recentTxs.map((tx) => (
              <div
                key={tx.id}
                className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">{tx.vendorNama}</div>
                  <div className="text-[11px] text-slate-500 font-mono-num truncate">
                    {tx.noBukti} · {tx.tanggal} · {tx.jenisTransaksi}
                  </div>
                </div>
                <div className="font-mono-num font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                  {formatRupiah(tx.totalRealisasi)}
                </div>
              </div>
            ))}
            {recentTxs.length === 0 && (
              <div className="px-4 sm:px-5 py-8 sm:py-10 text-center space-y-2">
                <div className="text-xs text-slate-500">
                  Belum ada transaksi realisasi yang dicatat.
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('realisasi')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Mulai Realisasi Anggaran</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tahap 1 vs Tahap 2 Progress */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 flex flex-col justify-between gap-4 sm:gap-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">
                Pencairan &amp; Serapan per Tahap
              </h3>
              <p className="text-[11px] text-slate-500">
                Perbandingan Pagu RKAS, dana diterima, dan realisasi belanja Tahap 1 &amp; 2.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('realisasi')}
              className="text-xs font-semibold text-blue-900 hover:underline whitespace-nowrap shrink-0"
            >
              Kelola dana
            </button>
          </div>

          <div className="space-y-4">
            {/* Tahap 1 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                <span className="font-semibold text-blue-900">Tahap 1 (Januari – Juni)</span>
                <span className="font-mono-num text-slate-600 text-[11px] sm:text-xs">
                  Pagu {formatRupiah(stats.paguT1)}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between gap-2 text-[11px] text-slate-500 font-mono-num">
                  <span>Dana Diterima</span>
                  <span className="text-blue-800 font-medium">{formatRupiah(stats.terimaT1)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, stats.paguT1 > 0 ? (stats.terimaT1 / stats.paguT1) * 100 : 0)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between gap-2 text-[11px] text-slate-500 font-mono-num">
                  <span>Realisasi Belanja</span>
                  <span className="text-emerald-700 font-medium">{formatRupiah(stats.realT1)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, stats.paguT1 > 0 ? (stats.realT1 / stats.paguT1) * 100 : 0)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Tahap 2 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                <span className="font-semibold text-indigo-900">Tahap 2 (Juli – Desember)</span>
                <span className="font-mono-num text-slate-600 text-[11px] sm:text-xs">
                  Pagu {formatRupiah(stats.paguT2)}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
                  <span>Dana Diterima</span>
                  <span className="text-indigo-700 font-medium">{formatRupiah(stats.terimaT2)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, stats.paguT2 > 0 ? (stats.terimaT2 / stats.paguT2) * 100 : 0)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500 font-mono-num">
                  <span>Realisasi Belanja</span>
                  <span className="text-emerald-700 font-medium">{formatRupiah(stats.realT2)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, stats.paguT2 > 0 ? (stats.realT2 / stats.paguT2) * 100 : 0)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
