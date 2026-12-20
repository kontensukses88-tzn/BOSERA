import { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sheet,
  Table2,
  X,
} from 'lucide-react';
import { AddItemModal } from './components/AddItemModal';
import { AddItemPreset, AnalisisBelanjaView } from './components/AnalisisBelanjaView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { PaguControlBar } from './components/PaguControlBar';
import { PrintRbkView } from './components/PrintRbkView';
import { ProfilPaguView } from './components/ProfilPaguView';
import { QuickDistributePopover } from './components/QuickDistributePopover';
import { RecapView } from './components/RecapView';
import { MasterReferensiView } from './components/MasterReferensiView';
import { RaporPendidikanView } from './components/RaporPendidikanView';
import { ArkasCopyAssistantView } from './components/ArkasCopyAssistantView';
import { RkasWorksheet } from './components/RkasWorksheet';
import { useRkasStore } from './hooks/useRkasStore';
import { useRaporPbd } from './hooks/useRaporPbd';
import { BudgetItem, UserRole } from './types/rkas';
import { applyDistribution } from './utils/rkasMath';
import { AnalysisCategoryId } from './utils/rkasAnalysis';
import { REF_KEGIATAN_LIST } from './data/refKegiatan';
import { CATALOG_STATS, filterDefaultCatalog } from './data/refRekeningBarang';

type NavTab =
  | 'worksheet'
  | 'rapor'
  | 'analisis'
  | 'recap'
  | 'referensi'
  | 'profil'
  | 'print'
  | 'arkas';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Table2 }> = [
  { id: 'worksheet', label: 'Kertas Kerja RKAS', icon: Table2 },
  { id: 'rapor', label: 'Rapor Pendidikan', icon: ClipboardCheck },
  { id: 'analisis', label: 'Analisis Belanja', icon: PieChart },
  { id: 'recap', label: 'Rekapitulasi', icon: BarChart3 },
  { id: 'referensi', label: 'Master Referensi', icon: BookOpen },
  { id: 'profil', label: 'Profil & Pagu', icon: Building2 },
  { id: 'print', label: 'Cetak & Ekspor RBK', icon: Printer },
  { id: 'arkas', label: 'Input ARKAS', icon: ClipboardCopy },
];

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

