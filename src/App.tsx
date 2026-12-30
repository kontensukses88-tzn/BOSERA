import { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  Printer,
  Save,
  Sheet,
  Table2,
  Wallet,
  X,
} from 'lucide-react';
import { AddItemModal } from './components/AddItemModal';
import { AddItemPreset, AnalisisBelanjaView } from './components/AnalisisBelanjaView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DokumenPelaporanView } from './components/DokumenPelaporanView';
import { PaguControlBar } from './components/PaguControlBar';
import { PrintRbkView } from './components/PrintRbkView';
import { ProfilPaguView } from './components/ProfilPaguView';
import { QuickDistributePopover } from './components/QuickDistributePopover';
import { RecapView } from './components/RecapView';
import { MasterReferensiView } from './components/MasterReferensiView';
import { RaporPendidikanView } from './components/RaporPendidikanView';
import { ArkasCopyAssistantView } from './components/ArkasCopyAssistantView';
import { RealisasiAnggaranView } from './components/RealisasiAnggaranView';
import { PanduanPdfView } from './components/PanduanPdfView';
import { DashboardView } from './components/DashboardView';
import { ImportArkasPdfModal } from './components/ImportArkasPdfModal';
import { RkasWorksheet } from './components/RkasWorksheet';
import { SheetsSyncModal } from './components/SheetsSyncModal';
import { useRkasStore } from './hooks/useRkasStore';
import { useRaporPbd } from './hooks/useRaporPbd';
import { BudgetItem, UserRole } from './types/rkas';
import { applyDistribution, formatRupiah, MONTH_SHORT } from './utils/rkasMath';
import {
  ArkasImportMode,
  ParsedArkasPdfDocument,
  mergeArkasPdfsIntoBudgetItems,
} from './utils/arkasPdfParser';
import { AnalysisCategoryId } from './utils/rkasAnalysis';
import { filterDefaultCatalog } from './data/refRekeningBarang';

type NavTab =
  | 'dashboard'
  | 'worksheet'
  | 'rapor'
  | 'analisis'
  | 'recap'
  | 'referensi'
  | 'profil'
  | 'print'
  | 'dokumen'
  | 'arkas'
  | 'realisasi'
  | 'panduan';

interface NavItemConfig {
  id: NavTab;
  label: string;
  icon: typeof Table2;
  iconIdle: string;
  iconActive: string;
  activeRow: string;
}

