import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DokumenId,
  DokumenPelaporanSettings,
  KasMonthlyOverride,
  TimBosMember,
  TimPbjMember,
} from '../types/dokumen';
import { BudgetItem, HonorEntry, SchoolProfile } from '../types/rkas';
import { RealisasiStoreState } from '../types/realisasi';
import { dbGet, dbSet } from '../services/localDb';
import {
  buildDefaultPbjRows,
  computeDokumenAggregates,
  createDefaultDokumenSettings,
} from '../utils/dokumenCalc';
import { MONTH_NAMES, formatRupiah } from '../utils/rkasMath';
import {
  DocBeritaAcara,
  DocCoverRkas,
  DocDaftarTim,
  DocDataDanaBos,
  DocLembarPengesahan,
  DocSkTimBos,
  DocSuratEdaran,
} from './dokumen/DokumenPages';
import {
  DocAnalisisBuku,
  DocAnalisisHonor,
  DocAnalisisPemeliharaan,
} from './dokumen/DokumenAnalisisPages';
import { DocSkPbj } from './dokumen/DokumenSkPbjPage';
import {
  DENOM_KERTAS,
  DENOM_LOGAM,
  DocBaPemeriksaanKas,
  DocRegisterPenutupanKas,
  getMonthEndDateInfo,
} from './dokumen/DokumenKasPages';

interface DokumenPelaporanViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  honorEntries?: HonorEntry[];
}

const ALL_MONTHS_1_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const DOC_TABS: Array<{ id: DokumenId; label: string; meta: string; orientation: string }> = [
  { id: 'all', label: 'Semua Dokumen', meta: '21+ hal.', orientation: 'A4 Campuran' },
  { id: 'data_bos', label: '1. Data Dana BOS', meta: '1 hal.', orientation: 'Portrait' },
  { id: 'surat_edaran', label: '2. Surat Edaran', meta: '2 hal.', orientation: 'Portrait' },
  { id: 'pengesahan', label: '3. Lembar Pengesahan', meta: '1 hal.', orientation: 'Landscape' },
  { id: 'cover', label: '4. Cover / Sampul', meta: '1 hal.', orientation: 'Landscape' },
  { id: 'berita_acara', label: '5. Berita Acara', meta: '2 hal.', orientation: 'Portrait' },
  { id: 'daftar_tim', label: '6. Daftar Tim', meta: '1 hal.', orientation: 'Portrait' },
  { id: 'sk_tim', label: '7. SK Tim BOS', meta: '4 hal.', orientation: 'Portrait' },
  { id: 'analisis_honor', label: '8. Analisis Honor', meta: '1+ hal.', orientation: 'Portrait' },
  { id: 'analisis_buku', label: '9. Analisis Buku', meta: '1+ hal.', orientation: 'Portrait' },
  { id: 'analisis_pemeliharaan', label: '10. Analisis Pemeliharaan', meta: '1+ hal.', orientation: 'Portrait' },
  { id: 'sk_pbj', label: '11. SK PBJ', meta: '4 hal.', orientation: 'Portrait' },
  { id: 'ba_pemeriksaan_kas', label: '12. BA Pemeriksaan Kas', meta: '1–12 hal.', orientation: 'Portrait' },
  { id: 'register_penutupan_kas', label: '13. Register Penutupan Kas', meta: '1–12 hal.', orientation: 'Portrait' },
];

