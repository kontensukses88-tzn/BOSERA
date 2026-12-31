import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardList,
  CloudUpload,
  Copy,
  FileCode2,
  FileText,
  Landmark,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  BuktiPengadaanOverride,
  DaftarHadirPesertaEntry,
  DaftarHadirTemplate,
  DEFAULT_JENIS_TRANSAKSI,
  DokumenPerencanaanOverride,
  EMPTY_REALISASI_STATE,
  HonorRecipientEntry,
  MetodePembayaran,
  PenerimaanDanaEntry,
  TarikTunaiEntry,
  REALISASI_KATEGORI_LIST,
  RealisasiAnalysisDraftItem,
  RealisasiKategori,
  RealisasiLockedSnapshot,
  RealisasiStoreState,
  RealisasiTransaction,
  RealisasiVendor,
  StandingInstructionDocOverride,
  StandingInstructionSettings,
  buildDefaultSiSettings,
  computeKasSaldoSummary,
  getTxMetodePembayaran,
  isHonorKodeKegiatan,
  isHonorOrUpahTransaction,
  isKonsumsiTransaction,
  isNotulenRapatTransaction,
  isUpahKerjaTransaction,
  normalizeNoBuktiKey,
} from '../types/realisasi';
import { BudgetItem, HonorEntry, SchoolProfile } from '../types/rkas';
import { dbGet, dbSet, GasSyncConfig } from '../services/localDb';
import {
  serializeRealisasiDanaRows,
  serializeRealisasiMetaRows,
  serializeRealisasiTxRows,
  serializeRealisasiVendorRows,
} from '../services/sheetsDb';
import { APPS_SCRIPT_TEMPLATE, pushRealisasiTabsToGas } from '../services/sheetsGas';
import { MONTH_NAMES, MONTH_SHORT, formatNumber, formatRupiah } from '../utils/rkasMath';
import { formatTanggalIndo, formatTanggalRealisasiList } from '../utils/terbilang';
import {
  buildRealisasiMonthlyRows,
  makeCategoryBadgeClass,
} from '../utils/realisasiCalc';
import { StandingInstructionModal } from './StandingInstructionModal';
import { StandingInstructionSettingsModal } from './StandingInstructionSettingsModal';
import { PenerimaanDanaTab } from './PenerimaanDanaTab';
import { EditRealisasiTransactionModal } from './EditRealisasiTransactionModal';
import { DaftarRencanaTransaksiModal } from './DaftarRencanaTransaksiModal';
import { RealisasiRecapCharts } from './RealisasiRecapCharts';
import { RealisasiKategoriListCard } from './RealisasiKategoriListCard';
import { HonorRecipientsEditor } from './HonorRecipientsEditor';
import { DokumenPerencanaanSheet } from './DokumenPerencanaanSheet';
import { BuktiPengadaanDocId, BuktiPengadaanSuite } from './BuktiPengadaanSuite';

interface RealisasiAnggaranViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  honorEntries?: HonorEntry[];
  lockedSnapshot: RealisasiLockedSnapshot | null;
  isLocked: boolean;
  activeSumberDana: string;
  gasConfig?: GasSyncConfig | null;
  syncVersion?: number;
  onLockBudget: () => void;
  onGoToWorksheet: () => void;
  onOpenSheetsModal?: () => void;
  onGasSynced?: () => void;
  onTransactionsChanged?: (transactions: RealisasiTransaction[]) => void;
}

type RealisasiTab = 'MONTHLY' | 'ANALISIS' | 'RIWAYAT' | 'SI' | 'REKAP' | 'MASTER' | 'DANA';

type DocSettingsFallback = Partial<{
  kabupaten: string;
  kecamatan: string;
  alamatSekolah: string;
  namaKepsek: string;
  nipKepsek: string;
  namaBendahara: string;
  nipBendahara: string;
  logoDataUrl: string;
}>;

const STORAGE_KEY = 'realisasiData';