const NAV_GROUPS: Array<{ title: string; items: NavItemConfig[] }> = [
  {
    title: 'Utama',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        iconIdle: 'bg-sky-500/20 text-sky-300',
        iconActive: 'bg-sky-500 text-white shadow-sm shadow-sky-500/40',
        activeRow: 'bg-sky-500/15 text-white ring-1 ring-sky-400/35',
      },
    ],
  },
  {
    title: 'Perencanaan',
    items: [
      {
        id: 'worksheet',
        label: 'Kertas Kerja RKAS',
        icon: Table2,
        iconIdle: 'bg-blue-500/20 text-blue-300',
        iconActive: 'bg-blue-500 text-white shadow-sm shadow-blue-500/40',
        activeRow: 'bg-blue-500/15 text-white ring-1 ring-blue-400/35',
      },
      {
        id: 'rapor',
        label: 'Rapor Pendidikan',
        icon: ClipboardCheck,
        iconIdle: 'bg-violet-500/20 text-violet-300',
        iconActive: 'bg-violet-500 text-white shadow-sm shadow-violet-500/40',
        activeRow: 'bg-violet-500/15 text-white ring-1 ring-violet-400/35',
      },
      {
        id: 'analisis',
        label: 'Analisis Belanja',
        icon: PieChart,
        iconIdle: 'bg-pink-500/20 text-pink-300',
        iconActive: 'bg-pink-500 text-white shadow-sm shadow-pink-500/40',
        activeRow: 'bg-pink-500/15 text-white ring-1 ring-pink-400/35',
      },
      {
        id: 'recap',
        label: 'Rekapitulasi',
        icon: BarChart3,
        iconIdle: 'bg-teal-500/20 text-teal-300',
        iconActive: 'bg-teal-500 text-white shadow-sm shadow-teal-500/40',
        activeRow: 'bg-teal-500/15 text-white ring-1 ring-teal-400/35',
      },
      {
        id: 'referensi',
        label: 'Master Referensi',
        icon: BookOpen,
        iconIdle: 'bg-amber-500/20 text-amber-300',
        iconActive: 'bg-amber-500 text-white shadow-sm shadow-amber-500/40',
        activeRow: 'bg-amber-500/15 text-white ring-1 ring-amber-400/35',
      },
      {
        id: 'profil',
        label: 'Profil & Pagu',
        icon: Building2,
        iconIdle: 'bg-indigo-500/20 text-indigo-300',
        iconActive: 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/40',
        activeRow: 'bg-indigo-500/15 text-white ring-1 ring-indigo-400/35',
      },
    ],
  },
  {
    title: 'Pelaporan & Realisasi',
    items: [
      {
        id: 'realisasi',
        label: 'Realisasi Anggaran',
        icon: Wallet,
        iconIdle: 'bg-emerald-500/20 text-emerald-300',
        iconActive: 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/40',
        activeRow: 'bg-emerald-500/15 text-white ring-1 ring-emerald-400/35',
      },
      {
        id: 'print',
        label: 'Cetak & Ekspor RBK',
        icon: Printer,
        iconIdle: 'bg-rose-500/20 text-rose-300',
        iconActive: 'bg-rose-500 text-white shadow-sm shadow-rose-500/40',
        activeRow: 'bg-rose-500/15 text-white ring-1 ring-rose-400/35',
      },
      {
        id: 'dokumen',
        label: 'Dokumen Pelaporan',
        icon: FileText,
        iconIdle: 'bg-orange-500/20 text-orange-300',
        iconActive: 'bg-orange-500 text-white shadow-sm shadow-orange-500/40',
        activeRow: 'bg-orange-500/15 text-white ring-1 ring-orange-400/35',
      },
      {
        id: 'arkas',
        label: 'Input ARKAS',
        icon: ClipboardCopy,
        iconIdle: 'bg-cyan-500/20 text-cyan-300',
        iconActive: 'bg-cyan-500 text-white shadow-sm shadow-cyan-500/40',
        activeRow: 'bg-cyan-500/15 text-white ring-1 ring-cyan-400/35',
      },
    ],
  },
  {
    title: 'Bantuan',
    items: [
      {
        id: 'panduan',
        label: 'Panduan Lengkap (PDF)',
        icon: GraduationCap,
        iconIdle: 'bg-sky-500/20 text-sky-300',
        iconActive: 'bg-sky-500 text-white shadow-sm shadow-sky-500/40',
        activeRow: 'bg-sky-500/15 text-white ring-1 ring-sky-400/35',
      },
    ],
  },
];

const NAV_ITEMS: NavItemConfig[] = NAV_GROUPS.flatMap((g) => g.items);

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