export const DokumenPelaporanView: React.FC<DokumenPelaporanViewProps> = ({
  school,
  items,
  honorEntries = [],
}) => {
  const [activeDoc, setActiveDoc] = useState<DokumenId>('data_bos');
  const [settings, setSettings] = useState<DokumenPelaporanSettings>(() =>
    createDefaultDokumenSettings(school)
  );
  const [loaded, setLoaded] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [toolbarCollapsed, setToolbarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dokumenToolbarCollapsed') === '1';
    } catch {
      return false;
    }
  });
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [previewScale, setPreviewScale] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    if (window.innerWidth < 460) return 0.4;
    if (window.innerWidth < 680) return 0.5;
    if (window.innerWidth < 1024) return 0.75;
    return 1;
  });
  const [realisasiData, setRealisasiData] = useState<RealisasiStoreState | null>(null);
  const [kasMonth, setKasMonth] = useState<number | 'all'>(1);
  const [kasEditorMonth, setKasEditorMonth] = useState<number>(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleToolbarCollapsed = () => {
    setToolbarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dokumenToolbarCollapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) setEditorOpen(false);
      return next;
    });
  };

  const agg = useMemo(() => computeDokumenAggregates(school, items), [school, items]);

  // Load persisted document settings & realisasi data from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [saved, savedRealisasi] = await Promise.all([
          dbGet<DokumenPelaporanSettings>('docSettings'),
          dbGet<RealisasiStoreState>('realisasiData'),
        ]);
        if (!cancelled && saved) {
          setSettings((prev) => ({ ...prev, ...saved }));
        }
        if (!cancelled && savedRealisasi) {
          setRealisasiData(savedRealisasi);
        }
      } catch {
        // Fallback to defaults silently
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save settings whenever edited (debounced)
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      dbSet('docSettings', settings).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [settings, loaded]);

  const activeOrientation: 'portrait' | 'landscape' | 'mixed' =
    activeDoc === 'pengesahan' || activeDoc === 'cover'
      ? 'landscape'
      : activeDoc === 'all'
      ? 'mixed'
      : 'portrait';

  // Keep dynamic @page rule synced so browser Print-to-PDF uses exact A4 + 15mm (1,5 cm) margins
  useEffect(() => {
    const styleId = 'rkas-dokumen-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    if (activeOrientation === 'landscape') {
      styleEl.textContent = `
        @media print {
          @page { size: A4 landscape; margin: 15mm; }
          .doc-sheet-landscape { page: auto !important; }
        }
      `;
    } else if (activeOrientation === 'portrait') {
      styleEl.textContent = `
        @media print {
          @page { size: A4 portrait; margin: 15mm; }
          .doc-sheet-portrait { page: auto !important; }
        }
      `;
    } else {
      styleEl.textContent = `
        @media print {
          @page { size: A4 portrait; margin: 15mm; }
          @page a4-portrait { size: A4 portrait; margin: 15mm; }
          @page a4-landscape { size: A4 landscape; margin: 15mm; }
          .doc-sheet-portrait { page: a4-portrait; }
          .doc-sheet-landscape { page: a4-landscape; }
        }
      `;
    }

    return () => {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, [activeOrientation]);

  const updateField = <K extends keyof DokumenPelaporanSettings>(
    key: K,
    val: DokumenPelaporanSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  const updateExtraMember = (index: number, patch: Partial<TimBosMember>) => {
    setSettings((prev) => {
      const next = [...prev.daftarTimRows];
      if (!next[index]) return prev;
      next[index] = { ...next[index], ...patch };
      return { ...prev, daftarTimRows: next };
    });
  };

  const activePbjRows: TimPbjMember[] =
    settings.timPbjRows && settings.timPbjRows.length > 0
      ? settings.timPbjRows
      : buildDefaultPbjRows(school);

  const updatePbjMember = (index: number, patch: Partial<TimPbjMember>) => {
    setSettings((prev) => {
      const base =
        prev.timPbjRows && prev.timPbjRows.length > 0
          ? [...prev.timPbjRows]
          : buildDefaultPbjRows(school);
      if (!base[index]) return prev;
      base[index] = { ...base[index], ...patch };
      return { ...prev, timPbjRows: base };
    });
  };

  const addPbjMember = () => {
    setSettings((prev) => {
      const base =
        prev.timPbjRows && prev.timPbjRows.length > 0
          ? [...prev.timPbjRows]
          : buildDefaultPbjRows(school);
      base.push({
        id: `pbj_${Date.now()}`,
        nama: '',
        nip: '',
        jabatanKedinasan: 'Guru',
        jabatanTim: 'Anggota',
      });
      return { ...prev, timPbjRows: base };
    });
  };

  const removePbjMember = (index: number) => {
    setSettings((prev) => {
      const base =
        prev.timPbjRows && prev.timPbjRows.length > 0
          ? [...prev.timPbjRows]
          : buildDefaultPbjRows(school);
      if (base.length <= 1) return prev;
      base.splice(index, 1);
      return { ...prev, timPbjRows: base };
    });
  };

  const isKasDoc =
    activeDoc === 'ba_pemeriksaan_kas' || activeDoc === 'register_penutupan_kas';
  const kasMonthsList = kasMonth === 'all' ? ALL_MONTHS_1_12 : [kasMonth];
  const activeKasEditorMonth =
    isKasDoc && typeof kasMonth === 'number' ? kasMonth : kasEditorMonth;
  const activeKasOverride: KasMonthlyOverride =
    settings.kasMonthlyOverrides?.[String(activeKasEditorMonth)] || {};

  const updateKasOverride = (month: number, patch: Partial<KasMonthlyOverride>) => {
    const key = String(month);
    setSettings((prev) => {
      const existing = prev.kasMonthlyOverrides?.[key] || {};
      return {
        ...prev,
        kasMonthlyOverrides: {
          ...(prev.kasMonthlyOverrides || {}),
          [key]: { ...existing, ...patch },
        },
      };
    });
  };

  const updateKasDenom = (
    month: number,
    kind: 'kertas' | 'logam',
    denom: number,
    rawVal: string
  ) => {
    const qty = Math.max(0, Math.floor(Number(rawVal) || 0));
    const key = String(month);
    setSettings((prev) => {
      const existing = prev.kasMonthlyOverrides?.[key] || {};
      const nextBucket = { ...(existing[kind] || {}), [String(denom)]: qty };
      return {
        ...prev,
        kasMonthlyOverrides: {
          ...(prev.kasMonthlyOverrides || {}),
          [key]: { ...existing, [kind]: nextBucket },
        },
      };
    });
  };

  const handleSaveNow = async () => {
    try {
      await dbSet('docSettings', settings);
      setSaveToast('Pengaturan dokumen tersimpan.');
      setTimeout(() => setSaveToast(null), 2500);
    } catch {
      setSaveToast('Gagal menyimpan pengaturan dokumen.');
      setTimeout(() => setSaveToast(null), 3000);
    }
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultDokumenSettings(school);
    setSettings(fresh);
    dbSet('docSettings', fresh).catch(() => {});
    setSaveToast('Pengaturan dikembalikan ke default profil sekolah.');
    setTimeout(() => setSaveToast(null), 2500);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type)) {
      setSaveToast('Format logo harus PNG, JPG, WebP, atau SVG.');
      setTimeout(() => setSaveToast(null), 3500);
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSaveToast('Ukuran logo maksimal 5 MB.');
      setTimeout(() => setSaveToast(null), 3000);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateField('logoDataUrl', reader.result);
        setSaveToast('Logo berhasil diunggah dan tersimpan otomatis.');
        setTimeout(() => setSaveToast(null), 3000);
      }
    };
    reader.onerror = () => {
      setSaveToast('Gagal membaca file logo dari perangkat.');
      setTimeout(() => setSaveToast(null), 3000);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetLogo = () => {
    updateField('logoDataUrl', '');
    setSaveToast('Logo dikembalikan ke logo default.');
    setTimeout(() => setSaveToast(null), 2500);
  };

  const logoScale = Math.min(220, Math.max(60, Number(settings.logoScale) || 125));
  const setLogoScale = (val: number) => {
    const clamped = Math.min(220, Math.max(60, Math.round(val / 5) * 5));
    updateField('logoScale', clamped);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const scaleClass =
    previewScale <= 0.42
      ? 'doc-preview-scale-40'
      : previewScale <= 0.52
      ? 'doc-preview-scale-50'
      : previewScale <= 0.65
      ? 'doc-preview-scale-60'
      : previewScale <= 0.78
      ? 'doc-preview-scale-75'
      : previewScale <= 0.9
      ? 'doc-preview-scale-85'
      : 'doc-preview-scale-100';

  return (
    <div className="flex-1 flex flex-col min-h-0 print:block print:h-auto print:overflow-visible">
      {/* Control Chrome (hidden during print) */}
      <div
        className={`no-print bg-white border-b border-slate-200 px-4 shrink-0 ${
          toolbarCollapsed ? 'py-1.5' : 'py-2.5 space-y-2.5'
        }`}
      >
        {toolbarCollapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs text-slate-700">
              <span className="font-semibold text-blue-900 truncate">
                {DOC_TABS.find((t) => t.id === activeDoc)?.label || 'Dokumen Pelaporan'}
              </span>
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                ·{' '}
                {isKasDoc
                  ? kasMonth === 'all'
                    ? 'Jan–Des (12 hal.)'
                    : `${MONTH_NAMES[kasMonth - 1]} ${school.tahun_anggaran || 2027} (${getMonthEndDateInfo(school.tahun_anggaran || 2027, kasMonth).formatted})`
                  : DOC_TABS.find((t) => t.id === activeDoc)?.meta}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {activeDoc === 'all' ? 'Cetak (19+ Hal.)' : 'Cetak / PDF'}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleToolbarCollapsed}
                title="Tampilkan kembali panel dokumen, zoom, logo, dan daftar halaman"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Tampilkan Panel</span>
              </button>
            </div>
          </div>
        ) : (
        <>
        {/* Top Row: Status + Actions */}
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {agg.isBalanced ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md leading-snug max-w-full">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>RKAS Seimbang ({formatRupiah(agg.totalBelanja)}) · Siap Cetak PDF</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200 rounded-md leading-snug max-w-full">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Selisih RKAS: {formatRupiah(agg.sisaTotal)} (tetap dapat dipratinjau &amp; diedit)
                </span>
              </span>
            )}
            <span className="hidden sm:inline text-[11px] text-slate-500 whitespace-nowrap">
              A4 · Margin 1,5 cm · Fit to page
            </span>
            {saveToast && (
              <span className="text-[11px] font-medium text-emerald-700">{saveToast}</span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 w-full lg:w-auto shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />

            <select
              aria-label="Skala Pratinjau"
              title="Skala tampilan layar (tidak mempengaruhi hasil cetak PDF)"
              value={previewScale}
              onChange={(e) => setPreviewScale(Number(e.target.value))}
              className="h-9 sm:h-8 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 w-full sm:w-auto"
            >
              <option value={0.4}>Zoom 40%</option>
              <option value={0.5}>Zoom 50%</option>
              <option value={0.6}>Zoom 60%</option>
              <option value={0.75}>Zoom 75%</option>
              <option value={0.82}>Zoom 85%</option>
              <option value={1}>Zoom 100%</option>
            </select>

            <div className="inline-flex items-center w-full sm:w-auto">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Unggah logo sekolah / daerah dari perangkat (PNG, JPG, WebP, SVG — maks. 5 MB)"
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors ${
                  settings.logoDataUrl ? 'rounded-l-md border-r-0' : 'rounded-md'
                }`}
              >
                {settings.logoDataUrl ? (
                  <img
                    src={settings.logoDataUrl}
                    alt="Preview Logo"
                    className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0"
                  />
                ) : (
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">{settings.logoDataUrl ? 'Ganti Logo' : 'Upload Logo'}</span>
              </button>
              {settings.logoDataUrl && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  title="Hapus logo kustom dan kembali ke logo default"
                  className="inline-flex items-center justify-center h-9 sm:h-8 px-2 text-red-700 bg-white border border-slate-300 rounded-r-md hover:bg-red-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-between sm:justify-start gap-1 h-9 sm:h-8 px-2 bg-white border border-slate-300 rounded-md"
              title="Atur ukuran logo pada seluruh dokumen (60%–220%)"
            >
              <button
                type="button"
                aria-label="Perkecil logo"
                onClick={() => setLogoScale(logoScale - 10)}
                disabled={logoScale <= 60}
                className="p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30 shrink-0"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                aria-label="Ukuran Logo"
                min={60}
                max={220}
                step={5}
                value={logoScale}
                onChange={(e) => setLogoScale(Number(e.target.value))}
                className="flex-1 sm:flex-none sm:w-16 h-1.5 accent-blue-900 cursor-pointer"
              />
              <button
                type="button"
                aria-label="Perbesar logo"
                onClick={() => setLogoScale(logoScale + 10)}
                disabled={logoScale >= 220}
                className="p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-semibold font-mono-num text-slate-700 w-9 text-right shrink-0">
                {logoScale}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => setEditorOpen((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                editorOpen
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Data Dokumen</span>
              {editorOpen ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {activeDoc === 'all' ? 'Cetak PDF' : 'Cetak / PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleToolbarCollapsed}
              title="Sembunyikan panel kontrol agar area pratinjau lebih luas"
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              <span>Sembunyikan</span>
            </button>
          </div>
        </div>

        {/* Document Selector Tabs */}
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto touch-scroll-x pb-1 sm:pb-0">
          {DOC_TABS.map((tab) => {
            const active = activeDoc === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveDoc(tab.id)}
                title={`${tab.label} (${tab.meta} · ${tab.orientation})`}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] ${
                    active ? 'text-blue-200' : 'text-slate-400'
                  }`}
                >
                  {tab.meta}
                </span>
              </button>
            );
          })}
        </div>

        {/* Contextual Periode & Sumber Angka Bar for Kas Documents */}
        {isKasDoc && (
          <div className="flex flex-wrap items-center gap-2.5 px-3 py-2 bg-blue-50/70 border border-blue-200 rounded-md text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-blue-900">Periode Bulan:</span>
              <select
                value={kasMonth === 'all' ? 'all' : String(kasMonth)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'all') {
                    setKasMonth('all');
                  } else {
                    const num = Number(val);
                    setKasMonth(num);
                    setKasEditorMonth(num);
                  }
                }}
                className="h-7 px-2 bg-white border border-blue-300 rounded text-xs font-medium text-slate-800"
              >
                <option value="all">Semua Bulan (Jan–Des · 12 Hal.)</option>
                {ALL_MONTHS_1_12.map((m) => {
                  const info = getMonthEndDateInfo(school.tahun_anggaran || 2027, m);
                  return (
                    <option key={m} value={String(m)}>
                      {MONTH_NAMES[m - 1]} ({info.formatted})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-700">Sumber Angka:</span>
              <select
                value={settings.kasDataSource || 'realisasi'}
                onChange={(e) =>
                  updateField(
                    'kasDataSource',
                    e.target.value === 'rkas' ? 'rkas' : 'realisasi'
                  )
                }
                className="h-7 px-2 bg-white border border-slate-300 rounded text-xs text-slate-800"
              >
                <option value="realisasi">Realisasi BKU (Penerimaan & Transaksi)</option>
                <option value="rkas">Rencana Kertas Kerja RKAS</option>
              </select>
            </div>

            <span className="text-[11px] text-slate-600 ml-auto">
              Tanggal laporan otomatis akhir bulan (
              <strong>
                {kasMonth === 'all'
                  ? `31 Januari – 31 Desember ${school.tahun_anggaran || 2027}`
                  : getMonthEndDateInfo(school.tahun_anggaran || 2027, kasMonth).formatted}
              </strong>
              ). Edit SK & pecahan uang di tombol <strong>Data Dokumen</strong>.
            </span>
          </div>
        )}

        {/* Hint for Print Dialog */}
        <div className="text-[11px] text-slate-500">
          Saat dialog cetak terbuka: pilih tujuan <strong>Simpan sebagai PDF</strong>, ukuran kertas{' '}
          <strong>A4</strong>, margin <strong>Default / 1,5 cm</strong>, dan aktifkan{' '}
          <strong>Grafis latar belakang (Background graphics)</strong> agar warna tabel & sampul tampil penuh.
          {activeDoc === 'all' && (
            <span className="text-amber-700 ml-1">
              Catatan: mode <strong>Semua Dokumen</strong> berisi campuran Portrait & Landscape — jika browser Anda memaksa 1 orientasi, cetak terpisah untuk <em>Lembar Pengesahan</em> dan <em>Cover</em>.
            </span>
          )}
        </div>

        {/* Collapsible Metadata Editor */}
        {editorOpen && (
          <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-4 space-y-4 max-h-[55vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Lengkapi Identitas, Nomor Surat, & Pejabat Penandatangan
                </h3>
                <p className="text-[11px] text-slate-500">
                  Nama sekolah, NPSN, pagu, Kepsek, Bendahara, dan Pengawas diambil otomatis dari menu{' '}
                  <strong>Profil & Pagu</strong>.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveNow}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800"
                >
                  <Save className="w-3 h-3" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kabupaten / Kota
                </label>
                <input
                  type="text"
                  value={settings.kabupaten}
                  onChange={(e) => updateField('kabupaten', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Provinsi
                </label>
                <input
                  type="text"
                  value={settings.provinsi}
                  onChange={(e) => updateField('provinsi', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Alamat Lengkap Sekolah (Kop Surat)
                </label>
                <input
                  type="text"
                  value={settings.alamatSekolah}
                  onChange={(e) => updateField('alamatSekolah', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Email Sekolah
                </label>
                <input
                  type="email"
                  value={settings.emailSekolah}
                  onChange={(e) => updateField('emailSekolah', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Jumlah Peserta Didik (Cut-Off)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.jumlahSiswa}
                  onChange={(e) => updateField('jumlahSiswa', Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Satuan Biaya BOS / Siswa (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.satuanBiayaSiswa}
                  onChange={(e) =>
                    updateField('satuanBiayaSiswa', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Silpa / Sisa Dana Tahun Lalu (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.sisaTahunLalu}
                  onChange={(e) =>
                    updateField('sisaTahunLalu', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Bulan Cut-Off Jumlah Siswa
                </label>
                <input
                  type="text"
                  value={settings.bulanCutOffSiswa}
                  onChange={(e) => updateField('bulanCutOffSiswa', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nomor Surat Edaran
                </label>
                <input
                  type="text"
                  value={settings.nomorSuratEdaran}
                  onChange={(e) => updateField('nomorSuratEdaran', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nomor SK Tim BOS
                </label>
                <input
                  type="text"
                  value={settings.nomorSk}
                  onChange={(e) => updateField('nomorSk', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tanggal Surat Edaran / Pengesahan
                </label>
                <input
                  type="date"
                  value={settings.tanggalDokumen}
                  onChange={(e) => updateField('tanggalDokumen', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tanggal Rapat Berita Acara / Tim
                </label>
                <input
                  type="date"
                  value={settings.tanggalRapat}
                  onChange={(e) => updateField('tanggalRapat', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tempat Rapat
                </label>
                <input
                  type="text"
                  value={settings.tempatRapat}
                  onChange={(e) => updateField('tempatRapat', e.target.value)}
                  placeholder={school.nama_sekolah}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tanggal Penetapan SK
                </label>
                <input
                  type="date"
                  value={settings.tanggalSk}
                  onChange={(e) => updateField('tanggalSk', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Ditetapkan di (SK)
                </label>
                <input
                  type="text"
                  value={settings.tempatTetapSk}
                  onChange={(e) => updateField('tempatTetapSk', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Komite Sekolah
                </label>
                <input
                  type="text"
                  value={settings.namaKomite}
                  onChange={(e) => updateField('namaKomite', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Sekretaris Dinas (Pengesahan)
                </label>
                <input
                  type="text"
                  value={settings.namaSekdis}
                  onChange={(e) => updateField('namaSekdis', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Pangkat / Gol. Sekdis
                </label>
                <input
                  type="text"
                  value={settings.pangkatSekdis}
                  onChange={(e) => updateField('pangkatSekdis', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  NIP Sekretaris Dinas
                </label>
                <input
                  type="text"
                  value={settings.nipSekdis}
                  onChange={(e) => updateField('nipSekdis', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Unsur Guru (Tim BOS / BA)
                </label>
                <input
                  type="text"
                  value={settings.namaUnsurGuru}
                  onChange={(e) => updateField('namaUnsurGuru', e.target.value)}
                  placeholder="Isi nama guru..."
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  NIP Unsur Guru
                </label>
                <input
                  type="text"
                  value={settings.nipUnsurGuru}
                  onChange={(e) => updateField('nipUnsurGuru', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Unsur Orangtua (Tim BOS / BA)
                </label>
                <input
                  type="text"
                  value={settings.namaUnsurOrtu}
                  onChange={(e) => updateField('namaUnsurOrtu', e.target.value)}
                  placeholder="Isi perwakilan orangtua..."
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Logo Daerah / Sekolah (PNG/JPG/WebP/SVG, maks. 5 MB)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium bg-white border border-slate-300 rounded-md hover:bg-slate-100 flex-1 justify-center"
                  >
                    {settings.logoDataUrl ? (
                      <img
                        src={settings.logoDataUrl}
                        alt="Logo Terunggah"
                        className="w-4 h-4 object-contain shrink-0"
                      />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{settings.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                  </button>
                  {settings.logoDataUrl && (
                    <button
                      type="button"
                      onClick={handleResetLogo}
                      title="Kembali ke logo default"
                      className="h-8 px-2 text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Ukuran Logo ({logoScale}%)
                </label>
                <div className="flex items-center gap-1.5 h-8">
                  <input
                    type="range"
                    min={60}
                    max={220}
                    step={5}
                    value={logoScale}
                    onChange={(e) => setLogoScale(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-blue-900 cursor-pointer"
                  />
                  {[100, 125, 160].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLogoScale(preset)}
                      className={`h-7 px-1.5 text-[10px] font-medium rounded border transition-colors ${
                        logoScale === preset
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Golongan Kepala Sekolah (Lampiran SK)
                </label>
                <input
                  type="text"
                  value={settings.golKepsek}
                  onChange={(e) => updateField('golKepsek', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Golongan Bendahara (Lampiran SK)
                </label>
                <input
                  type="text"
                  value={settings.golBendahara}
                  onChange={(e) => updateField('golBendahara', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Golongan Unsur Guru (Lampiran SK)
                </label>
                <input
                  type="text"
                  value={settings.golUnsurGuru}
                  onChange={(e) => updateField('golUnsurGuru', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Dasar Hukum Surat Edaran
                </label>
                <input
                  type="text"
                  value={settings.dasarHukumSuratEdaran}
                  onChange={(e) => updateField('dasarHukumSuratEdaran', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Dasar Hukum Berita Acara & SK
                </label>
                <input
                  type="text"
                  value={settings.dasarHukumBeritaAcara}
                  onChange={(e) => updateField('dasarHukumBeritaAcara', e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            {/* Extra attendance rows 6-10 for Daftar Tim Penyusun */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="text-[11px] font-semibold text-slate-700">
                Baris Tambahan Daftar Tim Penyusun RKAS (No. 6–10)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:gap-1.5">
                {settings.daftarTimRows.slice(0, 5).map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs p-2 sm:p-0 bg-slate-50 sm:bg-transparent rounded-md sm:rounded-none border border-slate-200 sm:border-0"
                  >
                    <span className="sm:col-span-1 flex items-center sm:justify-center text-[11px] font-semibold sm:font-medium text-slate-600 sm:text-slate-500">
                      #{idx + 6}
                    </span>
                    <input
                      type="text"
                      placeholder="Nama lengkap"
                      value={row.nama}
                      onChange={(e) => updateExtraMember(idx, { nama: e.target.value })}
                      className="sm:col-span-4 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      placeholder="NIP"
                      value={row.nip}
                      onChange={(e) => updateExtraMember(idx, { nip: e.target.value })}
                      className="sm:col-span-3 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded font-mono-num"
                    />
                    <input
                      type="text"
                      placeholder="Jabatan"
                      value={row.jabatan}
                      onChange={(e) => updateExtraMember(idx, { jabatan: e.target.value })}
                      className="sm:col-span-4 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* SK Tim Pelaksana PBJ Settings */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700">
                  Data SK Tim Pelaksana Pengadaan Barang/Jasa (SK PBJ)
                </div>
                <button
                  type="button"
                  onClick={addPbjMember}
                  className="inline-flex items-center gap-1 h-6 px-2 text-[10px] font-medium text-blue-900 bg-white border border-blue-200 rounded hover:bg-blue-50"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah Anggota PBJ</span>
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nomor SK PBJ
                  </label>
                  <input
                    type="text"
                    value={settings.nomorSkPbj ?? `400.3.5.5/ - /${(school.tahun_anggaran || 2027) - 1}`}
                    onChange={(e) => updateField('nomorSkPbj', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanggal Penetapan SK PBJ
                  </label>
                  <input
                    type="date"
                    value={settings.tanggalSkPbj ?? `${(school.tahun_anggaran || 2027) - 1}-12-07`}
                    onChange={(e) => updateField('tanggalSkPbj', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:gap-1.5">
                {activePbjRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs items-stretch sm:items-center p-2 sm:p-0 bg-slate-50 sm:bg-transparent rounded-md sm:rounded-none border border-slate-200 sm:border-0"
                  >
                    <div className="sm:col-span-1 flex items-center justify-between sm:justify-center">
                      <span className="text-[11px] font-semibold sm:font-medium text-slate-600 sm:text-slate-500">
                        #{idx + 1}
                      </span>
                      {activePbjRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePbjMember(idx)}
                          title="Hapus anggota"
                          className="sm:hidden p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder={
                        idx === 0
                          ? school.nama_kepsek || 'Nama Ketua'
                          : idx === 1
                          ? school.nama_bendahara || 'Nama Bendahara'
                          : 'Nama anggota'
                      }
                      value={row.nama}
                      onChange={(e) => updatePbjMember(idx, { nama: e.target.value })}
                      className="sm:col-span-3 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      placeholder="NIP"
                      value={row.nip}
                      onChange={(e) => updatePbjMember(idx, { nip: e.target.value })}
                      className="sm:col-span-3 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded font-mono-num"
                    />
                    <input
                      type="text"
                      placeholder="Jabatan Kedinasan"
                      value={row.jabatanKedinasan}
                      onChange={(e) => updatePbjMember(idx, { jabatanKedinasan: e.target.value })}
                      className="sm:col-span-2 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                    <input
                      type="text"
                      placeholder="Jabatan dalam Tim"
                      value={row.jabatanTim}
                      onChange={(e) => updatePbjMember(idx, { jabatanTim: e.target.value })}
                      className="sm:col-span-2 h-8 sm:h-7 px-2 bg-white border border-slate-300 rounded"
                    />
                    <div className="hidden sm:flex sm:col-span-1 justify-center">
                      {activePbjRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePbjMember(idx)}
                          title="Hapus anggota"
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Data SK & Rincian Pecahan Kas (BA Pemeriksaan Kas & Register Penutupan Kas) */}
            <div className="pt-2 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700">
                  Data BA Pemeriksaan Kas & Register Penutupan Kas
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-slate-600">Edit Pecahan Bulan:</span>
                  <select
                    value={String(activeKasEditorMonth)}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      setKasEditorMonth(m);
                      if (isKasDoc && kasMonth !== 'all') setKasMonth(m);
                    }}
                    className="h-6 px-2 bg-white border border-slate-300 rounded text-[11px]"
                  >
                    {ALL_MONTHS_1_12.map((m) => (
                      <option key={m} value={String(m)}>
                        {MONTH_NAMES[m - 1]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Label Sumber Dana
                  </label>
                  <input
                    type="text"
                    placeholder="BOSP REGULER"
                    value={settings.kasSumberDanaLabel ?? ''}
                    onChange={(e) => updateField('kasSumberDanaLabel', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nomor SK Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    placeholder="821.2/Kep.520-BKPSDM/..."
                    value={settings.skKepsekNomor ?? ''}
                    onChange={(e) => updateField('skKepsekNomor', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanggal SK Kepala Sekolah
                  </label>
                  <input
                    type="date"
                    value={settings.skKepsekTanggal ?? ''}
                    onChange={(e) => updateField('skKepsekTanggal', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nomor SK Bupati (Bendahara)
                  </label>
                  <input
                    type="text"
                    placeholder="100.3.3.2/Kep. - /BKAD/..."
                    value={settings.skBupatiNomor ?? ''}
                    onChange={(e) => updateField('skBupatiNomor', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanggal SK Bupati
                  </label>
                  <input
                    type="date"
                    value={settings.skBupatiTanggal ?? ''}
                    onChange={(e) => updateField('skBupatiTanggal', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nomor SK Kepsek (Bendahara)
                  </label>
                  <input
                    type="text"
                    placeholder={settings.nomorSk || '900/Kep. - /...'}
                    value={settings.skBendaharaNomor ?? ''}
                    onChange={(e) => updateField('skBendaharaNomor', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanggal SK Bendahara
                  </label>
                  <input
                    type="date"
                    value={settings.skBendaharaTanggal ?? ''}
                    onChange={(e) => updateField('skBendaharaTanggal', e.target.value)}
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Override Penerimaan (Rp, opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Otomatis dari data"
                    value={
                      typeof activeKasOverride.penerimaanOverride === 'number'
                        ? activeKasOverride.penerimaanOverride
                        : ''
                    }
                    onChange={(e) =>
                      updateKasOverride(activeKasEditorMonth, {
                        penerimaanOverride: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Override Pengeluaran (Rp, opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Otomatis dari data"
                    value={
                      typeof activeKasOverride.pengeluaranOverride === 'number'
                        ? activeKasOverride.pengeluaranOverride
                        : ''
                    }
                    onChange={(e) =>
                      updateKasOverride(activeKasEditorMonth, {
                        pengeluaranOverride: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Override Saldo Bank (Rp, opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Otomatis (Saldo Buku - Tunai)"
                    value={
                      typeof activeKasOverride.saldoBankOverride === 'number'
                        ? activeKasOverride.saldoBankOverride
                        : ''
                    }
                    onChange={(e) =>
                      updateKasOverride(activeKasEditorMonth, {
                        saldoBankOverride: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Surat Berharga, dll. (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeKasOverride.suratBerharga ?? 0}
                    onChange={(e) =>
                      updateKasOverride(activeKasEditorMonth, {
                        suratBerharga: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div className="md:col-span-2 lg:col-span-1">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Penjelasan Perbedaan
                  </label>
                  <input
                    type="text"
                    placeholder="Kosongkan jika seimbang (0)"
                    value={activeKasOverride.penjelasanPerbedaan ?? ''}
                    onChange={(e) =>
                      updateKasOverride(activeKasEditorMonth, {
                        penjelasanPerbedaan: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              {/* Denomination Inputs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px]">
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="font-semibold text-slate-700 mb-1.5">
                    Uang Kertas (Lembar) — {MONTH_NAMES[activeKasEditorMonth - 1]}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DENOM_KERTAS.map((denom) => (
                      <label key={denom} className="block">
                        <span className="text-[10px] text-slate-500">
                          Rp {denom.toLocaleString('id-ID')}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={activeKasOverride.kertas?.[String(denom)] ?? 0}
                          onChange={(e) =>
                            updateKasDenom(activeKasEditorMonth, 'kertas', denom, e.target.value)
                          }
                          className="w-full h-7 px-2 border border-slate-300 rounded font-mono-num mt-0.5"
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="font-semibold text-slate-700 mb-1.5">
                    Uang Logam (Keping) — {MONTH_NAMES[activeKasEditorMonth - 1]}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DENOM_LOGAM.map((denom) => (
                      <label key={denom} className="block">
                        <span className="text-[10px] text-slate-500">
                          Rp {denom.toLocaleString('id-ID')}
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={activeKasOverride.logam?.[String(denom)] ?? 0}
                          onChange={(e) =>
                            updateKasDenom(activeKasEditorMonth, 'logam', denom, e.target.value)
                          }
                          className="w-full h-7 px-2 border border-slate-300 rounded font-mono-num mt-0.5"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* Document Preview & Print Stage */}
      <div className="flex-1 overflow-auto touch-scroll-x bg-slate-300/70 p-2.5 sm:p-4 md:p-6 print:block print:bg-white print:p-0 print:overflow-visible print:h-auto">
        <div className={`doc-print-root mx-auto flex flex-col items-center gap-6 print:gap-0 print:block ${scaleClass}`}>
          {(activeDoc === 'all' || activeDoc === 'data_bos') && (
            <DocDataDanaBos school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'surat_edaran') && (
            <DocSuratEdaran school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'pengesahan') && (
            <DocLembarPengesahan school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'cover') && (
            <DocCoverRkas school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'berita_acara') && (
            <DocBeritaAcara school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'daftar_tim') && (
            <DocDaftarTim school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'sk_tim') && (
            <DocSkTimBos school={school} settings={settings} agg={agg} />
          )}
          {(activeDoc === 'all' || activeDoc === 'analisis_honor') && (
            <DocAnalisisHonor
              school={school}
              settings={settings}
              agg={agg}
              items={items}
              honorEntries={honorEntries}
            />
          )}
          {(activeDoc === 'all' || activeDoc === 'analisis_buku') && (
            <DocAnalisisBuku
              school={school}
              settings={settings}
              agg={agg}
              items={items}
            />
          )}
          {(activeDoc === 'all' || activeDoc === 'analisis_pemeliharaan') && (
            <DocAnalisisPemeliharaan
              school={school}
              settings={settings}
              agg={agg}
              items={items}
            />
          )}
          {(activeDoc === 'all' || activeDoc === 'sk_pbj') && (
            <DocSkPbj school={school} settings={settings} />
          )}
          {(activeDoc === 'all' || activeDoc === 'ba_pemeriksaan_kas') && (
            <DocBaPemeriksaanKas
              school={school}
              settings={settings}
              agg={agg}
              items={items}
              realisasi={realisasiData}
              months={activeDoc === 'all' ? [kasMonth === 'all' ? 12 : kasMonth] : kasMonthsList}
            />
          )}
          {(activeDoc === 'all' || activeDoc === 'register_penutupan_kas') && (
            <DocRegisterPenutupanKas
              school={school}
              settings={settings}
              agg={agg}
              items={items}
              realisasi={realisasiData}
              months={activeDoc === 'all' ? [kasMonth === 'all' ? 12 : kasMonth] : kasMonthsList}
            />
          )}
        </div>
      </div>
    </div>
  );
};
