import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  List,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  CheckSquare,
  FileSpreadsheet,
  ClipboardCopy,
} from 'lucide-react';
import { BudgetItem, SchoolProfile } from '../types/rkas';
import { MONTH_NAMES, MONTH_SHORT, calcMonthJumlah, formatNumber, formatRupiah } from '../utils/rkasMath';

interface ArkasCopyAssistantViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  activeSumberDana: string;
  onOpenWorksheetFiltered: (searchQuery: string) => void;
}

interface ActiveMonthInfo {
  bulan: number;
  namaBulan: string;
  shortBulan: string;
  vol: number;
  volFormula: string;
  satuan: string;
  costRp: number;
  jumlahRp: number;
}

type ViewMode = 'form' | 'table';
type StatusFilter = 'all' | 'todo' | 'done';

function stripTrailingDot(kode: string): string {
  return (kode || '').trim().replace(/\.+$/, '');
}

function formatPlainNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(4)));
}

function getActiveMonths(item: BudgetItem): ActiveMonthInfo[] {
  const result: ActiveMonthInfo[] = [];
  for (let m = 1; m <= 12; m++) {
    const entry = item.months[String(m)];
    if (!entry) continue;
    const rawVols = [
      { v: entry.vol_1, s: entry.sat_1 },
      { v: entry.vol_2, s: entry.sat_2 },
      { v: entry.vol_3, s: entry.sat_3 },
    ].filter((x) => typeof x.v === 'number' && Number.isFinite(x.v) && x.v > 0);
    if (rawVols.length === 0) continue;

    const vol = rawVols.reduce((acc, x) => acc * x.v, 1);
    const costRp =
      typeof entry.cost_rp === 'number' && Number.isFinite(entry.cost_rp) && entry.cost_rp > 0
        ? Math.round(entry.cost_rp)
        : Math.round(item.harga_satuan || 0);
    const jumlahRp = calcMonthJumlah({
      vol_1: entry.vol_1,
      vol_2: entry.vol_2,
      vol_3: entry.vol_3,
      cost_rp: costRp,
    });
    const volFormula =
      rawVols.length > 1 ? rawVols.map((x) => formatPlainNumber(x.v)).join(' × ') : '';

    result.push({
      bulan: m,
      namaBulan: MONTH_NAMES[m - 1],
      shortBulan: MONTH_SHORT[m - 1],
      vol,
      volFormula,
      satuan: (entry.sat_1 || item.satuan_default || 'Unit').trim(),
      costRp,
      jumlahRp,
    });
  }
  return result;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for iframe clipboard restrictions
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ArkasCopyAssistantView({
  school,
  items,
  activeSumberDana,
  onOpenWorksheetFiltered,
}: ArkasCopyAssistantViewProps) {
  const storageKey = `arkas_input_done_${school.id}`;

  const [doneIds, setDoneIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setDoneIds(new Set());
        return;
      }
      const parsed = JSON.parse(raw);
      setDoneIds(Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set());
    } catch {
      setDoneIds(new Set());
    }
  }, [storageKey]);

  const persistDoneIds = (next: Set<string>) => {
    setDoneIds(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage errors
    }
  };

  const [viewMode, setViewMode] = useState<ViewMode>('form');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [snpFilter, setSnpFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Track which field key was most recently copied and which steps were copied for current item
  const [lastCopied, setLastCopied] = useState<{ key: string; label: string; value: string } | null>(
    null
  );
  const [copiedStepsMap, setCopiedStepsMap] = useState<Record<string, Set<string>>>({});

  const scopedItems = useMemo(() => {
    const base =
      activeSumberDana === 'ALL'
        ? items
        : items.filter((it) => it.sumber_dana === activeSumberDana);
    return [...base].sort(
      (a, b) =>
        a.kode_program_snp.localeCompare(b.kode_program_snp) ||
        a.kode_kegiatan.localeCompare(b.kode_kegiatan) ||
        a.kode_rekening.localeCompare(b.kode_rekening) ||
        a.nama_barang.localeCompare(b.nama_barang)
    );
  }, [items, activeSumberDana]);

  const snpOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const it of scopedItems) {
      if (!map.has(it.kode_program_snp)) {
        map.set(it.kode_program_snp, it.nama_snp);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [scopedItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems.filter((it) => {
      if (snpFilter !== 'ALL' && it.kode_program_snp !== snpFilter) return false;
      const isDone = doneIds.has(it.id);
      if (statusFilter === 'done' && !isDone) return false;
      if (statusFilter === 'todo' && isDone) return false;
      if (!q) return true;
      const hay = [
        it.kode_kegiatan,
        it.uraian_kegiatan,
        it.kode_rekening,
        it.nama_rekening_induk,
        it.nama_barang,
        it.uraian_custom || '',
        it.sumber_dana,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [scopedItems, snpFilter, statusFilter, searchQuery, doneIds]);

  // Grouped left-queue items by kode_kegiatan
  const groupedQueue = useMemo(() => {
    const groups: Array<{
      kode_kegiatan: string;
      uraian_kegiatan: string;
      items: BudgetItem[];
      doneCount: number;
    }> = [];
    const byKey = new Map<string, (typeof groups)[number]>();
    for (const it of filteredItems) {
      const key = it.kode_kegiatan || 'TANPA_KODE';
      let g = byKey.get(key);
      if (!g) {
        g = {
          kode_kegiatan: it.kode_kegiatan,
          uraian_kegiatan: it.uraian_kegiatan,
          items: [],
          doneCount: 0,
        };
        byKey.set(key, g);
        groups.push(g);
      }
      g.items.push(it);
      if (doneIds.has(it.id)) g.doneCount += 1;
    }
    return groups;
  }, [filteredItems, doneIds]);

  // Keep selectedId valid
  useEffect(() => {
    if (filteredItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredItems.some((it) => it.id === selectedId)) {
      const firstTodo = filteredItems.find((it) => !doneIds.has(it.id));
      setSelectedId((firstTodo || filteredItems[0]).id);
    }
  }, [filteredItems, selectedId, doneIds]);

  const selectedIndex = useMemo(
    () => filteredItems.findIndex((it) => it.id === selectedId),
    [filteredItems, selectedId]
  );
  const selectedItem = selectedIndex >= 0 ? filteredItems[selectedIndex] : null;
  const selectedMonths = useMemo(
    () => (selectedItem ? getActiveMonths(selectedItem) : []),
    [selectedItem]
  );

  // Price uniformity check
  const priceVariance = useMemo(() => {
    if (selectedMonths.length <= 1) return false;
    const first = selectedMonths[0].costRp;
    return selectedMonths.some((m) => m.costRp !== first);
  }, [selectedMonths]);

  const primaryHargaSatuan = useMemo(() => {
    if (!selectedItem) return 0;
    if (selectedMonths.length > 0 && !priceVariance) {
      return selectedMonths[0].costRp;
    }
    return Math.round(selectedItem.harga_satuan || 0);
  }, [selectedItem, selectedMonths, priceVariance]);

  const uniformMonthPattern = useMemo(() => {
    if (selectedMonths.length < 2) return null;
    const first = selectedMonths[0];
    const allSame = selectedMonths.every(
      (m) => m.vol === first.vol && m.satuan.toLowerCase() === first.satuan.toLowerCase()
    );
    return allSame ? { vol: first.vol, satuan: first.satuan, count: selectedMonths.length } : null;
  }, [selectedMonths]);

  // Overall progress metrics (based on scopedItems so progress stays stable when filtering)
  const doneCount = useMemo(
    () => scopedItems.filter((it) => doneIds.has(it.id)).length,
    [scopedItems, doneIds]
  );
  const totalCount = scopedItems.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const doneBudgetTotal = useMemo(
    () => scopedItems.filter((it) => doneIds.has(it.id)).reduce((a, b) => a + b.total_tahunan, 0),
    [scopedItems, doneIds]
  );
  const allBudgetTotal = useMemo(
    () => scopedItems.reduce((a, b) => a + b.total_tahunan, 0),
    [scopedItems]
  );

  const handleCopy = async (text: string, key: string, label: string, stepTag?: string) => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setLastCopied({ key, label, value: text });
    if (selectedItem && stepTag) {
      setCopiedStepsMap((prev) => {
        const current = new Set(prev[selectedItem.id] || []);
        current.add(stepTag);
        return { ...prev, [selectedItem.id]: current };
      });
    }
    window.setTimeout(() => {
      setLastCopied((curr) => (curr?.key === key ? null : curr));
    }, 2200);
  };

  const toggleDone = (itemId: string) => {
    const next = new Set(doneIds);
    if (next.has(itemId)) {
      next.delete(itemId);
    } else {
      next.add(itemId);
    }
    persistDoneIds(next);
  };

  const handleMarkDoneAndNext = () => {
    if (!selectedItem) return;
    const next = new Set(doneIds);
    next.add(selectedItem.id);
    persistDoneIds(next);

    // Find next uncompleted item after current index
    const nextTodoAfter = filteredItems.find(
      (it, idx) => idx > selectedIndex && !next.has(it.id)
    );
    const anyTodo = filteredItems.find((it) => !next.has(it.id));
    if (statusFilter === 'todo') {
      // Filtered list will auto-advance via effect
      return;
    }
    if (nextTodoAfter) {
      setSelectedId(nextTodoAfter.id);
    } else if (selectedIndex < filteredItems.length - 1) {
      setSelectedId(filteredItems[selectedIndex + 1].id);
    } else if (anyTodo) {
      setSelectedId(anyTodo.id);
    }
  };

  const handlePrev = () => {
    if (selectedIndex > 0) {
      setSelectedId(filteredItems[selectedIndex - 1].id);
    }
  };

  const handleNext = () => {
    if (selectedIndex >= 0 && selectedIndex < filteredItems.length - 1) {
      setSelectedId(filteredItems[selectedIndex + 1].id);
    }
  };

  // Arrow key navigation when not focused inside an input/select
  useEffect(() => {
    if (viewMode !== 'form') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft' && selectedIndex > 0) {
        e.preventDefault();
        setSelectedId(filteredItems[selectedIndex - 1].id);
      } else if (e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < filteredItems.length - 1) {
        e.preventDefault();
        setSelectedId(filteredItems[selectedIndex + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, selectedIndex, filteredItems]);

  const handleCopySummaryText = async () => {
    if (!selectedItem) return;
    const uraian = selectedItem.uraian_custom?.trim() || selectedItem.nama_barang;
    const bulanLines =
      selectedMonths.length > 0
        ? selectedMonths
            .map(
              (m) =>
                `  - ${m.namaBulan}: ${formatPlainNumber(m.vol)} ${m.satuan} × ${formatRupiah(
                  m.costRp
                )} = ${formatRupiah(m.jumlahRp)}`
            )
            .join('\n')
        : '  - (Belum ada bulan aktif)';
    const summary = [
      `Kegiatan: ${selectedItem.uraian_kegiatan} (${stripTrailingDot(selectedItem.kode_kegiatan)})`,
      `Rekening Belanja: ${selectedItem.nama_rekening_induk} (${selectedItem.kode_rekening})`,
      `Uraian: ${uraian}`,
      `Harga Satuan: ${primaryHargaSatuan}`,
      `Total Anggaran: ${formatRupiah(selectedItem.total_tahunan)}`,
      `Bulan Dianggarkan:\n${bulanLines}`,
    ].join('\n');
    await handleCopy(summary, 'summary_all', 'Ringkasan Lengkap');
  };

  const handleCopyAllTsv = async () => {
    const header = [
      'No',
      'Status',
      'Kode Kegiatan',
      'Kegiatan',
      'Kode Rekening',
      'Rekening Belanja',
      'Uraian',
      'Harga Satuan',
      'Rincian Bulan (Vol Satuan)',
      'Total Anggaran',
    ].join('\t');
    const lines = filteredItems.map((it, idx) => {
      const ms = getActiveMonths(it);
      const uraian = (it.uraian_custom?.trim() || it.nama_barang).replace(/[\t\r\n]+/g, ' ');
      const bulanStr = ms
        .map((m) => `${m.shortBulan}: ${formatPlainNumber(m.vol)} ${m.satuan}`)
        .join('; ');
      return [
        idx + 1,
        doneIds.has(it.id) ? 'Sudah' : 'Belum',
        stripTrailingDot(it.kode_kegiatan),
        it.uraian_kegiatan.replace(/[\t\r\n]+/g, ' '),
        it.kode_rekening,
        it.nama_rekening_induk.replace(/[\t\r\n]+/g, ' '),
        uraian,
        Math.round(it.harga_satuan || 0),
        bulanStr,
        Math.round(it.total_tahunan || 0),
      ].join('\t');
    });
    await handleCopy([header, ...lines].join('\n'), 'export_tsv', `${filteredItems.length} baris TSV`);
  };

  const currentSteps = selectedItem ? copiedStepsMap[selectedItem.id] || new Set<string>() : new Set<string>();
  const primaryUraian = selectedItem
    ? selectedItem.uraian_custom?.trim() || selectedItem.nama_barang
    : '';
  const hasDistinctCustomUraian = Boolean(
    selectedItem?.uraian_custom?.trim() &&
      selectedItem.uraian_custom.trim().toLowerCase() !== selectedItem.nama_barang.trim().toLowerCase()
  );

  const etapaCounts = useMemo(() => {
    const t1 = selectedMonths.filter((m) => m.bulan <= 6).length;
    const t2 = selectedMonths.filter((m) => m.bulan >= 7).length;
    return { t1, t2 };
  }, [selectedMonths]);

  return (
    <div className="space-y-4">
      {/* Header Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#0B2340] text-white flex items-center justify-center shrink-0">
                <ClipboardCopy className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Asisten Input ARKAS Resmi</h2>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Klik kolom mana saja pada tiruan form <span className="font-semibold text-slate-700">Isi Detail Anggaran Kegiatan</span> untuk menyalin nilai bersih langsung ke clipboard, siap tempel ke aplikasi ARKAS resmi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex bg-slate-100 border border-slate-200 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('form')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition flex items-center gap-1.5 ${
                  viewMode === 'form'
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Mode Form ARKAS
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition flex items-center gap-1.5 ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Mode Tabel Ringkas
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyAllTsv}
              disabled={filteredItems.length === 0}
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1.5"
              title="Salin seluruh baris sebagai tabel TSV agar bisa ditempel langsung ke Excel"
            >
              {lastCopied?.key === 'export_tsv' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              )}
              {lastCopied?.key === 'export_tsv' ? 'Tabel Tersalin!' : 'Salin Semua (TSV)'}
            </button>

            {doneCount > 0 && !confirmReset && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-600 rounded-lg hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50 transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Ceklis
              </button>
            )}
            {confirmReset && (
              <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                <span className="text-[11px] font-medium text-rose-800">Hapus semua ceklis?</span>
                <button
                  type="button"
                  onClick={() => {
                    persistDoneIds(new Set());
                    setConfirmReset(false);
                  }}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                >
                  Ya
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Progres Input ke ARKAS Resmi:{' '}
                <span className="text-[#0B2340] tabular-nums">
                  {doneCount} / {totalCount} item
                </span>
              </span>
              <span className="font-bold text-emerald-700 tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <div className="md:col-span-5 flex flex-wrap md:justify-end gap-x-5 gap-y-1 text-xs">
            <div>
              <span className="text-slate-500">Nilai Sudah Diinput: </span>
              <span className="font-bold text-emerald-700 tabular-nums">
                {formatRupiah(doneBudgetTotal)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Sisa: </span>
              <span className="font-bold text-slate-800 tabular-nums">
                {formatRupiah(Math.max(0, allBudgetTotal - doneBudgetTotal))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode/nama kegiatan, rekening, atau uraian barang..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>

        <select
          value={snpFilter}
          onChange={(e) => setSnpFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="ALL">Semua Program SNP</option>
          {snpOptions.map(([kode, nama]) => (
            <option key={kode} value={kode}>
              {kode} {nama.slice(0, 42)}
            </option>
          ))}
        </select>

        <div className="inline-flex bg-slate-100 border border-slate-200 rounded-lg p-0.5 shrink-0">
          {(
            [
              { id: 'all', label: `Semua (${scopedItems.length})` },
              { id: 'todo', label: `Belum (${totalCount - doneCount})` },
              { id: 'done', label: `Sudah (${doneCount})` },
            ] as Array<{ id: StatusFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live copy toast bar */}
      {lastCopied && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#0B2340] text-white px-4 py-2.5 rounded-xl border border-slate-700 shadow-lg flex items-center gap-2.5 max-w-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="text-xs min-w-0">
            <span className="font-semibold text-emerald-300">{lastCopied.label} disalin: </span>
            <span className="text-slate-100 truncate inline-block align-bottom max-w-[240px]">
              {lastCopied.value}
            </span>
          </div>
        </div>
      )}

      {/* Empty state */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <ClipboardCopy className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            {scopedItems.length === 0
              ? 'Belum ada rincian kegiatan pada Kertas Kerja RKAS.'
              : 'Tidak ada item yang cocok dengan filter saat ini.'}
          </p>
          <p className="text-xs text-slate-500">
            {scopedItems.length === 0
              ? 'Tambahkan rincian belanja pada menu Kertas Kerja RKAS terlebih dahulu.'
              : 'Ubah kata kunci pencarian atau filter status di atas.'}
          </p>
        </div>
      ) : viewMode === 'form' ? (
        /* ================= MODE FORM ARKAS (REPLICA) ================= */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Queue Panel */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col xl:max-h-[calc(100vh-230px)]">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Daftar Kegiatan ({filteredItems.length})
              </span>
              <span className="text-[11px] text-slate-500">Urut Kode Kegiatan</span>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100 max-h-[380px] xl:max-h-none">
              {groupedQueue.map((group) => (
                <div key={group.kode_kegiatan || group.uraian_kegiatan}>
                  <div className="px-3 py-1.5 bg-[#E6F4EE] border-y border-emerald-200/70 flex items-center justify-between gap-2 sticky top-0 z-10">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-emerald-900 font-mono mr-1.5">
                        {stripTrailingDot(group.kode_kegiatan)}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-900 truncate">
                        {group.uraian_kegiatan}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-800 shrink-0 tabular-nums">
                      {group.doneCount}/{group.items.length}
                    </span>
                  </div>

                  {group.items.map((it) => {
                    const isSelected = it.id === selectedId;
                    const isDone = doneIds.has(it.id);
                    const mCount = getActiveMonths(it).length;
                    const displayUraian = it.uraian_custom?.trim() || it.nama_barang;
                    return (
                      <div
                        key={it.id}
                        className={`px-3 py-2.5 flex items-start gap-2.5 cursor-pointer transition border-l-4 ${
                          isSelected
                            ? 'bg-blue-50/80 border-l-blue-600'
                            : isDone
                            ? 'bg-slate-50/60 border-l-emerald-500 hover:bg-slate-50'
                            : 'bg-white border-l-transparent hover:bg-slate-50'
                        }`}
                        onClick={() => setSelectedId(it.id)}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDone(it.id);
                          }}
                          className="mt-0.5 text-slate-400 hover:text-emerald-600 shrink-0"
                          title={isDone ? 'Tandai belum diinput' : 'Tandai sudah diinput ke ARKAS'}
                        >
                          {isDone ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-xs font-semibold leading-snug line-clamp-2 ${
                                isDone ? 'text-slate-500 line-through decoration-emerald-500/60' : 'text-slate-900'
                              }`}
                            >
                              {displayUraian}
                            </p>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                it.kategori === 'MODAL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {it.kategori}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <span className="font-mono truncate">{it.kode_rekening}</span>
                            <span className="shrink-0 tabular-nums font-semibold text-slate-700">
                              {mCount} bln · {formatRupiah(it.total_tahunan)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Right Official ARKAS Form Replica */}
          {selectedItem && (
            <div className="xl:col-span-8 bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
              {/* Top Dialog Title Bar mimicking ARKAS */}
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                    Isi Detail Anggaran Kegiatan
                  </h3>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${
                      doneIds.has(selectedItem.id)
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {doneIds.has(selectedItem.id) ? 'Sudah Diinput' : 'Belum Diinput'}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-medium text-slate-500 tabular-nums mr-1">
                    {selectedIndex + 1} / {filteredItems.length}
                  </span>
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={selectedIndex <= 0}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    title="Item sebelumnya (←)"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={selectedIndex >= filteredItems.length - 1}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    title="Item berikutnya (→)"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 5-Step Quick Copy Indicator */}
              <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-slate-500 font-medium mr-1">Urutan salin:</span>
                {[
                  { id: 'kegiatan', label: '1. Kegiatan' },
                  { id: 'rekening', label: '2. Rekening' },
                  { id: 'uraian', label: '3. Uraian' },
                  { id: 'harga', label: '4. Harga' },
                  { id: 'bulan', label: '5. Bulan & Jumlah' },
                ].map((st) => {
                  const copied = currentSteps.has(st.id);
                  return (
                    <span
                      key={st.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                        copied
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {copied && <Check className="w-3 h-3" />}
                      {st.label}
                    </span>
                  );
                })}
              </div>

              {/* Exact Body Layout matching Official ARKAS Screenshot */}
              <div className="p-5 space-y-5">
                {/* Warning if no active months */}
                {selectedMonths.length === 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Item ini belum memiliki volume pada bulan mana pun (Total Rp 0). Isi volume di Kertas Kerja RKAS terlebih dahulu.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenWorksheetFiltered(selectedItem.uraian_custom || selectedItem.nama_barang)}
                      className="px-2.5 py-1 bg-white border border-amber-300 text-amber-900 font-semibold rounded hover:bg-amber-100"
                    >
                      Buka Kertas Kerja
                    </button>
                  </div>
                )}

                {/* 1. Kegiatan */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-slate-800">Kegiatan</label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            stripTrailingDot(selectedItem.kode_kegiatan),
                            'keg_kode',
                            'Kode Kegiatan',
                            'kegiatan'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition"
                      >
                        {lastCopied?.key === 'keg_kode' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Kode: {stripTrailingDot(selectedItem.kode_kegiatan)}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            `${stripTrailingDot(selectedItem.kode_kegiatan)} ${selectedItem.uraian_kegiatan}`,
                            'keg_full',
                            'Kode + Kegiatan',
                            'kegiatan'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition"
                      >
                        {lastCopied?.key === 'keg_full' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Kode + Nama
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        selectedItem.uraian_kegiatan,
                        'keg_text',
                        'Uraian Kegiatan',
                        'kegiatan'
                      )
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border-2 transition flex items-center gap-3 group ${
                      lastCopied?.key === 'keg_text'
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-blue-500 bg-white hover:bg-blue-50/30'
                    }`}
                  >
                    <Search className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="flex-1 text-sm font-medium text-slate-900">
                      {selectedItem.uraian_kegiatan}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 transition ${
                        lastCopied?.key === 'keg_text'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white group-hover:bg-blue-700'
                      }`}
                    >
                      {lastCopied?.key === 'keg_text' ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Salin
                        </>
                      )}
                    </span>
                  </button>
                </div>

                {/* 2. Rekening Belanja */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-slate-800">Rekening Belanja</label>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          selectedItem.kode_rekening,
                          'rek_kode',
                          'Kode Rekening',
                          'rekening'
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition"
                    >
                      {lastCopied?.key === 'rek_kode' ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Kode: {selectedItem.kode_rekening}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        selectedItem.nama_rekening_induk,
                        'rek_text',
                        'Rekening Belanja',
                        'rekening'
                      )
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition flex items-center gap-3 group ${
                      lastCopied?.key === 'rek_text'
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-300 bg-slate-100/80 hover:bg-white hover:border-blue-400'
                    }`}
                  >
                    <Search className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="flex-1 text-sm font-medium text-slate-900">
                      {selectedItem.nama_rekening_induk}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 transition ${
                        lastCopied?.key === 'rek_text'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-300 text-slate-700 group-hover:border-blue-500 group-hover:text-blue-700'
                      }`}
                    >
                      {lastCopied?.key === 'rek_text' ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Salin
                        </>
                      )}
                    </span>
                  </button>
                </div>

                {/* Inner Framed Section (Uraian + Harga Satuan + Dianggarkan untuk Bulan) */}
                <div className="border border-slate-300 rounded-xl p-4 sm:p-5 space-y-5 bg-white">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    {/* 3. Uraian */}
                    <div className="md:col-span-7 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-sm font-semibold text-slate-800">Uraian</label>
                        {hasDistinctCustomUraian && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  selectedItem.nama_barang,
                                  'uraian_barang',
                                  'Nama Barang',
                                  'uraian'
                                )
                              }
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                              title={selectedItem.nama_barang}
                            >
                              Salin Nama Barang
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  `${selectedItem.nama_barang} - ${selectedItem.uraian_custom?.trim()}`,
                                  'uraian_combo',
                                  'Uraian Gabungan',
                                  'uraian'
                                )
                              }
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                            >
                              Gabungan
                            </button>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(primaryUraian, 'uraian_text', 'Uraian', 'uraian')
                        }
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition flex items-center justify-between gap-2.5 group min-h-[46px] ${
                          lastCopied?.key === 'uraian_text'
                            ? 'border-emerald-500 bg-emerald-50/40'
                            : 'border-slate-300 bg-slate-100/80 hover:bg-white hover:border-blue-400'
                        }`}
                      >
                        <span className="text-sm font-medium text-slate-900 break-words">
                          {primaryUraian}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold shrink-0 ${
                            lastCopied?.key === 'uraian_text'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 group-hover:border-blue-500 group-hover:text-blue-700'
                          }`}
                        >
                          {lastCopied?.key === 'uraian_text' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {lastCopied?.key === 'uraian_text' ? 'Tersalin' : 'Salin'}
                        </span>
                      </button>
                      {hasDistinctCustomUraian && (
                        <p className="text-[11px] text-slate-500">
                          Referensi barang: <span className="font-medium text-slate-700">{selectedItem.nama_barang}</span>
                        </p>
                      )}
                    </div>

                    {/* 4. Harga Satuan yang Dianggarkan */}
                    <div className="md:col-span-5 space-y-1.5">
                      <label className="text-sm font-semibold text-slate-800 block">
                        Harga Satuan yang Dianggarkan
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            String(primaryHargaSatuan),
                            'harga_text',
                            'Harga Satuan (angka murni)',
                            'harga'
                          )
                        }
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition flex items-center justify-between gap-2 group min-h-[46px] ${
                          lastCopied?.key === 'harga_text'
                            ? 'border-emerald-500 bg-emerald-50/40'
                            : 'border-slate-300 bg-slate-100/80 hover:bg-white hover:border-blue-400'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 tabular-nums">
                            {formatRupiah(primaryHargaSatuan)}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Nilai salin: {primaryHargaSatuan}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold shrink-0 ${
                            lastCopied?.key === 'harga_text'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-300 text-slate-700 group-hover:border-blue-500 group-hover:text-blue-700'
                          }`}
                        >
                          {lastCopied?.key === 'harga_text' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {lastCopied?.key === 'harga_text' ? 'Tersalin' : 'Salin'}
                        </span>
                      </button>
                      {priceVariance && (
                        <p className="text-[11px] font-medium text-amber-700">
                          Harga satuan berbeda antar bulan — lihat nilai tiap kartu bulan di bawah.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* 5. Dianggarkan untuk Bulan */}
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          Dianggarkan untuk Bulan
                        </span>
                        {uniformMonthPattern && (
                          <span className="text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded px-2 py-0.5">
                            Sama di {uniformMonthPattern.count} bulan: {formatPlainNumber(uniformMonthPattern.vol)} {uniformMonthPattern.satuan}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        Total Anggaran: {formatRupiah(selectedItem.total_tahunan)}
                      </span>
                    </div>

                    {selectedMonths.length > 0 ? (
                      <div className="space-y-2.5">
                        {([
                          { label: 'Tahap 1 (Januari – Juni)', range: [1, 2, 3, 4, 5, 6], tahap: 1 as const, total: selectedItem.total_tahap_1, count: etapaCounts.t1 },
                          { label: 'Tahap 2 (Juli – Desember)', range: [7, 8, 9, 10, 11, 12], tahap: 2 as const, total: selectedItem.total_tahap_2, count: etapaCounts.t2 },
                        ]).map((group) => (
                          <div key={group.tahap} className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px]">
                              <span
                                className={`font-bold uppercase tracking-wide ${
                                  group.tahap === 1 ? 'text-blue-900' : 'text-emerald-800'
                                }`}
                              >
                                {group.label}
                              </span>
                              <span className="font-semibold text-slate-500 tabular-nums">
                                {group.count} bln aktif ·{' '}
                                <span className={group.tahap === 1 ? 'text-blue-950' : 'text-emerald-900'}>
                                  {formatRupiah(group.total)}
                                </span>
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5">
                              {group.range.map((monthNum) => {
                                const m = selectedMonths.find((x) => x.bulan === monthNum);
                                const shortLabel = MONTH_SHORT[monthNum - 1];
                                if (!m) {
                                  return (
                                    <div
                                      key={monthNum}
                                      className="border border-dashed border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50/70 opacity-75 flex flex-col justify-between min-h-[60px]"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-medium text-slate-400">
                                          {shortLabel}
                                        </span>
                                        <span className="text-[10px] text-slate-300">–</span>
                                      </div>
                                      <div className="text-[10px] text-slate-300 text-center pb-0.5">
                                        Kosong
                                      </div>
                                    </div>
                                  );
                                }

                                const volKey = `vol_${selectedItem.id}_${m.bulan}`;
                                const satKey = `sat_${selectedItem.id}_${m.bulan}`;
                                const costKey = `cost_${selectedItem.id}_${m.bulan}`;
                                const cardHighlight =
                                  group.tahap === 1
                                    ? 'border-2 border-blue-600 bg-blue-50 shadow-sm ring-1 ring-blue-200/80'
                                    : 'border-2 border-emerald-600 bg-emerald-50 shadow-sm ring-1 ring-emerald-200/80';
                                const dotTone =
                                  group.tahap === 1 ? 'bg-blue-600' : 'bg-emerald-600';
                                const headerTone =
                                  group.tahap === 1 ? 'text-blue-950' : 'text-emerald-950';
                                const badgeTone =
                                  group.tahap === 1
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-emerald-600 text-white';
                                const innerBtnIdle =
                                  group.tahap === 1
                                    ? 'border-blue-200 bg-white hover:border-blue-500 text-slate-900'
                                    : 'border-emerald-200 bg-white hover:border-emerald-500 text-slate-900';
                                const shortRp =
                                  m.jumlahRp >= 1000000
                                    ? `${(m.jumlahRp / 1000000).toFixed(1)}jt`
                                    : `${Math.round(m.jumlahRp / 1000)}rb`;

                                return (
                                  <div
                                    key={monthNum}
                                    className={`${cardHighlight} rounded-lg p-1.5 space-y-1 transition-colors`}
                                    title={`${m.namaBulan}: ${formatRupiah(m.jumlahRp)}`}
                                  >
                                    <div className="flex items-center justify-between gap-1 px-0.5">
                                      <span className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${headerTone}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotTone}`} />
                                        <span>{shortLabel}</span>
                                      </span>
                                      <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded tabular-nums whitespace-nowrap ${badgeTone}`}>
                                        {shortRp}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-12 gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(
                                            formatPlainNumber(m.vol),
                                            volKey,
                                            `Jumlah ${m.namaBulan}`,
                                            'bulan'
                                          )
                                        }
                                        className={`col-span-5 px-1 py-1 rounded border text-center transition ${
                                          lastCopied?.key === volKey
                                            ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                                            : innerBtnIdle
                                        }`}
                                        title={
                                          m.volFormula
                                            ? `Jumlah dari ${m.volFormula}. Klik untuk salin ${formatPlainNumber(m.vol)}`
                                            : `Klik untuk salin Jumlah ${m.namaBulan}: ${formatPlainNumber(m.vol)}`
                                        }
                                      >
                                        <div className="text-[8px] leading-none text-slate-500 mb-0.5">
                                          Jml
                                        </div>
                                        <div className="text-[11px] font-bold leading-none tabular-nums truncate">
                                          {lastCopied?.key === volKey ? '✓' : formatPlainNumber(m.vol)}
                                        </div>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(m.satuan, satKey, `Satuan ${m.namaBulan}`, 'bulan')
                                        }
                                        className={`col-span-7 px-1 py-1 rounded border text-center transition min-w-0 ${
                                          lastCopied?.key === satKey
                                            ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                                            : innerBtnIdle
                                        }`}
                                        title={`Klik untuk salin Satuan ${m.namaBulan}: ${m.satuan}`}
                                      >
                                        <div className="text-[8px] leading-none text-slate-500 mb-0.5">
                                          Sat
                                        </div>
                                        <div className="text-[11px] font-semibold leading-none truncate">
                                          {lastCopied?.key === satKey ? '✓' : m.satuan}
                                        </div>
                                      </button>
                                    </div>

                                    {priceVariance && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(
                                            String(m.costRp),
                                            costKey,
                                            `Harga ${m.namaBulan}`,
                                            'harga'
                                          )
                                        }
                                        className="w-full px-1 py-0.5 rounded bg-amber-50 border border-amber-200 text-[9px] font-semibold text-amber-800 hover:bg-amber-100 truncate text-center"
                                        title={`Salin harga khusus ${m.namaBulan}: ${m.costRp}`}
                                      >
                                        {formatRupiah(m.costRp)}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span>
                            {selectedMonths.length} bulan aktif · Sumber Dana:{' '}
                            <strong className="text-slate-700">{selectedItem.sumber_dana}</strong>
                          </span>
                          <span>Klik kotak Jml atau Sat pada tiap bulan untuk langsung menyalin</span>
                        </div>
                      </div>
                    ) : (
                      <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-xs text-slate-400">
                        Belum ada jadwal bulan untuk item ini.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Action Bar mirroring ARKAS Modal Footer */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopySummaryText}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition flex items-center gap-1.5"
                  >
                    {lastCopied?.key === 'summary_all' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Salin Ringkasan Teks
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorksheetFiltered(selectedItem.uraian_custom || selectedItem.nama_barang)}
                    className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Lihat di Kertas Kerja
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleDone(selectedItem.id)}
                    className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition"
                  >
                    {doneIds.has(selectedItem.id) ? 'Batalkan Selesai' : 'Tandai Selesai'}
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkDoneAndNext}
                    className="px-4 py-2 text-xs font-bold bg-[#1F2937] text-white rounded-lg hover:bg-[#111827] transition flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Tandai Selesai & Lanjut →
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ================= MODE TABEL RINGKAS ================= */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#0B2340] text-white">
                <tr>
                  <th className="px-3 py-2.5 text-center w-12 font-semibold">Done</th>
                  <th className="px-3 py-2.5 text-left min-w-[200px] font-semibold">Kegiatan</th>
                  <th className="px-3 py-2.5 text-left min-w-[180px] font-semibold">Rekening Belanja</th>
                  <th className="px-3 py-2.5 text-left min-w-[200px] font-semibold">Uraian</th>
                  <th className="px-3 py-2.5 text-right min-w-[120px] font-semibold">Harga Satuan</th>
                  <th className="px-3 py-2.5 text-left min-w-[240px] font-semibold">
                    Bulan Aktif (Klik Salin Vol)
                  </th>
                  <th className="px-3 py-2.5 text-right min-w-[120px] font-semibold">Total Rp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredItems.map((it) => {
                  const isDone = doneIds.has(it.id);
                  const ms = getActiveMonths(it);
                  const uraian = it.uraian_custom?.trim() || it.nama_barang;
                  return (
                    <tr
                      key={it.id}
                      className={isDone ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'}
                    >
                      <td className="px-3 py-2.5 text-center align-top">
                        <button
                          type="button"
                          onClick={() => toggleDone(it.id)}
                          className="text-slate-400 hover:text-emerald-600"
                          title={isDone ? 'Tandai belum diinput' : 'Tandai sudah diinput'}
                        >
                          {isDone ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : (
                            <Square className="w-4 h-4 mx-auto" />
                          )}
                        </button>
                      </td>

                      {/* Kegiatan */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(it.uraian_kegiatan, `tkeg_${it.id}`, 'Kegiatan')
                            }
                            className="text-left group flex items-start gap-1.5 text-slate-800 hover:text-blue-700"
                          >
                            <Copy className="w-3 h-3 mt-0.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                            <span className="leading-snug font-medium">{it.uraian_kegiatan}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                stripTrailingDot(it.kode_kegiatan),
                                `tkegk_${it.id}`,
                                'Kode Kegiatan'
                              )
                            }
                            className="text-[10px] font-mono text-slate-500 hover:text-blue-700 underline-offset-2 hover:underline ml-4"
                          >
                            {stripTrailingDot(it.kode_kegiatan)}
                          </button>
                        </div>
                      </td>

                      {/* Rekening */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(it.nama_rekening_induk, `trek_${it.id}`, 'Rekening')
                            }
                            className="text-left group flex items-start gap-1.5 text-slate-800 hover:text-blue-700"
                          >
                            <Copy className="w-3 h-3 mt-0.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                            <span className="leading-snug font-medium">
                              {it.nama_rekening_induk}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(it.kode_rekening, `trekk_${it.id}`, 'Kode Rekening')
                            }
                            className="text-[10px] font-mono text-slate-500 hover:text-blue-700 hover:underline ml-4"
                          >
                            {it.kode_rekening}
                          </button>
                        </div>
                      </td>

                      {/* Uraian */}
                      <td className="px-3 py-2.5 align-top">
                        <button
                          type="button"
                          onClick={() => handleCopy(uraian, `tur_${it.id}`, 'Uraian')}
                          className="text-left group flex items-start gap-1.5 text-slate-900 hover:text-blue-700"
                        >
                          <Copy className="w-3 h-3 mt-0.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                          <span className="leading-snug font-semibold">{uraian}</span>
                        </button>
                      </td>

                      {/* Harga Satuan */}
                      <td className="px-3 py-2.5 align-top text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              String(Math.round(it.harga_satuan || 0)),
                              `thrg_${it.id}`,
                              'Harga Satuan'
                            )
                          }
                          className="inline-flex items-center gap-1 font-bold text-slate-900 hover:text-blue-700 tabular-nums"
                          title="Klik untuk menyalin angka harga satuan tanpa Rp/titik"
                        >
                          {formatNumber(Math.round(it.harga_satuan || 0))}
                          <Copy className="w-3 h-3 text-slate-400" />
                        </button>
                      </td>

                      {/* Active Months */}
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {ms.length > 0 ? (
                            ms.map((m) => (
                              <button
                                key={m.bulan}
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    formatPlainNumber(m.vol),
                                    `tm_${it.id}_${m.bulan}`,
                                    `Jumlah ${m.namaBulan}`
                                  )
                                }
                                className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 tabular-nums"
                                title={`Klik untuk salin jumlah ${formatPlainNumber(m.vol)} (${m.satuan})`}
                              >
                                {m.shortBulan}: {formatPlainNumber(m.vol)} {m.satuan}
                              </button>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Kosong</span>
                          )}
                        </div>
                      </td>

                      {/* Total */}
                      <td className="px-3 py-2.5 align-top text-right font-bold text-slate-900 tabular-nums">
                        {formatRupiah(it.total_tahunan)}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(it.id);
                            setViewMode('form');
                          }}
                          className="block ml-auto mt-1 text-[10px] font-semibold text-blue-700 hover:underline"
                        >
                          Buka Form →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
