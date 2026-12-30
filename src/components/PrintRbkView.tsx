import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  ListChecks,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { BudgetItem, MonthlyItemDetailRow, SchoolProfile, UserRole } from '../types/rkas';
import { RealisasiStoreState } from '../types/realisasi';
import { dbGet } from '../services/localDb';
import { buildRealisasiMonthlyRows } from '../utils/realisasiCalc';
import { RealisasiKategoriListCard } from './RealisasiKategoriListCard';
import {
  ExportMode,
  exportKategoriListToExcel,
  exportMonthlyControlToExcel,
  exportRkasToExcel,
} from '../utils/exportExcel';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  computeMonthlyItemDetails,
  computeRecapBySnp,
  formatNumber,
  formatRupiah,
} from '../utils/rkasMath';
import { formatTanggalIndo } from '../utils/terbilang';

interface PrintRbkViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  role: UserRole;
  onUpdateSchool: (updates: Partial<SchoolProfile>) => Promise<void>;
}

type PrintTabMode = 'annual' | 'monthly_control' | 'kategori_list';
type MonthFilterMode = number | 'ALL' | 'T1' | 'T2';

interface GroupedMonthlyActivity {
  kode_kegiatan: string;
  uraian_kegiatan: string;
  rows: MonthlyItemDetailRow[];
  subtotal: number;
}