export default function App() {
  const {
    activeRoleView,
    setActiveRoleView,
    storageError,
    gasConfig,
    school,
    items,
    honorEntries,
    ulanganEntries,
    customRefs,
    allSchoolRefs,
    uploadedFileGroups,
    mergedKegiatanList,
    uploadedKegiatanGroups,
    raporInitialData,
    lockedSnapshot,
    realizedItemLocks,
    syncRealizedItemLocks,
    realisasiSyncVersion,
    loadingData,
    savingState,
    hasUnsavedChanges,
    connectGasSheet,
    disconnectGasSheet,
    pushAllToGasSheet,
    pullAllFromGasSheet,
    markGasSyncedNow,
    persistRaporData,
    updateSchoolProfile,
    saveAllNow,
    setBudgetItemsDirectly,
    addBudgetItem,
    addBudgetItemsBatch,
    updateBudgetItem,
    deleteBudgetItem,
    resetWorksheet,
    updateItemRevision,
    duplicateBudgetItems,
    editItemAndKegiatan,
    reassignKegiatanGroup,
    addHonorEntry,
    updateHonorEntry,
    deleteHonorEntry,
    syncHonorToWorksheet,
    addUlanganEntry,
    addUlanganTemplateKelas1To6,
    updateUlanganEntry,
    deleteUlanganEntry,
    syncUlanganToWorksheet,
    addCustomRef,
    deleteCustomRef,
    importCatalogFromExcel,
    deleteUploadedBatch,
    deleteCatalogItem,
    clearCatalogByCategory,
    importKegiatanFromExcel,
    addOrUpdateManualKegiatan,
    deleteManualKegiatan,
    deleteKegiatanBatch,
    clearUploadedKegiatan,
    exportJsonBackup,
    restoreJsonBackup,
    lockBudget,
    unlockBudget,
    handleStorageError,
  } = useRkasStore();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeSumberDana, setActiveSumberDana] = useState<string>('ALL');
  const [worksheetSearch, setWorksheetSearch] = useState<string>('');
  const [worksheetCategory, setWorksheetCategory] = useState<AnalysisCategoryId | 'ALL'>('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importPdfOpen, setImportPdfOpen] = useState(false);
  const [addPreset, setAddPreset] = useState<AddItemPreset | null>(null);
  const [quickDistItem, setQuickDistItem] = useState<BudgetItem | null>(null);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rkas_sidebar_open') !== 'false';
    } catch {
      return true;
    }
  });
  const toggleDesktopSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rkas_sidebar_open', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };
  const [manualSaving, setManualSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const combinedCatalogForPbd = useMemo(
    () => [...allSchoolRefs, ...filterDefaultCatalog(school?.catalog_prefs)],
    [allSchoolRefs, school?.catalog_prefs]
  );

  const raporPbd = useRaporPbd({
    school,
    items,
    kegiatanList: mergedKegiatanList,
    catalogItems: combinedCatalogForPbd,
    initialData: raporInitialData,
    onReplaceBudgetItems: setBudgetItemsDirectly,
    onPersistRapor: persistRaporData,
    onError: handleStorageError,
  });

  const sumberDanaOptions = useMemo(() => {
    const fromList = (school?.sumber_dana_list || []).map((s) => s.nama).filter(Boolean);
    return Array.from(
      new Set([school?.sumber_dana || 'BOSP Reguler', ...fromList, 'BOSP Reguler'])
    );
  }, [school]);

  const handleManualSave = async () => {
    setManualSaving(true);
    setSaveFeedback(null);
    const res = await saveAllNow();
    setManualSaving(false);
    setSaveFeedback({ ok: res.ok, text: res.message });
    setTimeout(() => {
      setSaveFeedback(null);
    }, 4500);
    return res;
  };

  const handleSaveFromWorksheet = async () => {
    if (!gasConfig?.webAppUrl) {
      setSheetsModalOpen(true);
      return {
        ok: true,
        message: 'Data lokal tersimpan otomatis. Hubungkan URL Apps Script jika ingin sinkron ke Google Sheets.',
      };
    }
    return handleManualSave();
  };

  const handleConfirmImportArkasPdf = async ({
    docs,
    mode,
    syncSchoolInfo,
  }: {
    docs: ParsedArkasPdfDocument[];
    mode: ArkasImportMode;
    syncSchoolInfo: boolean;
  }) => {
    if (!school) return;
    const lockedMonthsByItemId: Record<string, Set<number>> = {};
    for (const [id, info] of Object.entries(realizedItemLocks)) {
      if (info?.months?.length) {
        lockedMonthsByItemId[id] = new Set(info.months);
      }
    }
    const result = mergeArkasPdfsIntoBudgetItems({
      docs,
      existingItems: items,
      mode,
      kegiatanList: mergedKegiatanList,
      catalogRefs: combinedCatalogForPbd,
      schoolId: school.id,
      ownerUid: school.ownerUid,
      defaultSumberDana: school.sumber_dana || 'BOSP Reguler',
      lockedMonthsByItemId,
    });

    await setBudgetItemsDirectly(result.nextItems);

    if (syncSchoolInfo) {
      const metaDoc = docs.find((d) => d.namaSekolah || d.npsn || d.tahunAnggaran || d.sumberDana);
      if (metaDoc) {
        const nextSumber = metaDoc.sumberDana?.trim() || school.sumber_dana;
        await updateSchoolProfile({
          ...school,
          nama_sekolah: metaDoc.namaSekolah || school.nama_sekolah,
          npsn: metaDoc.npsn || school.npsn,
          tahun_anggaran: metaDoc.tahunAnggaran || school.tahun_anggaran,
          sumber_dana: nextSumber,
        });
      }
    }

    const monthLabels = result.monthsTouched.map((m) => MONTH_SHORT[m - 1]).join(', ');
    const skippedText =
      result.skippedLockedCount > 0
        ? ` · ${result.skippedLockedCount} volume bulan terkunci dilewati`
        : '';
    setSaveFeedback({
      ok: true,
      text: `Impor PDF ARKAS selesai (${monthLabels}): ${result.importedRowCount} baris diproses (+${result.addedCount} item baru, ${result.updatedItemCount} diperbarui${skippedText}) · Total ${formatRupiah(result.totalImportedNominal)}.`,
    });
    setTimeout(() => setSaveFeedback(null), 6500);
  };

  const handleRequestLockBudget = () => {
    setPendingConfirm({
      title: 'Kunci Anggaran RKAS?',
      description:
        'Total Pagu sudah sama dengan total anggaran Kertas Kerja (selisih Rp 0). Setelah dikunci, database Kertas Kerja RKAS tidak dapat diubah dan siap menjadi acuan resmi pada menu Realisasi Anggaran meskipun nominal Tahap 1 dan Tahap 2 berbeda.',
      confirmLabel: 'Ya, Kunci Anggaran',
      onConfirm: async () => {
        const res = await lockBudget();
        setSaveFeedback({ ok: res.ok, text: res.message });
        setTimeout(() => setSaveFeedback(null), 4500);
      },
    });
  };

  const handleRequestUnlockBudget = () => {
    const lockedMonthTotal = items.reduce(
      (sum, it) => sum + (realizedItemLocks[it.id]?.months?.length || 0),
      0
    );
    setPendingConfirm({
      title: 'Buka Kunci Anggaran RKAS?',
      description:
        lockedMonthTotal > 0
          ? `Membuka kunci memungkinkan Kertas Kerja RKAS diedit kembali, kecuali ${lockedMonthTotal} volume bulan yang sudah masuk Riwayat Transaksi (tetap terkunci otomatis; bulan lainnya tetap bisa diubah). Snapshot Realisasi Anggaran tetap tersimpan hingga Anda mengunci ulang.`
          : 'Membuka kunci memungkinkan Kertas Kerja RKAS diedit kembali. Snapshot yang sedang dipakai pada Realisasi Anggaran tetap tersimpan hingga Anda mengunci ulang.',
      confirmLabel: 'Buka Kunci',
      onConfirm: async () => {
        const res = await unlockBudget();
        setSaveFeedback({ ok: res.ok, text: res.message });
        setTimeout(() => setSaveFeedback(null), 4500);
      },
    });
  };

  const runConfirmed = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
    } finally {
      setConfirmBusy(false);
      setPendingConfirm(null);
    }
  };

  if (loadingData || !school) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-3">
          <div className="text-xs font-medium text-slate-500 text-center pb-2">
            Memuat kertas kerja RKAS 2027...
          </div>
          <div className="h-10 bg-slate-200 rounded animate-pulse" />
          <div className="h-24 bg-slate-200 rounded animate-pulse" />
          <div className="h-64 bg-slate-200 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  const effectiveRole: UserRole = activeRoleView;
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Kertas Kerja RKAS';

  return (
    <div className="w-full max-w-full overflow-x-clip min-h-screen md:h-dvh md:overflow-hidden print:block print:h-auto print:overflow-visible print:bg-white bg-slate-50 flex text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Desktop + Mobile/Tablet Drawer */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] lg:w-64 h-dvh pb-[env(safe-area-inset-bottom)] lg:pb-0 bg-gradient-to-b from-slate-900 via-slate-900 to-blue-950 text-slate-200 border-r border-slate-800/80 flex flex-col transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full'
        } ${sidebarOpen ? 'lg:static lg:translate-x-0' : 'lg:hidden'}`}
      >
        <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-2.5 min-w-0 text-left group"
            title="BOSERA — BOS Elektronik, Realisasi & Akuntansi"
          >
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white whitespace-nowrap leading-none">
                BOSERA
              </div>
              <div className="text-[9px] text-sky-300/90 leading-[1.2] mt-0.5">
                BOS Elektronik, Realisasi &amp; Akuntansi
              </div>
            </div>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title="Sembunyikan sidebar"
              className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-md transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              title="Tutup menu"
              className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400">
                {group.title}
              </div>
              {group.items.map((nav) => {
                const Icon = nav.icon;
                const active = activeTab === nav.id;
                return (
                  <button
                    type="button"
                    key={nav.id}
                    onClick={() => {
                      setActiveTab(nav.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 lg:py-2 text-xs font-medium rounded-xl transition-all whitespace-nowrap min-h-[44px] lg:min-h-0 ${
                      active
                        ? nav.activeRow
                        : 'text-slate-300 hover:bg-white/8 hover:text-white active:bg-white/10'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all ${
                        active ? nav.iconActive : nav.iconIdle
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{nav.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Storage & Role Selector */}
        <div className="p-3.5 border-t border-white/10 space-y-2.5 bg-slate-950/35">
          <div className="p-2.5 bg-white/5 border border-white/10 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-100">
              {gasConfig?.webAppUrl ? (
                <>
                  <Sheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate text-emerald-300">
                    {gasConfig.sheetTitle || 'Google Sheets'}
                  </span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">Penyimpanan Lokal</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setSheetsModalOpen(true)}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-medium"
              >
                <Sheet className="w-3 h-3" />
                <span>
                  {gasConfig?.webAppUrl ? 'Sinkron Sheets' : 'Hubungkan Sheets'}
                </span>
              </button>
              {gasConfig?.sheetUrl && (
                <a
                  href={gasConfig.sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-medium ml-auto"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Buka</span>
                </a>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-medium text-slate-400 mb-1">
              Peran Aktif Kertas Kerja
            </label>
            <select
              value={effectiveRole}
              onChange={(e) => setActiveRoleView(e.target.value as UserRole)}
              className="w-full h-8 px-2.5 text-xs font-medium bg-slate-800/90 border border-white/15 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
            >
              <option value="bendahara" className="bg-slate-900 text-white">Bendahara Sekolah (Admin)</option>
              <option value="kepsek" className="bg-slate-900 text-white">Kepala Sekolah (Approver)</option>
              <option value="pengawas" className="bg-slate-900 text-white">Pengawas Bina (Verifikator)</option>
            </select>
          </div>

          {savingState !== 'idle' && (
            <div className="text-[11px] text-slate-400">
              {savingState === 'saving'
                ? 'Menyimpan data...'
                : savingState === 'saved'
                ? gasConfig?.webAppUrl
                  ? 'Tersimpan lokal (siap sinkron)'
                  : 'Tersimpan otomatis di browser'
                : 'Gagal menyimpan'}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col w-full min-w-0 overflow-x-clip min-h-screen md:min-h-0 md:h-full print:block print:h-auto print:overflow-visible">
        {/* Top Header */}
        <header className="no-print sticky top-0 md:static h-12 lg:h-10 bg-white/95 backdrop-blur-sm md:bg-white border-b border-slate-200 px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-30">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              title="Buka menu navigasi"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title={sidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
              className="hidden lg:inline-flex items-center gap-1 p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
              {!sidebarOpen && (
                <span className="text-xs font-medium pr-1 whitespace-nowrap">Menu</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              aria-label="Ke Dashboard"
              title="Kembali ke Dashboard"
              className={`inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'dashboard'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              <span>Dashboard</span>
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 min-w-0 truncate">
              <span className="hidden sm:inline font-semibold text-slate-900 truncate max-w-[160px] md:max-w-[240px]">
                {school.nama_sekolah}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">/</span>
              <span className="hidden md:inline whitespace-nowrap">TA {school.tahun_anggaran}</span>
              <span aria-hidden="true" className="hidden md:inline">/</span>
              <span className="hidden sm:inline text-xs text-slate-900 font-medium truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden xl:inline text-[11px] text-slate-500 whitespace-nowrap">
              NPSN {school.npsn} · {school.kecamatan}
            </span>

            {saveFeedback && (
              <span
                className={`hidden md:inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                  saveFeedback.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {saveFeedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{saveFeedback.ok ? 'Tersimpan' : saveFeedback.text}</span>
              </span>
            )}

            {effectiveRole === 'bendahara' && school.status_pengesahan !== 'disetujui' && (
              <button
                type="button"
                disabled={manualSaving || savingState === 'saving'}
                onClick={handleManualSave}
                aria-label="Simpan data"
                title={
                  gasConfig?.webAppUrl
                    ? 'Simpan ke browser dan kirim ke Google Sheets'
                    : 'Simpan seluruh perubahan data'
                }
                className="inline-flex items-center gap-1.5 h-9 sm:h-7 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {manualSaving || savingState === 'saving'
                    ? 'Menyimpan...'
                    : hasUnsavedChanges
                    ? 'Simpan*'
                    : 'Simpan'}
                </span>
              </button>
            )}

            {activeTab === 'worksheet' &&
              effectiveRole === 'bendahara' &&
              school.status_pengesahan !== 'disetujui' && (
                <button
                  type="button"
                  onClick={() => {
                    setAddPreset(null);
                    setAddModalOpen(true);
                  }}
                  aria-label="Tambah Rincian"
                  className="inline-flex items-center gap-1.5 h-9 sm:h-7 px-2.5 text-xs font-medium text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Tambah Rincian</span>
                  <span className="sm:hidden">Tambah</span>
                </button>
              )}

            {activeTab !== 'print' && (
              <button
                type="button"
                onClick={() => setActiveTab('print')}
                aria-label="Ekspor RBK"
                title="Cetak & Ekspor RBK"
                className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Ekspor RBK</span>
              </button>
            )}
          </div>
        </header>

        {/* Inline Error Banner */}
        {storageError && (
          <div className="no-print px-3 sm:px-6 py-2 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800">
            <span>{storageError}</span>
            <button
              type="button"
              onClick={handleManualSave}
              className="font-semibold underline whitespace-nowrap shrink-0"
            >
              Coba Simpan Ulang
            </button>
          </div>
        )}

        {/* Sticky FR-01 Pagu Control Bar */}
        {activeTab !== 'panduan' && (
          <PaguControlBar
            school={school}
            items={items}
            activeSumberDana={activeSumberDana}
            onChangeSumberDanaFilter={setActiveSumberDana}
            isLocked={school.status_pengesahan === 'disetujui'}
            onLockBudget={handleRequestLockBudget}
            onUnlockBudget={handleRequestUnlockBudget}
          />
        )}

        {/* Active View */}
        <main
          className={
            activeTab === 'worksheet'
              ? 'flex-1 flex flex-col min-h-0 md:overflow-hidden pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0 print:block print:h-auto print:overflow-visible print:pb-0'
              : 'flex-1 flex flex-col min-h-0 md:overflow-y-auto pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0 print:block print:h-auto print:overflow-visible print:pb-0'
          }
        >
          {activeTab === 'dashboard' && (
            <DashboardView
              school={school}
              items={items}
              lockedSnapshot={lockedSnapshot}
              kegiatanCount={mergedKegiatanList.length}
              catalogCount={combinedCatalogForPbd.length}
              honorCount={honorEntries.length}
              ulanganCount={ulanganEntries.length}
              onNavigate={(target) => setActiveTab(target)}
              onLockBudget={handleRequestLockBudget}
            />
          )}

          {activeTab === 'worksheet' && (
            <RkasWorksheet
              items={items}
              role={effectiveRole}
              isLocked={school.status_pengesahan === 'disetujui'}
              realizedItemLocks={realizedItemLocks}
              activeSumberDana={activeSumberDana}
              kegiatanList={mergedKegiatanList}
              customRefs={allSchoolRefs}
              catalogPrefs={school.catalog_prefs}
              sumberDanaOptions={sumberDanaOptions}
              searchTerm={worksheetSearch}
              onSearchTermChange={setWorksheetSearch}
              analysisCategoryFilter={worksheetCategory}
              onAnalysisCategoryFilterChange={setWorksheetCategory}
              onOpenAddModal={() => {
                setAddPreset(null);
                setAddModalOpen(true);
              }}
              onOpenImportPdf={() => setImportPdfOpen(true)}
              onUpdateItem={updateBudgetItem}
              onDeleteItem={(itemId) => {
                const target = items.find((i) => i.id === itemId);
                return new Promise<void>((resolve) => {
                  setPendingConfirm({
                    title: 'Hapus rincian anggaran?',
                    description: `Baris "${target?.nama_barang || itemId}" akan dihapus dari Kertas Kerja RKAS.`,
                    confirmLabel: 'Hapus Baris',
                    danger: true,
                    onConfirm: async () => {
                      await deleteBudgetItem(itemId);
                      resolve();
                    },
                  });
                });
              }}
              onResetWorksheet={(mode) => {
                const label =
                  mode === 'CLEAR_ALL'
                    ? 'menghapus seluruh rincian anggaran'
                    : mode === 'RESET_VOLUMES'
                    ? 'mengosongkan seluruh volume bulanan'
                    : 'mengganti seluruh rincian dengan template awal';
                return new Promise<void>((resolve) => {
                  setPendingConfirm({
                    title: 'Konfirmasi pembaruan massal Kertas Kerja',
                    description: `Tindakan ini akan ${label} (${items.length} baris terdampak). Lanjutkan?`,
                    confirmLabel: 'Ya, Perbarui',
                    danger: mode === 'CLEAR_ALL',
                    onConfirm: async () => {
                      await resetWorksheet(mode);
                      resolve();
                    },
                  });
                });
              }}
              onOpenQuickDistribute={(it) => setQuickDistItem(it)}
              onSaveRevisionNote={updateItemRevision}
              onDuplicateItems={duplicateBudgetItems}
              onEditItemAndKegiatan={editItemAndKegiatan}
              onReassignKegiatanGroup={reassignKegiatanGroup}
              onSaveToSheets={handleSaveFromWorksheet}
              savingToSheets={manualSaving || savingState === 'saving'}
              hasUnsavedChanges={hasUnsavedChanges}
            />
          )}

          {activeTab === 'rapor' && (
            <RaporPendidikanView
              school={school}
              role={effectiveRole}
              isLocked={school.status_pengesahan === 'disetujui'}
              kegiatanList={mergedKegiatanList}
              meta={raporPbd.meta}
              keseluruhan={raporPbd.keseluruhan}
              prioritas={raporPbd.prioritas}
              rkjpRows={raporPbd.rkjpRows}
              rktRows={raporPbd.rktRows}
              loading={raporPbd.loading}
              saving={raporPbd.saving}
              onImportRaporPbd={raporPbd.importRaporPbd}
              onToggleRekomToRkas={raporPbd.toggleRekomToRkas}
              onUpdateRekomMapping={raporPbd.updateRekomMapping}
              onSaveRkjpRows={raporPbd.saveRkjpRows}
              onSaveRktRows={raporPbd.saveRktRows}
              onSyncRktFromRkas={raporPbd.syncRktFromRkas}
              onClearData={() => {
                return new Promise<void>((resolve) => {
                  setPendingConfirm({
                    title: 'Hapus seluruh data Rapor Pendidikan?',
                    description:
                      'Seluruh data rekomendasi, RKJP, dan RKT pada penyimpanan lokal akan dikosongkan. Tindakan ini tidak dapat dibatalkan.',
                    confirmLabel: 'Hapus Data',
                    danger: true,
                    onConfirm: async () => {
                      await raporPbd.clearRaporPbdData();
                      resolve();
                    },
                  });
                });
              }}
              onOpenWorksheetFiltered={(q) => {
                setWorksheetSearch(q);
                setWorksheetCategory('ALL');
                setActiveTab('worksheet');
              }}
            />
          )}

          {activeTab === 'analisis' && (
            <AnalisisBelanjaView
              school={school}
              items={items}
              honorEntries={honorEntries}
              ulanganEntries={ulanganEntries}
              role={effectiveRole}
              isLocked={school.status_pengesahan === 'disetujui'}
              activeSumberDana={activeSumberDana}
              onNavigateToWorksheet={({ searchQuery, categoryId }) => {
                setWorksheetSearch(searchQuery || '');
                setWorksheetCategory(categoryId || 'ALL');
                setActiveTab('worksheet');
              }}
              onOpenAddWithPreset={(preset) => {
                setAddPreset(preset);
                setAddModalOpen(true);
              }}
              onOpenQuickDistribute={(it) => setQuickDistItem(it)}
              onDeleteItem={deleteBudgetItem}
              onAddHonorEntry={addHonorEntry}
              onUpdateHonorEntry={updateHonorEntry}
              onDeleteHonorEntry={deleteHonorEntry}
              onSyncHonorToWorksheet={syncHonorToWorksheet}
              onAddUlanganEntry={addUlanganEntry}
              onAddUlanganTemplateKelas1To6={addUlanganTemplateKelas1To6}
              onUpdateUlanganEntry={updateUlanganEntry}
              onDeleteUlanganEntry={deleteUlanganEntry}
              onSyncUlanganToWorksheet={syncUlanganToWorksheet}
            />
          )}

          {activeTab === 'recap' && (
            <RecapView
              school={school}
              items={items}
              activeSumberDana={activeSumberDana}
            />
          )}

          {activeTab === 'referensi' && (
            <MasterReferensiView
              role={effectiveRole}
              catalogPrefs={school.catalog_prefs}
              customRefs={customRefs}
              allSchoolRefs={allSchoolRefs}
              uploadedFileGroups={uploadedFileGroups}
              kegiatanList={mergedKegiatanList}
              uploadedKegiatanGroups={uploadedKegiatanGroups}
              onAddCustomRef={addCustomRef}
              onDeleteCustomRef={deleteCustomRef}
              onImportExcelCatalog={importCatalogFromExcel}
              onDeleteUploadedBatch={deleteUploadedBatch}
              onDeleteCatalogItem={deleteCatalogItem}
              onClearCatalog={clearCatalogByCategory}
              onImportKegiatanExcel={importKegiatanFromExcel}
              onSaveManualKegiatan={addOrUpdateManualKegiatan}
              onDeleteManualKegiatan={deleteManualKegiatan}
              onDeleteKegiatanBatch={deleteKegiatanBatch}
              onClearUploadedKegiatan={clearUploadedKegiatan}
            />
          )}

          {activeTab === 'profil' && (
            <ProfilPaguView
              school={school}
              role={effectiveRole}
              onSaveProfile={updateSchoolProfile}
              onExportJson={exportJsonBackup}
              onRestoreJson={restoreJsonBackup}
            />
          )}

          {activeTab === 'print' && (
            <PrintRbkView
              school={school}
              items={items}
              role={effectiveRole}
              onUpdateSchool={updateSchoolProfile}
            />
          )}

          {activeTab === 'dokumen' && (
            <DokumenPelaporanView
              school={school}
              items={items}
              honorEntries={honorEntries}
            />
          )}

          {activeTab === 'arkas' && (
            <ArkasCopyAssistantView
              school={school}
              items={items}
              activeSumberDana={activeSumberDana}
              onOpenWorksheetFiltered={(q) => {
                setWorksheetSearch(q);
                setWorksheetCategory('ALL');
                setActiveTab('worksheet');
              }}
            />
          )}

          {activeTab === 'realisasi' && (
            <RealisasiAnggaranView
              school={school}
              items={items}
              honorEntries={honorEntries}
              lockedSnapshot={lockedSnapshot}
              isLocked={school.status_pengesahan === 'disetujui'}
              activeSumberDana={activeSumberDana}
              gasConfig={gasConfig}
              syncVersion={realisasiSyncVersion}
              onLockBudget={handleRequestLockBudget}
              onGoToWorksheet={() => setActiveTab('worksheet')}
              onOpenSheetsModal={() => setSheetsModalOpen(true)}
              onGasSynced={markGasSyncedNow}
              onTransactionsChanged={syncRealizedItemLocks}
            />
          )}

          {activeTab === 'panduan' && <PanduanPdfView school={school} />}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14">
          {([
            { id: 'dashboard' as const, label: 'Beranda', icon: LayoutDashboard },
            { id: 'worksheet' as const, label: 'RKAS', icon: Table2 },
            { id: 'realisasi' as const, label: 'Realisasi', icon: Wallet },
            { id: 'dokumen' as const, label: 'Dokumen', icon: FileText },
          ]).map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  setActiveTab(nav.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors min-h-[44px] ${
                  active ? 'text-blue-900 font-semibold' : 'text-slate-500 active:text-slate-900'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : ''}`} />
                <span className="leading-none">{nav.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500 active:text-slate-900 transition-colors min-h-[44px]"
          >
            <Menu className="w-5 h-5" />
            <span className="leading-none">Menu</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <AddItemModal
        isOpen={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setAddPreset(null);
        }}
        school={school}
        customRefs={allSchoolRefs}
        kegiatanList={mergedKegiatanList}
        initialPreset={addPreset}
        onConfirmAdd={addBudgetItem}
        onConfirmAddBatch={addBudgetItemsBatch}
      />

      <ImportArkasPdfModal
        open={importPdfOpen}
        existingItemCount={items.length}
        defaultSumberDana={school.sumber_dana || 'BOSP Reguler'}
        schoolName={school.nama_sekolah}
        schoolNpsn={school.npsn}
        onClose={() => setImportPdfOpen(false)}
        onConfirmImport={handleConfirmImportArkasPdf}
      />

      <QuickDistributePopover
        item={quickDistItem}
        lockedMonths={quickDistItem ? realizedItemLocks[quickDistItem.id]?.months : undefined}
        onClose={() => setQuickDistItem(null)}
        onApply={(itemId, srcMonth, targets) => {
          updateBudgetItem(
            itemId,
            (prev) => applyDistribution(prev, srcMonth, targets),
            true
          );
        }}
      />

      <SheetsSyncModal
        open={sheetsModalOpen}
        onClose={() => setSheetsModalOpen(false)}
        gasConfig={gasConfig}
        onConnect={connectGasSheet}
        onDisconnect={disconnectGasSheet}
        onPushAll={pushAllToGasSheet}
        onPullAll={pullAllFromGasSheet}
      />

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel}
        danger={pendingConfirm?.danger}
        loading={confirmBusy}
        onConfirm={runConfirmed}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