export default function App() {
  const {
    authReady,
    needsAuth,
    authExpired,
    firebaseUser,
    accessToken,
    userProfile,
    activeRoleView,
    setActiveRoleView,
    spreadsheetId,
    spreadsheetTitle,
    spreadsheetUrl,
    sheetError,
    needsSpreadsheetSetup,
    needsSchoolSetup,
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
    loadingData,
    savingState,
    hasUnsavedChanges,
    signInWithGoogle,
    signOutAccount,
    createNewSpreadsheet,
    connectExistingSpreadsheet,
    disconnectSpreadsheet,
    reloadFromSpreadsheet,
    initializeSchool,
    updateSchoolProfile,
    saveAllToSpreadsheet,
    setBudgetItemsDirectly,
    addBudgetItem,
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
    handleSheetsError,
  } = useRkasStore();

  const [activeTab, setActiveTab] = useState<NavTab>('worksheet');
  const [activeSumberDana, setActiveSumberDana] = useState<string>('ALL');
  const [worksheetSearch, setWorksheetSearch] = useState<string>('');
  const [worksheetCategory, setWorksheetCategory] = useState<AnalysisCategoryId | 'ALL'>('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addPreset, setAddPreset] = useState<AddItemPreset | null>(null);
  const [quickDistItem, setQuickDistItem] = useState<BudgetItem | null>(null);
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
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [newSheetTitle, setNewSheetTitle] = useState('Database SI-RKAS 2027');
  const [existingSheetInput, setExistingSheetInput] = useState('');
  const [sheetConnectNotice, setSheetConnectNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [manualSaving, setManualSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const combinedCatalogForPbd = useMemo(
    () => [...allSchoolRefs, ...filterDefaultCatalog(school?.catalog_prefs)],
    [allSchoolRefs, school?.catalog_prefs]
  );

  const raporPbd = useRaporPbd({
    firebaseUser,
    accessToken,
    spreadsheetId,
    school,
    items,
    kegiatanList: mergedKegiatanList,
    catalogItems: combinedCatalogForPbd,
    initialData: raporInitialData,
    onReplaceBudgetItems: setBudgetItemsDirectly,
    onError: handleSheetsError,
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
    const res = await saveAllToSpreadsheet();
    setManualSaving(false);
    setSaveFeedback({ ok: res.ok, text: res.message });
    setTimeout(() => {
      setSaveFeedback(null);
    }, 4500);
    return res;
  };

  const handleLogin = async () => {
    setAuthError(null);
    setIsLoggingIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan jendela pop-up diizinkan.'
      );
    } finally {
      setIsLoggingIn(false);
    }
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-xs font-medium text-slate-600">
          Memeriksa sesi akun Google...
        </div>
      </div>
    );
  }

  // Unauthenticated Portal
  if (needsAuth || !firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            SI-RKAS Sekolah 2027
          </span>
          <div className="hidden md:flex items-center gap-6 text-xs text-slate-600">
            <span>Database Google Sheets</span>
            <span>Referensi ARKAS 4</span>
            <span>Matriks 12 Bulan RBK</span>
          </div>
          <GoogleSignInButton
            onClick={handleLogin}
            disabled={isLoggingIn}
            label={isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
          />
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-3xl w-full bg-white border border-slate-200 rounded-xl p-8 md:p-10 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-slate-500">
                Tahun Anggaran 2027 · Penyimpanan Berbasis Google Sheets
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-slate-900 leading-tight [text-wrap:balance]">
                Aplikasi Penyusunan RKAS Sekolah dengan Database Google Sheets
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                Hubungkan akun Google Anda untuk menyimpan seluruh data Kertas Kerja RKAS, profil sekolah, analisis honorarium, ulangan harian, master referensi ({REF_KEGIATAN_LIST.length} kegiatan ARKAS 4 & {CATALOG_STATS.total.toLocaleString('id-ID')} katalog), serta Rapor Pendidikan langsung ke dalam Google Sheets milik sekolah Anda.
              </p>
            </div>

            {authExpired && (
              <div className="px-4 py-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg">
                Sesi akses Google Sheets telah berakhir. Silakan masuk kembali untuk melanjutkan penyuntingan data Anda.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs font-semibold text-slate-900">
                  9 Tab Terstruktur
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Profil sekolah, rincian anggaran, honor, ulangan harian, katalog, dan Rapor PBD tersimpan rapi per tab di spreadsheet.
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs font-semibold text-slate-900">
                  Kendali Penuh Sekolah
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  File database tersimpan langsung di Google Sheets akun Anda sehingga mudah dibuka, dicadangkan, atau diaudit kapan saja.
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-xs font-semibold text-slate-900">
                  Ekspor RBK & ARKAS
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Tetap lengkap dengan kontrol pagu Tahap 1 & 2, matriks volume 12 bulan, cetak PDF pengesahan, dan ekspor Excel (.xlsx).
                </p>
              </div>
            </div>

            {authError && (
              <div className="px-4 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {authError}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn}
                label={
                  isLoggingIn
                    ? 'Menghubungkan ke Google Sheets...'
                    : 'Sign in with Google'
                }
              />
              <span className="text-xs text-slate-500">
                Akses hanya digunakan untuk membuat dan menyunting spreadsheet RKAS Anda.
              </span>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Spreadsheet Connection / Creation Step
  if (needsSpreadsheetSetup) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                Masuk sebagai {firebaseUser.email}
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                Hubungkan Database Google Sheets
              </h1>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Buat file Google Sheets baru yang otomatis berisi 9 tab database SI-RKAS, atau tempel tautan/ID spreadsheet yang sudah ada untuk melanjutkan data sekolah Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={signOutAccount}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>

          {(sheetError || sheetConnectNotice) && (
            <div
              className={`px-4 py-2.5 text-xs rounded-lg border ${
                sheetConnectNotice?.ok
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-red-800 bg-red-50 border-red-200'
              }`}
            >
              {sheetConnectNotice?.text || sheetError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Create new spreadsheet */}
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-900">
                  <Sheet className="w-4 h-4" />
                  <span>Buat Spreadsheet Baru</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sistem akan membuat spreadsheet baru di akun Google Anda dengan header kolom siap pakai untuk seluruh modul RKAS.
                </p>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nama File Google Sheets
                  </label>
                  <input
                    type="text"
                    value={newSheetTitle}
                    onChange={(e) => setNewSheetTitle(e.target.value)}
                    placeholder="Database SI-RKAS 2027"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={settingUp || loadingData}
                onClick={async () => {
                  setSettingUp(true);
                  setSheetConnectNotice(null);
                  const res = await createNewSpreadsheet(newSheetTitle);
                  setSheetConnectNotice({ ok: res.ok, text: res.message });
                  setSettingUp(false);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {settingUp || loadingData
                    ? 'Membuat Spreadsheet...'
                    : 'Buat Database Google Sheets Baru'}
                </span>
              </button>
            </div>

            {/* Connect existing spreadsheet */}
            <div className="p-5 bg-white border border-slate-200 rounded-xl flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Link2 className="w-4 h-4" />
                  <span>Gunakan Spreadsheet yang Ada</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tempel tautan lengkap atau ID Google Sheets Anda. Tab RKAS yang belum ada akan dibuat otomatis tanpa menghapus tab lama.
                </p>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    URL atau ID Spreadsheet
                  </label>
                  <input
                    type="text"
                    value={existingSheetInput}
                    onChange={(e) => setExistingSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={settingUp || loadingData || !existingSheetInput.trim()}
                onClick={async () => {
                  setSettingUp(true);
                  setSheetConnectNotice(null);
                  const res = await connectExistingSpreadsheet(existingSheetInput);
                  setSheetConnectNotice({ ok: res.ok, text: res.message });
                  setSettingUp(false);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <Link2 className="w-4 h-4" />
                <span>
                  {settingUp || loadingData ? 'Menghubungkan...' : 'Hubungkan Spreadsheet'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // First-time School Workspace Setup inside the connected Spreadsheet
  if (needsSchoolSetup) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                Terhubung ke: <span className="font-medium text-slate-700">{spreadsheetTitle || spreadsheetId}</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                Inisialisasi Kertas Kerja RKAS TA 2027
              </h1>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Pilih cara mengisi tab awal pada Google Sheets Anda. Anda dapat langsung menggunakan profil contoh SD Negeri 2 Padasuka (NPSN: 20205370) beserta 7 contoh rincian BOSP Reguler, atau memulai dengan kertas kerja kosong.
              </p>
            </div>
          </div>

          {sheetError && (
            <div className="px-4 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {sheetError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={settingUp}
              onClick={async () => {
                setSettingUp(true);
                await initializeSchool(true);
                setSettingUp(false);
              }}
              className="w-full px-5 py-3 text-left bg-blue-900 text-white rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              <div className="text-xs font-semibold">
                {settingUp
                  ? 'Menulis Data Awal ke Google Sheets...'
                  : 'Gunakan Template SD Negeri 2 Padasuka TA 2027 (Disarankan)'}
              </div>
              <div className="text-[11px] text-blue-100 mt-0.5">
                Menulis profil sekolah, pagu Rp 144.000.000 (Tahap 1 & 2), dan 7 contoh rincian aktif ke spreadsheet.
              </div>
            </button>

            <button
              type="button"
              disabled={settingUp}
              onClick={async () => {
                setSettingUp(true);
                await initializeSchool(false);
                setSettingUp(false);
              }}
              className="w-full px-5 py-3 text-left bg-white text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              <div className="text-xs font-semibold">Mulai dengan Kertas Kerja Kosong</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Menyiapkan profil sekolah standar tanpa rincian belanja awal.
              </div>
            </button>

            <button
              type="button"
              onClick={disconnectSpreadsheet}
              className="w-full px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Pilih Spreadsheet Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loadingData || !school) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-3">
          <div className="text-xs font-medium text-slate-500 text-center pb-2">
            Memuat data dari Google Sheets...
          </div>
          <div className="h-10 bg-slate-200 rounded animate-pulse" />
          <div className="h-24 bg-slate-200 rounded animate-pulse" />
          <div className="h-64 bg-slate-200 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  const effectiveRole: UserRole =
    school.ownerUid === firebaseUser.uid
      ? activeRoleView
      : userProfile?.role || 'bendahara';

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Kertas Kerja RKAS';

  return (
    <div className="min-h-screen md:h-dvh md:overflow-hidden print:h-auto print:overflow-visible bg-slate-50 flex text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Desktop + Mobile Drawer */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarOpen ? 'lg:static lg:translate-x-0' : 'lg:hidden'}`}
      >
        <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            SI-RKAS 2027
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title="Sembunyikan sidebar"
              className="hidden lg:inline-flex p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              title="Tutup menu"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((nav) => {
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
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{nav.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Connected Sheet + Role Selector */}
        <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
          {/* Google Sheets Database Info */}
          <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
              <Sheet className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{spreadsheetTitle || 'Google Sheets'}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              {spreadsheetUrl && (
                <a
                  href={spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-900 hover:underline font-medium"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Buka</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setPendingConfirm({
                    title: 'Muat ulang dari Google Sheets?',
                    description:
                      'Data yang belum tersimpan akan digantikan dengan isi terbaru dari spreadsheet Anda.',
                    confirmLabel: 'Muat Ulang',
                    onConfirm: async () => {
                      await reloadFromSpreadsheet();
                    },
                  });
                }}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingConfirm({
                    title: 'Ganti file Google Sheets?',
                    description:
                      'Koneksi ke spreadsheet saat ini akan dilepas dari aplikasi. File Google Sheets Anda tetap aman dan tidak akan dihapus.',
                    confirmLabel: 'Ganti Sheet',
                    onConfirm: () => {
                      disconnectSpreadsheet();
                    },
                  });
                }}
                className="text-slate-500 hover:text-red-700 font-medium ml-auto"
              >
                Ganti
              </button>
            </div>
          </div>

          {school.ownerUid === firebaseUser.uid && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Peran Aktif Kertas Kerja
              </label>
              <select
                value={effectiveRole}
                onChange={(e) => setActiveRoleView(e.target.value as UserRole)}
                className="w-full h-8 px-2.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="bendahara">Bendahara Sekolah (Admin)</option>
                <option value="kepsek">Kepala Sekolah (Approver)</option>
                <option value="pengawas">Pengawas Bina (Verifikator)</option>
              </select>
            </div>
          )}

          <div className="text-[11px] text-slate-500 space-y-0.5">
            <div className="font-medium text-slate-800 truncate">
              {firebaseUser.displayName || firebaseUser.email}
            </div>
            <div className="truncate">{firebaseUser.email}</div>
            {savingState !== 'idle' && (
              <div className="text-slate-500 pt-0.5">
                {savingState === 'saving'
                  ? 'Menyimpan ke Google Sheets...'
                  : savingState === 'saved'
                  ? 'Tersimpan ke Google Sheets'
                  : 'Gagal menyimpan'}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={signOutAccount}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen md:min-h-0 md:h-full print:h-auto print:overflow-visible">
        {/* Top Header */}
        <header className="no-print h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              title="Buka menu navigasi"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              title={sidebarOpen ? 'Sembunyikan sidebar' : 'Tampilkan sidebar'}
              className="hidden lg:inline-flex items-center gap-1.5 p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors shrink-0"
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
            <div className="flex items-center gap-2 text-xs text-slate-600 truncate">
              <span className="font-semibold text-slate-900 truncate">
                {school.nama_sekolah}
              </span>
              <span aria-hidden="true">/</span>
              <span className="whitespace-nowrap">TA {school.tahun_anggaran}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 font-medium whitespace-nowrap">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden xl:inline text-xs text-slate-500 whitespace-nowrap">
              NPSN {school.npsn} · {school.kecamatan}
            </span>

            {saveFeedback && (
              <span
                className={`hidden md:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                  saveFeedback.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {saveFeedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{saveFeedback.ok ? 'Tersimpan ke Google Sheets' : saveFeedback.text}</span>
              </span>
            )}

            {effectiveRole === 'bendahara' && school.status_pengesahan !== 'disetujui' && (
              <button
                type="button"
                disabled={manualSaving || savingState === 'saving'}
                onClick={handleManualSave}
                title="Simpan seluruh perubahan data ke Google Sheets"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Rincian</span>
                </button>
              )}

            {activeTab !== 'print' && (
              <button
                type="button"
                onClick={() => setActiveTab('print')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Ekspor RBK</span>
              </button>
            )}
          </div>
        </header>

        {/* Inline Error Banner */}
        {sheetError && (
          <div className="no-print px-6 py-2 bg-red-50 border-b border-red-200 flex items-center justify-between gap-4 text-xs text-red-800">
            <span>{sheetError}</span>
            <button
              type="button"
              onClick={reloadFromSpreadsheet}
              className="font-semibold underline whitespace-nowrap shrink-0"
            >
              Coba Muat Ulang
            </button>
          </div>
        )}

        {/* Sticky FR-01 Pagu Control Bar */}
        <PaguControlBar
          school={school}
          items={items}
          activeSumberDana={activeSumberDana}
          onChangeSumberDanaFilter={setActiveSumberDana}
        />

        {/* Active View */}
        <main
          className={
            activeTab === 'worksheet'
              ? 'flex-1 flex flex-col min-h-0 md:overflow-hidden print:overflow-visible'
              : 'flex-1 flex flex-col min-h-0 md:overflow-y-auto print:overflow-visible'
          }
        >
          {activeTab === 'worksheet' && (
            <RkasWorksheet
              items={items}
              role={effectiveRole}
              isLocked={school.status_pengesahan === 'disetujui'}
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
              onUpdateItem={updateBudgetItem}
              onDeleteItem={(itemId) => {
                const target = items.find((i) => i.id === itemId);
                return new Promise<void>((resolve) => {
                  setPendingConfirm({
                    title: 'Hapus rincian dari Google Sheets?',
                    description: `Baris "${target?.nama_barang || itemId}" akan dihapus dari tab budget_items di spreadsheet Anda.`,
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
                    description: `Tindakan ini akan ${label} pada tab budget_items di Google Sheets (${items.length} baris terdampak). Lanjutkan?`,
                    confirmLabel: 'Ya, Perbarui Sheet',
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
              onSaveToFirebase={handleManualSave}
              savingToFirebase={manualSaving || savingState === 'saving'}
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
                      'Tab rapor_pbd_meta dan rapor_pbd_rows pada Google Sheets akan dikosongkan. Tindakan ini tidak dapat dibatalkan.',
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
        </main>
      </div>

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
      />

      <QuickDistributePopover
        item={quickDistItem}
        onClose={() => setQuickDistItem(null)}
        onApply={(itemId, srcMonth, targets) => {
          updateBudgetItem(
            itemId,
            (prev) => applyDistribution(prev, srcMonth, targets),
            true
          );
        }}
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
