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
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  Printer,
  Save,
  Sheet,
  Table2,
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
import { RkasWorksheet } from './components/RkasWorksheet';
import { SheetsSyncModal } from './components/SheetsSyncModal';
import { useRkasStore } from './hooks/useRkasStore';
import { useRaporPbd } from './hooks/useRaporPbd';
import { BudgetItem, UserRole } from './types/rkas';
import { applyDistribution } from './utils/rkasMath';
import { AnalysisCategoryId } from './utils/rkasAnalysis';
import { filterDefaultCatalog } from './data/refRekeningBarang';

type NavTab =
  | 'worksheet'
  | 'rapor'
  | 'analisis'
  | 'recap'
  | 'referensi'
  | 'profil'
  | 'print'
  | 'dokumen'
  | 'arkas';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Table2 }> = [
  { id: 'worksheet', label: 'Kertas Kerja RKAS', icon: Table2 },
  { id: 'rapor', label: 'Rapor Pendidikan', icon: ClipboardCheck },
  { id: 'analisis', label: 'Analisis Belanja', icon: PieChart },
  { id: 'recap', label: 'Rekapitulasi', icon: BarChart3 },
  { id: 'referensi', label: 'Master Referensi', icon: BookOpen },
  { id: 'profil', label: 'Profil & Pagu', icon: Building2 },
  { id: 'print', label: 'Cetak & Ekspor RBK', icon: Printer },
  { id: 'dokumen', label: 'Dokumen Pelaporan', icon: FileText },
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
    loadingData,
    savingState,
    hasUnsavedChanges,
    connectGasSheet,
    disconnectGasSheet,
    pushAllToGasSheet,
    pullAllFromGasSheet,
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
    handleStorageError,
  } = useRkasStore();

  const [activeTab, setActiveTab] = useState<NavTab>('worksheet');
  const [activeSumberDana, setActiveSumberDana] = useState<string>('ALL');
  const [worksheetSearch, setWorksheetSearch] = useState<string>('');
  const [worksheetCategory, setWorksheetCategory] = useState<AnalysisCategoryId | 'ALL'>('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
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
    <div className="min-h-screen md:h-dvh md:overflow-hidden print:block print:h-auto print:overflow-visible bg-slate-50 flex text-slate-900">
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

        {/* Storage & Role Selector */}
        <div className="p-4 border-t border-slate-200 space-y-3 bg-slate-50/70">
          <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
              {gasConfig?.webAppUrl ? (
                <>
                  <Sheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="truncate text-emerald-800">
                    {gasConfig.sheetTitle || 'Google Sheets'}
                  </span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                  <span className="truncate">Penyimpanan Lokal</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => setSheetsModalOpen(true)}
                className="inline-flex items-center gap-1 text-blue-900 hover:underline font-medium"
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
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium ml-auto"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Buka</span>
                </a>
              )}
            </div>
          </div>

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

          {savingState !== 'idle' && (
            <div className="text-[11px] text-slate-500">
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
      <div className="flex-1 flex flex-col min-w-0 min-h-screen md:min-h-0 md:h-full print:block print:h-auto print:overflow-visible">
        {/* Top Header */}
        <header className="no-print h-10 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3 shrink-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              title="Buka menu navigasi"
              className="lg:hidden p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            >
              <Menu className="w-4 h-4" />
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
            <div className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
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

          <div className="flex items-center gap-2 shrink-0">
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
                title={
                  gasConfig?.webAppUrl
                    ? 'Simpan ke browser dan kirim ke Google Sheets'
                    : 'Simpan seluruh perubahan data'
                }
                className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Rincian</span>
                </button>
              )}

            {activeTab !== 'print' && (
              <button
                type="button"
                onClick={() => setActiveTab('print')}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Ekspor RBK</span>
              </button>
            )}
          </div>
        </header>

        {/* Inline Error Banner */}
        {storageError && (
          <div className="no-print px-6 py-2 bg-red-50 border-b border-red-200 flex items-center justify-between gap-4 text-xs text-red-800">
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
              ? 'flex-1 flex flex-col min-h-0 md:overflow-hidden print:block print:h-auto print:overflow-visible'
              : 'flex-1 flex flex-col min-h-0 md:overflow-y-auto print:block print:h-auto print:overflow-visible'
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
        onConfirmAddBatch={addBudgetItemsBatch}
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