const STATUS_BADGE: Record<'BELUM' | 'ANALISIS' | 'SEBAGIAN' | 'SELESAI', { label: string; cls: string }> = {
  BELUM: { label: 'Belum Dipilih', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  ANALISIS: { label: 'Di Analisis', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  SEBAGIAN: { label: 'Sebagian', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  SELESAI: { label: 'Terealisasi', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

export const RealisasiAnggaranView: React.FC<RealisasiAnggaranViewProps> = ({
  school,
  items,
  honorEntries = [],
  lockedSnapshot,
  isLocked,
  activeSumberDana,
  gasConfig,
  syncVersion = 0,
  onLockBudget,
  onGoToWorksheet,
  onOpenSheetsModal,
  onGasSynced,
  onTransactionsChanged,
}) => {
  const [store, setStore] = useState<RealisasiStoreState>(EMPTY_REALISASI_STATE);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<RealisasiTab>('MONTHLY');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [syncProgress, setSyncProgress] = useState('');
  const [showGasScriptModal, setShowGasScriptModal] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Filters for Rincian Belanja Bulanan
  const [monthFilter, setMonthFilter] = useState<number>(0); // 0 = Semua Bulan
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  // Analisis & Belanja transaction builder form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [txTanggal, setTxTanggal] = useState<string>(todayStr);
  const [txBulan, setTxBulan] = useState<number>(new Date().getMonth() + 1);
  const [txNoBukti, setTxNoBukti] = useState<string>('');
  const [txJenis, setTxJenis] = useState<string>(DEFAULT_JENIS_TRANSAKSI[1]); // Pembelanjaan Siplah
  const [txMetodePembayaran, setTxMetodePembayaran] = useState<MetodePembayaran>('NON_TUNAI');
  const [txVendorId, setTxVendorId] = useState<string>('');
  const [txVendorNamaCustom, setTxVendorNamaCustom] = useState<string>('');
  const [txNamaBank, setTxNamaBank] = useState<string>('');
  const [txNoRekening, setTxNoRekening] = useState<string>('');
  const [txNomorPo, setTxNomorPo] = useState<string>('');
  const [txSiplahVendorNama, setTxSiplahVendorNama] = useState<string>('');
  const [txPph, setTxPph] = useState<string>('');
  const [txPpn, setTxPpn] = useState<string>('');
  const [txKeterangan, setTxKeterangan] = useState<string>('');
  const [txIsHonorMode, setTxIsHonorMode] = useState<boolean>(false);
  const [txHonorRecipients, setTxHonorRecipients] = useState<HonorRecipientEntry[]>([]);
  const [showCustomJenisInput, setShowCustomJenisInput] = useState(false);
  const [newCustomJenis, setNewCustomJenis] = useState('');
  const [showQuickVendor, setShowQuickVendor] = useState(false);
  const [quickVendorNama, setQuickVendorNama] = useState('');
  const [quickVendorAlamat, setQuickVendorAlamat] = useState('');
  const [quickVendorKontak, setQuickVendorKontak] = useState('');
  const [quickVendorNpwp, setQuickVendorNpwp] = useState('');
  const [quickVendorBank, setQuickVendorBank] = useState('BJB');
  const [quickVendorRekening, setQuickVendorRekening] = useState('');

  // History filters & preview modal
  const [showKategoriRecap, setShowKategoriRecap] = useState<boolean>(true);
  const [histMonthFilter, setHistMonthFilter] = useState<number>(0);
  const [histJenisFilter, setHistJenisFilter] = useState<string>('ALL');
  const [histSearch, setHistSearch] = useState<string>('');
  const [viewingTx, setViewingTx] = useState<RealisasiTransaction | null>(null);
  const [viewingTxTab, setViewingTxTab] = useState<BuktiPengadaanDocId>('ALL');
  const [showPerencanaanEditor, setShowPerencanaanEditor] = useState<boolean>(false);
  const [showBuktiEditor, setShowBuktiEditor] = useState<boolean>(false);
  const [editingTx, setEditingTx] = useState<RealisasiTransaction | null>(null);
  const [viewingPlanTx, setViewingPlanTx] = useState<RealisasiTransaction | null>(null);
  const [viewingSiNoBukti, setViewingSiNoBukti] = useState<string | null>(null);
  const [siSearch, setSiSearch] = useState<string>('');
  const [siMonthFilter, setSiMonthFilter] = useState<number>(0); // 0 = Semua
  const [siViewMode, setSiViewMode] = useState<'GRID' | 'TABLE'>('GRID');
  const [showSiSettings, setShowSiSettings] = useState<boolean>(false);
  const [docFallback, setDocFallback] = useState<DocSettingsFallback | undefined>(undefined);

  // Master Vendor form
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);
  const [vNama, setVNama] = useState('');
  const [vAlamat, setVAlamat] = useState('');
  const [vKontak, setVKontak] = useState('');
  const [vNpwp, setVNpwp] = useState('');
  const [vNamaBank, setVNamaBank] = useState('BJB');
  const [vRekening, setVRekening] = useState('');
  const [vCatatan, setVCatatan] = useState('');
  const [masterCustomJenis, setMasterCustomJenis] = useState('');

  const showNotice = (text: string, ok = true) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), ok ? 3500 : 6000);
  };

  const handleSaveToSpreadsheet = async () => {
    if (syncingSheets) return;
    // Always flush latest state to local IndexedDB first
    await dbSet(STORAGE_KEY, store).catch(() => {});

    if (!gasConfig?.webAppUrl) {
      showNotice(
        'Hubungkan URL Google Apps Script terlebih dahulu untuk menyimpan ke Spreadsheet.',
        false
      );
      onOpenSheetsModal?.();
      return;
    }

    setSyncingSheets(true);
    setSyncProgress('Menyiapkan data...');
    try {
      const savedSnap = await dbGet<RealisasiLockedSnapshot>('rkasLockedSnapshot').catch(
        () => undefined
      );
      const effectiveSnap = savedSnap || lockedSnapshot || null;

      const res = await pushRealisasiTabsToGas(
        gasConfig.webAppUrl,
        {
          REALISASI_TX: serializeRealisasiTxRows(store.transactions || []),
          REALISASI_VENDOR: serializeRealisasiVendorRows(store.vendors || []),
          REALISASI_DANA: serializeRealisasiDanaRows(store.penerimaanDana || []),
          REALISASI_META: serializeRealisasiMetaRows(store, effectiveSnap),
        },
        (tabName, cur, total) => {
          setSyncProgress(`Menyimpan ${tabName} (${cur}/${total})...`);
        }
      );

      if (res.ok) {
        onGasSynced?.();
        showNotice(res.message, true);
      } else {
        showNotice(res.message, false);
        if (res.needsScriptUpdate) {
          setShowGasScriptModal(true);
        }
      }
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Gagal menyimpan data ke Spreadsheet.',
        false
      );
    } finally {
      setSyncingSheets(false);
      setSyncProgress('');
    }
  };

  const handleCopyGasScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      showNotice('Gagal menyalin otomatis. Blok kode lalu tekan Ctrl+C.', false);
    }
  };

  // Load persisted realisasi data & docSettings fallback from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [saved, docSaved] = await Promise.all([
          dbGet<RealisasiStoreState>(STORAGE_KEY),
          dbGet<DocSettingsFallback>('docSettings'),
        ]);
        if (!cancelled && docSaved) setDocFallback(docSaved);
        if (!cancelled && saved) {
          setStore({
            vendors: Array.isArray(saved.vendors) ? saved.vendors : [],
            customJenisTransaksi: Array.isArray(saved.customJenisTransaksi)
              ? saved.customJenisTransaksi
              : [],
            categoryOverrides: saved.categoryOverrides || {},
            analysisQueue: Array.isArray(saved.analysisQueue) ? saved.analysisQueue : [],
            transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
            siSettings: saved.siSettings,
            siDocOverrides: saved.siDocOverrides || {},
            perencanaanDocOverrides: saved.perencanaanDocOverrides || {},
            buktiPengadaanOverrides: saved.buktiPengadaanOverrides || {},
            daftarHadirTemplates: Array.isArray(saved.daftarHadirTemplates)
              ? saved.daftarHadirTemplates
              : [],
            penerimaanDana: Array.isArray(saved.penerimaanDana) ? saved.penerimaanDana : [],
            tarikTunai: Array.isArray(saved.tarikTunai) ? saved.tarikTunai : [],
          });
        }
      } catch {
        // Fallback silently to empty state
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncVersion]);

  // Enforce A4 Portrait, margin 1,5 cm (15mm), fit-all-columns when viewing proof documents
  useEffect(() => {
    if (!viewingTx) return;
    const styleId = 'rkas-bukti-pengadaan-page-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @media print {
        @page { size: A4 portrait; margin: 15mm; }
        .doc-sheet-portrait { page: auto !important; width: 100% !important; max-width: 180mm !important; }
      }
    `;
    return () => {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, [viewingTx]);

  // Auto-save whenever store updates
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      dbSet(STORAGE_KEY, store).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [store, loaded]);

  // Keep parent worksheet item locks in sync with live Riwayat Transaksi
  useEffect(() => {
    if (!loaded) return;
    onTransactionsChanged?.(store.transactions);
  }, [loaded, store.transactions, onTransactionsChanged]);

  const sourceItems = useMemo(() => {
    const base =
      lockedSnapshot && lockedSnapshot.items.length > 0 ? lockedSnapshot.items : items;
    if (activeSumberDana === 'ALL') return base;
    return base.filter((i) => i.sumber_dana === activeSumberDana);
  }, [lockedSnapshot, items, activeSumberDana]);

  // Budget balance check for unlocked guard screen
  const balanceInfo = useMemo(() => {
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
    const sisaT1 = paguT1 - belanjaT1;
    const sisaT2 = paguT2 - belanjaT2;
    const sisaTotal = totalPagu - (belanjaT1 + belanjaT2);
    return {
      paguT1,
      paguT2,
      totalPagu,
      totalBelanja: belanjaT1 + belanjaT2,
      sisaT1,
      sisaT2,
      sisaTotal,
      canLock: totalPagu > 0 && sisaTotal === 0,
    };
  }, [school, items]);

  const defaultSiSettings = useMemo(
    () => buildDefaultSiSettings(school, docFallback),
    [school, docFallback]
  );

  const effectiveSiSettings: StandingInstructionSettings = useMemo(() => {
    if (!store.siSettings) return defaultSiSettings;
    return {
      ...defaultSiSettings,
      ...store.siSettings,
      logoKiriDataUrl: store.siSettings.logoKiriDataUrl || defaultSiSettings.logoKiriDataUrl,
    };
  }, [store.siSettings, defaultSiSettings]);

  const penerimaanEntries = useMemo(
    () => (Array.isArray(store.penerimaanDana) ? store.penerimaanDana : []),
    [store.penerimaanDana]
  );

  const tarikTunaiEntries = useMemo(
    () => (Array.isArray(store.tarikTunai) ? store.tarikTunai : []),
    [store.tarikTunai]
  );

  const kasSaldo = useMemo(
    () => computeKasSaldoSummary(penerimaanEntries, tarikTunaiEntries, store.transactions),
    [penerimaanEntries, tarikTunaiEntries, store.transactions]
  );

  const danaStats = useMemo(() => {
    const paguT1 =
      lockedSnapshot && lockedSnapshot.paguT1 > 0
        ? lockedSnapshot.paguT1
        : balanceInfo.paguT1;
    const paguT2 =
      lockedSnapshot && lockedSnapshot.paguT2 > 0
        ? lockedSnapshot.paguT2
        : balanceInfo.paguT2;
    const terimaT1 = penerimaanEntries
      .filter((e) => e.tahap === 1)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const terimaT2 = penerimaanEntries
      .filter((e) => e.tahap === 2)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const realisasiT1 = store.transactions
      .filter((t) => t.bulan >= 1 && t.bulan <= 6)
      .reduce((a, b) => a + (Number(b.totalRealisasi) || 0), 0);
    const realisasiT2 = store.transactions
      .filter((t) => t.bulan >= 7 && t.bulan <= 12)
      .reduce((a, b) => a + (Number(b.totalRealisasi) || 0), 0);
    const totalTerima = terimaT1 + terimaT2;
    const totalRealisasiAll = realisasiT1 + realisasiT2;
    return {
      paguT1,
      paguT2,
      terimaT1,
      terimaT2,
      totalTerima,
      realisasiT1,
      realisasiT2,
      saldoKas: totalTerima - totalRealisasiAll,
    };
  }, [lockedSnapshot, balanceInfo.paguT1, balanceInfo.paguT2, penerimaanEntries, store.transactions]);

  const allMonthlyRows = useMemo(
    () =>
      buildRealisasiMonthlyRows(
        sourceItems,
        store.transactions,
        store.analysisQueue,
        store.categoryOverrides
      ),
    [sourceItems, store.transactions, store.analysisQueue, store.categoryOverrides]
  );

  const monthCounts = useMemo(() => {
    const counts = Array(13).fill(0);
    for (const r of allMonthlyRows) {
      counts[0] += 1;
      counts[r.bulan] += 1;
    }
    return counts;
  }, [allMonthlyRows]);

  const statusCounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const counts = {
      ALL: 0,
      SELESAI: 0,
      SEBAGIAN: 0,
      BELUM: 0,
      ANALISIS: 0,
    };
    for (const r of allMonthlyRows) {
      if (monthFilter > 0 && r.bulan !== monthFilter) continue;
      if (kategoriFilter !== 'ALL' && r.kategori !== kategoriFilter) continue;
      if (q) {
        const hay = `${r.kodeAnggaran} ${r.namaBarang} ${r.uraianKegiatan} ${r.uraianCustom} ${r.kategori}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      counts.ALL += 1;
      if (r.status === 'SELESAI') counts.SELESAI += 1;
      else if (r.status === 'SEBAGIAN') counts.SEBAGIAN += 1;
      else if (r.status === 'ANALISIS') counts.ANALISIS += 1;
      else counts.BELUM += 1;
    }
    return counts;
  }, [allMonthlyRows, monthFilter, kategoriFilter, searchQuery]);

  const filteredMonthlyRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMonthlyRows.filter((r) => {
      if (monthFilter > 0 && r.bulan !== monthFilter) return false;
      if (kategoriFilter !== 'ALL' && r.kategori !== kategoriFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.kodeAnggaran} ${r.namaBarang} ${r.uraianKegiatan} ${r.uraianCustom} ${r.kategori}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allMonthlyRows, monthFilter, kategoriFilter, statusFilter, searchQuery]);

  const kpis = useMemo(() => {
    const totalRencana = allMonthlyRows.reduce((a, b) => a + b.jumlahRencana, 0);
    const totalRealisasi = allMonthlyRows.reduce((a, b) => a + b.sudahRealisasi, 0);
    const totalSisa = Math.max(0, totalRencana - totalRealisasi);
    const totalQueue = store.analysisQueue.reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0);
    const persen = totalRencana > 0 ? (totalRealisasi / totalRencana) * 100 : 0;
    return { totalRencana, totalRealisasi, totalSisa, totalQueue, persen };
  }, [allMonthlyRows, store.analysisQueue]);

  const allJenisTransaksi = useMemo(
    () => Array.from(new Set([...DEFAULT_JENIS_TRANSAKSI, ...store.customJenisTransaksi])),
    [store.customJenisTransaksi]
  );

  // Batch selection handlers
  const selectableVisible = useMemo(
    () => filteredMonthlyRows.filter((r) => r.sisa > 0 && !r.inQueue),
    [filteredMonthlyRows]
  );
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((r) => selectedKeys.has(r.key));

  const toggleSelectRow = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        selectableVisible.forEach((r) => next.delete(r.key));
      } else {
        selectableVisible.forEach((r) => next.add(r.key));
      }
      return next;
    });
  };

  const selectedSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const r of allMonthlyRows) {
      if (selectedKeys.has(r.key) && r.sisa > 0 && !r.inQueue) {
        count += 1;
        total += r.sisa;
      }
    }
    return { count, total };
  }, [allMonthlyRows, selectedKeys]);

  const handleOverrideKategori = (itemId: string, newKategori: RealisasiKategori) => {
    setStore((prev) => ({
      ...prev,
      categoryOverrides: {
        ...prev.categoryOverrides,
        [itemId]: newKategori,
      },
      analysisQueue: prev.analysisQueue.map((q) =>
        q.itemId === itemId ? { ...q, kategori: newKategori } : q
      ),
    }));
    showNotice(`Kategori item diperbarui menjadi "${newKategori}".`);
  };

  const handleSendSelectedToAnalisis = () => {
    const toAdd: RealisasiAnalysisDraftItem[] = [];
    for (const r of allMonthlyRows) {
      if (!selectedKeys.has(r.key) || r.sisa <= 0 || r.inQueue) continue;
      toAdd.push({
        key: r.key,
        itemId: r.itemId,
        bulan: r.bulan,
        namaBarang: r.namaBarang,
        uraianKegiatan: r.uraianKegiatan,
        uraianCustom: r.uraianCustom,
        kodeAnggaran: r.kodeAnggaran,
        kodeKegiatan: r.kodeKegiatan,
        kodeRekening: r.kodeRekening,
        sumberDana: r.sumberDana,
        kategori: r.kategori,
        volRencana: r.volRencana,
        sat: r.sat,
        hargaSatuan: r.hargaSatuan,
        jumlahRencana: r.jumlahRencana,
        jumlahRealisasi: r.sisa,
      });
    }
    if (toAdd.length === 0) return;

    const hasHonor0712 = toAdd.some((a) => isHonorKodeKegiatan(a.kodeKegiatan));
    setStore((prev) => {
      const existingKeys = new Set(prev.analysisQueue.map((q) => q.key));
      const merged = [...prev.analysisQueue, ...toAdd.filter((a) => !existingKeys.has(a.key))];
      return { ...prev, analysisQueue: merged };
    });
    if (hasHonor0712) {
      setTxJenis(DEFAULT_JENIS_TRANSAKSI[0]); // Pembayaran Honor
      setTxIsHonorMode(true);
    }
    if (monthFilter > 0) setTxBulan(monthFilter);
    else if (toAdd.length > 0) setTxBulan(toAdd[0].bulan);
    setSelectedKeys(new Set());
    setTab('ANALISIS');
    showNotice(
      hasHonor0712
        ? `${toAdd.length} rincian Honor (07.12.) dimasukkan ke mode transaksi khusus Honorarium.`
        : `${toAdd.length} rincian belanja dimasukkan ke Analisis & Belanja.`
    );
  };

  const updateQueueItem = (
    key: string,
    patch: Partial<Pick<RealisasiAnalysisDraftItem, 'jumlahRealisasi' | 'kategori'>>
  ) => {
    setStore((prev) => ({
      ...prev,
      analysisQueue: prev.analysisQueue.map((q) =>
        q.key === key
          ? {
              ...q,
              ...patch,
              jumlahRealisasi:
                patch.jumlahRealisasi !== undefined
                  ? Math.max(0, Math.round(Number(patch.jumlahRealisasi) || 0))
                  : q.jumlahRealisasi,
            }
          : q
      ),
    }));
  };

  const removeQueueItem = (key: string) => {
    setStore((prev) => ({
      ...prev,
      analysisQueue: prev.analysisQueue.filter((q) => q.key !== key),
    }));
  };

  const clearQueue = () => {
    setStore((prev) => ({ ...prev, analysisQueue: [] }));
    showNotice('Daftar analisis belanja dikosongkan.');
  };

  const handleAddCustomJenis = (raw: string, selectAfter = false) => {
    const clean = raw.trim();
    if (!clean) return;
    if (allJenisTransaksi.some((j) => j.toLowerCase() === clean.toLowerCase())) {
      if (selectAfter) setTxJenis(allJenisTransaksi.find((j) => j.toLowerCase() === clean.toLowerCase())!);
      showNotice(`Jenis transaksi "${clean}" sudah tersedia.`, true);
      return;
    }
    setStore((prev) => ({
      ...prev,
      customJenisTransaksi: [...prev.customJenisTransaksi, clean],
    }));
    if (selectAfter) setTxJenis(clean);
    showNotice(`Jenis transaksi "${clean}" ditambahkan.`);
  };

  const handleDeleteCustomJenis = (name: string) => {
    setStore((prev) => ({
      ...prev,
      customJenisTransaksi: prev.customJenisTransaksi.filter((j) => j !== name),
    }));
    if (txJenis === name) setTxJenis(DEFAULT_JENIS_TRANSAKSI[0]);
    showNotice(`Jenis transaksi custom "${name}" dihapus.`);
  };

  const handleSaveQuickVendor = () => {
    const clean = quickVendorNama.trim();
    if (!clean) {
      showNotice('Nama vendor wajib diisi.', false);
      return;
    }
    const vendor: RealisasiVendor = {
      id: `vnd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nama: clean,
      alamat: quickVendorAlamat.trim(),
      kontak: quickVendorKontak.trim(),
      npwp: quickVendorNpwp.trim(),
      namaBank: quickVendorBank.trim() || effectiveSiSettings.namaBankPenerimaDefault || 'BJB',
      rekening: quickVendorRekening.trim(),
      catatan: '',
    };
    setStore((prev) => ({ ...prev, vendors: [...prev.vendors, vendor] }));
    setTxVendorId(vendor.id);
    setTxVendorNamaCustom('');
    setTxNamaBank(vendor.namaBank || '');
    setTxNoRekening(vendor.rekening || '');
    setQuickVendorNama('');
    setQuickVendorAlamat('');
    setQuickVendorKontak('');
    setQuickVendorNpwp('');
    setQuickVendorBank('BJB');
    setQuickVendorRekening('');
    setShowQuickVendor(false);
    showNotice(`Vendor "${vendor.nama}" disimpan dan dipilih.`);
  };

  const handleSaveMasterVendor = () => {
    const clean = vNama.trim();
    if (!clean) {
      showNotice('Nama vendor wajib diisi.', false);
      return;
    }
    if (editingVendorId) {
      setStore((prev) => ({
        ...prev,
        vendors: prev.vendors.map((v) =>
          v.id === editingVendorId
            ? {
                ...v,
                nama: clean,
                alamat: vAlamat.trim(),
                kontak: vKontak.trim(),
                npwp: vNpwp.trim(),
                namaBank: vNamaBank.trim() || 'BJB',
                rekening: vRekening.trim(),
                catatan: vCatatan.trim(),
              }
            : v
        ),
      }));
      showNotice(`Vendor "${clean}" diperbarui.`);
    } else {
      const next: RealisasiVendor = {
        id: `vnd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        nama: clean,
        alamat: vAlamat.trim(),
        kontak: vKontak.trim(),
        npwp: vNpwp.trim(),
        namaBank: vNamaBank.trim() || 'BJB',
        rekening: vRekening.trim(),
        catatan: vCatatan.trim(),
      };
      setStore((prev) => ({ ...prev, vendors: [...prev.vendors, next] }));
      showNotice(`Vendor "${clean}" berhasil ditambahkan.`);
    }
    setEditingVendorId(null);
    setVNama('');
    setVAlamat('');
    setVKontak('');
    setVNpwp('');
    setVNamaBank('BJB');
    setVRekening('');
    setVCatatan('');
  };

  const startEditVendor = (v: RealisasiVendor) => {
    setEditingVendorId(v.id);
    setVNama(v.nama);
    setVAlamat(v.alamat);
    setVKontak(v.kontak);
    setVNpwp(v.npwp);
    setVNamaBank(v.namaBank || 'BJB');
    setVRekening(v.rekening);
    setVCatatan(v.catatan);
  };

  const handleDeleteVendor = (id: string) => {
    const target = store.vendors.find((v) => v.id === id);
    setStore((prev) => ({ ...prev, vendors: prev.vendors.filter((v) => v.id !== id) }));
    if (txVendorId === id) setTxVendorId('');
    if (editingVendorId === id) setEditingVendorId(null);
    showNotice(`Vendor "${target?.nama || ''}" dihapus.`);
  };

  const queueTotal = useMemo(
    () => store.analysisQueue.reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0),
    [store.analysisQueue]
  );

  const queueByKategori = useMemo(() => {
    const map = new Map<RealisasiKategori, { count: number; total: number }>();
    for (const q of store.analysisQueue) {
      const cur = map.get(q.kategori) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(q.jumlahRealisasi) || 0;
      map.set(q.kategori, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [store.analysisQueue]);

  const queueHasHonor0712 = useMemo(() => {
    const itemKodeMap = new Map(sourceItems.map((i) => [i.id, i.kode_kegiatan]));
    return store.analysisQueue.some((q) =>
      isHonorKodeKegiatan(q.kodeKegiatan || itemKodeMap.get(q.itemId))
    );
  }, [store.analysisQueue, sourceItems]);

  const isSiplah = useMemo(
    () => !txIsHonorMode && txJenis.trim().toLowerCase().includes('siplah'),
    [txJenis, txIsHonorMode]
  );

  const selectedVendorName = useMemo(() => {
    const picked = store.vendors.find((v) => v.id === txVendorId);
    return picked ? picked.nama : txVendorNamaCustom.trim();
  }, [store.vendors, txVendorId, txVendorNamaCustom]);

  // Keep Keterangan / Catatan Belanja automatically synced with Nomor PO + Vendor for SIPLah
  const lastAutoSiplahPrefix = React.useRef<string>('');
  useEffect(() => {
    if (!isSiplah) {
      if (lastAutoSiplahPrefix.current) {
        const oldPrefix = lastAutoSiplahPrefix.current;
        setTxKeterangan((prev) => {
          const trimmed = prev.trim();
          if (trimmed === oldPrefix) return '';
          if (trimmed.startsWith(`${oldPrefix} | `)) return trimmed.slice(oldPrefix.length + 3);
          return prev;
        });
        lastAutoSiplahPrefix.current = '';
      }
      return;
    }

    const poClean = txNomorPo.trim();
    const vendorForKet = txSiplahVendorNama.trim() || selectedVendorName;
    const parts: string[] = [];
    if (poClean) parts.push(`PO: ${poClean}`);
    if (vendorForKet) parts.push(vendorForKet);
    const nextPrefix =
      parts.length > 0 ? `Pembelanjaan SIPLah - ${parts.join(' - ')}` : '';
    const oldPrefix = lastAutoSiplahPrefix.current;

    if (nextPrefix !== oldPrefix) {
      setTxKeterangan((prev) => {
        const trimmed = prev.trim();
        let extra = trimmed;
        if (oldPrefix) {
          if (trimmed === oldPrefix) extra = '';
          else if (trimmed.startsWith(`${oldPrefix} | `)) {
            extra = trimmed.slice(oldPrefix.length + 3).trim();
          } else if (trimmed.startsWith(oldPrefix)) {
            extra = trimmed.slice(oldPrefix.length).replace(/^[\s\-|]+/, '').trim();
          }
        }
        if (!nextPrefix) return extra;
        return extra ? `${nextPrefix} | ${extra}` : nextPrefix;
      });
      lastAutoSiplahPrefix.current = nextPrefix;
    }
  }, [isSiplah, txNomorPo, txSiplahVendorNama, selectedVendorName]);

  const handleSaveTransaction = () => {
    if (store.analysisQueue.length === 0) {
      showNotice('Belum ada rincian belanja di Analisis & Belanja.', false);
      return;
    }
    const validItems = store.analysisQueue.filter((q) => (Number(q.jumlahRealisasi) || 0) > 0);
    if (validItems.length === 0) {
      showNotice('Isi minimal satu nominal realisasi lebih besar dari Rp 0.', false);
      return;
    }

    const validHonorRecipients = txIsHonorMode
      ? txHonorRecipients.filter((r) => r.nama.trim() && (Number(r.jumlahBruto) || 0) > 0)
      : [];

    if (txIsHonorMode && validHonorRecipients.length === 0) {
      showNotice(
        'Mode Honor (07.12.): tarik dari Daftar Honor RKAS atau tambahkan minimal 1 penerima dengan nominal Bruto > Rp 0.',
        false
      );
      return;
    }

    const pickedVendor = txIsHonorMode ? undefined : store.vendors.find((v) => v.id === txVendorId);
    const vendorNama = txIsHonorMode
      ? `Daftar Penerima Honor (${validHonorRecipients.length} orang)`
      : pickedVendor
      ? pickedVendor.nama
      : txVendorNamaCustom.trim();
    if (!vendorNama) {
      showNotice('Pilih vendor atau ketik nama vendor penerima pembelanjaan.', false);
      return;
    }

    const cleanNomorPo = txNomorPo.trim();
    const cleanSiplahVendor = txSiplahVendorNama.trim();
    if (isSiplah && !cleanNomorPo) {
      showNotice('Nomor PO wajib diisi untuk transaksi Pembelanjaan Siplah.', false);
      return;
    }
    if (isSiplah && !cleanSiplahVendor) {
      showNotice('Nama Vendor wajib diisi di sebelah Nomor PO untuk Pembelanjaan Siplah.', false);
      return;
    }

    let finalKeterangan = txKeterangan.trim();
    if (isSiplah) {
      const hasPo = finalKeterangan.toLowerCase().includes(cleanNomorPo.toLowerCase());
      const hasVendor = finalKeterangan.toLowerCase().includes(cleanSiplahVendor.toLowerCase());
      if (!hasPo || !hasVendor) {
        const autoLine = `Pembelanjaan SIPLah - PO: ${cleanNomorPo} - ${cleanSiplahVendor}`;
        finalKeterangan = finalKeterangan ? `${autoLine} | ${finalKeterangan}` : autoLine;
      }
    } else if (txIsHonorMode && !finalKeterangan) {
      finalKeterangan = `Pembayaran Honorarium Bulan ${MONTH_NAMES[(txBulan || 1) - 1] || ''} ${school.tahun_anggaran} (Kode 07.12.)`;
    }

    const totalHonorPph = txIsHonorMode
      ? validHonorRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.pph) || 0)), 0)
      : Math.max(0, Math.round(Number(txPph) || 0));
    const totalHonorPpn = txIsHonorMode
      ? validHonorRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.ppn) || 0)), 0)
      : Math.max(0, Math.round(Number(txPpn) || 0));

    const totalRealisasiTx = validItems.reduce(
      (a, b) => a + (Number(b.jumlahRealisasi) || 0),
      0
    );
    const selectedSaldo =
      txMetodePembayaran === 'TUNAI' ? kasSaldo.saldoTunai : kasSaldo.saldoNonTunai;
    const metodeLabel =
      txMetodePembayaran === 'TUNAI' ? 'Kas Tunai' : 'Non Tunai (Bank)';

    if (selectedSaldo <= 0) {
      showNotice(
        `Saldo ${metodeLabel} sedang Rp 0. Transaksi tidak dapat dilakukan dengan metode ${txMetodePembayaran === 'TUNAI' ? 'Tunai' : 'Non Tunai'}. Silakan atur di tab 7. Penerimaan Dana.`,
        false
      );
      return;
    }
    if (totalRealisasiTx > selectedSaldo) {
      showNotice(
        `Total transaksi (${formatRupiah(totalRealisasiTx)}) melebihi saldo ${metodeLabel} yang tersedia (${formatRupiah(selectedSaldo)}).`,
        false
      );
      return;
    }

    const newTx: RealisasiTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tanggal: txTanggal || todayStr,
      bulan: txBulan || validItems[0].bulan,
      noBukti: txNoBukti.trim() || `BKT-${school.tahun_anggaran}-${String(store.transactions.length + 1).padStart(3, '0')}`,
      jenisTransaksi: txJenis || DEFAULT_JENIS_TRANSAKSI[0],
      metodePembayaran: txMetodePembayaran,
      vendorId: pickedVendor?.id || '',
      vendorNama,
      keterangan: finalKeterangan,
      namaBank: txIsHonorMode
        ? ''
        : txNamaBank.trim() || pickedVendor?.namaBank || 'BJB',
      noRekeningPenerima: txIsHonorMode
        ? ''
        : txNoRekening.trim() || pickedVendor?.rekening || '',
      nomorPo: isSiplah ? cleanNomorPo : undefined,
      siplahVendorNama: isSiplah ? cleanSiplahVendor : undefined,
      pph: totalHonorPph,
      ppn: totalHonorPpn,
      isHonorTransaction: txIsHonorMode || undefined,
      honorRecipients: txIsHonorMode ? validHonorRecipients : undefined,
      items: validItems.map((it) => ({ ...it })),
      totalRealisasi: totalRealisasiTx,
      createdAt: new Date().toISOString(),
    };

    setStore((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
      analysisQueue: [],
    }));
    lastAutoSiplahPrefix.current = '';
    setTxNoBukti('');
    setTxKeterangan('');
    setTxVendorNamaCustom('');
    setTxNamaBank('');
    setTxNoRekening('');
    setTxNomorPo('');
    setTxSiplahVendorNama('');
    setTxPph('');
    setTxPpn('');
    setTxIsHonorMode(false);
    setTxHonorRecipients([]);
    setTab('RIWAYAT');
    showNotice(`Realisasi "${newTx.noBukti}" (${formatRupiah(newTx.totalRealisasi)}) berhasil disimpan.`);
  };

  const handleDeleteTransaction = (txId: string) => {
    const target = store.transactions.find((t) => t.id === txId);
    setStore((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== txId),
    }));
    if (viewingTx?.id === txId) setViewingTx(null);
    if (editingTx?.id === txId) setEditingTx(null);
    if (viewingPlanTx?.id === txId) setViewingPlanTx(null);
    showNotice(`Transaksi "${target?.noBukti || ''}" dihapus. Saldo RKAS dipulihkan.`);
  };

  const handleSaveEditedTransaction = (updated: RealisasiTransaction) => {
    setStore((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
    }));
    if (viewingTx?.id === updated.id) setViewingTx(updated);
    if (viewingPlanTx?.id === updated.id) setViewingPlanTx(updated);
    setEditingTx(null);
    showNotice(
      `Transaksi "${updated.noBukti}" (${formatRupiah(updated.totalRealisasi)}) berhasil diperbarui.`
    );
  };

  const handleUpdateTransactionSiFields = (
    txId: string,
    patch: Partial<
      Pick<
        RealisasiTransaction,
        'noRekeningPenerima' | 'namaBank' | 'pph' | 'ppn' | 'siKeterangan'
      >
    >
  ) => {
    setStore((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === txId ? { ...t, ...patch } : t)),
    }));
  };

  const handleUpdateHonorRecipientSi = (
    txId: string,
    recipientId: string,
    patch: Partial<
      Pick<HonorRecipientEntry, 'noRekening' | 'namaBank' | 'pph' | 'ppn' | 'keterangan'>
    >
  ) => {
    setStore((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => {
        if (t.id !== txId || !t.honorRecipients) return t;
        const nextRecipients = t.honorRecipients.map((r) =>
          r.id === recipientId ? { ...r, ...patch } : r
        );
        return {
          ...t,
          honorRecipients: nextRecipients,
          pph: nextRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.pph) || 0)), 0),
          ppn: nextRecipients.reduce((a, b) => a + Math.max(0, Math.round(Number(b.ppn) || 0)), 0),
        };
      }),
    }));
  };

  const handleSaveSiSettings = (next: StandingInstructionSettings) => {
    setStore((prev) => ({ ...prev, siSettings: next }));
    setShowSiSettings(false);
    showNotice('Pengaturan Standing Instruction berhasil disimpan.');
  };

  const handleSaveSiDocOverride = (
    noBuktiKey: string,
    next: StandingInstructionDocOverride
  ) => {
    setStore((prev) => ({
      ...prev,
      siDocOverrides: {
        ...(prev.siDocOverrides || {}),
        [noBuktiKey]: next,
      },
    }));
  };

  const handleSavePerencanaanOverride = (
    txId: string,
    next: DokumenPerencanaanOverride
  ) => {
    setStore((prev) => ({
      ...prev,
      perencanaanDocOverrides: {
        ...(prev.perencanaanDocOverrides || {}),
        [txId]: next,
      },
    }));
  };

  const handleResetPerencanaanOverride = (txId: string) => {
    setStore((prev) => {
      const nextMap = { ...(prev.perencanaanDocOverrides || {}) };
      delete nextMap[txId];
      return {
        ...prev,
        perencanaanDocOverrides: nextMap,
      };
    });
  };

  const handleSaveBuktiOverride = (
    txId: string,
    next: BuktiPengadaanOverride
  ) => {
    setStore((prev) => ({
      ...prev,
      buktiPengadaanOverrides: {
        ...(prev.buktiPengadaanOverrides || {}),
        [txId]: next,
      },
    }));
  };

  const handleResetBuktiOverride = (txId: string) => {
    setStore((prev) => {
      const nextMap = { ...(prev.buktiPengadaanOverrides || {}) };
      delete nextMap[txId];
      return {
        ...prev,
        buktiPengadaanOverrides: nextMap,
      };
    });
  };

  const handleSaveDaftarHadirTemplate = (
    nama: string,
    peserta: DaftarHadirPesertaEntry[]
  ) => {
    const cleanName = nama.trim();
    if (!cleanName) return;
    const now = new Date().toISOString();
    setStore((prev) => {
      const existing = Array.isArray(prev.daftarHadirTemplates)
        ? prev.daftarHadirTemplates
        : [];
      const idx = existing.findIndex(
        (t) => t.nama.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (idx >= 0) {
        const nextList = existing.map((t, i) =>
          i === idx ? { ...t, nama: cleanName, peserta, updatedAt: now } : t
        );
        return { ...prev, daftarHadirTemplates: nextList };
      }
      const created: DaftarHadirTemplate = {
        id: `dh-tpl-${Date.now()}`,
        nama: cleanName,
        peserta,
        updatedAt: now,
      };
      return { ...prev, daftarHadirTemplates: [created, ...existing] };
    });
    showNotice(`Template daftar hadir "${cleanName}" berhasil disimpan.`);
  };

  const handleDeleteDaftarHadirTemplate = (id: string) => {
    setStore((prev) => ({
      ...prev,
      daftarHadirTemplates: (prev.daftarHadirTemplates || []).filter((t) => t.id !== id),
    }));
  };

  const handleSavePenerimaanDana = (entry: PenerimaanDanaEntry, isEdit: boolean) => {
    setStore((prev) => {
      const list = Array.isArray(prev.penerimaanDana) ? prev.penerimaanDana : [];
      return {
        ...prev,
        penerimaanDana: isEdit
          ? list.map((e) => (e.id === entry.id ? entry : e))
          : [entry, ...list],
      };
    });
    showNotice(
      isEdit
        ? `Penerimaan dana Tahap ${entry.tahap} diperbarui.`
        : `Penerimaan dana Tahap ${entry.tahap} (${formatRupiah(entry.jumlah)}) berhasil dicatat.`
    );
  };

  const handleDeletePenerimaanDana = (id: string) => {
    setStore((prev) => ({
      ...prev,
      penerimaanDana: (prev.penerimaanDana || []).filter((e) => e.id !== id),
    }));
    showNotice('Catatan penerimaan dana dihapus.');
  };

  const handleSaveTarikTunai = (entry: TarikTunaiEntry, isEdit: boolean) => {
    setStore((prev) => {
      const list = Array.isArray(prev.tarikTunai) ? prev.tarikTunai : [];
      return {
        ...prev,
        tarikTunai: isEdit
          ? list.map((e) => (e.id === entry.id ? entry : e))
          : [entry, ...list],
      };
    });
    showNotice(
      isEdit
        ? `Data tarik tunai "${entry.noReferensi}" diperbarui.`
        : `Tarik tunai ${formatRupiah(entry.jumlah)} berhasil dipindahkan ke Kas Tunai.`
    );
  };

  const handleDeleteTarikTunai = (id: string) => {
    setStore((prev) => ({
      ...prev,
      tarikTunai: (prev.tarikTunai || []).filter((e) => e.id !== id),
    }));
    showNotice('Catatan tarik tunai dihapus.');
  };

  const filteredHistory = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return store.transactions.filter((tx) => {
      if (histMonthFilter > 0 && tx.bulan !== histMonthFilter) return false;
      if (histJenisFilter !== 'ALL' && tx.jenisTransaksi !== histJenisFilter) return false;
      if (q) {
        const hay = `${tx.noBukti} ${tx.vendorNama} ${tx.jenisTransaksi} ${tx.keterangan} ${tx.items.map((i) => `${i.namaBarang} ${i.kategori}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [store.transactions, histMonthFilter, histJenisFilter, histSearch]);

  // Group all transactions by normalized No. Bukti for Standing Instruction
  const siGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        displayNoBukti: string;
        transactions: RealisasiTransaction[];
        totalBruto: number;
        totalNetto: number;
      }
    >();
    for (const tx of store.transactions) {
      const key = normalizeNoBuktiKey(tx.noBukti || tx.id);
      const bruto = Number(tx.totalRealisasi) || 0;
      const netto = Math.max(0, bruto - (Number(tx.pph) || 0) - (Number(tx.ppn) || 0));
      const existing = map.get(key);
      if (existing) {
        existing.transactions.push(tx);
        existing.totalBruto += bruto;
        existing.totalNetto += netto;
      } else {
        map.set(key, {
          key,
          displayNoBukti: tx.noBukti,
          transactions: [tx],
          totalBruto: bruto,
          totalNetto: netto,
        });
      }
    }
    return map;
  }, [store.transactions]);

  const siOrganized = useMemo(() => {
    const allGroups = Array.from(siGroups.values()).map((grp) => {
      const sortedTx = [...grp.transactions].sort((a, b) =>
        (a.tanggal || '').localeCompare(b.tanggal || '')
      );
      const firstTx = sortedTx[0];
      const bulan = Number(firstTx?.bulan) || 1;
      const tahun = (firstTx?.tanggal || '').slice(0, 4) || String(school.tahun_anggaran || '');
      const tanggal = firstTx?.tanggal || '';
      const uniqueVendors = Array.from(
        new Set(
          grp.transactions
            .map((t) => (t.siplahVendorNama || t.vendorNama || '').trim())
            .filter(Boolean)
        )
      );
      const vendorSummary =
        uniqueVendors.length === 0
          ? '-'
          : uniqueVendors.length === 1
          ? uniqueVendors[0]
          : `${uniqueVendors[0]} (+${uniqueVendors.length - 1})`;
      return {
        ...grp,
        bulan,
        tahun,
        tanggal,
        vendorSummary,
        searchHay: `${grp.displayNoBukti} ${tanggal} ${uniqueVendors.join(' ')} ${grp.transactions.map((t) => t.jenisTransaksi).join(' ')}`.toLowerCase(),
      };
    });

    // Count per month (1..12)
    const monthCounts = new Map<number, number>();
    let grandNetto = 0;
    for (const g of allGroups) {
      monthCounts.set(g.bulan, (monthCounts.get(g.bulan) || 0) + 1);
      grandNetto += g.totalNetto;
    }

    const q = siSearch.trim().toLowerCase();
    const filtered = allGroups.filter((g) => {
      if (siMonthFilter > 0 && g.bulan !== siMonthFilter) return false;
      if (q && !g.searchHay.includes(q)) return false;
      return true;
    });

    // Sort newest month first, then newest noBukti first
    filtered.sort(
      (a, b) =>
        b.bulan - a.bulan ||
        b.tanggal.localeCompare(a.tanggal) ||
        b.displayNoBukti.localeCompare(a.displayNoBukti, 'id', { numeric: true })
    );

    // Group by month
    const byMonthMap = new Map<
      number,
      {
        bulan: number;
        tahun: string;
        label: string;
        items: typeof filtered;
        totalNetto: number;
      }
    >();
    for (const g of filtered) {
      let bucket = byMonthMap.get(g.bulan);
      if (!bucket) {
        bucket = {
          bulan: g.bulan,
          tahun: g.tahun,
          label: `${MONTH_NAMES[g.bulan - 1] || `Bulan ${g.bulan}`} ${g.tahun}`.trim(),
          items: [],
          totalNetto: 0,
        };
        byMonthMap.set(g.bulan, bucket);
      }
      bucket.items.push(g);
      bucket.totalNetto += g.totalNetto;
    }

    const monthPills = Array.from(monthCounts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([bulan, count]) => ({ bulan, short: MONTH_SHORT[bulan - 1] || String(bulan), count }));

    const filteredNetto = filtered.reduce((s, g) => s + g.totalNetto, 0);

    return {
      allCount: allGroups.length,
      grandNetto,
      filtered,
      filteredNetto,
      monthPills,
      byMonth: Array.from(byMonthMap.values()).sort((a, b) => b.bulan - a.bulan),
    };
  }, [siGroups, siSearch, siMonthFilter, school.tahun_anggaran]);

  const activeSiGroup = viewingSiNoBukti ? siGroups.get(viewingSiNoBukti) || null : null;

  // Locked gate screen
  if (!isLocked) {
    return (
      <div className="p-3.5 sm:p-6 max-w-3xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Kunci Anggaran RKAS Terlebih Dahulu
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-xl mx-auto">
              Menu <strong>Realisasi Anggaran</strong> mengambil database rincian belanja bulanan
              secara langsung dari Kertas Kerja RKAS yang sudah <strong>terkunci</strong>. Kertas
              kerja dapat dikunci selama <strong>Total Pagu sama dengan total anggaran</strong>{' '}
              (selisih total Rp 0), meskipun jumlah anggaran Tahap 1 dan Tahap 2 tidak sesuai.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center justify-center gap-4 px-5 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono-num">
            <div>
              <span className="text-slate-500">Total Pagu: </span>
              <strong className="text-slate-900">{formatRupiah(balanceInfo.totalPagu)}</strong>
            </div>
            <div>
              <span className="text-slate-500">Rencana Belanja: </span>
              <strong className="text-slate-900">{formatRupiah(balanceInfo.totalBelanja)}</strong>
            </div>
            <div>
              <span className="text-slate-500">Selisih: </span>
              <strong
                className={
                  balanceInfo.canLock ? 'text-emerald-700' : 'text-amber-700'
                }
              >
                {formatRupiah(balanceInfo.sisaTotal)}
              </strong>
            </div>
          </div>

          {balanceInfo.canLock && (balanceInfo.sisaT1 !== 0 || balanceInfo.sisaT2 !== 0) && (
            <p className="text-xs text-amber-700 max-w-lg mx-auto">
              Catatan: Selisih Tahap 1 ({formatRupiah(balanceInfo.sisaT1)}) dan Tahap 2 ({formatRupiah(balanceInfo.sisaT2)}) belum nol, namun Kertas Kerja tetap dapat dikunci karena Total Pagu sudah sama dengan total anggaran.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onGoToWorksheet}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <span>Kembali ke Kertas Kerja RKAS</span>
            </button>

            <button
              type="button"
              disabled={!balanceInfo.canLock}
              onClick={onLockBudget}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                balanceInfo.canLock
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {balanceInfo.canLock
                  ? 'Kunci Anggaran Sekarang'
                  : 'Menunggu Selisih Rp 0'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 sm:p-5 space-y-4 sm:space-y-5 max-w-7xl mx-auto print:p-0 print:space-y-0 print:max-w-none print:m-0 print:bg-white">
      <div className={viewingTx || activeSiGroup ? 'space-y-5 print:hidden' : 'space-y-5'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">Realisasi Anggaran RKAS</h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md max-w-full">
              <Lock className="w-3 h-3 shrink-0" />
              <span className="truncate">
                RKAS Terkunci{lockedSnapshot?.lockedAt ? ` (${lockedSnapshot.lockedAt})` : ''}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Pilih rincian belanja bulanan dari Kertas Kerja yang sudah dikunci, analisis jenis transaksi & vendor, lalu catat realisasinya per kategori.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setShowGasScriptModal(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            title="Lihat & salin Kode Google Apps Script v3 untuk database Realisasi Anggaran"
          >
            <FileCode2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>Kode GS</span>
          </button>

          <button
            type="button"
            disabled={syncingSheets}
            onClick={handleSaveToSpreadsheet}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 sm:px-4 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shadow-xs"
            title={
              gasConfig?.webAppUrl
                ? `Simpan 4 tab Realisasi Anggaran ke Google Spreadsheet "${gasConfig.sheetTitle || ''}"`
                : 'Hubungkan Google Sheets lalu simpan data Realisasi Anggaran'
            }
          >
            {syncingSheets ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">{syncProgress || 'Menyimpan...'}</span>
              </>
            ) : (
              <>
                <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {gasConfig?.webAppUrl ? 'Simpan Sheets' : 'Hubungkan & Simpan'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sync / Action Toast Banner */}
      {toast && (
        <div
          className={`px-3.5 py-2 text-xs font-medium rounded-lg border flex items-center justify-between gap-3 ${
            toast.ok
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-0.5 rounded hover:bg-black/5 shrink-0"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs text-slate-500 leading-snug">Total Rencana Terkunci</div>
          <div className="text-[13px] sm:text-lg font-semibold font-mono-num text-slate-900 mt-1 truncate" title={formatRupiah(kpis.totalRencana)}>
            {formatRupiah(kpis.totalRencana)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-1 truncate">
            {allMonthlyRows.length} jadwal belanja bulanan
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 min-w-0">
          <div className="flex items-start justify-between gap-1 text-[11px] sm:text-xs text-slate-500">
            <span className="leading-snug">Sudah Terealisasi</span>
            <span className="font-mono-num font-semibold text-emerald-700 shrink-0">
              {kpis.persen.toFixed(1)}%
            </span>
          </div>
          <div className="text-[13px] sm:text-lg font-semibold font-mono-num text-emerald-800 mt-1 truncate" title={formatRupiah(kpis.totalRealisasi)}>
            {formatRupiah(kpis.totalRealisasi)}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-2">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${Math.min(100, kpis.persen)}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs text-slate-500 leading-snug">Dalam Analisis Belanja</div>
          <div className="text-[13px] sm:text-lg font-semibold font-mono-num text-blue-900 mt-1 truncate" title={formatRupiah(kpis.totalQueue)}>
            {formatRupiah(kpis.totalQueue)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-1 truncate">
            {store.analysisQueue.length} item menunggu simpan
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 min-w-0">
          <div className="text-[11px] sm:text-xs text-slate-500 leading-snug">Sisa Belum Terealisasi</div>
          <div className="text-[13px] sm:text-lg font-semibold font-mono-num text-slate-900 mt-1 truncate" title={formatRupiah(kpis.totalSisa)}>
            {formatRupiah(kpis.totalSisa)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-1 space-y-0.5">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate">Bank:</span>
              <strong
                className={`font-mono-num shrink-0 ${
                  kasSaldo.saldoNonTunai <= 0 ? 'text-red-700' : 'text-blue-900'
                }`}
              >
                {formatRupiah(kasSaldo.saldoNonTunai)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="truncate">Tunai:</span>
              <strong
                className={`font-mono-num shrink-0 ${
                  kasSaldo.saldoTunai <= 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatRupiah(kasSaldo.saldoTunai)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Main Sub-Tabs */}
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 p-1 bg-[#f9d8b6] text-[#ffffff] border border-slate-200 rounded-xl w-full sm:w-fit max-w-full overflow-x-auto touch-scroll-x">
        {([
          { id: 'MONTHLY', label: '1. Rincian Bulanan', icon: ClipboardList },
          {
            id: 'ANALISIS',
            label: `2. Analisis & Belanja${store.analysisQueue.length > 0 ? ` (${store.analysisQueue.length})` : ''}`,
            icon: ShoppingCart,
          },
          { id: 'RIWAYAT', label: `3. Transaksi (${store.transactions.length})`, icon: CheckCircle2 },
          {
            id: 'SI',
            label: `4. Standing Instruction (${siOrganized.allCount})`,
            icon: Landmark,
          },
          { id: 'REKAP', label: `5. Rekap Realisasi`, icon: BarChart3 },
          { id: 'MASTER', label: `6. Vendor & Jenis`, icon: Store },
          {
            id: 'DANA',
            label: `7. Penerimaan Dana${penerimaanEntries.length > 0 ? ` (${penerimaanEntries.length})` : ''}`,
            icon: Banknote,
          },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/80 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: RINCIAN BELANJA BULANAN */}
      {tab === 'MONTHLY' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Month Pills & Filters */}
          <div className="p-3 sm:p-4 border-b border-slate-200 space-y-2.5 sm:space-y-3">
            <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto touch-scroll-x pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setMonthFilter(0)}
                className={`h-8 sm:h-7 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  monthFilter === 0
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Semua ({monthCounts[0]})
              </button>
              {MONTH_SHORT.map((mName, idx) => {
                const mNum = idx + 1;
                const active = monthFilter === mNum;
                const cnt = monthCounts[mNum];
                return (
                  <button
                    key={mNum}
                    type="button"
                    onClick={() => setMonthFilter(mNum)}
                    className={`h-8 sm:h-7 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? mNum <= 6
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-emerald-800 text-white border-emerald-800'
                        : cnt > 0
                        ? 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                        : 'bg-slate-50 text-slate-400 border-slate-200'
                    }`}
                  >
                    {mName} <span className="opacity-75 text-[10px]">({cnt})</span>
                  </button>
                );
              })}
            </div>

            {/* Status Realisasi Tabs */}
            <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 overflow-x-auto touch-scroll-x pb-1 sm:pb-0">
              <span className="text-[11px] font-medium text-slate-500 mr-1 shrink-0">Status:</span>
              {(
                [
                  {
                    id: 'ALL',
                    label: 'Semua Status',
                    count: statusCounts.ALL,
                    activeCls: 'bg-slate-800 text-white border-slate-800',
                    idleCls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                  },
                  {
                    id: 'SELESAI',
                    label: 'Sudah Terealisasi',
                    count: statusCounts.SELESAI,
                    activeCls: 'bg-emerald-700 text-white border-emerald-700',
                    idleCls: 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70',
                  },
                  {
                    id: 'SEBAGIAN',
                    label: 'Realisasi Sebagian',
                    count: statusCounts.SEBAGIAN,
                    activeCls: 'bg-amber-600 text-white border-amber-600',
                    idleCls: 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100/70',
                  },
                  {
                    id: 'BELUM',
                    label: 'Belum Terealisasi',
                    count: statusCounts.BELUM,
                    activeCls: 'bg-slate-600 text-white border-slate-600',
                    idleCls: 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100',
                  },
                  {
                    id: 'ANALISIS',
                    label: 'Di Analisis',
                    count: statusCounts.ANALISIS,
                    activeCls: 'bg-blue-700 text-white border-blue-700',
                    idleCls: 'bg-blue-50/70 text-blue-800 border-blue-200 hover:bg-blue-100/70',
                  },
                ] as const
              ).map((st) => {
                const active = statusFilter === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`h-8 sm:h-7 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      active ? st.activeCls : st.idleCls
                    }`}
                  >
                    {st.label}{' '}
                    <span className={`font-mono-num text-[10px] ${active ? 'opacity-90' : 'opacity-75'}`}>
                      ({st.count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama barang, kode anggaran, kegiatan..."
                  className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                />
              </div>

              <select
                value={kategoriFilter}
                onChange={(e) => setKategoriFilter(e.target.value)}
                aria-label="Filter Kategori"
                className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value="ALL">Semua Kategori (12)</option>
                {REALISASI_KATEGORI_LIST.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter Status Realisasi"
                className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
              >
                <option value="ALL">Semua Status</option>
                <option value="BELUM">Belum Dipilih</option>
                <option value="ANALISIS">Di Analisis</option>
                <option value="SEBAGIAN">Realisasi Sebagian</option>
                <option value="SELESAI">Terealisasi Penuh</option>
              </select>
            </div>

            {selectedSummary.count > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-blue-50 border border-blue-200">
                <div className="text-xs text-blue-950">
                  <strong>{selectedSummary.count} item</strong> dipilih untuk dibelanjakan · Total sisa rencana:{' '}
                  <strong className="font-mono-num">{formatRupiah(selectedSummary.total)}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(new Set())}
                    className="h-7 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Batal Pilih
                  </button>
                  <button
                    type="button"
                    onClick={handleSendSelectedToAnalisis}
                    className="inline-flex items-center gap-1.5 h-7 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
                  >
                    <span>Masukkan ke Analisis Belanja</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 text-center w-[40px]">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua item yang bisa dibelanjakan"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      disabled={selectableVisible.length === 0}
                      className="rounded border-slate-300 accent-blue-900"
                    />
                  </th>
                  <th className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">Bulan</th>
                  <th className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">
                    Tgl Realisasi
                  </th>
                  <th className="px-3 py-2.5 text-left font-semibold min-w-[230px]">
                    Rincian Barang & Kegiatan
                  </th>
                  <th className="px-3 py-2.5 text-left font-semibold min-w-[210px]">Kategori</th>
                  <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Vol / Sat</th>
                  <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Rencana (Rp)</th>
                  <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Realisasi (Rp)</th>
                  <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Sisa (Rp)</th>
                  <th className="px-3 py-2.5 text-center font-semibold whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMonthlyRows.map((r) => {
                  const disabled = r.sisa <= 0 || r.inQueue;
                  const checked = selectedKeys.has(r.key);
                  const st = STATUS_BADGE[r.status];
                  return (
                    <tr
                      key={r.key}
                      className={`${
                        checked ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2 text-center align-top pt-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleSelectRow(r.key)}
                          className="rounded border-slate-300 accent-blue-900 disabled:opacity-35"
                        />
                      </td>
                      <td className="px-3 py-2 align-top whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {MONTH_SHORT[r.bulan - 1]}
                        </div>
                        <div className="text-[10px] text-slate-500">T{r.tahap}</div>
                      </td>
                      <td
                        className={`px-3 py-2 align-top whitespace-nowrap font-mono-num text-[11px] ${
                          r.tanggalRealisasiList && r.tanggalRealisasiList.length > 0
                            ? 'text-slate-700'
                            : 'text-slate-400'
                        }`}
                        title={
                          r.tanggalRealisasiList && r.tanggalRealisasiList.length > 0
                            ? formatTanggalRealisasiList(r.tanggalRealisasiList)
                            : 'Belum ada transaksi realisasi'
                        }
                      >
                        {formatTanggalRealisasiList(r.tanggalRealisasiList, 2)}
                      </td>
                      <td className="px-3 py-2 align-top">
                        <div className="font-medium text-slate-900 leading-snug flex flex-wrap items-center gap-1.5">
                          <span>{r.namaBarang}</span>
                          {isHonorKodeKegiatan(r.kodeKegiatan) && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                              Honor 07.12
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          <span className="font-mono-num text-blue-900">{r.kodeAnggaran}</span> ·{' '}
                          {r.uraianKegiatan}
                          {r.uraianCustom ? ` · ${r.uraianCustom}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2 align-top">
                        <select
                          aria-label={`Kategori untuk ${r.namaBarang}`}
                          value={r.kategori}
                          onChange={(e) =>
                            handleOverrideKategori(r.itemId, e.target.value as RealisasiKategori)
                          }
                          className={`h-7 px-2 text-[11px] font-medium rounded-md border w-full max-w-[220px] ${makeCategoryBadgeClass(
                            r.kategori
                          )}`}
                        >
                          {REALISASI_KATEGORI_LIST.map((kat) => (
                            <option key={kat} value={kat} className="bg-white text-slate-900">
                              {kat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num align-top whitespace-nowrap text-slate-700">
                        {formatNumber(r.volRencana)} {r.sat}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num align-top whitespace-nowrap text-slate-900 font-medium">
                        {formatRupiah(r.jumlahRencana)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num align-top whitespace-nowrap text-emerald-700">
                        {formatRupiah(r.sudahRealisasi)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num align-top whitespace-nowrap font-semibold text-slate-900">
                        {formatRupiah(r.sisa)}
                      </td>
                      <td className="px-3 py-2 text-center align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filteredMonthlyRows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada rincian belanja bulanan yang sesuai dengan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ANALISIS & BELANJA */}
      {tab === 'ANALISIS' && (
        <div className="space-y-4">
          {store.analysisQueue.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <ShoppingCart className="w-9 h-9 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">
                Belum Ada Item di Analisis Belanja
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Centang beberapa rincian belanja pada tab <strong>Rincian Belanja Bulanan</strong>{' '}
                lalu klik <strong>Masukkan ke Analisis Belanja</strong> untuk memilih jenis transaksi & vendor.
              </p>
              <button
                type="button"
                onClick={() => setTab('MONTHLY')}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800"
              >
                <span>Pilih Rincian Belanja Bulanan</span>
              </button>
            </div>
          ) : (
            <>
              {/* Form Transaksi */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Detail Transaksi & Vendor Pembelanjaan
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Pilih jenis transaksi, tentukan vendor penyedia, dan sesuaikan nominal realisasi bila perlu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan Analisis</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tanggal Transaksi
                    </label>
                    <input
                      type="date"
                      value={txTanggal}
                      onChange={(e) => setTxTanggal(e.target.value)}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Bulan Realisasi
                    </label>
                    <select
                      value={txBulan}
                      onChange={(e) => setTxBulan(Number(e.target.value))}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      No. Surat Sekolah
                    </label>
                    <input
                      type="text"
                      value={txNoBukti}
                      onChange={(e) => setTxNoBukti(e.target.value)}
                      placeholder="Otomatis jika dikosongkan (mis. BKT-2027-001)"
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                    />
                  </div>

                  {/* Jenis Transaksi */}
                  <div className="md:col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-600">
                        Jenis Transaksi
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowCustomJenisInput((v) => !v)}
                        className="text-[11px] font-medium text-blue-900 hover:underline"
                      >
                        {showCustomJenisInput ? 'Tutup' : '+ Tambah Jenis Custom'}
                      </button>
                    </div>
                    <select
                      value={txJenis}
                      onChange={(e) => setTxJenis(e.target.value)}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-medium"
                    >
                      {allJenisTransaksi.map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>
                    {showCustomJenisInput && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newCustomJenis}
                          onChange={(e) => setNewCustomJenis(e.target.value)}
                          placeholder="Ketik jenis transaksi baru..."
                          className="flex-1 h-7 px-2 bg-white border border-blue-300 rounded text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            handleAddCustomJenis(newCustomJenis, true);
                            setNewCustomJenis('');
                            setShowCustomJenisInput(false);
                          }}
                          className="h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-900 rounded hover:bg-blue-800"
                        >
                          Simpan
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Metode Pembayaran: Non Tunai / Tunai */}
                  <div className="md:col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-slate-600">
                        Metode Pembayaran *
                      </label>
                      <button
                        type="button"
                        onClick={() => setTab('DANA')}
                        className="text-[11px] font-medium text-blue-900 hover:underline"
                      >
                        Kelola Saldo / Tarik Tunai →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['NON_TUNAI', 'TUNAI'] as const).map((m) => {
                        const isTunai = m === 'TUNAI';
                        const saldo = isTunai ? kasSaldo.saldoTunai : kasSaldo.saldoNonTunai;
                        const isEmpty = saldo <= 0;
                        const isShort = !isEmpty && queueTotal > saldo;
                        const selected = txMetodePembayaran === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setTxMetodePembayaran(m)}
                            className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                              selected
                                ? isEmpty || isShort
                                  ? 'bg-red-50 border-red-400 text-red-900'
                                  : isTunai
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                                  : 'bg-blue-50 border-blue-500 text-blue-950'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {isTunai ? (
                              <Wallet
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  isEmpty || isShort ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              />
                            ) : (
                              <Landmark
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  isEmpty || isShort ? 'text-red-600' : 'text-blue-800'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold leading-tight flex items-center gap-1.5">
                                <span>{isTunai ? 'Tunai' : 'Non Tunai'}</span>
                                {isEmpty && (
                                  <span className="px-1 py-0.5 text-[9px] font-bold bg-red-100 text-red-700 rounded">
                                    Kosong
                                  </span>
                                )}
                              </div>
                              <div
                                className={`text-[10px] font-mono-num leading-tight mt-0.5 ${
                                  isEmpty || isShort
                                    ? 'text-red-700 font-semibold'
                                    : 'text-slate-600'
                                }`}
                              >
                                Saldo: {formatRupiah(saldo)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Vendor / Penyedia */}
                  {txIsHonorMode ? (
                    <div className="md:col-span-2 flex items-end">
                      <div className="w-full px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-900">
                        <strong>Mode Khusus Honor (07.12.) aktif:</strong> nama penerima, rekening, bank, PPh, dan PPn diisi per orang pada tabel{' '}
                        <strong>Daftar Penerima Honorarium</strong> di bawah.
                      </div>
                    </div>
                  ) : (
                  <div className="md:col-span-2 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-600">
                        Vendor / Penyedia / Penerima
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowQuickVendor((v) => !v)}
                        className="text-[11px] font-medium text-blue-900 hover:underline"
                      >
                        {showQuickVendor ? 'Tutup Form Vendor' : '+ Simpan Vendor Baru'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <select
                        value={txVendorId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setTxVendorId(nextId);
                          if (nextId) {
                            setTxVendorNamaCustom('');
                            const found = store.vendors.find((v) => v.id === nextId);
                            if (found) {
                              setTxNamaBank(found.namaBank || effectiveSiSettings.namaBankPenerimaDefault || 'BJB');
                              setTxNoRekening(found.rekening || '');
                            }
                          }
                        }}
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      >
                        <option value="">-- Pilih dari Master Vendor --</option>
                        {store.vendors.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.nama}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={txVendorNamaCustom}
                        onChange={(e) => {
                          setTxVendorNamaCustom(e.target.value);
                          if (e.target.value) setTxVendorId('');
                        }}
                        placeholder="Atau ketik nama vendor langsung..."
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                  )}

                  {showQuickVendor && (
                    <div className="md:col-span-4 grid grid-cols-1 md:grid-cols-6 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <input
                        type="text"
                        value={quickVendorNama}
                        onChange={(e) => setQuickVendorNama(e.target.value)}
                        placeholder="Nama Vendor *"
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={quickVendorAlamat}
                        onChange={(e) => setQuickVendorAlamat(e.target.value)}
                        placeholder="Alamat"
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={quickVendorKontak}
                        onChange={(e) => setQuickVendorKontak(e.target.value)}
                        placeholder="No. HP / Kontak"
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={quickVendorNpwp}
                        onChange={(e) => setQuickVendorNpwp(e.target.value)}
                        placeholder="NPWP (opsional)"
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={quickVendorBank}
                        onChange={(e) => setQuickVendorBank(e.target.value)}
                        placeholder="Bank (mis. BJB)"
                        className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={quickVendorRekening}
                          onChange={(e) => setQuickVendorRekening(e.target.value)}
                          placeholder="No. Rekening"
                          className="flex-1 min-w-0 h-8 px-2 bg-white border border-slate-300 rounded-md font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={handleSaveQuickVendor}
                          className="h-8 px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 shrink-0"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Rekening Penerima & Pajak untuk Standing Instruction */}
                  {!txIsHonorMode && (
                  <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nama Bank Penerima (SI)
                    </label>
                    <input
                      type="text"
                      value={txNamaBank}
                      onChange={(e) => setTxNamaBank(e.target.value)}
                      placeholder={effectiveSiSettings.namaBankPenerimaDefault || 'BJB'}
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      No. Rekening Penerima (SI)
                    </label>
                    <input
                      type="text"
                      value={txNoRekening}
                      onChange={(e) => setTxNoRekening(e.target.value)}
                      placeholder="Otomatis dari Vendor"
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      PPh (Rp) — opsional
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={txPph}
                      onChange={(e) => setTxPph(e.target.value)}
                      placeholder="0"
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      PPn (Rp) — opsional
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={txPpn}
                      onChange={(e) => setTxPpn(e.target.value)}
                      placeholder="0"
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num text-right"
                    />
                  </div>
                  </>
                  )}

                  {/* Nomor PO & Nama Vendor khusus Pembelanjaan SIPLah */}
                  {isSiplah && (
                    <div className="md:col-span-4 p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-blue-950 mb-1">
                            Nomor PO (SIPLah) <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            value={txNomorPo}
                            onChange={(e) => setTxNomorPo(e.target.value)}
                            placeholder="Contoh: PO-SIPLAH/2027/00123"
                            className={`w-full h-8 px-2.5 bg-white border rounded-md font-mono-num ${
                              !txNomorPo.trim() ? 'border-amber-400 focus:border-blue-900' : 'border-blue-300'
                            }`}
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="text-[11px] font-semibold text-blue-950">
                              Nama Vendor (SIPLah) <span className="text-red-600">*</span>
                            </label>
                            {selectedVendorName &&
                              store.vendors.some((v) => v.nama === selectedVendorName) &&
                              txSiplahVendorNama.trim() !== selectedVendorName && (
                                <button
                                  type="button"
                                  onClick={() => setTxSiplahVendorNama(selectedVendorName)}
                                  className="text-[10px] font-medium text-blue-800 hover:underline"
                                >
                                  Salin dari Penerima
                                </button>
                              )}
                          </div>
                          <select
                            value={txSiplahVendorNama}
                            onChange={(e) => setTxSiplahVendorNama(e.target.value)}
                            className={`w-full h-8 px-2.5 bg-white border rounded-md ${
                              !txSiplahVendorNama.trim()
                                ? 'border-amber-400 focus:border-blue-900'
                                : 'border-blue-300'
                            }`}
                          >
                            <option value="">
                              {store.vendors.length > 0
                                ? '-- Pilih Vendor Terdaftar --'
                                : '-- Belum ada vendor terdaftar --'}
                            </option>
                            {store.vendors.map((v) => (
                              <option key={v.id} value={v.nama}>
                                {v.nama}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="text-[11px] text-blue-900/80 leading-snug">
                        Wajib diisi untuk Pembelanjaan SIPLah. Nomor PO dan Nama Vendor otomatis masuk ke{' '}
                        <strong>Keterangan / Catatan Belanja</strong> &amp; tabel Standing Instruction.
                      </div>
                    </div>
                  )}

                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Keterangan / Catatan Belanja (juga muncul di Standing Instruction)
                    </label>
                    <input
                      type="text"
                      value={txKeterangan}
                      onChange={(e) => setTxKeterangan(e.target.value)}
                      placeholder={
                        isSiplah
                          ? 'Otomatis terisi dari Nomor PO & Nama Vendor...'
                          : txIsHonorMode
                          ? `Misal: Pembayaran Honorarium Bulan ${MONTH_NAMES[(txBulan || 1) - 1] || ''} ${school.tahun_anggaran}`
                          : 'Misal: Transfer pembayaran honor / operasional...'
                      }
                      className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                    />
                  </div>

                  {/* Mode Transaksi Khusus Honor (07.12.) Toggle */}
                  <div className="md:col-span-4 pt-1 flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-indigo-950 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={txIsHonorMode}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setTxIsHonorMode(checked);
                          if (checked) {
                            setTxJenis(DEFAULT_JENIS_TRANSAKSI[0]); // Pembayaran Honor
                          }
                        }}
                        className="rounded border-indigo-300 accent-indigo-700"
                      />
                      <span>
                        Transaksi Khusus Honor (Kode Kegiatan 07.12.) — Daftar Penerima per Orang di SI
                      </span>
                    </label>
                    {queueHasHonor0712 && !txIsHonorMode && (
                      <button
                        type="button"
                        onClick={() => {
                          setTxIsHonorMode(true);
                          setTxJenis(DEFAULT_JENIS_TRANSAKSI[0]);
                        }}
                        className="text-[11px] font-semibold text-indigo-700 hover:underline"
                      >
                        Aktifkan Mode Honor 07.12 (Terdeteksi di item)
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Daftar Penerima Honorarium (Kode 07.12.) */}
              {txIsHonorMode && (
                <HonorRecipientsEditor
                  recipients={txHonorRecipients}
                  onChange={setTxHonorRecipients}
                  honorEntries={honorEntries}
                  previousTransactions={store.transactions}
                  bulan={txBulan}
                  tahunAnggaran={school.tahun_anggaran}
                  defaultBank={effectiveSiSettings.namaBankPenerimaDefault || 'BJB'}
                  targetItemTotal={queueTotal}
                  onSyncItemsTotal={(newTotal) => {
                    const qList = store.analysisQueue;
                    if (qList.length === 1) {
                      updateQueueItem(qList[0].key, { jumlahRealisasi: newTotal });
                    } else if (qList.length > 1) {
                      const firstKey = qList[0].key;
                      const othersTotal = qList
                        .slice(1)
                        .reduce((a, b) => a + (Number(b.jumlahRealisasi) || 0), 0);
                      updateQueueItem(firstKey, {
                        jumlahRealisasi: Math.max(0, newTotal - othersTotal),
                      });
                    }
                    showNotice(`Nominal item RKAS disamakan menjadi ${formatRupiah(newTotal)}.`);
                  }}
                />
              )}

              {/* Queued Items Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Daftar Item yang Akan Dibelanjakan ({store.analysisQueue.length} item)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('MONTHLY')}
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Item Lain</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold">Bulan</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Barang & Kegiatan</th>
                        <th className="px-3 py-2.5 text-left font-semibold min-w-[200px]">Kategori</th>
                        <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                          Rencana (Rp)
                        </th>
                        <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap w-[168px]">
                          Realisasi (Rp)
                        </th>
                        <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                          Selisih (Rp)
                        </th>
                        <th className="px-3 py-2.5 text-center w-[48px]">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {store.analysisQueue.map((q) => {
                        const selisih = q.jumlahRencana - q.jumlahRealisasi;
                        return (
                          <tr key={q.key} className="hover:bg-slate-50">
                            <td className="px-3 py-2 whitespace-nowrap font-medium text-slate-800">
                              {MONTH_SHORT[q.bulan - 1]}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-medium text-slate-900">{q.namaBarang}</div>
                              <div className="text-[11px] text-slate-500">
                                <span className="font-mono-num text-blue-900">{q.kodeAnggaran}</span> ·{' '}
                                {q.uraianKegiatan}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={q.kategori}
                                onChange={(e) =>
                                  updateQueueItem(q.key, {
                                    kategori: e.target.value as RealisasiKategori,
                                  })
                                }
                                className={`h-7 px-2 text-[11px] font-medium rounded-md border w-full ${makeCategoryBadgeClass(
                                  q.kategori
                                )}`}
                              >
                                {REALISASI_KATEGORI_LIST.map((kat) => (
                                  <option key={kat} value={kat} className="bg-white text-slate-900">
                                    {kat}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num whitespace-nowrap text-slate-700">
                              {formatRupiah(q.jumlahRencana)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={q.jumlahRealisasi}
                                  onChange={(e) =>
                                    updateQueueItem(q.key, {
                                      jumlahRealisasi: Number(e.target.value),
                                    })
                                  }
                                  className="w-28 h-7 px-2 text-right font-mono-num text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-900/20"
                                />
                                <button
                                  type="button"
                                  title="Samakan dengan nilai rencana"
                                  onClick={() =>
                                    updateQueueItem(q.key, {
                                      jumlahRealisasi: q.jumlahRencana,
                                    })
                                  }
                                  className="p-1 text-slate-500 hover:text-blue-900"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono-num whitespace-nowrap font-medium ${
                                selisih < 0
                                  ? 'text-red-700'
                                  : selisih === 0
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {formatRupiah(selisih)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeQueueItem(q.key)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Summary & Save Bar */}
                <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-semibold text-slate-600">Ringkasan Kategori:</span>
                    {queueByKategori.map(([kat, info]) => (
                      <span
                        key={kat}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${makeCategoryBadgeClass(
                          kat
                        )}`}
                      >
                        {kat} ({info.count}):{' '}
                        <span className="font-mono-num">{formatRupiah(info.total)}</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {(() => {
                      const activeSaldo =
                        txMetodePembayaran === 'TUNAI'
                          ? kasSaldo.saldoTunai
                          : kasSaldo.saldoNonTunai;
                      const metodeLabel =
                        txMetodePembayaran === 'TUNAI' ? 'Kas Tunai' : 'Non Tunai (Bank)';
                      const blocked = activeSaldo <= 0 || queueTotal > activeSaldo;
                      return (
                        <>
                          {blocked && (
                            <div className="text-[11px] text-red-700 font-medium flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {activeSaldo <= 0
                                  ? `Saldo ${metodeLabel} Rp 0 — tidak dapat bertransaksi.`
                                  : `Saldo ${metodeLabel} kurang (${formatRupiah(activeSaldo)}).`}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <div className="text-[11px] text-slate-500">
                                Total Realisasi ·{' '}
                                <span
                                  className={`font-semibold ${
                                    txMetodePembayaran === 'TUNAI'
                                      ? 'text-emerald-700'
                                      : 'text-blue-800'
                                  }`}
                                >
                                  {txMetodePembayaran === 'TUNAI' ? 'Tunai' : 'Non Tunai'}
                                </span>
                              </div>
                              <div className="text-base font-bold font-mono-num text-slate-900">
                                {formatRupiah(queueTotal)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleSaveTransaction}
                              disabled={blocked}
                              title={
                                blocked
                                  ? `Saldo ${metodeLabel} tidak mencukupi. Atur di tab 7. Penerimaan Dana.`
                                  : 'Simpan transaksi realisasi'
                              }
                              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Simpan Realisasi</span>
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: STANDING INSTRUCTION BANK */}
      {tab === 'SI' && (
        <div className="space-y-5">
          {/* Standing Instruction per No. Bukti */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Standing Instruction Bank ({siOrganized.allCount} No. Bukti)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Transaksi dengan No. Bukti yang sama otomatis digabung menjadi 1 surat Standing Instruction
                  {siOrganized.allCount > 0 && (
                    <>
                      {' · '}Total Netto:{' '}
                      <strong className="font-mono-num text-slate-700">
                        {formatRupiah(siOrganized.grandNetto)}
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSiSettings(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-black bg-[#ffcf7e] border border-[#ffcf7e] rounded-md hover:brightness-95"
                >
                  <Settings className="w-3.5 h-3.5 text-black" />
                  <span className="text-black">Pengaturan Standing Instruction</span>
                </button>
              </div>
            </div>

            {siOrganized.allCount === 0 && (
              <div className="px-5 py-10 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  Belum ada surat Standing Instruction. Catat transaksi realisasi terlebih dahulu pada tab 2. Analisis &amp; Belanja.
                </p>
              </div>
            )}

            {siOrganized.allCount > 0 && (
              <>
                {/* Filter & View Controls */}
                <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/60 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSiMonthFilter(0)}
                        className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors ${
                          siMonthFilter === 0
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Semua ({siOrganized.allCount})
                      </button>
                      {siOrganized.monthPills.map((mp) => {
                        const active = siMonthFilter === mp.bulan;
                        return (
                          <button
                            key={mp.bulan}
                            type="button"
                            onClick={() => setSiMonthFilter(mp.bulan)}
                            className={`h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-blue-900 text-white border-blue-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {mp.short}{' '}
                            <span className="font-mono-num text-[10px] opacity-80">({mp.count})</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={siSearch}
                          onChange={(e) => setSiSearch(e.target.value)}
                          placeholder="Cari No. Bukti / penerima..."
                          className="h-7 pl-7 pr-2.5 text-[11px] bg-white border border-slate-300 rounded-md w-48 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                        />
                      </div>
                      <div className="inline-flex p-0.5 bg-slate-200/70 rounded-md">
                        <button
                          type="button"
                          onClick={() => setSiViewMode('GRID')}
                          title="Tampilan Kartu"
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                            siViewMode === 'GRID'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>Kartu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSiViewMode('TABLE')}
                          title="Tampilan Tabel"
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                            siViewMode === 'TABLE'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <List className="w-3.5 h-3.5" />
                          <span>Tabel</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {siOrganized.filtered.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-500">
                    Tidak ada surat Standing Instruction yang cocok dengan filter aktif.
                  </div>
                ) : siViewMode === 'GRID' ? (
                  <div className="divide-y divide-slate-200">
                    {siOrganized.byMonth.map((mGroup) => (
                      <div key={`si-m-${mGroup.bulan}`} className="p-4 space-y-2.5 bg-slate-50/30">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-800">
                              {mGroup.label}
                            </span>
                            <span className="text-[10.5px] font-medium text-slate-500 font-mono-num">
                              {mGroup.items.length} surat
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-num text-slate-600">
                            Subtotal Netto:{' '}
                            <strong className="text-blue-900">
                              {formatRupiah(mGroup.totalNetto)}
                            </strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {mGroup.items.map((grp) => (
                            <button
                              key={grp.key}
                              type="button"
                              onClick={() => setViewingSiNoBukti(grp.key)}
                              className="group w-full text-left bg-white border border-slate-200 rounded-lg p-3 hover:border-blue-400 hover:shadow-xs transition-all flex flex-col gap-2"
                            >
                              <div className="flex items-start justify-between gap-2 min-w-0">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-7 h-7 rounded-md bg-blue-50 text-blue-900 flex items-center justify-center shrink-0 group-hover:bg-blue-900 group-hover:text-white transition-colors">
                                    <FileText className="w-3.5 h-3.5" />
                                  </div>
                                  <span className="font-mono-num text-xs font-semibold text-slate-900 truncate">
                                    {grp.displayNoBukti}
                                  </span>
                                </div>
                                {grp.transactions.length > 1 && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded whitespace-nowrap shrink-0">
                                    {grp.transactions.length} baris
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-slate-500 truncate">
                                {grp.tanggal ? formatTanggalIndo(grp.tanggal) : '-'} · {grp.vendorSummary}
                              </div>

                              <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-xs">
                                <span className="text-[10.5px] text-slate-500">Total Netto</span>
                                <span className="font-mono-num font-bold text-blue-900">
                                  {formatRupiah(grp.totalNetto)}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-center w-[42px] font-semibold">No</th>
                          <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                            No. Bukti
                          </th>
                          <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="px-3 py-2 text-left font-semibold">
                            Penerima / Vendor
                          </th>
                          <th className="px-3 py-2 text-center font-semibold w-[72px]">
                            Baris
                          </th>
                          <th className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                            Total Netto (Rp)
                          </th>
                          <th className="px-3 py-2 text-center font-semibold w-[96px]">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {siOrganized.filtered.map((grp, idx) => (
                          <tr key={grp.key} className="hover:bg-slate-50">
                            <td className="px-3 py-2 text-center text-slate-400 font-mono-num">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                              {grp.displayNoBukti}
                            </td>
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                              {grp.tanggal ? formatTanggalIndo(grp.tanggal) : '-'}
                            </td>
                            <td className="px-3 py-2 text-slate-700 truncate max-w-[260px]">
                              {grp.vendorSummary}
                            </td>
                            <td className="px-3 py-2 text-center font-mono-num">
                              {grp.transactions.length > 1 ? (
                                <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded">
                                  {grp.transactions.length} baris
                                </span>
                              ) : (
                                <span className="text-slate-500">1</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono-num font-semibold text-blue-900 whitespace-nowrap">
                              {formatRupiah(grp.totalNetto)}
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => setViewingSiNoBukti(grp.key)}
                                className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
                              >
                                <FileText className="w-3 h-3" />
                                <span>Buka SI</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-semibold border-t border-slate-200">
                          <td colSpan={5} className="px-3 py-2 text-right text-slate-700">
                            Total Netto ({siOrganized.filtered.length} surat)
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num text-blue-900 whitespace-nowrap">
                            {formatRupiah(siOrganized.filteredNetto)}
                          </td>
                          <td />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RIWAYAT TRANSAKSI */}
      {tab === 'RIWAYAT' && (
        <div className="space-y-5">
          {/* Riwayat Transaksi */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Riwayat Transaksi Realisasi ({filteredHistory.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={histSearch}
                  onChange={(e) => setHistSearch(e.target.value)}
                  placeholder="Cari no. bukti, vendor, barang..."
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md w-52"
                />
                <select
                  value={histMonthFilter}
                  onChange={(e) => setHistMonthFilter(Number(e.target.value))}
                  className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value={0}>Semua Bulan</option>
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={histJenisFilter}
                  onChange={(e) => setHistJenisFilter(e.target.value)}
                  className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="ALL">Semua Jenis Transaksi</option>
                  {allJenisTransaksi.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                      Tanggal / No. Bukti
                    </th>
                    <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                      Jenis Transaksi
                    </th>
                    <th className="px-4 py-2.5 text-left font-semibold">Vendor / Penerima</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Ringkasan Item & Kategori</th>
                    <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                      Total (Rp)
                    </th>
                    <th className="px-3 py-2.5 text-center font-semibold w-[196px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map((tx) => {
                    const cats = Array.from(new Set(tx.items.map((i) => i.kategori)));
                    const siKey = normalizeNoBuktiKey(tx.noBukti || tx.id);
                    const groupCount = siGroups.get(siKey)?.transactions.length || 1;
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 font-mono-num flex items-center gap-1.5">
                            <span>{tx.noBukti}</span>
                            {groupCount > 1 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-blue-50 text-blue-900 border border-blue-200 rounded">
                                {groupCount} tx
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatTanggalIndo(tx.tanggal)} · {MONTH_SHORT[tx.bulan - 1]}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-medium text-blue-900">{tx.jenisTransaksi}</div>
                          <span
                            className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                              getTxMetodePembayaran(tx) === 'TUNAI'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {getTxMetodePembayaran(tx) === 'TUNAI' ? 'Tunai' : 'Non Tunai'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{tx.vendorNama}</span>
                            {(tx.isHonorTransaction || (tx.honorRecipients && tx.honorRecipients.length > 0)) && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200 rounded">
                                Honor 07.12
                              </span>
                            )}
                            {tx.nomorPo && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-semibold bg-amber-50 text-amber-900 border border-amber-200 rounded">
                                PO: {tx.nomorPo}
                              </span>
                            )}
                          </div>
                          {tx.keterangan && (
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {tx.keterangan}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="text-slate-700">{tx.items.length} item belanja</div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {cats.map((c) => (
                              <span
                                key={c}
                                className={`px-1.5 py-0.5 text-[10px] font-medium rounded border ${makeCategoryBadgeClass(
                                  c
                                )}`}
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                          {formatRupiah(tx.totalRealisasi)}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingSiNoBukti(siKey)}
                              title={`Cetak Standing Instruction (${tx.noBukti})`}
                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
                            >
                              <FileText className="w-3 h-3" />
                              <span>SI</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewingPlanTx(tx)}
                              title="Daftar Rencana Transaksi & Export Excel"
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTx(tx)}
                              title="Edit transaksi"
                              className="p-1.5 text-amber-700 hover:bg-amber-50 rounded"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const isSiplah = (tx.jenisTransaksi || '')
                                  .toLowerCase()
                                  .includes('siplah');
                                setViewingTx(tx);
                                setViewingTxTab(isSiplah ? 'PERENCANAAN' : 'ALL');
                                setShowBuktiEditor(false);
                                setShowPerencanaanEditor(false);
                              }}
                              title={
                                (tx.jenisTransaksi || '').toLowerCase().includes('siplah')
                                  ? 'Lihat Dokumen Perencanaan (SIPLah)'
                                  : 'Lihat dokumen bukti pengadaan & Dokumen Perencanaan / cetak'
                              }
                              className="p-1.5 text-slate-700 hover:bg-slate-100 rounded"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTransaction(tx.id)}
                              title="Hapus transaksi & pulihkan saldo"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        Belum ada transaksi realisasi yang tersimpan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REKAP REALISASI */}
      {tab === 'REKAP' && (
        <div className="space-y-5">
          <RealisasiRecapCharts
            sourceItems={sourceItems}
            monthlyRows={allMonthlyRows}
            transactions={store.transactions}
            vendors={store.vendors}
            expanded={showKategoriRecap}
            onToggleExpanded={() => setShowKategoriRecap((v) => !v)}
          />
          <RealisasiKategoriListCard school={school} monthlyRows={allMonthlyRows} />
        </div>
      )}

      {/* TAB 5: MASTER VENDOR & JENIS TRANSAKSI */}
      {tab === 'MASTER' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Vendor Manager */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Master Vendor / Penyedia ({store.vendors.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <input
                type="text"
                value={vNama}
                onChange={(e) => setVNama(e.target.value)}
                placeholder="Nama Vendor / Toko / Penyedia *"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={vKontak}
                onChange={(e) => setVKontak(e.target.value)}
                placeholder="No. HP / Email"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={vAlamat}
                onChange={(e) => setVAlamat(e.target.value)}
                placeholder="Alamat Vendor"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md md:col-span-2"
              />
              <input
                type="text"
                value={vNpwp}
                onChange={(e) => setVNpwp(e.target.value)}
                placeholder="NPWP (opsional)"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={vNamaBank}
                  onChange={(e) => setVNamaBank(e.target.value)}
                  placeholder="Nama Bank (BJB)"
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
                <input
                  type="text"
                  value={vRekening}
                  onChange={(e) => setVRekening(e.target.value)}
                  placeholder="No. Rekening (opsional)"
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded-md sm:col-span-2 font-mono-num"
                />
              </div>
              <input
                type="text"
                value={vCatatan}
                onChange={(e) => setVCatatan(e.target.value)}
                placeholder="Catatan (mis. rekanan SIPLah)"
                className="h-8 px-2.5 bg-white border border-slate-300 rounded-md"
              />
              <div className="flex items-center gap-2 justify-end">
                {editingVendorId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingVendorId(null);
                      setVNama('');
                      setVAlamat('');
                      setVKontak('');
                      setVNpwp('');
                      setVNamaBank('BJB');
                      setVRekening('');
                      setVCatatan('');
                    }}
                    className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveMasterVendor}
                  className="inline-flex items-center gap-1 h-8 px-3.5 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingVendorId ? 'Perbarui Vendor' : 'Tambah Vendor'}</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {store.vendors.map((v) => (
                <div key={v.id} className="p-3 flex items-start justify-between gap-3 text-xs bg-white">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{v.nama}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {[
                        v.alamat,
                        v.kontak,
                        v.npwp ? `NPWP: ${v.npwp}` : '',
                        v.rekening ? `${v.namaBank || 'Bank'}: ${v.rekening}` : v.namaBank || '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Belum ada detail kontak'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditVendor(v)}
                      className="h-7 px-2 text-[11px] font-medium text-blue-900 hover:bg-blue-50 rounded"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVendor(v.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {store.vendors.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500 bg-white">
                  Belum ada vendor tersimpan. Tambahkan nama toko/rekanan di atas.
                </div>
              )}
            </div>
          </div>

          {/* Jenis Transaksi Manager */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Jenis Transaksi</h3>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={masterCustomJenis}
                onChange={(e) => setMasterCustomJenis(e.target.value)}
                placeholder="Tambah jenis custom..."
                className="flex-1 h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={() => {
                  handleAddCustomJenis(masterCustomJenis, false);
                  setMasterCustomJenis('');
                }}
                className="h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800 shrink-0"
              >
                Tambah
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {DEFAULT_JENIS_TRANSAKSI.map((j) => (
                <div
                  key={j}
                  className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 text-slate-700 font-medium"
                >
                  {j}
                </div>
              ))}
              {store.customJenisTransaksi.map((j) => (
                <div
                  key={j}
                  className="px-3 py-2 rounded-md bg-blue-50/70 border border-blue-200 text-blue-950 font-medium flex items-center justify-between gap-2"
                >
                  <span>{j}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomJenis(j)}
                    className="p-0.5 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PENERIMAAN DANA TAHAP 1 & 2 */}
      {tab === 'DANA' && (
        <PenerimaanDanaTab
          school={school}
          entries={penerimaanEntries}
          tarikTunaiEntries={tarikTunaiEntries}
          paguT1={danaStats.paguT1}
          paguT2={danaStats.paguT2}
          realisasiT1={danaStats.realisasiT1}
          realisasiT2={danaStats.realisasiT2}
          belanjaTunai={kasSaldo.belanjaTunai}
          belanjaNonTunai={kasSaldo.belanjaNonTunai}
          onAddOrUpdate={handleSavePenerimaanDana}
          onDelete={handleDeletePenerimaanDana}
          onAddOrUpdateTarikTunai={handleSaveTarikTunai}
          onDeleteTarikTunai={handleDeleteTarikTunai}
        />
      )}

      </div>

      {/* Detail / Printable Receipt Modal */}
      {viewingTx && (() => {
        const isSiplahTx = (viewingTx.jenisTransaksi || '').toLowerCase().includes('siplah');
        const isHonorOrUpahTx = !isSiplahTx && isHonorOrUpahTransaction(viewingTx);
        const isKonsumsiTx = isKonsumsiTransaction(viewingTx);
        const isNotulenRapatTx = isNotulenRapatTransaction(viewingTx);
        const isUpahOnlyTx =
          isHonorOrUpahTx &&
          isUpahKerjaTransaction(viewingTx) &&
          !(viewingTx.honorRecipients && viewingTx.honorRecipients.length > 0) &&
          !(viewingTx.jenisTransaksi || '').toLowerCase().includes('honor');

        const baseTabCount = isSiplahTx ? 1 : isHonorOrUpahTx ? 3 : 7;
        const konsumsiExtraTabs: Array<{ id: BuktiPengadaanDocId; label: string }> = isKonsumsiTx
          ? [
              { id: 'UNDANGAN_RAPAT', label: `${baseTabCount + 1}. Undangan Rapat` },
              { id: 'DAFTAR_HADIR', label: `${baseTabCount + 2}. Daftar Hadir Rapat` },
              ...(isNotulenRapatTx
                ? [{ id: 'NOTULEN_RAPAT' as BuktiPengadaanDocId, label: `${baseTabCount + 3}. Notula Rapat` }]
                : []),
              {
                id: 'FOTO_KEGIATAN',
                label: `${baseTabCount + (isNotulenRapatTx ? 4 : 3)}. Foto Kegiatan`,
              },
            ]
          : [];

        const tabList: Array<{ id: BuktiPengadaanDocId; label: string }> = isSiplahTx
          ? isKonsumsiTx
            ? [
                { id: 'ALL', label: `Semua (${baseTabCount + konsumsiExtraTabs.length} Dokumen)` },
                { id: 'PERENCANAAN', label: '1. Dokumen Perencanaan' },
                ...konsumsiExtraTabs,
              ]
            : [{ id: 'PERENCANAAN', label: 'Dokumen Perencanaan' }]
          : isHonorOrUpahTx
          ? [
              { id: 'ALL', label: `Semua (${3 + konsumsiExtraTabs.length} Dokumen)` },
              { id: 'PERENCANAAN', label: '1. Dokumen Perencanaan' },
              {
                id: 'DAFTAR_HONOR',
                label: isUpahOnlyTx
                  ? '2. Daftar Penerima Upah Kerja'
                  : '2. Daftar Penerima Honor',
              },
              { id: 'KUITANSI', label: '3. Kuitansi' },
              ...konsumsiExtraTabs,
            ]
          : [
              { id: 'ALL', label: `Semua (${7 + konsumsiExtraTabs.length} Dokumen)` },
              { id: 'SP', label: '1. Surat Pesanan (SP)' },
              { id: 'BAST', label: '2. BAST' },
              { id: 'GAMBAR_BAST', label: '3. Gambar BAST' },
              { id: 'SHP', label: '4. Hasil Pemeriksaan' },
              { id: 'PROFORMA', label: '5. Proforma Invoice' },
              { id: 'INVOICE', label: '6. Invoice' },
              { id: 'KUITANSI', label: '7. Kuitansi' },
              ...konsumsiExtraTabs,
              { id: 'PERENCANAAN', label: 'Dokumen Perencanaan' },
            ];

        const allDocCount = isSiplahTx
          ? 1 + konsumsiExtraTabs.length
          : isHonorOrUpahTx
          ? 3 + konsumsiExtraTabs.length
          : 7 + konsumsiExtraTabs.length;

        const effectiveTab: BuktiPengadaanDocId =
          isSiplahTx && !isKonsumsiTx
            ? 'PERENCANAAN'
            : tabList.some((t) => t.id === viewingTxTab)
            ? viewingTxTab
            : 'ALL';

        return (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto print:shadow-none print:border-0 print:max-w-none print:max-h-none print:overflow-visible">
            <div className="no-print sticky top-0 z-30 bg-white px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                {isSiplahTx
                  ? isKonsumsiTx
                    ? 'Dokumen Perencanaan & Bukti Konsumsi (SIPLah)'
                    : 'Dokumen Perencanaan (SIPLah)'
                  : isHonorOrUpahTx
                  ? `Dokumen Bukti Pengadaan (${isUpahOnlyTx ? 'Upah Kerja' : 'Honor & Upah Kerja'})`
                  : isKonsumsiTx
                  ? 'Dokumen Bukti Pengadaan (Konsumsi)'
                  : 'Dokumen Bukti Pengadaan'}
                : {viewingTx.noBukti}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>
                    {effectiveTab === 'ALL'
                      ? `Cetak Semua (${allDocCount} Dokumen)`
                      : 'Cetak / Simpan PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingTx(null);
                    setViewingTxTab('ALL');
                    setShowPerencanaanEditor(false);
                    setShowBuktiEditor(false);
                  }}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="no-print sticky top-[57px] z-20 px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {tabList.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setViewingTxTab(t.id)}
                    className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                      effectiveTab === t.id
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {isSiplahTx && (
                <span className="text-[11px] text-slate-600">
                  Transaksi <strong>SIPLah</strong>: bukti SP/BAST/Invoice/Kuitansi terbit resmi dari platform SIPLah
                  {isKonsumsiTx
                    ? ` + bukti rapat Konsumsi (Undangan, Daftar Hadir${isNotulenRapatTx ? ', Notula Rapat' : ''}, Foto Kegiatan).`
                    : '.'}
                </span>
              )}
              {isHonorOrUpahTx && (
                <span className="text-[11px] text-slate-600">
                  Khusus <strong>{isUpahOnlyTx ? 'Upah Kerja' : 'Honor & Upah Kerja'}</strong>: Dokumen Perencanaan, Daftar Penerima (TTD), &amp; Kuitansi
                  {isKonsumsiTx
                    ? ` + Undangan, Daftar Hadir${isNotulenRapatTx ? ', Notula Rapat' : ''}, & Foto Kegiatan`
                    : ''}.
                </span>
              )}
              {!isSiplahTx && !isHonorOrUpahTx && isKonsumsiTx && (
                <span className="text-[11px] text-amber-800 font-medium">
                  Transaksi <strong>Konsumsi</strong>: dilengkapi Undangan Rapat, Daftar Hadir Rapat
                  {isNotulenRapatTx ? ', Notula Rapat' : ''}, &amp; Foto Kegiatan.
                </span>
              )}
            </div>

            {effectiveTab !== 'PERENCANAAN' && (!isSiplahTx || isKonsumsiTx) && (
              <div className="p-4 print:p-0">
                <BuktiPengadaanSuite
                  activeDoc={effectiveTab}
                  transaction={viewingTx}
                  school={school}
                  vendor={store.vendors.find((v) => v.id === viewingTx.vendorId)}
                  siSettings={effectiveSiSettings}
                  honorEntries={honorEntries}
                  isSiplahMode={isSiplahTx}
                  override={store.buktiPengadaanOverrides?.[viewingTx.id]}
                  perencanaanOverride={store.perencanaanDocOverrides?.[viewingTx.id]}
                  daftarHadirTemplates={store.daftarHadirTemplates || []}
                  onSaveDaftarHadirTemplate={handleSaveDaftarHadirTemplate}
                  onDeleteDaftarHadirTemplate={handleDeleteDaftarHadirTemplate}
                  showEditor={showBuktiEditor}
                  onToggleEditor={() => setShowBuktiEditor((v) => !v)}
                  onChangeOverride={(next) => handleSaveBuktiOverride(viewingTx.id, next)}
                  onResetOverride={() => handleResetBuktiOverride(viewingTx.id)}
                />
              </div>
            )}

            {effectiveTab === 'PERENCANAAN' && (
              <div className="p-2.5 sm:p-6 print:p-0">
                <DokumenPerencanaanSheet
                  transaction={viewingTx}
                  school={school}
                  vendor={store.vendors.find((v) => v.id === viewingTx.vendorId)}
                  settings={effectiveSiSettings}
                  override={store.perencanaanDocOverrides?.[viewingTx.id]}
                  showEditor={showPerencanaanEditor}
                  onToggleEditor={() => setShowPerencanaanEditor((v) => !v)}
                  onChangeOverride={(next) => handleSavePerencanaanOverride(viewingTx.id, next)}
                  onResetOverride={() => handleResetPerencanaanOverride(viewingTx.id)}
                />
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Standing Instruction Preview & Print Modal */}
      {activeSiGroup && (
        <StandingInstructionModal
          noBukti={activeSiGroup.displayNoBukti}
          transactions={activeSiGroup.transactions}
          vendors={store.vendors}
          settings={effectiveSiSettings}
          docOverride={store.siDocOverrides?.[activeSiGroup.key]}
          onSaveOverride={(next) => handleSaveSiDocOverride(activeSiGroup.key, next)}
          onUpdateTransaction={handleUpdateTransactionSiFields}
          onUpdateHonorRecipient={handleUpdateHonorRecipientSi}
          onOpenSettings={() => setShowSiSettings(true)}
          onClose={() => setViewingSiNoBukti(null)}
        />
      )}

      {/* Standing Instruction Custom Settings Modal */}
      {showSiSettings && (
        <StandingInstructionSettingsModal
          initialSettings={effectiveSiSettings}
          defaultSettings={defaultSiSettings}
          onSave={handleSaveSiSettings}
          onClose={() => setShowSiSettings(false)}
        />
      )}

      {/* Edit Saved Transaction Modal */}
      {editingTx && (
        <EditRealisasiTransactionModal
          transaction={editingTx}
          vendors={store.vendors}
          jenisOptions={allJenisTransaksi}
          honorEntries={honorEntries}
          previousTransactions={store.transactions}
          tahunAnggaran={school.tahun_anggaran}
          saldoTunai={kasSaldo.saldoTunai}
          saldoNonTunai={kasSaldo.saldoNonTunai}
          onSave={handleSaveEditedTransaction}
          onClose={() => setEditingTx(null)}
        />
      )}

      {/* Daftar Rencana Transaksi & Export Excel Modal */}
      {viewingPlanTx && (
        <DaftarRencanaTransaksiModal
          transaction={viewingPlanTx}
          school={school}
          siSettings={effectiveSiSettings}
          tahunAnggaran={school.tahun_anggaran}
          onClose={() => setViewingPlanTx(null)}
        />
      )}

      {/* Kode Google Apps Script (v3) Modal */}
      {showGasScriptModal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gas-script-modal-title"
        >
          <div className="w-full max-w-2xl max-h-[90vh] bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <h3
                    id="gas-script-modal-title"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Kode Google Apps Script v3 (Database Realisasi &amp; RKAS)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Mendukung 13 tab otomatis: 9 tab RKAS/Rapor + 4 tab Realisasi Anggaran.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGasScriptModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Tutup modal Kode GS"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-950 space-y-1.5 leading-relaxed">
                <p className="font-semibold">Cara memperbarui / memasang Kode GS:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Buka Google Spreadsheet Anda → menu{' '}
                    <strong>Ekstensi → Apps Script</strong>.
                  </li>
                  <li>
                    Hapus seluruh isi kode lama di <code>Code.gs</code>, tempel kode v3 di
                    bawah, lalu klik <strong>Simpan (Ctrl+S)</strong>.
                  </li>
                  <li>
                    Jika <strong>memperbarui script lama</strong>: klik{' '}
                    <strong>Deploy → Kelola deployment → ikon pensil → Versi baru → Deploy</strong>{' '}
                    (URL tetap sama).
                  </li>
                  <li>
                    Jika <strong>spreadsheet baru</strong>: klik{' '}
                    <strong>Deploy → Deployment baru → Aplikasi web</strong> (Jalankan sebagai:{' '}
                    <em>Saya</em> | Akses: <em>Siapa saja</em>), lalu tempel URL{' '}
                    <code>.../exec</code> di menu <strong>Sinkron Sheets</strong>.
                  </li>
                </ol>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div>
                  Tab baru:{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded">realisasi_transaksi</code>,{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded">realisasi_vendor</code>,{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded">realisasi_penerimaan</code>,{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded">realisasi_meta</code>
                </div>
                <button
                  type="button"
                  onClick={handleCopyGasScript}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  {copiedScript ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Kode Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kode GS v3</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="p-3 bg-slate-900 text-slate-100 text-[11px] leading-relaxed rounded-lg overflow-x-auto max-h-72 font-mono">
                {APPS_SCRIPT_TEMPLATE}
              </pre>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowGasScriptModal(false);
                  onOpenSheetsModal?.();
                }}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Buka Pengaturan Koneksi Google Sheets
              </button>
              <button
                type="button"
                onClick={() => setShowGasScriptModal(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
