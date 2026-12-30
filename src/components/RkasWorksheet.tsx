import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  FileUp,
  LayoutList,
  Lock,
  MessageSquareText,
  MessageSquareWarning,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { RealizedItemLockInfo } from '../types/realisasi';
import {
  BudgetItem,
  CatalogPrefs,
  MonthEntry,
  RefKegiatan,
  RefRekeningBarang,
  UserRole,
} from '../types/rkas';
import {
  MONTH_NAMES,
  MONTH_SHORT,
  applyDistribution,
  computeMonthlyRecap,
  formatNumber,
  formatRupiah,
} from '../utils/rkasMath';
import { REF_KEGIATAN_LIST, SNP_LIST } from '../data/refKegiatan';
import {
  IndexedCatalogItem,
  filterDefaultCatalog,
  searchCatalog,
} from '../data/refRekeningBarang';
import {
  ANALYSIS_CATEGORIES,
  AnalysisCategoryId,
  matchesAnalysisCategory,
} from '../utils/rkasAnalysis';

export type WorksheetResetMode = 'RESET_VOLUMES' | 'CLEAR_ALL' | 'RESTORE_TEMPLATE';

export interface DuplicateBudgetItemPayload {
  sourceItem?: BudgetItem;
  targetKegiatan: RefKegiatan;
  targetBarang?: RefRekeningBarang;
  overrideSatuan?: string;
  overrideHarga?: number;
  uraianCustom?: string;
  sumberDana?: string;
  copyVolumes: boolean;
}

export interface EditItemAndKegiatanPayload {
  targetKegiatan: RefKegiatan;
  uraianCustom: string;
  satuanDefault: string;
  hargaSatuan: number;
  sumberDana: string;
  clearRevision?: boolean;
}

interface RkasWorksheetProps {
  items: BudgetItem[];
  role: UserRole;
  isLocked: boolean;
  realizedItemLocks?: Record<string, RealizedItemLockInfo>;
  activeSumberDana: string;
  kegiatanList?: RefKegiatan[];
  customRefs?: RefRekeningBarang[];
  catalogPrefs?: CatalogPrefs;
  sumberDanaOptions?: string[];
  searchTerm?: string;
  onSearchTermChange?: (q: string) => void;
  analysisCategoryFilter?: AnalysisCategoryId | 'ALL';
  onAnalysisCategoryFilterChange?: (cat: AnalysisCategoryId | 'ALL') => void;
  onOpenAddModal: () => void;
  onOpenImportPdf?: () => void;
  onUpdateItem: (itemId: string, updater: (prev: BudgetItem) => BudgetItem, immediate?: boolean) => void;
  onDeleteItem: (itemId: string) => Promise<void>;
  onResetWorksheet: (mode: WorksheetResetMode) => Promise<void>;
  onOpenQuickDistribute: (item: BudgetItem) => void;
  onSaveRevisionNote: (
    itemId: string,
    catatan: string,
    status: 'none' | 'perlu_revisi' | 'disetujui'
  ) => Promise<void>;
  onDuplicateItems?: (requests: DuplicateBudgetItemPayload[]) => Promise<number>;
  onEditItemAndKegiatan?: (itemId: string, params: EditItemAndKegiatanPayload) => Promise<void>;
  onReassignKegiatanGroup?: (sourceKodeKegiatan: string, targetKegiatan: RefKegiatan) => Promise<number>;
  onSaveToSheets?: () => Promise<{ ok: boolean; message: string }>;
  savingToSheets?: boolean;
  hasUnsavedChanges?: boolean;
}

type SemesterScope = 'ALL' | 'SEM1' | 'SEM2';
type RealizationFilter = 'ALL' | 'REALIZED' | 'UNREALIZED';

type EditKegiatanModalState =
  | {
      mode: 'item';
      item: BudgetItem;
      sourceKegiatan: RefKegiatan;
    }
  | {
      mode: 'group';
      sourceKegiatan: RefKegiatan;
      items: BudgetItem[];
    };

type DuplicateModalState =
  | {
      mode: 'item';
      item: BudgetItem;
      sourceKegiatan: RefKegiatan;
    }
  | {
      mode: 'group';
      sourceKegiatan: RefKegiatan;
      items: BudgetItem[];
    };