function groupByKegiatan(rows: MonthlyItemDetailRow[]): GroupedMonthlyActivity[] {
  const map = new Map<string, GroupedMonthlyActivity>();
  for (const r of rows) {
    const existing = map.get(r.kode_kegiatan);
    if (existing) {
      existing.rows.push(r);
      existing.subtotal += r.jumlah_rp;
    } else {
      map.set(r.kode_kegiatan, {
        kode_kegiatan: r.kode_kegiatan,
        uraian_kegiatan: r.uraian_kegiatan,
        rows: [r],
        subtotal: r.jumlah_rp,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.kode_kegiatan.localeCompare(b.kode_kegiatan)
  );
}

export const PrintRbkView: React.FC<PrintRbkViewProps> = ({
  school,
  items,
  role,
  onUpdateSchool,
}) => {
  const [printMode, setPrintMode] = useState<PrintTabMode>('monthly_control');
  const [monthFilter, setMonthFilter] = useState<MonthFilterMode>(1);
  const [sumberFilter, setSumberFilter] = useState<string>('ALL');
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | 'BARJAS' | 'MODAL'>('ALL');
  const [exporting, setExporting] = useState<ExportMode | 'monthly_control' | 'kategori_list' | null>(null);
  const [realisasiData, setRealisasiData] = useState<RealisasiStoreState | null>(null);
  const [kategoriPrintTrigger, setKategoriPrintTrigger] = useState(0);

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

  const [verifDate, setVerifDate] = useState(
    school.tgl_verifikasi ||
      new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
  );
  const [verifStatus, setVerifStatus] = useState<'belum' | 'revisi' | 'terverifikasi'>(
    school.status_verifikasi
  );
  const [verifNote, setVerifNote] = useState(school.catatan_verifikasi || '');
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  const paguT1 = school.pagu_tahap_1;
  const paguT2 = school.pagu_tahap_2;
  const totalPagu = paguT1 + paguT2;

  const belanjaT1 = useMemo(
    () => items.reduce((a, b) => a + b.total_tahap_1, 0),
    [items]
  );
  const belanjaT2 = useMemo(
    () => items.reduce((a, b) => a + b.total_tahap_2, 0),
    [items]
  );
  const totalBelanja = belanjaT1 + belanjaT2;

  const isStageBalanced =
    belanjaT1 <= paguT1 && belanjaT2 <= paguT2 && totalBelanja === totalPagu && totalPagu > 0;

  const bySnp = useMemo(
    () => computeRecapBySnp(items, totalPagu),
    [items, totalPagu]
  );

  const sumberOptions = useMemo(() => {
    const set = new Set<string>();
    (school.sumber_dana_list || []).forEach((s) => {
      if (s.kode) set.add(s.kode);
    });
    items.forEach((it) => {
      if (it.sumber_dana) set.add(it.sumber_dana);
    });
    return Array.from(set);
  }, [school.sumber_dana_list, items]);

  const scopedControlItems = useMemo(() => {
    return items.filter((it) => {
      if (sumberFilter !== 'ALL' && it.sumber_dana !== sumberFilter) return false;
      if (kategoriFilter !== 'ALL' && it.kategori !== kategoriFilter) return false;
      return true;
    });
  }, [items, sumberFilter, kategoriFilter]);

  // Precompute stats per month (1..12) for fast month selector chips
  const monthMeta = useMemo(() => {
    return MONTH_NAMES.map((name, idx) => {
      const m = idx + 1;
      const rows = computeMonthlyItemDetails(scopedControlItems, m);
      const total = rows.reduce((acc, r) => acc + r.jumlah_rp, 0);
      return {
        month: m,
        name,
        short: MONTH_SHORT[idx],
        count: rows.length,
        total,
        rows,
      };
    });
  }, [scopedControlItems]);

  const selectedMonthsData = useMemo(() => {
    if (monthFilter === 'ALL') {
      return monthMeta.filter((m) => m.count > 0);
    }
    if (monthFilter === 'T1') {
      return monthMeta.slice(0, 6).filter((m) => m.count > 0);
    }
    if (monthFilter === 'T2') {
      return monthMeta.slice(6, 12).filter((m) => m.count > 0);
    }
    return monthMeta.filter((m) => m.month === monthFilter);
  }, [monthMeta, monthFilter]);

  const kategoriMonthlyRows = useMemo(() => {
    const allRows = buildRealisasiMonthlyRows(
      scopedControlItems,
      realisasiData?.transactions || [],
      realisasiData?.analysisQueue || [],
      realisasiData?.categoryOverrides || {}
    );
    if (monthFilter === 'ALL') return allRows;
    if (monthFilter === 'T1') return allRows.filter((r) => r.bulan >= 1 && r.bulan <= 6);
    if (monthFilter === 'T2') return allRows.filter((r) => r.bulan >= 7 && r.bulan <= 12);
    return allRows.filter((r) => r.bulan === monthFilter);
  }, [scopedControlItems, realisasiData, monthFilter]);

  const handleExcel = async (mode: ExportMode) => {
    setExporting(mode);
    try {
      await exportRkasToExcel(school, items, mode);
    } finally {
      setExporting(null);
    }
  };

  const handleExportMonthlyControl = async () => {
    setExporting('monthly_control');
    try {
      await exportMonthlyControlToExcel(
        school,
        items,
        monthFilter,
        sumberFilter,
        kategoriFilter
      );
    } finally {
      setExporting(null);
    }
  };

  const handleExportKategoriList = async () => {
    setExporting('kategori_list');
    try {
      await exportKategoriListToExcel(school, kategoriMonthlyRows, filterPeriodLabel);
    } finally {
      setExporting(null);
    }
  };

  const handleSubmitToVerif = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({ status_pengesahan: 'diajukan' });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleSaveVerification = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({
        status_verifikasi: verifStatus,
        tgl_verifikasi: verifDate,
        catatan_verifikasi: verifNote,
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleFinalApproval = async () => {
    if (!isStageBalanced) return;
    setSavingWorkflow(true);
    try {
      const today = new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      await onUpdateSchool({
        status_pengesahan: 'disetujui',
        tgl_pengesahan: today,
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleReopenDraft = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({
        status_pengesahan: 'draft',
        tgl_pengesahan: '',
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const filterPeriodLabel =
    monthFilter === 'ALL'
      ? 'Semua Bulan (Jan–Des)'
      : monthFilter === 'T1'
      ? 'Tahap 1 (Jan–Jun)'
      : monthFilter === 'T2'
      ? 'Tahap 2 (Jul–Des)'
      : `Bulan ${MONTH_NAMES[monthFilter - 1]}`;

  return (
    <div className="p-3.5 sm:p-5 md:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-5">
      {/* Control & Workflow Panel (hidden during print) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Export Actions */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Ekspor Lembar Kerja RBK & Kontrol Belanja
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Cetak PDF atau ekspor Excel untuk RBK Tahunan (12 bulan) maupun Kontrol Pembelanjaan per Bulan.
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setPrintMode('monthly_control')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                printMode === 'monthly_control'
                  ? 'bg-white text-blue-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Kontrol Belanja per Bulan</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintMode('kategori_list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                printMode === 'kategori_list'
                  ? 'bg-white text-blue-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>List Barang per Kategori</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintMode('annual')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                printMode === 'annual'
                  ? 'bg-white text-blue-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>RBK Tahunan (12 Bulan)</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {printMode === 'monthly_control' ? (
              <>
                <button
                  type="button"
                  disabled={exporting !== null || selectedMonthsData.length === 0}
                  onClick={handleExportMonthlyControl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {exporting === 'monthly_control'
                      ? 'Menyiapkan Excel...'
                      : `Ekspor Excel (${filterPeriodLabel})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={selectedMonthsData.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF Kontrol</span>
                </button>
              </>
            ) : printMode === 'kategori_list' ? (
              <>
                <button
                  type="button"
                  disabled={exporting !== null || kategoriMonthlyRows.length === 0}
                  onClick={handleExportKategoriList}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {exporting === 'kategori_list'
                      ? 'Menyiapkan Excel...'
                      : `Ekspor Excel (${filterPeriodLabel})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setKategoriPrintTrigger((c) => c + 1)}
                  disabled={kategoriMonthlyRows.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF (A4)</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExcel('active')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {exporting === 'active'
                      ? 'Menyiapkan Excel...'
                      : 'Ekspor Excel (Aktif)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExcel('template')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>
                    {exporting === 'template'
                      ? 'Menyiapkan...'
                      : 'Template Lengkap'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / PDF RBK</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Role-specific Verification & Approval Box */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Alur Verifikasi & Pengesahan Dokumen
            </h3>
            <div className="text-[11px] text-slate-600">
              Verifikasi:{' '}
              <strong className="text-slate-900">
                {school.status_verifikasi === 'terverifikasi'
                  ? 'Terverifikasi'
                  : school.status_verifikasi === 'revisi'
                  ? 'Perlu Perbaikan'
                  : 'Belum'}
              </strong>{' '}
              · Pengesahan:{' '}
              <strong className="text-slate-900">
                {school.status_pengesahan === 'disetujui'
                  ? 'Disetujui Final'
                  : school.status_pengesahan === 'diajukan'
                  ? 'Diajukan'
                  : 'Draf'}
              </strong>
            </div>
          </div>

          {role === 'bendahara' && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600">
                Ajukan kertas kerja RKAS kepada Pengawas Bina untuk verifikasi dan kepada Kepala Sekolah untuk persetujuan final.
              </p>
              <div className="flex flex-wrap gap-2">
                {school.status_pengesahan !== 'disetujui' && (
                  <button
                    type="button"
                    disabled={savingWorkflow || items.length === 0}
                    onClick={handleSubmitToVerif}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ajukan Verifikasi & Persetujuan</span>
                  </button>
                )}
                {school.status_pengesahan === 'disetujui' && (
                  <button
                    type="button"
                    disabled={savingWorkflow}
                    onClick={handleReopenDraft}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Buka Kembali untuk Perubahan (Pergeseran)
                  </button>
                )}
              </div>
            </div>
          )}

          {role === 'pengawas' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={verifStatus}
                  onChange={(e) =>
                    setVerifStatus(e.target.value as 'belum' | 'revisi' | 'terverifikasi')
                  }
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="belum">Belum Diverifikasi</option>
                  <option value="revisi">Perlu Perbaikan</option>
                  <option value="terverifikasi">Terverifikasi</option>
                </select>
                <input
                  type="text"
                  value={verifDate}
                  onChange={(e) => setVerifDate(e.target.value)}
                  placeholder="Contoh: 15 Januari 2027"
                  className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <input
                type="text"
                value={verifNote}
                onChange={(e) => setVerifNote(e.target.value)}
                placeholder="Catatan pemeriksaan kesesuaian SNP dan kode rekening..."
                className="w-full h-8 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                disabled={savingWorkflow}
                onClick={handleSaveVerification}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Simpan Status Verifikasi</span>
              </button>
            </div>
          )}

          {role === 'kepsek' && (
            <div className="space-y-2.5">
              {!isStageBalanced ? (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
                  <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Pengesahan final dicegah: Total belanja ({formatRupiah(totalBelanja)}) harus berimbang persis dengan total pagu ({formatRupiah(totalPagu)}).
                  </span>
                </div>
              ) : (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Pagu Tahap 1, Tahap 2, dan Total Tahunan telah berimbang (Selisih Rp 0). Siap disahkan.
                  </span>
                </div>
              )}
              <button
                type="button"
                disabled={!isStageBalanced || savingWorkflow || school.status_pengesahan === 'disetujui'}
                onClick={handleFinalApproval}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {school.status_pengesahan === 'disetujui'
                    ? 'Dokumen Telah Disetujui Final'
                    : 'Berikan Persetujuan Final RKAS'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Month Filter Bar for Monthly Shopping Control & Kategori List (hidden during print) */}
      {(printMode === 'monthly_control' || printMode === 'kategori_list') && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-700 mr-1">Filter Bulan:</span>
              {(
                [
                  { id: 'ALL', label: 'Semua (Jan–Des)' },
                  { id: 'T1', label: 'Tahap 1 (Jan–Jun)' },
                  { id: 'T2', label: 'Tahap 2 (Jul–Des)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMonthFilter(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                    monthFilter === opt.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter Sumber Dana"
                value={sumberFilter}
                onChange={(e) => setSumberFilter(e.target.value)}
                className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
              >
                <option value="ALL">Semua Sumber Dana</option>
                {sumberOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Kategori Belanja"
                value={kategoriFilter}
                onChange={(e) =>
                  setKategoriFilter(e.target.value as 'ALL' | 'BARJAS' | 'MODAL')
                }
                className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="BARJAS">Barang & Jasa</option>
                <option value="MODAL">Belanja Modal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
            {monthMeta.map((m) => {
              const active = monthFilter === m.month;
              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setMonthFilter(m.month)}
                  className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-blue-900 text-white border-blue-900'
                      : m.count > 0
                      ? 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-blue-50 hover:border-blue-300'
                      : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>{m.short}</span>
                    <span
                      className={`text-[10px] font-mono-num ${
                        active ? 'text-blue-200' : m.count > 0 ? 'text-slate-500' : 'text-slate-300'
                      }`}
                    >
                      {m.count}
                    </span>
                  </div>
                  <div
                    className={`text-[9.5px] font-mono-num truncate mt-0.5 ${
                      active ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {m.total > 0 ? `${(m.total / 1_000_000).toFixed(1)}jt` : '-'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Printable View: Monthly Shopping Control */}
      {printMode === 'monthly_control' && (
        <div className="space-y-6 print:space-y-0">
          {selectedMonthsData.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Tidak ada rincian kegiatan pembelanjaan pada filter bulan/sumber dana/kategori yang dipilih.
            </div>
          ) : (
            selectedMonthsData.map((mData, pageIdx) => {
              const groups = groupByKegiatan(mData.rows);
              const barjasTotal = mData.rows
                .filter((r) => r.kategori !== 'MODAL')
                .reduce((a, b) => a + b.jumlah_rp, 0);
              const modalTotal = mData.rows
                .filter((r) => r.kategori === 'MODAL')
                .reduce((a, b) => a + b.jumlah_rp, 0);
              let seq = 1;

              return (
                <section
                  key={mData.month}
                  className={`bg-white border border-slate-200 rounded-xl p-6 md:p-8 text-black print:border-0 print:rounded-none print:p-0 ${
                    pageIdx > 0 ? 'print:break-before-page' : ''
                  }`}
                >
                  {/* Header */}
                  <div className="border-b-2 border-black pb-3 mb-4">
                    <div className="text-center">
                      <h1 className="text-sm font-bold uppercase tracking-wide text-black">
                        DAFTAR KONTROL PEMBELANJAAN KEGIATAN KERJA RKAS
                      </h1>
                      <div className="text-xs font-bold uppercase text-black mt-0.5">
                        BULAN {mData.name.toUpperCase()} — TAHUN ANGGARAN {school.tahun_anggaran}
                      </div>
                      <div className="text-[11px] text-black mt-0.5">
                        {school.nama_sekolah} · NPSN {school.npsn} · {school.kecamatan}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10.5px] border border-black p-2 bg-white">
                      <div>
                        <span className="block text-[9.5px] uppercase font-medium">Sumber Dana</span>
                        <span className="font-bold">
                          {sumberFilter === 'ALL' ? 'Semua Sumber' : sumberFilter}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9.5px] uppercase font-medium">Jml Kegiatan / Item</span>
                        <span className="font-bold font-mono-num">
                          {groups.length} keg. / {mData.rows.length} item
                        </span>
                      </div>
                      <div>
                        <span className="block text-[9.5px] uppercase font-medium">Barang & Jasa</span>
                        <span className="font-bold font-mono-num">{formatRupiah(barjasTotal)}</span>
                      </div>
                      <div>
                        <span className="block text-[9.5px] uppercase font-medium">Belanja Modal</span>
                        <span className="font-bold font-mono-num">{formatRupiah(modalTotal)}</span>
                      </div>
                      <div className="sm:text-right">
                        <span className="block text-[9.5px] uppercase font-medium">Total Bulan Ini</span>
                        <span className="font-bold font-mono-num">{formatRupiah(mData.total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Grouped Table by Kegiatan */}
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="doc-table text-[9.5px]">
                      <thead>
                        <tr className="bg-white">
                          <th className="px-1.5 py-1.5 text-center font-bold w-[28px]">No</th>
                          <th className="px-1.5 py-1.5 text-left font-bold w-[108px] whitespace-nowrap">
                            Kode Rekening
                          </th>
                          <th className="px-2 py-1.5 text-left font-bold">
                            Rincian Barang / Jasa & Uraian
                          </th>
                          <th className="px-1.5 py-1.5 text-right font-bold w-[44px]">Vol</th>
                          <th className="px-1.5 py-1.5 text-center font-bold w-[58px]">Satuan</th>
                          <th className="px-1.5 py-1.5 text-right font-bold w-[84px] whitespace-nowrap">
                            Harga (Rp)
                          </th>
                          <th className="px-1.5 py-1.5 text-right font-bold w-[92px] whitespace-nowrap">
                            Rencana (Rp)
                          </th>
                          <th className="px-1 py-1.5 text-center font-bold w-[36px]">Cek</th>
                          <th className="px-1.5 py-1.5 text-center font-bold w-[86px]">
                            Realisasi (Rp)
                          </th>
                          <th className="px-1.5 py-1.5 text-center font-bold w-[110px]">
                            No. Bukti / Ket.
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {groups.map((grp) => (
                          <React.Fragment key={grp.kode_kegiatan}>
                            <tr className="bg-slate-100 print:bg-white">
                              <td
                                colSpan={6}
                                className="px-2 py-1 font-bold text-[9.5px] text-black"
                              >
                                <span className="font-mono-num">{grp.kode_kegiatan}</span> —{' '}
                                {grp.uraian_kegiatan}
                              </td>
                              <td className="px-1.5 py-1 text-right font-bold font-mono-num whitespace-nowrap text-black">
                                {formatNumber(grp.subtotal)}
                              </td>
                              <td colSpan={3} className="px-1.5 py-1 text-[8.5px] italic text-slate-600">
                                Subtotal kegiatan ({grp.rows.length} item)
                              </td>
                            </tr>
                            {grp.rows.map((row) => (
                              <tr key={`${mData.month}-${row.id}`} className="bg-white">
                                <td className="px-1.5 py-1.5 text-center">{seq++}</td>
                                <td className="px-1.5 py-1.5 font-mono-num whitespace-nowrap text-[9px]">
                                  {row.kode_rekening}
                                </td>
                                <td className="px-2 py-1.5 leading-snug">
                                  <span className="font-medium">{row.nama_barang}</span>
                                  {row.uraian_custom && (
                                    <span className="text-[8.5px] italic block">
                                      Ket: {row.uraian_custom}
                                    </span>
                                  )}
                                  {row.kategori === 'MODAL' && (
                                    <span className="text-[8px] font-semibold uppercase ml-1">
                                      [Modal]
                                    </span>
                                  )}
                                </td>
                                <td className="px-1.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                                  {formatNumber(row.vol)}
                                </td>
                                <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                                  {row.sat}
                                </td>
                                <td className="px-1.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                                  {formatNumber(row.cost_rp)}
                                </td>
                                <td className="px-1.5 py-1.5 text-right font-mono-num font-semibold whitespace-nowrap">
                                  {formatNumber(row.jumlah_rp)}
                                </td>
                                <td className="px-1 py-1.5 text-center">
                                  <span
                                    className="inline-block w-3.5 h-3.5 border border-black align-middle"
                                    aria-label="Kotak ceklis"
                                  />
                                </td>
                                <td className="px-1.5 py-1.5">&nbsp;</td>
                                <td className="px-1.5 py-1.5">&nbsp;</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}

                        <tr className="bg-[#fff2cc] font-bold">
                          <td colSpan={6} className="px-2 py-1.5 text-right uppercase">
                            Total Rencana Pembelanjaan Bulan {mData.name}
                          </td>
                          <td className="px-1.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                            {formatRupiah(mData.total)}
                          </td>
                          <td colSpan={3} className="px-1.5 py-1.5">&nbsp;</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <p className="text-[9px] text-black mt-2">
                    Petunjuk: Gunakan kolom <strong>Cek</strong>, <strong>Realisasi (Rp)</strong>, dan <strong>No. Bukti / Ket.</strong> untuk mencocokkan pembelanjaan aktual setiap bulan dengan pagu RKAS agar tidak terjadi selisih atau pembelian di luar rencana.
                  </p>

                  {/* Signature block */}
                  <div className="print-break-inside-avoid pt-5 grid grid-cols-3 gap-6 text-center text-[10.5px] text-black">
                    <div>
                      <div>Mengetahui,</div>
                      <div className="font-semibold">Pengawas Bina</div>
                      <div className="h-14" />
                      <div className="font-semibold underline">
                        {school.nama_pengawas || '........................'}
                      </div>
                      <div className="font-mono-num text-[9.5px]">
                        NIP. {school.nip_pengawas || '-'}
                      </div>
                    </div>
                    <div>
                      <div>Menyetujui,</div>
                      <div className="font-semibold">Kepala Sekolah</div>
                      <div className="h-14" />
                      <div className="font-semibold underline">
                        {school.nama_kepsek || '........................'}
                      </div>
                      <div className="font-mono-num text-[9.5px]">
                        NIP. {school.nip_kepsek || '-'}
                      </div>
                    </div>
                    <div>
                      <div>
                        {school.kecamatan}, ................ {school.tahun_anggaran}
                      </div>
                      <div className="font-semibold">Bendahara</div>
                      <div className="h-14" />
                      <div className="font-semibold underline">
                        {school.nama_bendahara || '........................'}
                      </div>
                      <div className="font-mono-num text-[9.5px]">
                        NIP. {school.nip_bendahara || '-'}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Printable View: Rincian List Anggaran & Barang per Kategori (filtered by month) */}
      {printMode === 'kategori_list' && (
        <RealisasiKategoriListCard
          school={school}
          monthlyRows={kategoriMonthlyRows}
          periodLabel={filterPeriodLabel}
          printTrigger={kategoriPrintTrigger}
        />
      )}

      {/* Printable View: Annual RBK Document */}
      {printMode === 'annual' && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 print:border-0 print:p-0 print:rounded-none text-black">
          {/* Kop & Identitas RBK */}
          <div className="border-b-2 border-black pb-4 mb-5">
            <div className="text-center">
              <h1 className="text-base font-bold uppercase tracking-wide text-black">
                RENCANA BELANJA KEGIATAN SEKOLAH (RBK) TAHUN ANGGARAN {school.tahun_anggaran}
              </h1>
              <p className="text-xs text-black mt-0.5">
                Rencana Kegiatan dan Anggaran Sekolah (RKAS) Berbasis Referensi ARKAS 4
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-600 block">Satuan Pendidikan</span>
                <span className="font-semibold text-black">{school.nama_sekolah}</span>
              </div>
              <div>
                <span className="text-slate-600 block">NPSN / Wilayah</span>
                <span className="font-mono-num font-medium text-black">
                  {school.npsn} · {school.kecamatan}
                </span>
              </div>
              <div>
                <span className="text-slate-600 block">Sumber Dana</span>
                <span className="font-medium text-black">{school.sumber_dana}</span>
              </div>
              <div>
                <span className="text-slate-600 block">Total Pagu Penerimaan</span>
                <span className="font-mono-num font-semibold text-black">
                  {formatRupiah(totalPagu)}
                </span>
              </div>
            </div>
          </div>

          {/* Ringkasan Per SNP */}
          <div className="mb-6">
            <h3 className="text-xs font-bold uppercase tracking-wide text-black mb-2">
              A. Ringkasan Rencana Belanja per Standar Nasional Pendidikan (SNP)
            </h3>
            <table className="doc-table text-[11px]">
              <thead>
                <tr className="bg-white">
                  <th className="px-2.5 py-1.5 text-left">Kode</th>
                  <th className="px-2.5 py-1.5 text-left">Uraian Standar Nasional</th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Tahap 1 (Jan–Jun)</th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Tahap 2 (Jul–Des)</th>
                  <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Jumlah Tahunan</th>
                </tr>
              </thead>
              <tbody>
                {bySnp.map((s) => (
                  <tr key={s.kode_program_snp} className="bg-white">
                    <td className="px-2.5 py-1 font-mono-num">{s.kode_program_snp}</td>
                    <td className="px-2.5 py-1">{s.nama_snp}</td>
                    <td className="px-2.5 py-1 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(s.tahap_1)}
                    </td>
                    <td className="px-2.5 py-1 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(s.tahap_2)}
                    </td>
                    <td className="px-2.5 py-1 text-right font-mono-num font-semibold whitespace-nowrap">
                      {formatRupiah(s.total)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#fff2cc] font-bold">
                  <td colSpan={2} className="px-2.5 py-1.5">
                    TOTAL RENCANA BELANJA
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(belanjaT1)}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(belanjaT2)}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(totalBelanja)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Rincian RBK 12 Bulan Ringkas untuk Cetak */}
          <div className="mb-8">
            <h3 className="text-xs font-bold uppercase tracking-wide text-black mb-2">
              B. Rincian Kertas Kerja RKAS & Distribusi Anggaran Bulanan
            </h3>
            <table className="doc-table text-[10px]">
              <thead>
                <tr className="bg-white">
                  <th className="px-2 py-1.5 text-left">Kode Anggaran</th>
                  <th className="px-2 py-1.5 text-left">Rincian Barang / Jasa</th>
                  <th className="px-2 py-1.5 text-right">Harga</th>
                  {MONTH_SHORT.map((m) => (
                    <th key={m} className="px-1 py-1.5 text-right">
                      {m}
                    </th>
                  ))}
                  <th className="px-2 py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="bg-white">
                    <td className="px-2 py-1 font-mono-num whitespace-nowrap">
                      {item.kode_anggaran}
                    </td>
                    <td className="px-2 py-1">{item.nama_barang}</td>
                    <td className="px-2 py-1 text-right font-mono-num whitespace-nowrap">
                      {formatRupiah(item.harga_satuan)}
                    </td>
                    {MONTH_SHORT.map((_, idx) => {
                      const j = item.months[String(idx + 1)]?.jumlah_rp || 0;
                      return (
                        <td key={idx} className="px-1 py-1 text-right font-mono-num">
                          {j > 0 ? (j / 1000).toLocaleString('id-ID') + 'k' : '-'}
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-right font-mono-num font-semibold whitespace-nowrap">
                      {formatRupiah(item.total_tahunan)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[10px] text-black mt-1">
              Catatan: Nilai bulanan pada tampilan cetak ringkas disajikan dalam ribuan rupiah (k); rincian penuh per bulan (Vol, Sat, Cost, Jumlah) tersedia pada tab <strong>Kontrol Belanja per Bulan</strong> atau ekspor Excel (.xlsx).
            </p>
          </div>

          {/* 3-Column Official Signature Block */}
          <div className="print-break-inside-avoid pt-6 border-t border-black grid grid-cols-3 gap-6 text-center text-xs text-black">
            <div>
              <div>Telah diverifikasi</div>
              <div>Tanggal {school.tgl_verifikasi ? formatTanggalIndo(school.tgl_verifikasi) : '[DD Month YYYY]'}</div>
              <div className="font-semibold mt-1">Pengawas Bina</div>
              <div className="h-16" />
              <div className="font-semibold underline">
                {school.nama_pengawas || '[Nama Pengawas Bina]'}
              </div>
              <div className="font-mono-num text-[11px]">
                NIP. {school.nip_pengawas || '[NIP Pengawas]'}
              </div>
            </div>

            <div>
              <div>Mengetahui,</div>
              <div className="font-semibold mt-1">Kepala Sekolah,</div>
              <div className="h-20" />
              <div className="font-semibold underline">
                {school.nama_kepsek || '[Nama Kepala Sekolah]'}
              </div>
              <div className="font-mono-num text-[11px]">
                NIP. {school.nip_kepsek || '[NIP Kepala Sekolah]'}
              </div>
            </div>

            <div>
              <div>{school.kecamatan}, {school.tgl_pengesahan ? formatTanggalIndo(school.tgl_pengesahan) : '................ 2027'}</div>
              <div className="font-semibold mt-1">Bendahara,</div>
              <div className="h-20" />
              <div className="font-semibold underline">
                {school.nama_bendahara || '[Nama Bendahara]'}
              </div>
              <div className="font-mono-num text-[11px]">
                NIP. {school.nip_bendahara || '[NIP Bendahara]'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