export const RkasWorksheet: React.FC<RkasWorksheetProps> = ({
  items,
  role,
  isLocked,
  realizedItemLocks = {},
  activeSumberDana,
  kegiatanList = REF_KEGIATAN_LIST,
  customRefs = [],
  catalogPrefs,
  sumberDanaOptions = ['BOSP Reguler'],
  searchTerm: controlledSearchTerm,
  onSearchTermChange,
  analysisCategoryFilter = 'ALL',
  onAnalysisCategoryFilterChange,
  onOpenAddModal,
  onOpenImportPdf,
  onUpdateItem,
  onDeleteItem,
  onResetWorksheet,
  onOpenQuickDistribute,
  onSaveRevisionNote,
  onDuplicateItems,
  onEditItemAndKegiatan,
  onReassignKegiatanGroup,
  onSaveToSheets,
  savingToSheets = false,
  hasUnsavedChanges = false,
}) => {
  const [internalSearchTerm, setInternalSearchTerm] = useState('');
  const searchTerm = controlledSearchTerm !== undefined ? controlledSearchTerm : internalSearchTerm;
  const setSearchTerm = onSearchTermChange || setInternalSearchTerm;
  const [snpFilter, setSnpFilter] = useState('ALL');
  const [onlyPrioritas, setOnlyPrioritas] = useState(false);
  const [semesterScope, setSemesterScope] = useState<SemesterScope>('ALL');
  const [realizationFilter, setRealizationFilter] = useState<RealizationFilter>('ALL');
  const [showMonthlyMonitor, setShowMonthlyMonitor] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rkas_monthly_monitor') !== 'false';
    } catch {
      return true;
    }
  });
  const [monitorMonth, setMonitorMonth] = useState<number | null>(null);
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});
  const [collapseMenuOpen, setCollapseMenuOpen] = useState(false);
  const [resetMenuOpen, setResetMenuOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<'CARD' | 'TABLE'>('CARD');
  const [confirmResetMode, setConfirmResetMode] = useState<WorksheetResetMode | null>(null);
  const [processingReset, setProcessingReset] = useState(false);
  const [worksheetNotice, setWorksheetNotice] = useState<string | null>(null);
  const [draftSpecs, setDraftSpecs] = useState<
    Record<string, { sat: string; cost: number }>
  >({});

  // Edit Kegiatan Modal state
  const [editModal, setEditModal] = useState<EditKegiatanModalState | null>(null);
  const [editKegiatanSearch, setEditKegiatanSearch] = useState('');
  const [editKegiatanSnpFilter, setEditKegiatanSnpFilter] = useState('ALL');
  const [editSelectedKegiatan, setEditSelectedKegiatan] = useState<RefKegiatan | null>(null);
  const [editUraianCustom, setEditUraianCustom] = useState('');
  const [editSatuan, setEditSatuan] = useState('');
  const [editHarga, setEditHarga] = useState(0);
  const [editSumberDana, setEditSumberDana] = useState('BOSP Reguler');
  const [editClearRevision, setEditClearRevision] = useState(false);
  const [savingEditModal, setSavingEditModal] = useState(false);

  // Duplicate / Add Barjas or Modal on Same Kegiatan Modal state
  const [dupModal, setDupModal] = useState<DuplicateModalState | null>(null);
  const [dupKatFilter, setDupKatFilter] = useState<'ALL' | 'BARJAS' | 'MODAL'>('ALL');
  const [dupCatalogQuery, setDupCatalogQuery] = useState('');
  const [dupSelectedBarang, setDupSelectedBarang] = useState<RefRekeningBarang | null>(null);
  const [dupSatuan, setDupSatuan] = useState('Unit');
  const [dupHarga, setDupHarga] = useState(0);
  const [dupUraianCustom, setDupUraianCustom] = useState('');
  const [dupSumberDana, setDupSumberDana] = useState('BOSP Reguler');
  const [dupCopyVolumes, setDupCopyVolumes] = useState(true);
  const [savingDupModal, setSavingDupModal] = useState(false);

  // Note / Revision Modal state
  const [noteModalItem, setNoteModalItem] = useState<BudgetItem | null>(null);
  const [noteUraianDraft, setNoteUraianDraft] = useState('');
  const [noteRevisionDraft, setNoteRevisionDraft] = useState('');
  const [noteStatusDraft, setNoteStatusDraft] = useState<'none' | 'perlu_revisi' | 'disetujui'>('none');
  const [noteMarkResolved, setNoteMarkResolved] = useState(false);
  const [savingNoteModal, setSavingNoteModal] = useState(false);

  // Delete confirmation modal state
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<BudgetItem | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const canEditAmounts = role === 'bendahara' && !isLocked;
  const canReviewRevision = role === 'kepsek';

  const realizedLockedCount = useMemo(
    () => items.filter((it) => Boolean(realizedItemLocks[it.id])).length,
    [items, realizedItemLocks]
  );

  const formatLockedMonthsLabel = (months: number[]): string => {
    if (months.length === 0) return '';
    if (months.length <= 3) return months.map((m) => MONTH_SHORT[m - 1]).join(', ');
    return `${months.length} bln`;
  };

  const formatRealizedLockTooltip = (lock?: RealizedItemLockInfo): string => {
    if (!lock) return '';
    const monthNames = lock.months.map((m) => MONTH_NAMES[m - 1]).join(', ');
    const buktiText =
      lock.noBuktis.length > 0 ? lock.noBuktis.slice(0, 3).join(', ') : `${lock.txCount} transaksi`;
    return `Volume bulan terkunci: ${monthNames || '-'} (${buktiText} · ${formatRupiah(
      lock.totalRealisasi
    )}). Volume bulan yang belum terealisasi tetap bisa diubah.`;
  };

  const formatMonthLockTooltip = (
    month: number,
    monthLock?: { txCount: number; noBuktis: string[]; totalRealisasi: number }
  ): string => {
    if (!monthLock) return '';
    const buktiText =
      monthLock.noBuktis.length > 0
        ? monthLock.noBuktis.slice(0, 3).join(', ')
        : `${monthLock.txCount} transaksi`;
    return `${MONTH_NAMES[month - 1]} terkunci karena sudah direalisasikan (${buktiText} · ${formatRupiah(
      monthLock.totalRealisasi
    )}). Hapus transaksi terkait untuk membuka kunci bulan ini.`;
  };

  const snpOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of SNP_LIST) map.set(s.kode, s.nama);
    for (const k of kegiatanList) {
      if (k.kode_program_snp && !map.has(k.kode_program_snp)) {
        map.set(k.kode_program_snp, k.nama_snp || k.kode_program_snp);
      }
    }
    for (const it of items) {
      if (it.kode_program_snp && !map.has(it.kode_program_snp)) {
        map.set(it.kode_program_snp, it.nama_snp || it.kode_program_snp);
      }
    }
    return Array.from(map.entries())
      .map(([kode, nama]) => ({ kode, nama }))
      .sort((a, b) => a.kode.localeCompare(b.kode));
  }, [kegiatanList, items]);

  const visibleMonths = useMemo(() => {
    if (semesterScope === 'SEM1') return [1, 2, 3, 4, 5, 6];
    if (semesterScope === 'SEM2') return [7, 8, 9, 10, 11, 12];
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  }, [semesterScope]);

  const isPbdPrioritas = (it: BudgetItem): boolean =>
    (it.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
    it.id.toLowerCase().includes('pbd_prio');

  const prioritasCount = useMemo(
    () =>
      items.filter(
        (it) =>
          (activeSumberDana === 'ALL' || it.sumber_dana === activeSumberDana) &&
          isPbdPrioritas(it)
      ).length,
    [items, activeSumberDana]
  );

  const activeRealizationFilter: RealizationFilter = isLocked ? realizationFilter : 'ALL';

  const realizationCounts = useMemo(() => {
    let total = 0;
    let realized = 0;
    let unrealized = 0;
    for (const it of items) {
      if (activeSumberDana !== 'ALL' && it.sumber_dana !== activeSumberDana) continue;
      total += 1;
      if ((realizedItemLocks[it.id]?.totalRealisasi || 0) > 0) {
        realized += 1;
      } else {
        unrealized += 1;
      }
    }
    return { total, realized, unrealized };
  }, [items, activeSumberDana, realizedItemLocks]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((it) => {
      if (activeSumberDana !== 'ALL' && it.sumber_dana !== activeSumberDana) return false;
      if (snpFilter !== 'ALL' && it.kode_program_snp !== snpFilter) return false;
      if (onlyPrioritas && !isPbdPrioritas(it)) return false;
      if (activeRealizationFilter !== 'ALL') {
        const isRealized = (realizedItemLocks[it.id]?.totalRealisasi || 0) > 0;
        if (activeRealizationFilter === 'REALIZED' && !isRealized) return false;
        if (activeRealizationFilter === 'UNREALIZED' && isRealized) return false;
      }
      if (analysisCategoryFilter !== 'ALL' && !matchesAnalysisCategory(it, analysisCategoryFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        it.nama_barang.toLowerCase().includes(q) ||
        it.kode_anggaran.toLowerCase().includes(q) ||
        it.uraian_kegiatan.toLowerCase().includes(q) ||
        (it.uraian_custom || '').toLowerCase().includes(q)
      );
    });
  }, [
    items,
    activeSumberDana,
    snpFilter,
    onlyPrioritas,
    activeRealizationFilter,
    realizedItemLocks,
    analysisCategoryFilter,
    searchTerm,
  ]);

  const monthlyMonitor = useMemo(() => {
    const rows = computeMonthlyRecap(filteredItems);
    const maxTotal = Math.max(...rows.map((r) => r.total), 0);
    const tahap1 = rows.slice(0, 6).reduce((a, r) => a + r.total, 0);
    const tahap2 = rows.slice(6, 12).reduce((a, r) => a + r.total, 0);
    return { rows, maxTotal, tahap1, tahap2 };
  }, [filteredItems]);

  const toggleMonthlyMonitor = () => {
    setShowMonthlyMonitor((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('rkas_monthly_monitor', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const activeCategoryLabel =
    analysisCategoryFilter !== 'ALL'
      ? ANALYSIS_CATEGORIES.find((c) => c.id === analysisCategoryFilter)?.shortLabel ||
        analysisCategoryFilter
      : null;

  // Build 5-level hierarchy tree
  const hierarchy = useMemo(() => {
    const snpGroups = new Map<
      string,
      {
        kode: string;
        nama: string;
        t1: number;
        t2: number;
        tot: number;
        komponens: Map<
          string,
          {
            kode: string;
            nama: string;
            t1: number;
            t2: number;
            tot: number;
            kegiatans: Map<
              string,
              {
                kode: string;
                kegiatanId: string;
                kodeProgramSnp: string;
                namaSnp: string;
                kodeKomponen: string;
                namaKomponen: string;
                kodePenggunaan: string;
                uraian: string;
                t1: number;
                t2: number;
                tot: number;
                items: BudgetItem[];
                rekenings: Map<
                  string,
                  {
                    kodeAnggaran: string;
                    kodeRekening: string;
                    namaRekening: string;
                    t1: number;
                    t2: number;
                    tot: number;
                    items: BudgetItem[];
                  }
                >;
              }
            >;
          }
        >;
      }
    >();

    for (const item of filteredItems) {
      let snp = snpGroups.get(item.kode_program_snp);
      if (!snp) {
        snp = {
          kode: item.kode_program_snp,
          nama: item.nama_snp,
          t1: 0,
          t2: 0,
          tot: 0,
          komponens: new Map(),
        };
        snpGroups.set(item.kode_program_snp, snp);
      }
      snp.t1 += item.total_tahap_1;
      snp.t2 += item.total_tahap_2;
      snp.tot += item.total_tahunan;

      let komp = snp.komponens.get(item.kode_komponen);
      if (!komp) {
        komp = {
          kode: item.kode_komponen,
          nama: item.nama_komponen,
          t1: 0,
          t2: 0,
          tot: 0,
          kegiatans: new Map(),
        };
        snp.komponens.set(item.kode_komponen, komp);
      }
      komp.t1 += item.total_tahap_1;
      komp.t2 += item.total_tahap_2;
      komp.tot += item.total_tahunan;

      let keg = komp.kegiatans.get(item.kode_kegiatan);
      if (!keg) {
        keg = {
          kode: item.kode_kegiatan,
          kegiatanId: item.kegiatan_id,
          kodeProgramSnp: item.kode_program_snp,
          namaSnp: item.nama_snp,
          kodeKomponen: item.kode_komponen,
          namaKomponen: item.nama_komponen,
          kodePenggunaan: item.kode_penggunaan,
          uraian: item.uraian_kegiatan,
          t1: 0,
          t2: 0,
          tot: 0,
          items: [],
          rekenings: new Map(),
        };
        komp.kegiatans.set(item.kode_kegiatan, keg);
      }
      keg.t1 += item.total_tahap_1;
      keg.t2 += item.total_tahap_2;
      keg.tot += item.total_tahunan;
      keg.items.push(item);

      let rek = keg.rekenings.get(item.kode_anggaran);
      if (!rek) {
        rek = {
          kodeAnggaran: item.kode_anggaran,
          kodeRekening: item.kode_rekening,
          namaRekening: item.nama_rekening_induk,
          t1: 0,
          t2: 0,
          tot: 0,
          items: [],
        };
        keg.rekenings.set(item.kode_anggaran, rek);
      }
      rek.t1 += item.total_tahap_1;
      rek.t2 += item.total_tahap_2;
      rek.tot += item.total_tahunan;
      rek.items.push(item);
    }

    return Array.from(snpGroups.values()).sort((a, b) => a.kode.localeCompare(b.kode));
  }, [filteredItems]);

  const toggleNode = (key: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllNodes = () => {
    setCollapsedNodes({});
  };

  const collapseAllSnp = () => {
    const next: Record<string, boolean> = {};
    for (const snp of hierarchy) {
      next[`snp_${snp.kode}`] = true;
    }
    setCollapsedNodes(next);
  };

  const collapseAllKomponen = () => {
    const next: Record<string, boolean> = {};
    for (const snp of hierarchy) {
      for (const komp of snp.komponens.values()) {
        next[`komp_${komp.kode}`] = true;
      }
    }
    setCollapsedNodes(next);
  };

  const collapseAllKegiatan = () => {
    const next: Record<string, boolean> = {};
    for (const snp of hierarchy) {
      for (const komp of snp.komponens.values()) {
        for (const keg of komp.kegiatans.values()) {
          next[`keg_${keg.kode}`] = true;
        }
      }
    }
    setCollapsedNodes(next);
  };

  const collapsedCount = useMemo(
    () => Object.values(collapsedNodes).filter(Boolean).length,
    [collapsedNodes]
  );

  const getMonthEffectiveVol = (entry?: MonthEntry): number => {
    if (!entry) return 0;
    const vols = [entry.vol_1, entry.vol_2, entry.vol_3].filter(
      (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
    );
    if (vols.length === 0) return 0;
    return vols.reduce((acc, v) => acc * v, 1);
  };

  const getRowSpec = (item: BudgetItem): { totalVol: number; sat: string; cost: number } => {
    let totalVol = 0;
    let sat = '';
    let cost = 0;

    for (let m = 1; m <= 12; m++) {
      const entry = item.months[String(m)];
      if (!entry) continue;
      totalVol += getMonthEffectiveVol(entry);
      if (!sat && entry.sat_1) sat = entry.sat_1;
      if (cost <= 0 && entry.cost_rp > 0) cost = entry.cost_rp;
    }

    if (draftSpecs[item.id]) {
      return {
        totalVol,
        sat: draftSpecs[item.id].sat,
        cost: draftSpecs[item.id].cost,
      };
    }

    return {
      totalVol,
      sat: sat || item.satuan_default || 'Unit',
      cost: cost > 0 ? cost : item.harga_satuan,
    };
  };

  const handleSpecFieldChange = (
    item: BudgetItem,
    field: 'sat' | 'cost',
    rawValue: string,
    immediate = false
  ) => {
    if (realizedItemLocks[item.id]) return;
    const currSpec = getRowSpec(item);
    const nextSat = field === 'sat' ? rawValue.slice(0, 30) : currSpec.sat;
    const nextCost =
      field === 'cost' ? Math.max(0, Math.round(Number(rawValue) || 0)) : currSpec.cost;

    if (immediate) {
      setDraftSpecs((prev) => {
        if (!(item.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
    } else {
      setDraftSpecs((prev) => ({ ...prev, [item.id]: { sat: nextSat, cost: nextCost } }));
    }

    onUpdateItem(
      item.id,
      (prev) => {
        const nextMonths = { ...prev.months };
        for (let m = 1; m <= 12; m++) {
          const mKey = String(m);
          const prevEntry = nextMonths[mKey];
          nextMonths[mKey] = {
            bulan: m,
            vol_1: prevEntry?.vol_1 || 0,
            sat_1: nextSat,
            vol_2: prevEntry?.vol_2 || 0,
            sat_2: prevEntry?.sat_2 || '',
            vol_3: prevEntry?.vol_3 || 0,
            sat_3: prevEntry?.sat_3 || '',
            cost_rp: nextCost,
            jumlah_rp: 0,
          };
        }
        return {
          ...prev,
          satuan_default: nextSat || prev.satuan_default,
          harga_satuan: nextCost,
          months: nextMonths,
        };
      },
      immediate
    );
  };

  const handleMonthVolChange = (
    item: BudgetItem,
    month: number,
    rawValue: string,
    immediate = false
  ) => {
    if (realizedItemLocks[item.id]?.monthLocks?.[month]) return;
    const parsed = Number(rawValue);
    const nextVol = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    const spec = getRowSpec(item);

    onUpdateItem(
      item.id,
      (prev) => {
        const mKey = String(month);
        const prevEntry = prev.months[mKey];
        const monthCost =
          prevEntry?.cost_rp && prevEntry.cost_rp > 0 ? prevEntry.cost_rp : spec.cost;
        return {
          ...prev,
          months: {
            ...prev.months,
            [mKey]: {
              bulan: month,
              vol_1: nextVol,
              sat_1: prevEntry?.sat_1 || spec.sat,
              vol_2: 0,
              sat_2: '',
              vol_3: 0,
              sat_3: '',
              cost_rp: monthCost,
              jumlah_rp: 0,
            },
          },
        };
      },
      immediate
    );
  };

  // Keyboard navigation between month input cells
  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const input = e.currentTarget;
    if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (input.selectionStart === input.value.length || e.key === 'Enter') {
        const allInputs = Array.from(
          document.querySelectorAll<HTMLInputElement>('input[data-rkas-cell="1"]:not(:disabled)')
        );
        const idx = allInputs.indexOf(input);
        if (idx >= 0 && idx < allInputs.length - 1) {
          e.preventDefault();
          allInputs[idx + 1].focus();
          allInputs[idx + 1].select();
        }
      }
    } else if (e.key === 'ArrowLeft') {
      if (input.selectionStart === 0) {
        const allInputs = Array.from(
          document.querySelectorAll<HTMLInputElement>('input[data-rkas-cell="1"]:not(:disabled)')
        );
        const idx = allInputs.indexOf(input);
        if (idx > 0) {
          e.preventDefault();
          allInputs[idx - 1].focus();
          allInputs[idx - 1].select();
        }
      }
    }
  };

  const handleQuickDistributeApply = (
    itemId: string,
    sourceMonth: number,
    targetMonths: number[]
  ) => {
    onUpdateItem(
      itemId,
      (prev) => applyDistribution(prev, sourceMonth, targetMonths),
      true
    );
  };

  // Used by QuickDistributePopover via parent, expose helper cleanly
  void handleQuickDistributeApply;

  const handleConfirmReset = async () => {
    if (!confirmResetMode) return;
    setProcessingReset(true);
    setWorksheetNotice(null);
    const mode = confirmResetMode;
    try {
      await onResetWorksheet(mode);
      setConfirmResetMode(null);
      setResetMenuOpen(false);
      if (mode === 'RESET_VOLUMES') {
        setWorksheetNotice(
          realizedLockedCount > 0
            ? `Volume bulan yang belum terealisasi di-reset ke 0. Volume bulan terealisasi pada ${realizedLockedCount} uraian barang tetap terkunci.`
            : 'Seluruh volume dan nominal bulanan pada kertas kerja berhasil di-reset menjadi 0.'
        );
      } else if (mode === 'CLEAR_ALL') {
        setWorksheetNotice(
          realizedLockedCount > 0
            ? `Rincian & volume yang belum terealisasi berhasil dihapus. Volume bulan terealisasi pada ${realizedLockedCount} uraian barang tetap dipertahankan.`
            : 'Seluruh rincian pada kertas kerja RKAS berhasil dihapus.'
        );
      } else {
        setWorksheetNotice(
          realizedLockedCount > 0
            ? `Tidak dapat memuat ulang template karena terdapat volume bulan terealisasi pada ${realizedLockedCount} uraian barang.`
            : 'Kertas kerja berhasil di-reset ke template contoh SD Negeri 2 Padasuka.'
        );
      }
    } finally {
      setProcessingReset(false);
    }
  };

  const buildKegiatanFromItem = (it: BudgetItem): RefKegiatan => {
    const matched = kegiatanList.find(
      (k) => k.id === it.kegiatan_id || k.kode_kegiatan === it.kode_kegiatan
    );
    if (matched) return matched;
    return {
      id: it.kegiatan_id || `KEG_${it.kode_kegiatan}`,
      kode_program_snp: it.kode_program_snp,
      nama_snp: it.nama_snp,
      kode_komponen: it.kode_komponen,
      nama_komponen: it.nama_komponen,
      kode_kegiatan: it.kode_kegiatan,
      kode_penggunaan: it.kode_penggunaan,
      uraian_kegiatan: it.uraian_kegiatan,
    };
  };

  const openEditItemModal = (item: BudgetItem) => {
    if (realizedItemLocks[item.id]) return;
    const srcKeg = buildKegiatanFromItem(item);
    const spec = getRowSpec(item);
    setEditSelectedKegiatan(srcKeg);
    setEditKegiatanSearch('');
    setEditKegiatanSnpFilter('ALL');
    setEditUraianCustom(item.uraian_custom || '');
    setEditSatuan(spec.sat || item.satuan_default || 'Unit');
    setEditHarga(spec.cost);
    setEditSumberDana(item.sumber_dana || sumberDanaOptions[0] || 'BOSP Reguler');
    setEditClearRevision(false);
    setEditModal({ mode: 'item', item, sourceKegiatan: srcKeg });
  };

  const openEditKegiatanGroupModal = (groupItems: BudgetItem[]) => {
    if (groupItems.length === 0) return;
    const srcKeg = buildKegiatanFromItem(groupItems[0]);
    setEditSelectedKegiatan(srcKeg);
    setEditKegiatanSearch('');
    setEditKegiatanSnpFilter('ALL');
    setEditModal({ mode: 'group', sourceKegiatan: srcKeg, items: groupItems });
  };

  const buildBarangFromItem = (it: BudgetItem): RefRekeningBarang => ({
    id: `SRC_${it.id}`,
    kategori: it.kategori,
    id_barang: it.barang_id,
    kode_rekening: it.kode_rekening,
    nama_rekening_induk: it.nama_rekening_induk,
    nama_barang: it.nama_barang,
    satuan_default: it.satuan_default || 'Unit',
    harga_satuan: it.harga_satuan,
  });

  const openDuplicateItemModal = (item: BudgetItem) => {
    const srcKeg = buildKegiatanFromItem(item);
    const srcBarang = buildBarangFromItem(item);
    const spec = getRowSpec(item);
    setDupKatFilter('ALL');
    setDupCatalogQuery('');
    setDupSelectedBarang(srcBarang);
    setDupSatuan(spec.sat || srcBarang.satuan_default || 'Unit');
    setDupHarga(spec.cost);
    setDupUraianCustom(
      item.uraian_custom ? `${item.uraian_custom} (Salinan)`.slice(0, 300) : 'Salinan'
    );
    setDupSumberDana(item.sumber_dana || sumberDanaOptions[0] || 'BOSP Reguler');
    setDupCopyVolumes(true);
    setDupModal({ mode: 'item', item, sourceKegiatan: srcKeg });
  };

  const openDuplicateKegiatanGroupModal = (groupItems: BudgetItem[]) => {
    if (groupItems.length === 0) return;
    const srcKeg = buildKegiatanFromItem(groupItems[0]);
    setDupKatFilter('ALL');
    setDupCatalogQuery('');
    setDupSelectedBarang(null);
    setDupSatuan('Unit');
    setDupHarga(0);
    setDupUraianCustom('');
    setDupSumberDana(groupItems[0].sumber_dana || sumberDanaOptions[0] || 'BOSP Reguler');
    setDupCopyVolumes(false);
    setDupModal({ mode: 'group', sourceKegiatan: srcKeg, items: groupItems });
  };

  const openNoteModal = (item: BudgetItem) => {
    setNoteModalItem(item);
    setNoteUraianDraft(item.uraian_custom || '');
    setNoteRevisionDraft(item.catatan_revisi || '');
    setNoteStatusDraft(item.status_revisi || 'none');
    setNoteMarkResolved(false);
  };

  const activeDefaultCatalog = useMemo(() => {
    return filterDefaultCatalog(catalogPrefs);
  }, [catalogPrefs]);

  const combinedIndexedCatalog = useMemo<IndexedCatalogItem[]>(() => {
    if (customRefs.length === 0) return activeDefaultCatalog;
    const customIndexed: IndexedCatalogItem[] = customRefs.map((c) => ({
      ...c,
      _search: `${c.id_barang} ${c.kode_rekening} ${c.nama_rekening_induk} ${c.nama_barang} ${c.kategori}`.toLowerCase(),
    }));
    return [...customIndexed, ...activeDefaultCatalog];
  }, [customRefs, activeDefaultCatalog]);

  const filteredEditKegiatanList = useMemo(() => {
    if (!editModal) return [];
    const base = [
      editModal.sourceKegiatan,
      ...kegiatanList.filter(
        (k) =>
          k.id !== editModal.sourceKegiatan.id &&
          k.kode_kegiatan !== editModal.sourceKegiatan.kode_kegiatan
      ),
    ];
    const q = editKegiatanSearch.trim().toLowerCase();
    return base.filter((k) => {
      if (editKegiatanSnpFilter !== 'ALL' && k.kode_program_snp !== editKegiatanSnpFilter) {
        return false;
      }
      if (!q) return true;
      return (
        k.kode_kegiatan.toLowerCase().includes(q) ||
        k.uraian_kegiatan.toLowerCase().includes(q) ||
        k.nama_snp.toLowerCase().includes(q) ||
        k.nama_komponen.toLowerCase().includes(q)
      );
    });
  }, [editModal, kegiatanList, editKegiatanSearch, editKegiatanSnpFilter]);

  const filteredDupCatalogList = useMemo(() => {
    if (!dupModal) return [];
    const catalogMatches = searchCatalog(dupCatalogQuery, combinedIndexedCatalog, dupKatFilter, 80);
    if (dupModal.mode !== 'item') return catalogMatches;

    const srcBarang = buildBarangFromItem(dupModal.item);
    const matchesKat = dupKatFilter === 'ALL' || srcBarang.kategori === dupKatFilter;
    const q = dupCatalogQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      `${srcBarang.id_barang} ${srcBarang.kode_rekening} ${srcBarang.nama_rekening_induk} ${srcBarang.nama_barang}`
        .toLowerCase()
        .includes(q);

    if (!matchesKat || !matchesQ) return catalogMatches;
    const withoutDup = catalogMatches.filter(
      (b) => !(b.id_barang === srcBarang.id_barang && b.kode_rekening === srcBarang.kode_rekening)
    );
    return [srcBarang, ...withoutDup];
  }, [dupModal, combinedIndexedCatalog, dupCatalogQuery, dupKatFilter]);

  const totalColSpanMatrix = 4 + visibleMonths.length;
  const tableWidthPx = 555 + 375 + visibleMonths.length * 58 + 430;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Toolbar */}
      <div className="relative z-20 lg:z-50 px-3 sm:px-4 py-2 sm:py-1.5 bg-white border-b border-slate-200 flex flex-col md:flex-row md:flex-wrap xl:flex-nowrap md:items-center md:justify-between gap-2 shrink-0">
        {/* Mobile compact top row (< md) */}
        <div className="flex md:hidden items-center gap-1.5 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari barang, kode..."
              aria-label="Filter barang, kode rekening, atau kegiatan"
              className="w-full h-9 pl-8 pr-7 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-blue-900"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className={`inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium rounded-lg border shrink-0 whitespace-nowrap ${
              mobileFiltersOpen || snpFilter !== 'ALL' || onlyPrioritas || semesterScope !== 'ALL' || realizationFilter !== 'ALL'
                ? 'bg-blue-50 text-blue-900 border-blue-300'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Filter</span>
          </button>

          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0">
            <button
              type="button"
              aria-label="Tampilan Kartu"
              onClick={() => setMobileViewMode('CARD')}
              className={`h-8 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-md ${
                mobileViewMode === 'CARD' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Tampilan Tabel"
              onClick={() => setMobileViewMode('TABLE')}
              className={`h-8 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-md ${
                mobileViewMode === 'TABLE' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Filter controls: always visible on md+, collapsible on mobile */}
        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden md:flex'
          } flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0 w-full xl:w-auto pt-1 md:pt-0 border-t border-slate-100 md:border-t-0`}
        >
          <div className="hidden md:flex relative items-center gap-1 flex-1 sm:flex-none min-w-[160px]">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari barang, rekening..."
                aria-label="Filter barang, kode rekening, atau kegiatan"
                className="w-full sm:w-44 2xl:w-56 h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-900"
              />
            </div>
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="px-2 h-8 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>

          <select
            aria-label="Filter Standar Nasional (SNP)"
            value={snpFilter}
            onChange={(e) => setSnpFilter(e.target.value)}
            className="h-8 px-2 flex-1 md:flex-none max-w-full md:max-w-[165px] 2xl:max-w-[210px] truncate text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Semua SNP</option>
            {snpOptions.map((s) => (
              <option key={s.kode} value={s.kode}>
                {s.kode} {s.nama}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyPrioritas((prev) => !prev)}
            title="Tampilkan hanya kegiatan yang berasal dari Rekomendasi Prioritas Rapor Pendidikan"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              onlyPrioritas
                ? 'bg-orange-600 text-white border-orange-700 hover:bg-orange-700'
                : 'bg-orange-50 text-orange-900 border-orange-300 hover:bg-orange-100'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                onlyPrioritas ? 'bg-white' : 'bg-orange-500'
              }`}
            />
            <span>Prioritas</span>
            <span
              className={`px-1 py-px text-[10px] font-mono-num rounded ${
                onlyPrioritas
                  ? 'bg-orange-800/60 text-white'
                  : 'bg-orange-200/80 text-orange-950'
              }`}
            >
              {prioritasCount}
            </span>
          </button>

          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0">
            {([
              { id: 'ALL', label: '12 Bln', title: '12 Bulan' },
              { id: 'SEM1', label: 'T1', title: 'Tahap 1 (Jan–Jun)' },
              { id: 'SEM2', label: 'T2', title: 'Tahap 2 (Jul–Des)' },
            ] as const).map((tab) => (
              <button
                type="button"
                key={tab.id}
                title={tab.title}
                onClick={() => setSemesterScope(tab.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  semesterScope === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isLocked && (
            <div
              role="group"
              aria-label="Filter status realisasi uraian"
              className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md border border-slate-200 max-w-full overflow-x-auto touch-scroll-x shrink-0"
            >
              {([
                {
                  id: 'ALL' as const,
                  label: 'Semua',
                  count: realizationCounts.total,
                  activeCls: 'bg-white text-slate-900 shadow-sm',
                },
                {
                  id: 'REALIZED' as const,
                  label: 'Sudah Realisasi',
                  count: realizationCounts.realized,
                  activeCls: 'bg-emerald-700 text-white shadow-sm',
                },
                {
                  id: 'UNREALIZED' as const,
                  label: 'Belum Realisasi',
                  count: realizationCounts.unrealized,
                  activeCls: 'bg-amber-600 text-white shadow-sm',
                },
              ]).map((opt) => {
                const active = realizationFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRealizationFilter(opt.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      active ? opt.activeCls : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`px-1 py-px text-[10px] font-mono-num rounded ${
                        active
                          ? opt.id === 'ALL'
                            ? 'bg-slate-200/80 text-slate-800'
                            : 'bg-white/20 text-white'
                          : 'bg-slate-200/70 text-slate-700'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              disabled={hierarchy.length === 0}
              title="Buka atau tutup baris per SNP, Kode Program, atau Kegiatan"
              onClick={() => setCollapseMenuOpen((v) => !v)}
              className={`inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap disabled:opacity-40 ${
                collapsedCount > 0
                  ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span>Baris</span>
              {collapsedCount > 0 && (
                <span className="px-1 py-px text-[10px] font-mono-num rounded bg-blue-200/80 text-blue-950">
                  {collapsedCount}
                </span>
              )}
              <ChevronDown className="w-3 h-3" />
            </button>

            {collapseMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-50"
                  onClick={() => setCollapseMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute left-0 mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl z-[60] py-1.5 text-xs">
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                    Buka / Tutup Baris Hierarki
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      expandAllNodes();
                      setCollapseMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-800"
                  >
                    <div className="font-medium">Buka Semua Baris</div>
                    <div className="text-[11px] text-slate-500">
                      Tampilkan seluruh SNP, program, kegiatan &amp; barang
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      collapseAllSnp();
                      setCollapseMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-blue-50 text-blue-950"
                  >
                    <div className="font-medium">Tutup per SNP</div>
                    <div className="text-[11px] text-slate-500">
                      Hanya tampilkan baris utama SNP ({hierarchy.length} SNP)
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      collapseAllKomponen();
                      setCollapseMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-sky-50 text-slate-900"
                  >
                    <div className="font-medium">Tutup per Kode Program</div>
                    <div className="text-[11px] text-slate-500">
                      Buka SNP, sembunyikan rincian di dalam program
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      collapseAllKegiatan();
                      setCollapseMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-emerald-50 text-emerald-950"
                  >
                    <div className="font-medium">Tutup per Kode Kegiatan</div>
                    <div className="text-[11px] text-slate-500">
                      Tampilkan sampai kegiatan, sembunyikan barang
                    </div>
                  </button>

                  {hierarchy.length > 0 && (
                    <div className="mt-1 pt-1.5 border-t border-slate-100">
                      <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Buka / Tutup SNP Tertentu
                      </div>
                      <div className="max-h-48 overflow-y-auto px-1.5 space-y-0.5">
                        {hierarchy.map((snp) => {
                          const key = `snp_${snp.kode}`;
                          const isClosed = !!collapsedNodes[key];
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => toggleNode(key)}
                              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-slate-50 text-left"
                            >
                              <span className="truncate text-[11px] text-slate-700">
                                <span className="font-mono-num font-semibold text-blue-900 mr-1">
                                  {snp.kode}
                                </span>
                                {snp.nama}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                  isClosed
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-blue-100 text-blue-900'
                                }`}
                              >
                                {isClosed ? 'Tertutup' : 'Terbuka'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden md:flex'
          } flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 w-full md:w-auto`}
        >
          {role !== 'bendahara' && (
            <span className="text-[11px] text-slate-600 whitespace-nowrap">
              Mode {role === 'kepsek' ? 'Peninjauan Kepsek' : 'Baca-Saja Pengawas'}
            </span>
          )}
          {isLocked && role === 'bendahara' && (
            <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
              RKAS Disahkan (Terkunci)
            </span>
          )}
          {canEditAmounts && (
            <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
              <div className="relative">
                <button
                  type="button"
                  title="Reset / Hapus Kertas Kerja"
                  onClick={() => setResetMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {resetMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-50"
                      onClick={() => setResetMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute left-0 md:left-auto md:right-0 mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl z-[60] py-1.5 text-xs">
                      <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
                        Reset / Hapus Kertas Kerja
                      </div>
                    <button
                      type="button"
                      disabled={items.length === 0}
                      onClick={() => {
                        setResetMenuOpen(false);
                        setConfirmResetMode('RESET_VOLUMES');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-amber-50 text-slate-800 disabled:opacity-40"
                    >
                      <div className="font-medium">Reset Volume & Anggaran (0-kan)</div>
                      <div className="text-[11px] text-slate-500">
                        Pertahankan daftar barang, nol-kan seluruh volume 12 bulan
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={items.length === 0}
                      onClick={() => {
                        setResetMenuOpen(false);
                        setConfirmResetMode('CLEAR_ALL');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-red-50 text-red-700 disabled:opacity-40"
                    >
                      <div className="font-medium">Hapus Semua Rincian Kertas Kerja</div>
                      <div className="text-[11px] text-red-600/80">
                        Kosongkan seluruh {items.length} baris rincian anggaran
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMenuOpen(false);
                        setConfirmResetMode('RESTORE_TEMPLATE');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 text-blue-900 border-t border-slate-100 mt-1 pt-2"
                    >
                      <div className="font-medium">Muat Ulang Template Contoh</div>
                      <div className="text-[11px] text-slate-500">
                        Reset isi kertas kerja ke 7 contoh rincian SDN 2 Padasuka
                      </div>
                    </button>
                    </div>
                  </>
                )}
              </div>

              {onSaveToSheets && (
                <button
                  type="button"
                  disabled={savingToSheets}
                  onClick={async () => {
                    const res = await onSaveToSheets();
                    setWorksheetNotice(res.message);
                  }}
                  title="Simpan seluruh perubahan Kertas Kerja ke Google Sheets"
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {savingToSheets
                      ? 'Menyimpan...'
                      : hasUnsavedChanges
                      ? 'Simpan Sheet*'
                      : 'Simpan Sheet'}
                  </span>
                </button>
              )}

              {onOpenImportPdf && (
                <button
                  type="button"
                  title="Impor Kertas Kerja dari PDF Resmi ARKAS (Per Bulan)"
                  onClick={onOpenImportPdf}
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-cyan-800 bg-cyan-50 border border-cyan-300 rounded-md hover:bg-cyan-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Impor PDF</span>
                </button>
              )}

              <button
                type="button"
                title="Tambah Rincian Anggaran"
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-white bg-blue-900 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {onlyPrioritas && (
        <div className="px-4 py-1 bg-orange-100 border-b border-orange-300 text-[11px] text-orange-950 flex items-center justify-between gap-3 shrink-0">
          <span>
            Menampilkan khusus kegiatan <strong>Rekomendasi Prioritas PBD</strong> ({filteredItems.length} item)
          </span>
          <button
            type="button"
            onClick={() => setOnlyPrioritas(false)}
            className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-orange-300 text-orange-950 rounded hover:bg-orange-50"
          >
            Tampilkan Semua
          </button>
        </div>
      )}

      {activeCategoryLabel && (
        <div className="px-4 py-1 bg-blue-50 border-b border-blue-200 text-[11px] text-blue-900 flex items-center justify-between gap-3 shrink-0">
          <span>
            Kategori analisis: <strong>{activeCategoryLabel}</strong> ({filteredItems.length} item)
          </span>
          {onAnalysisCategoryFilterChange && (
            <button
              type="button"
              onClick={() => onAnalysisCategoryFilterChange('ALL')}
              className="px-2 py-0.5 text-[11px] font-medium bg-white border border-blue-200 rounded hover:bg-blue-100"
            >
              Tampilkan Semua
            </button>
          )}
        </div>
      )}

      {isLocked && realizationFilter !== 'ALL' && (
        <div
          className={`px-4 py-1 border-b text-[11px] flex items-center justify-between gap-3 shrink-0 ${
            realizationFilter === 'REALIZED'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <span>
            Menampilkan uraian yang{' '}
            <strong>
              {realizationFilter === 'REALIZED' ? 'sudah direalisasikan' : 'belum direalisasikan'}
            </strong>{' '}
            ({filteredItems.length} item)
          </span>
          <button
            type="button"
            onClick={() => setRealizationFilter('ALL')}
            className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-slate-300 text-slate-800 rounded hover:bg-slate-50"
          >
            Tampilkan Semua
          </button>
        </div>
      )}

      {/* Compact Monthly Budget Proportion Monitor */}
      {filteredItems.length > 0 && (
        <div className="px-4 py-1 bg-slate-50/80 border-b border-slate-200 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 leading-tight">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={toggleMonthlyMonitor}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900"
              >
                {showMonthlyMonitor ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>Proporsi Dana Bulanan</span>
              </button>
              {monitorMonth !== null && (() => {
                const detail = monthlyMonitor.rows[monitorMonth - 1];
                if (!detail) return null;
                return (
                  <span className="text-[11px] text-slate-600 font-mono-num">
                    <strong className={detail.tahap === 1 ? 'text-blue-900' : 'text-emerald-800'}>
                      {detail.namaBulan}:
                    </strong>{' '}
                    {formatRupiah(detail.total)} ({detail.activeItemCount} item)
                  </span>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-blue-900 inline-block" />
                <span>T1:</span>
                <strong className="font-mono-num text-blue-950">
                  {formatRupiah(monthlyMonitor.tahap1)}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-700 inline-block" />
                <span>T2:</span>
                <strong className="font-mono-num text-emerald-900">
                  {formatRupiah(monthlyMonitor.tahap2)}
                </strong>
              </span>
            </div>
          </div>

          {showMonthlyMonitor && (
            <div className="mt-1 grid grid-cols-6 sm:grid-cols-12 gap-1 items-end">
              {monthlyMonitor.rows.map((mRow) => {
                const pct =
                  monthlyMonitor.maxTotal > 0
                    ? (mRow.total / monthlyMonitor.maxTotal) * 100
                    : 0;
                const barHeight = mRow.total > 0 ? Math.max(2, Math.round(pct * 0.14)) : 1;
                const isSelected = monitorMonth === mRow.bulan;
                const shortAmt =
                  mRow.total >= 1000000
                    ? `${(mRow.total / 1000000).toFixed(1)}jt`
                    : mRow.total > 0
                    ? `${Math.round(mRow.total / 1000)}rb`
                    : '0';
                return (
                  <button
                    key={mRow.bulan}
                    type="button"
                    onClick={() =>
                      setMonitorMonth((prev) => (prev === mRow.bulan ? null : mRow.bulan))
                    }
                    title={`${mRow.namaBulan}: ${formatRupiah(mRow.total)} (${mRow.activeItemCount} item) — Klik untuk lihat detail`}
                    className={`group flex flex-col items-center px-0.5 py-0.5 rounded border transition-colors ${
                      isSelected
                        ? mRow.tahap === 1
                          ? 'bg-blue-50 border-blue-800'
                          : 'bg-emerald-50 border-emerald-700'
                        : 'border-transparent hover:bg-white hover:border-slate-200'
                    }`}
                  >
                    <div className="h-4 w-full flex items-end justify-center">
                      <div
                        className={`w-full max-w-[18px] rounded-t transition-all ${
                          mRow.total === 0
                            ? 'bg-slate-200'
                            : mRow.tahap === 1
                            ? 'bg-blue-900 group-hover:opacity-85'
                            : 'bg-emerald-700 group-hover:opacity-85'
                        }`}
                        style={{ height: `${barHeight}px` }}
                      />
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-1 leading-normal">
                      <span className="text-[10px] font-semibold text-slate-700">
                        {MONTH_SHORT[mRow.bulan - 1]}
                      </span>
                      <span className="text-[9px] font-mono-num text-slate-500 whitespace-nowrap">
                        {shortAmt}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {worksheetNotice && (
        <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{worksheetNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setWorksheetNotice(null)}
            className="text-[11px] underline hover:no-underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-12 bg-slate-50">
          <div className="max-w-md text-center bg-white border border-slate-200 rounded-xl p-8">
            <h3 className="text-base font-semibold text-slate-900">
              {items.length > 0 && isLocked && realizationFilter !== 'ALL'
                ? realizationFilter === 'REALIZED'
                  ? 'Belum Ada Uraian yang Direalisasikan'
                  : 'Seluruh Uraian Sudah Direalisasikan'
                : 'Belum Ada Rincian Belanja pada Kertas Kerja'}
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {items.length > 0 && isLocked && realizationFilter !== 'ALL'
                ? realizationFilter === 'REALIZED'
                  ? 'Belum ditemukan transaksi realisasi yang terhubung ke uraian anggaran pada filter saat ini.'
                  : 'Semua uraian anggaran pada filter saat ini sudah memiliki transaksi realisasi.'
                : 'Mulai menyusun RKAS 5 tingkat secara dinamis dengan memilih kegiatan resmi ARKAS 4 dan item katalog Barang/Jasa maupun Belanja Modal.'}
            </p>
            {items.length > 0 && isLocked && realizationFilter !== 'ALL' ? (
              <div className="mt-5 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setRealizationFilter('ALL')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors"
                >
                  Tampilkan Semua Uraian
                </button>
              </div>
            ) : (
              canEditAmounts && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Rincian Pertama</span>
                  </button>
                  {items.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmResetMode('RESTORE_TEMPLATE')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Muat Template Contoh</span>
                    </button>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      ) : (
        <>
        {/* Mobile Card View (< md, default) */}
        {mobileViewMode === 'CARD' && (
          <div className="md:hidden flex-1 overflow-y-auto bg-slate-50 p-3 space-y-3">
            {hierarchy.map((snp) => {
              const snpKey = `snp_${snp.kode}`;
              const snpCollapsed = !!collapsedNodes[snpKey];
              return (
                <section
                  key={`m-${snpKey}`}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleNode(snpKey)}
                    className="w-full px-3.5 py-2.5 bg-blue-900 text-white flex items-center justify-between gap-2 text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {snpCollapsed ? (
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono-num text-blue-200 leading-none">
                          SNP {snp.kode}
                        </div>
                        <div className="text-xs font-semibold truncate mt-0.5">{snp.nama}</div>
                      </div>
                    </div>
                    <div className="text-xs font-mono-num font-bold whitespace-nowrap shrink-0">
                      {formatRupiah(snp.tot)}
                    </div>
                  </button>

                  {!snpCollapsed && (
                    <div className="divide-y divide-slate-200">
                      {Array.from(snp.komponens.values())
                        .sort((a, b) => a.kode.localeCompare(b.kode))
                        .map((komp) =>
                          Array.from(komp.kegiatans.values())
                            .sort((a, b) => a.kode.localeCompare(b.kode))
                            .map((keg) => {
                              const kegKey = `keg_${keg.kode}`;
                              const kegCollapsed = !!collapsedNodes[kegKey];
                              const isKegPrioritas = keg.items.some(
                                (it) =>
                                  (it.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
                                  it.id.toLowerCase().includes('pbd_prio')
                              );
                              return (
                                <div key={`m-${kegKey}`} className="bg-white">
                                  <button
                                    type="button"
                                    onClick={() => toggleNode(kegKey)}
                                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left border-b border-slate-100 ${
                                      isKegPrioritas
                                        ? 'bg-orange-100/80 text-orange-950'
                                        : 'bg-emerald-50/90 text-emerald-950'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-mono-num text-[10px] font-bold opacity-80">
                                          {keg.kode}
                                        </span>
                                        {isKegPrioritas && (
                                          <span className="px-1 py-px text-[9px] font-bold uppercase bg-orange-600 text-white rounded">
                                            Prioritas
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] font-semibold leading-snug mt-0.5 line-clamp-2">
                                        {keg.uraian}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <span className="text-[11px] font-mono-num font-bold">
                                        {formatRupiah(keg.tot)}
                                      </span>
                                      {kegCollapsed ? (
                                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                                      )}
                                    </div>
                                  </button>

                                  {!kegCollapsed && (
                                    <div className="divide-y divide-slate-100">
                                      {keg.items.map((item) => {
                                        const spec = getRowSpec(item);
                                        const realizedLock = realizedItemLocks[item.id];
                                        const hasLockedMonths = Boolean(
                                          realizedLock && realizedLock.months.length > 0
                                        );
                                        const allMonthsLocked = Boolean(
                                          realizedLock && realizedLock.months.length >= 12
                                        );
                                        const activeMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(
                                          (m) => getMonthEffectiveVol(item.months[String(m)]) > 0
                                        );
                                        const totalVol = activeMonths.reduce(
                                          (acc, m) => acc + getMonthEffectiveVol(item.months[String(m)]),
                                          0
                                        );
                                        return (
                                          <div key={`m-item-${item.id}`} className="p-3 space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono-num text-slate-500">
                                                  <span>{item.kode_rekening}</span>
                                                  <span>·</span>
                                                  <span>{item.sumber_dana}</span>
                                                  {hasLockedMonths && (
                                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-px rounded bg-emerald-100 text-emerald-800 font-semibold font-sans">
                                                      <Lock className="w-2.5 h-2.5" />
                                                      Terealisasi
                                                    </span>
                                                  )}
                                                  {item.status_revisi === 'perlu_revisi' && (
                                                    <span className="px-1.5 py-px rounded bg-amber-100 text-amber-800 font-semibold font-sans">
                                                      Revisi
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="text-xs font-semibold text-slate-900 leading-snug mt-0.5">
                                                  {item.nama_barang}
                                                </div>
                                                <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                                                  {formatNumber(totalVol)} {spec.sat} × {formatRupiah(spec.cost)}
                                                </div>
                                              </div>
                                              <div className="text-right shrink-0">
                                                <div className="text-xs font-bold font-mono-num text-blue-950">
                                                  {formatRupiah(item.total_tahap_1 + item.total_tahap_2)}
                                                </div>
                                                <div className="text-[10px] font-mono-num text-slate-500 mt-0.5">
                                                  T1 {formatRupiah(item.total_tahap_1)}
                                                </div>
                                                <div className="text-[10px] font-mono-num text-slate-500">
                                                  T2 {formatRupiah(item.total_tahap_2)}
                                                </div>
                                              </div>
                                            </div>

                                            {activeMonths.length > 0 && (
                                              <div className="flex flex-wrap gap-1">
                                                {activeMonths.map((m) => {
                                                  const mLocked = Boolean(
                                                    realizedLock?.monthLocks?.[m]
                                                  );
                                                  return (
                                                    <span
                                                      key={m}
                                                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-medium ${
                                                        mLocked
                                                          ? 'bg-emerald-100 text-emerald-900'
                                                          : m <= 6
                                                          ? 'bg-blue-50 text-blue-900'
                                                          : 'bg-teal-50 text-teal-900'
                                                      }`}
                                                    >
                                                      {MONTH_SHORT[m - 1]}: {formatNumber(getMonthEffectiveVol(item.months[String(m)]))}
                                                    </span>
                                                  );
                                                })}
                                              </div>
                                            )}

                                            <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-100">
                                              {canEditAmounts && (
                                                <>
                                                  {!hasLockedMonths && (
                                                    <button
                                                      type="button"
                                                      onClick={() => openEditItemModal(item)}
                                                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200"
                                                    >
                                                      <Pencil className="w-3 h-3" />
                                                      <span>Edit</span>
                                                    </button>
                                                  )}
                                                  {!allMonthsLocked && (
                                                    <button
                                                      type="button"
                                                      onClick={() => onOpenQuickDistribute(item)}
                                                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-blue-900 bg-blue-50 rounded-md hover:bg-blue-100"
                                                    >
                                                      <CalendarRange className="w-3 h-3" />
                                                      <span>Bulan</span>
                                                    </button>
                                                  )}
                                                  <button
                                                    type="button"
                                                    onClick={() => openDuplicateItemModal(item)}
                                                    aria-label="Duplikat rincian"
                                                    className="inline-flex items-center justify-center h-7 w-7 text-emerald-800 bg-emerald-50 rounded-md hover:bg-emerald-100"
                                                  >
                                                    <Copy className="w-3.5 h-3.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => openNoteModal(item)}
                                                    aria-label="Catatan"
                                                    className="inline-flex items-center justify-center h-7 w-7 text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200"
                                                  >
                                                    <MessageSquareText className="w-3.5 h-3.5" />
                                                  </button>
                                                  {!hasLockedMonths && (
                                                    <button
                                                      type="button"
                                                      onClick={() => setDeleteConfirmItem(item)}
                                                      aria-label="Hapus rincian"
                                                      className="inline-flex items-center justify-center h-7 w-7 text-red-700 bg-red-50 rounded-md hover:bg-red-100"
                                                    >
                                                      <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                  )}
                                                </>
                                              )}
                                              {!canEditAmounts && (
                                                <button
                                                  type="button"
                                                  onClick={() => openNoteModal(item)}
                                                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium text-slate-700 bg-slate-100 rounded-md"
                                                >
                                                  <MessageSquareText className="w-3 h-3" />
                                                  <span>Catatan</span>
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                        )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {/* Horizontal & Vertical Scrollable RBK Matrix with Sticky Frozen Header & Left Columns */}
        <div
          className={`${
            mobileViewMode === 'TABLE' ? 'block' : 'hidden md:block'
          } flex-1 min-h-[60vh] md:min-h-[260px] overflow-auto rkas-scroll bg-white relative z-0`}
        >
          <table
            className="border-collapse table-fixed text-xs"
            style={{ width: `${tableWidthPx}px` }}
          >
            <colgroup>
              <col className="w-[155px]" />
              <col className="w-[275px]" />
              <col className="w-[125px]" />
              <col className="w-[68px]" />
              <col className="w-[84px]" />
              <col className="w-[108px]" />
              <col className="w-[115px]" />
              {visibleMonths.map((m) => (
                <col key={`col-${m}`} className="w-[58px]" />
              ))}
              <col className="w-[120px]" />
              <col className="w-[120px]" />
              <col className="w-[190px]" />
            </colgroup>
            <thead className="sticky top-0 z-30">
              {/* Row 1: Group Headers */}
              <tr className="bg-slate-900 text-white">
                <th
                  rowSpan={2}
                  className="lg:sticky lg:left-0 lg:z-40 bg-slate-900 px-3 py-2 text-left font-semibold border-r border-slate-700"
                >
                  Kode Program / Anggaran
                </th>
                <th
                  rowSpan={2}
                  className="lg:sticky lg:left-[155px] lg:z-40 bg-slate-900 px-3 py-2 text-left font-semibold border-r border-slate-700"
                >
                  Uraian Kegiatan / Rekening / Rincian Barang
                </th>
                <th
                  rowSpan={2}
                  className="lg:sticky lg:left-[430px] lg:z-40 bg-slate-900 px-3 py-2 text-right font-semibold border-r-2 border-slate-600 lg:shadow-[2px_0_6px_rgba(0,0,0,0.08)]"
                >
                  Total Tahunan
                </th>

                <th
                  colSpan={4}
                  className="bg-slate-800 text-white text-center py-1.5 font-semibold border-r border-slate-700"
                >
                  Ringkasan Volume, Satuan & Harga
                </th>

                {semesterScope !== 'SEM2' && (
                  <th
                    colSpan={6}
                    className="bg-blue-950 text-white text-center py-1.5 font-semibold border-r border-slate-700"
                  >
                    TAHAP 1 (VOL PER BULAN)
                  </th>
                )}
                {semesterScope !== 'SEM1' && (
                  <th
                    colSpan={6}
                    className="bg-emerald-950 text-white text-center py-1.5 font-semibold border-r border-slate-700"
                  >
                    TAHAP 2 (VOL PER BULAN)
                  </th>
                )}

                <th
                  rowSpan={2}
                  className="bg-slate-900 px-3 py-2 text-right font-semibold border-l border-slate-700"
                >
                  Total Tahap 1
                </th>
                <th
                  rowSpan={2}
                  className="bg-slate-900 px-3 py-2 text-right font-semibold border-l border-slate-700"
                >
                  Total Tahap 2
                </th>
                <th
                  rowSpan={2}
                  className="bg-slate-900 px-3 py-2 text-center font-semibold border-l border-slate-700"
                >
                  Aksi / Catatan
                </th>
              </tr>

              {/* Row 2: Total Vol, Sat, Cost, Jumlah + 12 Month Vol Inputs */}
              <tr className="bg-slate-100 text-slate-800 text-[11px] shadow-[0_1px_0_0_#cbd5e1]">
                <th
                  title="Total volume aktif sepanjang 12 bulan (Jan–Des)"
                  className="py-1.5 px-1.5 text-right font-semibold border-b border-r border-slate-300 bg-slate-100"
                >
                  Total Vol
                </th>
                <th className="py-1.5 px-1.5 text-center font-semibold border-b border-r border-slate-300 bg-slate-100">
                  Sat
                </th>
                <th className="py-1.5 px-2 text-right font-semibold border-b border-r border-slate-300 bg-slate-100">
                  Cost (Rp)
                </th>
                <th className="py-1.5 px-2 text-right font-semibold border-b border-r border-slate-300 bg-slate-200">
                  Jumlah (Rp)
                </th>

                {visibleMonths.map((m) => (
                  <th
                    key={m}
                    title={`Volume ${MONTH_NAMES[m - 1]}`}
                    className={`py-1.5 px-1 text-center font-semibold border-b border-r border-slate-300 ${
                      m <= 6 ? 'bg-blue-50 text-blue-950' : 'bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    {MONTH_SHORT[m - 1]}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {hierarchy.map((snp) => {
                const snpKey = `snp_${snp.kode}`;
                const snpCollapsed = !!collapsedNodes[snpKey];
                return (
                  <React.Fragment key={snpKey}>
                    {/* LEVEL 1: SNP / Program */}
                    <tr className="bg-blue-900 font-semibold text-white">
                      <td className="lg:sticky lg:left-0 lg:z-20 bg-blue-900 px-3 py-2 font-mono-num border-r border-blue-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleNode(snpKey)}
                          className="inline-flex items-center gap-1.5 text-white hover:text-blue-200 transition-colors"
                        >
                          {snpCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{snp.kode}</span>
                        </button>
                      </td>
                      <td
                        onClick={() => toggleNode(snpKey)}
                        title={snpCollapsed ? 'Klik untuk membuka SNP ini' : 'Klik untuk menutup SNP ini'}
                        className="lg:sticky lg:left-[155px] lg:z-20 bg-blue-900 px-3 py-2 border-r border-blue-800 cursor-pointer hover:bg-blue-800 transition-colors"
                      >
                        <span>SNP: {snp.nama}</span>
                        {snpCollapsed && (
                          <span className="ml-2 text-[10px] font-normal text-blue-200">
                            ({snp.komponens.size} program)
                          </span>
                        )}
                      </td>
                      <td className="lg:sticky lg:left-[430px] lg:z-20 bg-blue-900 px-3 py-2 text-right font-mono-num border-r-2 border-blue-800">
                        {formatRupiah(snp.tot)}
                      </td>
                      <td colSpan={totalColSpanMatrix} className="bg-blue-900" />
                      <td className="px-3 py-2 text-right font-mono-num border-l border-blue-800">
                        {formatRupiah(snp.t1)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num border-l border-blue-800">
                        {formatRupiah(snp.t2)}
                      </td>
                      <td className="px-3 py-2 border-l border-blue-800" />
                    </tr>

                    {!snpCollapsed &&
                      Array.from(snp.komponens.values())
                        .sort((a, b) => a.kode.localeCompare(b.kode))
                        .map((komp) => {
                          const kompKey = `komp_${komp.kode}`;
                          const kompCollapsed = !!collapsedNodes[kompKey];
                          return (
                            <React.Fragment key={kompKey}>
                              {/* LEVEL 2: Sub-Program / Komponen */}
                              <tr className="bg-blue-200 font-semibold text-slate-900">
                                <td className="lg:sticky lg:left-0 lg:z-20 bg-blue-200 px-3 py-1.5 pl-6 font-mono-num border-r border-blue-300 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => toggleNode(kompKey)}
                                    className="inline-flex items-center gap-1 text-slate-900 hover:text-blue-900 transition-colors"
                                  >
                                    {kompCollapsed ? (
                                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    <span>{komp.kode}</span>
                                  </button>
                                </td>
                                <td
                                  onClick={() => toggleNode(kompKey)}
                                  title={kompCollapsed ? 'Klik untuk membuka program ini' : 'Klik untuk menutup program ini'}
                                  className="lg:sticky lg:left-[155px] lg:z-20 bg-blue-200 px-3 py-1.5 border-r border-blue-300 cursor-pointer hover:bg-blue-300/70 transition-colors"
                                >
                                  <span>{komp.nama}</span>
                                  {kompCollapsed && (
                                    <span className="ml-2 text-[10px] font-normal text-slate-600">
                                      ({komp.kegiatans.size} kegiatan)
                                    </span>
                                  )}
                                </td>
                                <td className="lg:sticky lg:left-[430px] lg:z-20 bg-blue-200 px-3 py-1.5 text-right font-mono-num border-r-2 border-blue-300">
                                  {formatRupiah(komp.tot)}
                                </td>
                                <td colSpan={totalColSpanMatrix} className="bg-blue-200" />
                                <td className="px-3 py-1.5 text-right font-mono-num border-l border-blue-300">
                                  {formatRupiah(komp.t1)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono-num border-l border-blue-300">
                                  {formatRupiah(komp.t2)}
                                </td>
                                <td className="px-3 py-1.5 border-l border-blue-300" />
                              </tr>

                              {!kompCollapsed &&
                                Array.from(komp.kegiatans.values())
                                  .sort((a, b) => a.kode.localeCompare(b.kode))
                                  .map((keg) => {
                                    const kegKey = `keg_${keg.kode}`;
                                    const kegCollapsed = !!collapsedNodes[kegKey];
                                    const isKegPrioritas = keg.items.some(
                                      (it) =>
                                        (it.uraian_custom || '').toLowerCase().includes('[pbd prioritas]') ||
                                        it.id.toLowerCase().includes('pbd_prio')
                                    );
                                    const kegBg = isKegPrioritas ? 'bg-orange-200' : 'bg-emerald-100';
                                    const kegText = isKegPrioritas ? 'text-orange-950' : 'text-emerald-950';
                                    const kegBorder = isKegPrioritas ? 'border-orange-300' : 'border-emerald-200';
                                    return (
                                      <React.Fragment key={kegKey}>
                                        {/* LEVEL 3: Kegiatan */}
                                        <tr className={`${kegBg} font-medium ${kegText}`}>
                                          <td
                                            className={`lg:sticky lg:left-0 lg:z-20 ${kegBg} px-3 py-1.5 pl-8 font-mono-num border-r ${kegBorder} overflow-hidden ${
                                              isKegPrioritas ? 'border-l-4 border-l-orange-600' : ''
                                            }`}
                                          >
                                            <button
                                              type="button"
                                              onClick={() => toggleNode(kegKey)}
                                              className={`inline-flex items-center gap-1 ${kegText} ${
                                                isKegPrioritas ? 'hover:text-orange-800' : 'hover:text-emerald-700'
                                              } transition-colors`}
                                            >
                                              {kegCollapsed ? (
                                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                              ) : (
                                                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                              )}
                                              <span>{keg.kode}</span>
                                              <span
                                                className={`text-[11px] ${
                                                  isKegPrioritas ? 'text-orange-900' : 'text-emerald-800'
                                                }`}
                                              >
                                                ({keg.kodePenggunaan})
                                              </span>
                                            </button>
                                          </td>
                                          <td
                                            onClick={() => toggleNode(kegKey)}
                                            title={kegCollapsed ? 'Klik untuk membuka kegiatan ini' : 'Klik untuk menutup kegiatan ini'}
                                            className={`lg:sticky lg:left-[155px] lg:z-20 ${kegBg} px-3 py-1.5 border-r ${kegBorder} cursor-pointer hover:brightness-95 transition`}
                                          >
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <span>{keg.uraian}</span>
                                              {kegCollapsed && (
                                                <span className="text-[10px] font-normal opacity-75">
                                                  ({keg.items.length} rincian)
                                                </span>
                                              )}
                                              {isKegPrioritas && (
                                                <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase bg-orange-600 text-white rounded shrink-0">
                                                  Prioritas PBD
                                                </span>
                                              )}
                                            </div>
                                          </td>
                                          <td className={`lg:sticky lg:left-[430px] lg:z-20 ${kegBg} px-3 py-1.5 text-right font-mono-num border-r-2 ${kegBorder}`}>
                                            {formatRupiah(keg.tot)}
                                          </td>
                                          <td colSpan={totalColSpanMatrix} className={kegBg} />
                                          <td className={`px-3 py-1.5 text-right font-mono-num border-l ${kegBorder}`}>
                                            {formatRupiah(keg.t1)}
                                          </td>
                                          <td className={`px-3 py-1.5 text-right font-mono-num border-l ${kegBorder}`}>
                                            {formatRupiah(keg.t2)}
                                          </td>
                                          <td className={`px-2 py-1 border-l ${kegBorder}`}>
                                            {canEditAmounts && (() => {
                                              const lockedInKegCount = keg.items.filter((it) =>
                                                Boolean(realizedItemLocks[it.id])
                                              ).length;
                                              const allLockedInKeg =
                                                keg.items.length > 0 &&
                                                lockedInKegCount === keg.items.length;
                                              return (
                                                <div className="flex items-center justify-center gap-1">
                                                  <button
                                                    type="button"
                                                    disabled={allLockedInKeg}
                                                    title={
                                                      allLockedInKeg
                                                        ? 'Semua rincian pada kegiatan ini sudah masuk Riwayat Transaksi dan terkunci'
                                                        : lockedInKegCount > 0
                                                        ? `Edit / Pindahkan Kegiatan (hanya memindahkan ${
                                                            keg.items.length - lockedInKegCount
                                                          } rincian yang belum terealisasi)`
                                                        : 'Edit / Pindahkan Kegiatan untuk semua rincian di kelompok ini'
                                                    }
                                                    onClick={() => openEditKegiatanGroupModal(keg.items)}
                                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-900 bg-white/90 border ${
                                                      isKegPrioritas ? 'border-orange-300' : 'border-emerald-300/80'
                                                    } hover:bg-white rounded transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed`}
                                                  >
                                                    {allLockedInKeg ? (
                                                      <Lock className="w-3 h-3" />
                                                    ) : (
                                                      <Pencil className="w-3 h-3" />
                                                    )}
                                                    <span>Edit</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    title="Tambah Barjas atau Belanja Modal pada Kegiatan ini"
                                                    onClick={() => openDuplicateKegiatanGroupModal(keg.items)}
                                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium ${
                                                      isKegPrioritas ? 'text-orange-950 border-orange-300' : 'text-emerald-900 border-emerald-300/80'
                                                    } bg-white/90 border hover:bg-white rounded transition-colors whitespace-nowrap`}
                                                  >
                                                    <Plus className="w-3 h-3" />
                                                    <span>Barjas/Modal</span>
                                                  </button>
                                                </div>
                                              );
                                            })()}
                                          </td>
                                        </tr>

                                        {!kegCollapsed &&
                                          Array.from(keg.rekenings.values())
                                            .sort((a, b) =>
                                              a.kodeAnggaran.localeCompare(b.kodeAnggaran)
                                            )
                                            .map((rek) => (
                                              <React.Fragment key={rek.kodeAnggaran}>
                                                {/* LEVEL 4: Header Rekening / Kode Anggaran */}
                                                <tr className="bg-slate-200 text-slate-900 font-medium">
                                                  <td className="lg:sticky lg:left-0 lg:z-20 bg-slate-200 px-3 py-1.5 pl-10 font-mono-num text-[11px] border-r border-slate-300 overflow-hidden truncate">
                                                    {rek.kodeRekening}
                                                  </td>
                                                  <td className="lg:sticky lg:left-[155px] lg:z-20 bg-slate-200 px-3 py-1.5 text-[11px] border-r border-slate-300">
                                                    <span className="font-mono-num text-slate-600 mr-1.5">
                                                      {rek.kodeAnggaran}
                                                    </span>
                                                    — {rek.namaRekening}
                                                  </td>
                                                  <td className="lg:sticky lg:left-[430px] lg:z-20 bg-slate-200 px-3 py-1.5 text-right font-mono-num border-r-2 border-slate-300">
                                                    {formatRupiah(rek.tot)}
                                                  </td>
                                                  <td colSpan={totalColSpanMatrix} className="bg-slate-200" />
                                                  <td className="px-3 py-1.5 text-right font-mono-num border-l border-slate-300">
                                                    {formatRupiah(rek.t1)}
                                                  </td>
                                                  <td className="px-3 py-1.5 text-right font-mono-num border-l border-slate-300">
                                                    {formatRupiah(rek.t2)}
                                                  </td>
                                                  <td className="px-3 py-1.5 border-l border-slate-300" />
                                                </tr>

                                                {/* LEVEL 5: Rincian Barang / Jasa */}
                                                {rek.items.map((item) => {
                                                  const needsRevision =
                                                    item.status_revisi === 'perlu_revisi';
                                                  const realizedLock = realizedItemLocks[item.id];
                                                  const hasLockedMonths = Boolean(
                                                    realizedLock && realizedLock.months.length > 0
                                                  );
                                                  const allMonthsLocked = Boolean(
                                                    realizedLock && realizedLock.months.length >= 12
                                                  );
                                                  const canEditSpec = canEditAmounts && !hasLockedMonths;
                                                  const lockTooltip = formatRealizedLockTooltip(realizedLock);
                                                  const isPrioritas =
                                                    (item.uraian_custom || '')
                                                      .toLowerCase()
                                                      .includes('[pbd prioritas]') ||
                                                    item.id.toLowerCase().includes('pbd_prio');
                                                  const rowBg = needsRevision
                                                    ? 'bg-amber-50'
                                                    : isPrioritas
                                                    ? 'bg-orange-100/80'
                                                    : allMonthsLocked
                                                    ? 'bg-slate-50/90'
                                                    : 'bg-white';
                                                  const stickyBg = needsRevision
                                                    ? 'bg-amber-50'
                                                    : isPrioritas
                                                    ? 'bg-orange-100'
                                                    : allMonthsLocked
                                                    ? 'bg-slate-50'
                                                    : 'bg-white';
                                                  const spec = getRowSpec(item);
                                                  const checkedCount = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(
                                                    (m) => getMonthEffectiveVol(item.months[String(m)]) > 0
                                                  ).length;

                                                  return (
                                                    <tr
                                                      key={item.id}
                                                      className={`${
                                                        isPrioritas
                                                          ? 'hover:bg-orange-100'
                                                          : 'hover:bg-slate-50/80'
                                                      } ${rowBg}`}
                                                    >
                                                      <td
                                                        className={`lg:sticky lg:left-0 lg:z-20 px-3 py-2 pl-11 font-mono-num text-[11px] ${
                                                          isPrioritas
                                                            ? 'text-orange-950 border-l-4 border-l-orange-600 border-r-orange-200'
                                                            : 'text-slate-500 border-r-slate-200'
                                                        } border-r overflow-hidden ${stickyBg}`}
                                                      >
                                                        <div className="truncate">{item.barang_id}</div>
                                                        <div
                                                          className={`text-[10px] truncate ${
                                                            isPrioritas ? 'text-orange-800 font-medium' : 'text-slate-400'
                                                          }`}
                                                        >
                                                          {item.sumber_dana}
                                                        </div>
                                                      </td>
                                                      <td
                                                        className={`lg:sticky lg:left-[155px] lg:z-20 px-3 py-2 border-r ${
                                                          isPrioritas ? 'border-orange-200' : 'border-slate-200'
                                                        } ${stickyBg}`}
                                                      >
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                          <span
                                                            className={`text-xs ${
                                                              isPrioritas
                                                                ? 'font-semibold text-orange-950'
                                                                : 'font-medium text-slate-900'
                                                            }`}
                                                          >
                                                            {item.nama_barang}
                                                          </span>
                                                          {hasLockedMonths && realizedLock && (
                                                            <span
                                                              title={lockTooltip}
                                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-semibold bg-slate-200/90 text-slate-700 border border-slate-300 rounded shrink-0"
                                                            >
                                                              <Lock className="w-2.5 h-2.5" />
                                                              <span>
                                                                Terkunci: {formatLockedMonthsLabel(realizedLock.months)}
                                                              </span>
                                                            </span>
                                                          )}
                                                          {isPrioritas && (
                                                            <span className="inline-block px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide bg-orange-600 text-white rounded shrink-0">
                                                              Prioritas
                                                            </span>
                                                          )}
                                                        </div>
                                                        {item.uraian_custom && (
                                                          <div
                                                            className={`text-[11px] mt-0.5 ${
                                                              isPrioritas ? 'text-orange-900/90' : 'text-slate-500'
                                                            }`}
                                                          >
                                                            Catatan: {item.uraian_custom}
                                                          </div>
                                                        )}
                                                        {item.catatan_revisi && (
                                                          <div
                                                            className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium ${
                                                              item.status_revisi === 'disetujui'
                                                                ? 'text-emerald-800'
                                                                : 'text-amber-800'
                                                            }`}
                                                          >
                                                            {item.status_revisi === 'disetujui' ? (
                                                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                            ) : (
                                                              <MessageSquareWarning className="w-3.5 h-3.5 shrink-0" />
                                                            )}
                                                            <span>
                                                              {item.status_revisi === 'disetujui'
                                                                ? `Disetujui Kepsek: ${item.catatan_revisi}`
                                                                : `Revisi Kepsek: ${item.catatan_revisi}`}
                                                            </span>
                                                          </div>
                                                        )}
                                                      </td>
                                                      <td
                                                        className={`lg:sticky lg:left-[430px] lg:z-20 px-3 py-2 text-right font-mono-num font-semibold ${
                                                          isPrioritas
                                                            ? 'text-orange-950 border-orange-300'
                                                            : 'text-slate-900 border-slate-300'
                                                        } border-r-2 lg:shadow-[2px_0_6px_rgba(0,0,0,0.04)] ${stickyBg}`}
                                                      >
                                                        <div>{formatRupiah(item.total_tahunan)}</div>
                                                        <div
                                                          className={`text-[10px] font-normal ${
                                                            isPrioritas ? 'text-orange-800' : 'text-slate-400'
                                                          }`}
                                                        >
                                                          {checkedCount} bln aktif
                                                        </div>
                                                      </td>

                                                      {/* Ringkasan 4 Kolom: Total Vol | Sat | Cost | Jumlah */}
                                                      <td
                                                        className={`px-2 py-1 text-right font-mono-num text-[11px] border-r ${
                                                          isPrioritas
                                                            ? 'border-orange-200 bg-orange-100/90'
                                                            : 'border-slate-200 bg-slate-50/60'
                                                        } ${
                                                          spec.totalVol > 0
                                                            ? isPrioritas
                                                              ? 'font-semibold text-orange-950'
                                                              : 'font-semibold text-slate-900'
                                                            : 'text-slate-400'
                                                        }`}
                                                        title="Akumulasi volume dari Januari hingga Desember"
                                                      >
                                                        {formatNumber(spec.totalVol)}
                                                      </td>
                                                      <td className="p-1 border-r border-slate-200">
                                                        <input
                                                          data-rkas-cell="1"
                                                          type="text"
                                                          disabled={!canEditSpec}
                                                          title={
                                                            hasLockedMonths
                                                              ? 'Satuan terkunci karena ada bulan terealisasi. Volume bulan yang belum terealisasi tetap bisa diubah.'
                                                              : undefined
                                                          }
                                                          value={spec.sat}
                                                          placeholder="Satuan"
                                                          onKeyDown={handleCellKeyDown}
                                                          onChange={(e) =>
                                                            handleSpecFieldChange(
                                                              item,
                                                              'sat',
                                                              e.target.value
                                                            )
                                                          }
                                                          onBlur={(e) =>
                                                            handleSpecFieldChange(
                                                              item,
                                                              'sat',
                                                              e.target.value,
                                                              true
                                                            )
                                                          }
                                                          className="w-full h-7 px-1 text-center text-[11px] bg-transparent rounded hover:bg-slate-100 focus:bg-blue-50 focus:outline-none focus:ring-1 focus:ring-blue-800 disabled:text-slate-500 disabled:cursor-not-allowed"
                                                        />
                                                      </td>
                                                      <td className="p-1 border-r border-slate-200">
                                                        <input
                                                          data-rkas-cell="1"
                                                          type="number"
                                                          min={0}
                                                          disabled={!canEditSpec}
                                                          title={
                                                            hasLockedMonths
                                                              ? 'Harga satuan terkunci karena ada bulan terealisasi. Volume bulan yang belum terealisasi tetap bisa diubah.'
                                                              : undefined
                                                          }
                                                          value={spec.cost || ''}
                                                          placeholder="0"
                                                          onKeyDown={handleCellKeyDown}
                                                          onChange={(e) =>
                                                            handleSpecFieldChange(
                                                              item,
                                                              'cost',
                                                              e.target.value
                                                            )
                                                          }
                                                          onBlur={(e) =>
                                                            handleSpecFieldChange(
                                                              item,
                                                              'cost',
                                                              e.target.value,
                                                              true
                                                            )
                                                          }
                                                          className="w-full h-7 px-1.5 text-right font-mono-num text-[11px] bg-transparent rounded hover:bg-slate-100 focus:bg-blue-50 focus:outline-none focus:ring-1 focus:ring-blue-800 disabled:text-slate-600 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                                        />
                                                      </td>
                                                      <td
                                                        className={`px-2 py-1 text-right font-mono-num text-[11px] border-r border-slate-300 bg-slate-50/70 ${
                                                          item.total_tahunan > 0
                                                            ? 'font-medium text-slate-900'
                                                            : 'text-slate-400'
                                                        }`}
                                                        title="Total nilai anggaran 12 bulan (Total Vol × Cost)"
                                                      >
                                                        {formatRupiah(item.total_tahunan)}
                                                      </td>

                                                      {/* 12-Month Vol Inputs (Jan–Des) */}
                                                      {visibleMonths.map((m) => {
                                                        const entry = item.months[String(m)];
                                                        const monthVol = getMonthEffectiveVol(entry);
                                                        const monthCost =
                                                          entry?.cost_rp && entry.cost_rp > 0
                                                            ? entry.cost_rp
                                                            : spec.cost;
                                                        const hasMultiFactor =
                                                          !!entry &&
                                                          (entry.vol_2 > 0 || entry.vol_3 > 0);
                                                        const breakdownNote = hasMultiFactor
                                                          ? ` (${[entry.vol_1, entry.vol_2, entry.vol_3]
                                                              .filter((v) => v > 0)
                                                              .join(' × ')})`
                                                          : '';

                                                        const monthLock = realizedLock?.monthLocks?.[m];
                                                        const isMonthLocked = Boolean(monthLock);
                                                        const canEditMonth = canEditAmounts && !isMonthLocked;
                                                        const monthLockTooltip = formatMonthLockTooltip(m, monthLock);

                                                        return (
                                                          <td
                                                            key={m}
                                                            className={`p-1 border-r relative ${
                                                              isPrioritas ? 'border-orange-200' : 'border-slate-200'
                                                            } ${
                                                              isMonthLocked
                                                                ? 'bg-slate-200/75'
                                                                : monthVol > 0
                                                                ? isPrioritas
                                                                  ? 'bg-orange-200/75'
                                                                  : m <= 6
                                                                  ? 'bg-blue-50/60'
                                                                  : 'bg-emerald-50/60'
                                                                : ''
                                                            }`}
                                                          >
                                                            {isMonthLocked && (
                                                              <Lock
                                                                className="w-2.5 h-2.5 text-slate-500 absolute top-1 left-1 pointer-events-none"
                                                                aria-hidden="true"
                                                              />
                                                            )}
                                                            <input
                                                              data-rkas-cell="1"
                                                              type="number"
                                                              min={0}
                                                              step="any"
                                                              disabled={!canEditMonth}
                                                              value={monthVol || ''}
                                                              placeholder="0"
                                                              onKeyDown={handleCellKeyDown}
                                                              onChange={(e) =>
                                                                handleMonthVolChange(
                                                                  item,
                                                                  m,
                                                                  e.target.value
                                                                )
                                                              }
                                                              onBlur={(e) =>
                                                                handleMonthVolChange(
                                                                  item,
                                                                  m,
                                                                  e.target.value,
                                                                  true
                                                                )
                                                              }
                                                              aria-label={`${item.nama_barang} volume bulan ${MONTH_NAMES[m - 1]}${isMonthLocked ? ' (terkunci)' : ''}`}
                                                              title={
                                                                isMonthLocked
                                                                  ? monthLockTooltip
                                                                  : `${MONTH_NAMES[m - 1]}: ${
                                                                      monthVol > 0
                                                                        ? `${formatNumber(monthVol)}${breakdownNote} ${spec.sat} = ${formatRupiah(
                                                                            entry?.jumlah_rp ||
                                                                              Math.round(monthVol * monthCost)
                                                                          )}`
                                                                        : '0 (Tidak dianggarkan)'
                                                                    }`
                                                              }
                                                              className={`w-full h-7 ${isMonthLocked ? 'pl-3 pr-1' : 'px-1'} text-right font-mono-num text-[11px] bg-transparent rounded hover:bg-white/80 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800 disabled:text-slate-600 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                                                                monthVol > 0
                                                                  ? 'font-semibold text-slate-900'
                                                                  : 'text-slate-400'
                                                              }`}
                                                            />
                                                          </td>
                                                        );
                                                      })}

                                                      <td className="px-3 py-2 text-right font-mono-num text-slate-800 border-l border-slate-200">
                                                        {formatRupiah(item.total_tahap_1)}
                                                      </td>
                                                      <td className="px-3 py-2 text-right font-mono-num text-slate-800 border-l border-slate-200">
                                                        {formatRupiah(item.total_tahap_2)}
                                                      </td>
                                                      <td className="px-2 py-1.5 border-l border-slate-200">
                                                        <div className="flex items-center justify-center gap-1">
                                                          {canEditAmounts && (
                                                            <>
                                                              {!hasLockedMonths && (
                                                                <button
                                                                  type="button"
                                                                  title="Edit Kegiatan & Rincian"
                                                                  onClick={() => openEditItemModal(item)}
                                                                  className="p-1.5 text-slate-700 hover:text-blue-900 hover:bg-blue-50 rounded transition-colors"
                                                                >
                                                                  <Pencil className="w-3.5 h-3.5" />
                                                                </button>
                                                              )}
                                                              <button
                                                                type="button"
                                                                title="Duplikat / Tambah Barjas atau Modal pada Kegiatan yang Sama"
                                                                onClick={() => openDuplicateItemModal(item)}
                                                                className="p-1.5 text-emerald-800 hover:bg-emerald-50 rounded transition-colors"
                                                              >
                                                                <Copy className="w-3.5 h-3.5" />
                                                              </button>
                                                              {!allMonthsLocked && (
                                                                <button
                                                                  type="button"
                                                                  title={
                                                                    hasLockedMonths
                                                                      ? 'Distribusi Cepat ke Bulan yang Belum Terealisasi'
                                                                      : 'Distribusi Cepat ke Bulan Lain'
                                                                  }
                                                                  onClick={() =>
                                                                    onOpenQuickDistribute(item)
                                                                  }
                                                                  className="p-1.5 text-blue-900 hover:bg-blue-50 rounded transition-colors"
                                                                >
                                                                  <CalendarRange className="w-3.5 h-3.5" />
                                                                </button>
                                                              )}
                                                              <button
                                                                type="button"
                                                                title={
                                                                  item.status_revisi === 'perlu_revisi'
                                                                    ? 'Ada Catatan Revisi Kepsek — klik untuk lihat/kelola'
                                                                    : item.uraian_custom
                                                                    ? `Catatan: ${item.uraian_custom}`
                                                                    : 'Tambah / Lihat Catatan'
                                                                }
                                                                onClick={() => openNoteModal(item)}
                                                                className={`p-1.5 rounded transition-colors ${
                                                                  item.status_revisi === 'perlu_revisi'
                                                                    ? 'text-amber-800 bg-amber-100 hover:bg-amber-200'
                                                                    : item.status_revisi === 'disetujui'
                                                                    ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                                                                    : item.uraian_custom || item.catatan_revisi
                                                                    ? 'text-blue-900 bg-blue-50 hover:bg-blue-100'
                                                                    : 'text-slate-600 hover:bg-slate-100'
                                                                }`}
                                                              >
                                                                <MessageSquareText className="w-3.5 h-3.5" />
                                                              </button>
                                                              {hasLockedMonths ? (
                                                                <span
                                                                  title={lockTooltip}
                                                                  className="p-1.5 text-slate-400 cursor-not-allowed"
                                                                >
                                                                  <Lock className="w-3.5 h-3.5" />
                                                                </span>
                                                              ) : (
                                                                <button
                                                                  type="button"
                                                                  title="Hapus Rincian"
                                                                  onClick={() => setDeleteConfirmItem(item)}
                                                                  className="p-1.5 text-red-700 hover:bg-red-50 rounded transition-colors"
                                                                >
                                                                  <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                              )}
                                                            </>
                                                          )}
                                                          {canReviewRevision && (
                                                            <button
                                                              type="button"
                                                              onClick={() => openNoteModal(item)}
                                                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border rounded transition-colors whitespace-nowrap ${
                                                                item.status_revisi === 'perlu_revisi'
                                                                  ? 'text-amber-900 bg-amber-50 border-amber-300 hover:bg-amber-100'
                                                                  : item.status_revisi === 'disetujui'
                                                                  ? 'text-emerald-900 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                                                                  : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
                                                              }`}
                                                            >
                                                              <MessageSquareText className="w-3.5 h-3.5" />
                                                              <span>
                                                                {item.status_revisi === 'perlu_revisi'
                                                                  ? 'Revisi'
                                                                  : item.status_revisi === 'disetujui'
                                                                  ? 'Disetujui'
                                                                  : 'Catatan / Revisi'}
                                                              </span>
                                                            </button>
                                                          )}
                                                          {(role === 'pengawas' || (role === 'bendahara' && isLocked)) && (
                                                            item.catatan_revisi || item.uraian_custom ? (
                                                              <button
                                                                type="button"
                                                                onClick={() => openNoteModal(item)}
                                                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap"
                                                              >
                                                                <MessageSquareText className="w-3.5 h-3.5" />
                                                                <span>Lihat Catatan</span>
                                                              </button>
                                                            ) : (
                                                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                                                {isLocked ? 'Terkunci' : 'Baca-Saja'}
                                                              </span>
                                                            )
                                                          )}
                                                        </div>
                                                      </td>
                                                    </tr>
                                                  );
                                                })}
                                              </React.Fragment>
                                            ))}
                                      </React.Fragment>
                                    );
                                  })}
                            </React.Fragment>
                          );
                        })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      {/* Confirmation Dialog for Reset / Clear Worksheet */}
      {confirmResetMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  confirmResetMode === 'RESTORE_TEMPLATE'
                    ? 'bg-blue-50 text-blue-900'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {confirmResetMode === 'RESTORE_TEMPLATE' ? (
                  <RotateCcw className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {confirmResetMode === 'RESET_VOLUMES' &&
                    'Reset Volume & Anggaran 12 Bulan?'}
                  {confirmResetMode === 'CLEAR_ALL' &&
                    'Hapus Semua Rincian Kertas Kerja?'}
                  {confirmResetMode === 'RESTORE_TEMPLATE' &&
                    'Muat Ulang Template Contoh Kertas Kerja?'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {confirmResetMode === 'RESET_VOLUMES' &&
                    `Seluruh nilai volume (Vol 1, Vol 2, Vol 3) yang belum terealisasi akan dikembalikan ke 0.${
                      realizedLockedCount > 0
                        ? ` Volume bulan yang sudah masuk Riwayat Transaksi pada ${realizedLockedCount} uraian barang tetap terkunci dan tidak berubah.`
                        : ' Daftar kegiatan dan barang/jasa tetap dipertahankan.'
                    }`}
                  {confirmResetMode === 'CLEAR_ALL' &&
                    `Seluruh baris dan volume yang belum terealisasi akan dihapus permanen.${
                      realizedLockedCount > 0
                        ? ` Volume bulan yang sudah masuk Riwayat Transaksi pada ${realizedLockedCount} uraian barang tetap dipertahankan.`
                        : ' Profil sekolah, pagu penerimaan, dan katalog referensi tetap aman.'
                    }`}
                  {confirmResetMode === 'RESTORE_TEMPLATE' &&
                    (realizedLockedCount > 0
                      ? `Tidak dapat memuat ulang template contoh karena terdapat volume bulan terealisasi pada ${realizedLockedCount} uraian barang. Hapus transaksi terkait terlebih dahulu jika ingin mengganti seluruh isi kertas kerja.`
                      : `Kertas kerja saat ini (${items.length} baris) akan digantikan dengan 7 contoh rincian anggaran BOSP Reguler SD Negeri 2 Padasuka TA 2027.`)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={processingReset}
                onClick={() => setConfirmResetMode(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  processingReset ||
                  (confirmResetMode === 'RESTORE_TEMPLATE' && realizedLockedCount > 0)
                }
                onClick={handleConfirmReset}
                className={`px-4 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 ${
                  confirmResetMode === 'RESTORE_TEMPLATE'
                    ? 'bg-blue-900 hover:bg-blue-800'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {processingReset
                  ? 'Memproses...'
                  : confirmResetMode === 'CLEAR_ALL'
                  ? 'Ya, Hapus Semua'
                  : confirmResetMode === 'RESET_VOLUMES'
                  ? 'Ya, Reset ke 0'
                  : 'Ya, Muat Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Kegiatan & Rincian */}
      {editModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editModal.mode === 'group'
                    ? `Edit / Pindahkan Kegiatan (${editModal.items.length} Rincian)`
                    : 'Edit Kegiatan & Rincian Anggaran'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editModal.mode === 'group'
                    ? `Saat ini: ${editModal.sourceKegiatan.kode_kegiatan} — ${editModal.sourceKegiatan.uraian_kegiatan}`
                    : `${editModal.item.nama_barang} (${editModal.item.kode_rekening})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Kegiatan Picker */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Pilih Kegiatan ARKAS Tujuan
                  </label>
                  <span className="text-[11px] text-slate-500 font-mono-num">
                    {filteredEditKegiatanList.length} kegiatan tersedia
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="relative sm:col-span-2">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={editKegiatanSearch}
                      onChange={(e) => setEditKegiatanSearch(e.target.value)}
                      placeholder="Cari kode atau uraian kegiatan..."
                      className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>
                  <select
                    value={editKegiatanSnpFilter}
                    onChange={(e) => setEditKegiatanSnpFilter(e.target.value)}
                    className="h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                  >
                    <option value="ALL">Semua SNP</option>
                    {snpOptions.map((s) => (
                      <option key={s.kode} value={s.kode}>
                        {s.kode} {s.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredEditKegiatanList.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Tidak ada kegiatan yang cocok dengan filter pencarian.
                    </div>
                  ) : (
                    filteredEditKegiatanList.slice(0, 120).map((keg) => {
                      const isSelected =
                        editSelectedKegiatan?.kode_kegiatan === keg.kode_kegiatan &&
                        editSelectedKegiatan?.id === keg.id;
                      const isCurrent =
                        keg.kode_kegiatan === editModal.sourceKegiatan.kode_kegiatan;
                      return (
                        <button
                          key={`${keg.id}_${keg.kode_kegiatan}`}
                          type="button"
                          onClick={() => setEditSelectedKegiatan(keg)}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-blue-50 text-blue-950'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono-num font-semibold text-[11px] flex items-center gap-2">
                              <span>{keg.kode_kegiatan}</span>
                              <span className="text-slate-400 font-normal">
                                Komponen {keg.kode_komponen} · Guna {keg.kode_penggunaan}
                              </span>
                              {isCurrent && (
                                <span className="text-[10px] text-blue-800 font-sans font-medium">
                                  (Saat ini)
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-slate-800">{keg.uraian_kegiatan}</div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Single-Item Detail Fields */}
              {editModal.mode === 'item' && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="text-xs font-semibold text-slate-800">
                    Detail & Catatan Rincian Barang/Jasa
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Catatan / Spesifikasi Rincian (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={editUraianCustom}
                      onChange={(e) => setEditUraianCustom(e.target.value)}
                      placeholder="Contoh: Untuk kelas 1-6, semester ganjil, atau spesifikasi khusus..."
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Satuan
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={editSatuan}
                        onChange={(e) => setEditSatuan(e.target.value)}
                        className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Harga Satuan / Cost (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editHarga}
                        onChange={(e) =>
                          setEditHarga(Math.max(0, Math.round(Number(e.target.value) || 0)))
                        }
                        className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Sumber Dana
                      </label>
                      <select
                        value={editSumberDana}
                        onChange={(e) => setEditSumberDana(e.target.value)}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                      >
                        {Array.from(
                          new Set([
                            ...sumberDanaOptions,
                            editModal.item.sumber_dana || 'BOSP Reguler',
                          ])
                        ).map((sd) => (
                          <option key={sd} value={sd}>
                            {sd}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {editModal.item.status_revisi === 'perlu_revisi' && (
                    <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editClearRevision}
                        onChange={(e) => setEditClearRevision(e.target.checked)}
                        className="rounded border-slate-300 text-blue-900"
                      />
                      <span>Tandai status revisi Kepsek sebagai sudah ditindaklanjuti</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50 rounded-b-xl">
              <button
                type="button"
                disabled={savingEditModal}
                onClick={() => setEditModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingEditModal || !editSelectedKegiatan}
                onClick={async () => {
                  if (!editSelectedKegiatan) return;
                  setSavingEditModal(true);
                  try {
                    if (editModal.mode === 'item' && onEditItemAndKegiatan) {
                      await onEditItemAndKegiatan(editModal.item.id, {
                        targetKegiatan: editSelectedKegiatan,
                        uraianCustom: editUraianCustom,
                        satuanDefault: editSatuan,
                        hargaSatuan: editHarga,
                        sumberDana: editSumberDana,
                        clearRevision: editClearRevision,
                      });
                      setWorksheetNotice(
                        `Rincian "${editModal.item.nama_barang}" berhasil diperbarui ke kegiatan ${editSelectedKegiatan.kode_kegiatan}.`
                      );
                    } else if (editModal.mode === 'group' && onReassignKegiatanGroup) {
                      const count = await onReassignKegiatanGroup(
                        editModal.sourceKegiatan.kode_kegiatan,
                        editSelectedKegiatan
                      );
                      setWorksheetNotice(
                        `${count} rincian berhasil dipindahkan ke kegiatan ${editSelectedKegiatan.kode_kegiatan} — ${editSelectedKegiatan.uraian_kegiatan}.`
                      );
                    }
                    setEditModal(null);
                  } finally {
                    setSavingEditModal(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {savingEditModal ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Duplikat / Tambah Barjas atau Modal pada Kegiatan yang Sama */}
      {dupModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {dupModal.mode === 'group'
                    ? 'Tambah Barjas / Belanja Modal pada Kegiatan Ini'
                    : 'Duplikat / Tambah Barjas atau Modal pada Kegiatan Sama'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {dupModal.mode === 'group'
                    ? 'Pilih item Barang/Jasa (BARJAS) atau Belanja Modal untuk ditambahkan ke kegiatan ini.'
                    : `Rincian sumber: ${dupModal.item.nama_barang} (${formatRupiah(dupModal.item.total_tahunan)})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDupModal(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {/* Kegiatan Tetap (Read-only) */}
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-[11px] font-medium text-slate-500">
                  Kegiatan Tujuan (Tetap / Sama)
                </div>
                <div className="text-xs font-semibold text-slate-900 mt-0.5">
                  <span className="font-mono-num text-blue-900 mr-1.5">
                    {dupModal.sourceKegiatan.kode_kegiatan}
                  </span>
                  {dupModal.sourceKegiatan.uraian_kegiatan}
                </div>
              </div>

              {/* Catalog Picker: BARJAS / MODAL */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Pilih Item Katalog Barang/Jasa atau Belanja Modal
                  </label>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                    {([
                      { id: 'ALL', label: 'Semua' },
                      { id: 'BARJAS', label: 'Barang/Jasa' },
                      { id: 'MODAL', label: 'Belanja Modal' },
                    ] as const).map((kat) => (
                      <button
                        key={kat.id}
                        type="button"
                        onClick={() => setDupKatFilter(kat.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          dupKatFilter === kat.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {kat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={dupCatalogQuery}
                    onChange={(e) => setDupCatalogQuery(e.target.value)}
                    placeholder="Cari nama barang/jasa, belanja modal, atau kode rekening (misal: Kertas, Laptop, 5.1.02)..."
                    className="w-full h-9 pl-8 pr-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div className="border border-slate-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredDupCatalogList.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Item Barang/Jasa atau Modal tidak ditemukan. Coba kata kunci lain.
                    </div>
                  ) : (
                    filteredDupCatalogList.map((brg) => {
                      const isSelected =
                        dupSelectedBarang?.id === brg.id &&
                        dupSelectedBarang?.kode_rekening === brg.kode_rekening;
                      const isSameSource =
                        dupModal.mode === 'item' &&
                        brg.id_barang === dupModal.item.barang_id &&
                        brg.kode_rekening === dupModal.item.kode_rekening;
                      return (
                        <button
                          key={`${brg.id}_${brg.kode_rekening}`}
                          type="button"
                          onClick={() => {
                            setDupSelectedBarang(brg);
                            setDupSatuan(brg.satuan_default || 'Unit');
                            setDupHarga(brg.harga_satuan);
                            if (dupModal.mode === 'item' && !isSameSource) {
                              setDupUraianCustom('');
                              setDupCopyVolumes(false);
                            } else if (dupModal.mode === 'item' && isSameSource) {
                              setDupUraianCustom(
                                dupModal.item.uraian_custom
                                  ? `${dupModal.item.uraian_custom} (Salinan)`.slice(0, 300)
                                  : 'Salinan'
                              );
                              setDupCopyVolumes(true);
                            }
                          }}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-emerald-50 text-emerald-950'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-num font-semibold text-slate-700">
                                {brg.kode_rekening}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-700">
                                {brg.kategori === 'MODAL' ? 'Belanja Modal' : 'Barang & Jasa'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{brg.id_barang}</span>
                              {isSameSource && (
                                <span className="text-[10px] text-emerald-800 font-semibold">
                                  (Item yang sama)
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 font-medium text-slate-900">
                              {brg.nama_barang}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {brg.nama_rekening_induk}
                            </div>
                          </div>
                          <div className="text-right shrink-0 flex items-start gap-2">
                            <div>
                              <div className="text-xs font-semibold font-mono-num text-slate-900">
                                {formatRupiah(brg.harga_satuan)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                per {brg.satuan_default}
                              </div>
                            </div>
                            {isSelected && (
                              <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Detail Salinan / Item Baru */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Catatan / Spesifikasi Rincian (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={dupUraianCustom}
                    onChange={(e) => setDupUraianCustom(e.target.value)}
                    placeholder="Tambahkan keterangan pembeda atau spesifikasi..."
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Satuan
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={dupSatuan}
                      onChange={(e) => setDupSatuan(e.target.value)}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Harga Satuan / Cost (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={dupHarga}
                      onChange={(e) =>
                        setDupHarga(Math.max(0, Math.round(Number(e.target.value) || 0)))
                      }
                      className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Sumber Dana
                    </label>
                    <select
                      value={dupSumberDana}
                      onChange={(e) => setDupSumberDana(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {Array.from(
                        new Set([
                          ...sumberDanaOptions,
                          dupModal.mode === 'item'
                            ? dupModal.item.sumber_dana || 'BOSP Reguler'
                            : 'BOSP Reguler',
                        ])
                      ).map((sd) => (
                        <option key={sd} value={sd}>
                          {sd}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {dupModal.mode === 'item' && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dupCopyVolumes}
                      onChange={(e) => setDupCopyVolumes(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    <span>Salin pola volume 12 bulan (Januari–Desember) dari rincian sumber</span>
                  </label>
                  <span className="text-xs font-mono-num text-slate-600">
                    Estimasi:{' '}
                    <strong className="text-slate-900">
                      {dupCopyVolumes
                        ? formatRupiah(
                            getRowSpec(dupModal.item).totalVol * dupHarga
                          )
                        : 'Rp 0'}
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50 rounded-b-xl">
              <button
                type="button"
                disabled={savingDupModal}
                onClick={() => setDupModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingDupModal || !dupSelectedBarang || !onDuplicateItems}
                onClick={async () => {
                  if (!dupSelectedBarang || !onDuplicateItems) return;
                  setSavingDupModal(true);
                  try {
                    const count = await onDuplicateItems([
                      {
                        sourceItem: dupModal.mode === 'item' ? dupModal.item : undefined,
                        targetKegiatan: dupModal.sourceKegiatan,
                        targetBarang: dupSelectedBarang,
                        overrideSatuan: dupSatuan,
                        overrideHarga: dupHarga,
                        uraianCustom: dupUraianCustom,
                        sumberDana: dupSumberDana,
                        copyVolumes: dupModal.mode === 'item' && dupCopyVolumes,
                      },
                    ]);
                    setWorksheetNotice(
                      count > 0
                        ? `"${dupSelectedBarang.nama_barang}" berhasil ditambahkan ke kegiatan ${dupModal.sourceKegiatan.kode_kegiatan}.`
                        : 'Gagal menambahkan rincian.'
                    );
                    setDupModal(null);
                  } finally {
                    setSavingDupModal(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
              >
                {savingDupModal
                  ? 'Menambahkan...'
                  : 'Tambahkan ke Kegiatan Ini'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Catatan & Status Revisi */}
      {noteModalItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Catatan & Status Peninjauan
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {noteModalItem.nama_barang}
                </p>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  {noteModalItem.kode_anggaran} · {formatRupiah(noteModalItem.total_tahunan)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {realizedItemLocks[noteModalItem.id] && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-100 border border-slate-300 text-xs text-slate-700">
                  <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                  <span>
                    Volume bulan{' '}
                    <strong>
                      {realizedItemLocks[noteModalItem.id].months
                        .map((m) => MONTH_NAMES[m - 1])
                        .join(', ')}
                    </strong>{' '}
                    sudah masuk Riwayat Transaksi (
                    {realizedItemLocks[noteModalItem.id].noBuktis.join(', ')} ·{' '}
                    {formatRupiah(realizedItemLocks[noteModalItem.id].totalRealisasi)}) dan terkunci
                    otomatis. Catatan dan volume bulan lainnya tetap dapat diubah.
                  </span>
                </div>
              )}

              {/* Catatan Bendahara (uraian_custom) */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Catatan / Spesifikasi Rincian (Bendahara)
                </label>
                {canEditAmounts ? (
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={noteUraianDraft}
                    onChange={(e) => setNoteUraianDraft(e.target.value)}
                    placeholder="Tambahkan keterangan atau spesifikasi item ini..."
                    className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                ) : (
                  <div className="p-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                    {noteModalItem.uraian_custom || 'Belum ada catatan rincian.'}
                  </div>
                )}
              </div>

              {/* Catatan & Status Kepsek */}
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <label className="block text-xs font-semibold text-slate-800">
                  Catatan Peninjauan Kepala Sekolah
                </label>

                {canReviewRevision ? (
                  <>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={noteRevisionDraft}
                      onChange={(e) => setNoteRevisionDraft(e.target.value)}
                      placeholder="Tuliskan catatan rasionalitas, persetujuan, atau arahan revisi..."
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {([
                        { id: 'perlu_revisi', label: 'Perlu Revisi' },
                        { id: 'disetujui', label: 'Disetujui' },
                        { id: 'none', label: 'Normal / Hapus Status' },
                      ] as const).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setNoteStatusDraft(st.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            noteStatusDraft === st.id
                              ? st.id === 'perlu_revisi'
                                ? 'bg-amber-700 text-white border-amber-700'
                                : st.id === 'disetujui'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-slate-800 text-white border-slate-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div
                    className={`p-3 text-xs border rounded-lg space-y-2 ${
                      noteModalItem.status_revisi === 'perlu_revisi'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : noteModalItem.status_revisi === 'disetujui'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="font-medium">
                      Status:{' '}
                      {noteModalItem.status_revisi === 'perlu_revisi'
                        ? 'Perlu Revisi'
                        : noteModalItem.status_revisi === 'disetujui'
                        ? 'Disetujui Kepala Sekolah'
                        : 'Normal'}
                    </div>
                    <div>
                      {noteModalItem.catatan_revisi || 'Tidak ada catatan dari Kepala Sekolah.'}
                    </div>
                    {canEditAmounts && noteModalItem.status_revisi === 'perlu_revisi' && (
                      <label className="flex items-center gap-2 pt-1 text-xs font-medium text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={noteMarkResolved}
                          onChange={(e) => setNoteMarkResolved(e.target.checked)}
                          className="rounded border-amber-400 text-blue-900"
                        />
                        <span>Tandai revisi sudah selesai ditindaklanjuti</span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50 rounded-b-xl">
              <button
                type="button"
                disabled={savingNoteModal}
                onClick={() => setNoteModalItem(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                {canEditAmounts || canReviewRevision ? 'Batal' : 'Tutup'}
              </button>
              {canEditAmounts && (
                <button
                  type="button"
                  disabled={savingNoteModal}
                  onClick={() => {
                    const cleanUraian = noteUraianDraft.trim().slice(0, 300);
                    onUpdateItem(
                      noteModalItem.id,
                      (prev) => ({
                        ...prev,
                        uraian_custom: cleanUraian,
                        status_revisi: noteMarkResolved ? 'none' : prev.status_revisi || 'none',
                      }),
                      true
                    );
                    setWorksheetNotice('Catatan rincian berhasil disimpan.');
                    setNoteModalItem(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  Simpan Catatan
                </button>
              )}
              {canReviewRevision && (
                <button
                  type="button"
                  disabled={savingNoteModal}
                  onClick={async () => {
                    setSavingNoteModal(true);
                    try {
                      const cleanNote = noteRevisionDraft.trim().slice(0, 500);
                      const nextStatus =
                        noteStatusDraft === 'none' && cleanNote ? 'none' : noteStatusDraft;
                      await onSaveRevisionNote(
                        noteModalItem.id,
                        noteStatusDraft === 'none' && !cleanNote ? '' : cleanNote,
                        nextStatus
                      );
                      setWorksheetNotice('Catatan peninjauan Kepala Sekolah berhasil disimpan.');
                      setNoteModalItem(null);
                    } finally {
                      setSavingNoteModal(false);
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {savingNoteModal ? 'Menyimpan...' : 'Simpan Peninjauan'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus 1 Rincian */}
      {deleteConfirmItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-red-50 text-red-700">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Hapus Rincian Anggaran?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Rincian <strong>{deleteConfirmItem.nama_barang}</strong> ({formatRupiah(deleteConfirmItem.total_tahunan)}) akan dihapus permanen dari Kertas Kerja RKAS.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingItem}
                onClick={() => setDeleteConfirmItem(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingItem}
                onClick={async () => {
                  setDeletingItem(true);
                  try {
                    await onDeleteItem(deleteConfirmItem.id);
                    setWorksheetNotice(`Rincian "${deleteConfirmItem.nama_barang}" berhasil dihapus.`);
                    setDeleteConfirmItem(null);
                  } finally {
                    setDeletingItem(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
              >
                {deletingItem ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
