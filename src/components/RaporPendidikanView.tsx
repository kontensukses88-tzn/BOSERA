import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  RaporPbdMeta,
  RaporRekomRow,
  RaporRkjpRow,
  RaporRktRow,
  RefKegiatan,
  SchoolProfile,
  UserRole,
} from '../types/rkas';
import { formatNumber, formatRupiah } from '../utils/rkasMath';
import {
  downloadRaporPbdTemplateExcel,
  exportRaporPbdWorkbookExcel,
  getRankedKegiatanSuggestions,
  ParsedRaporPbdResult,
  parseRaporPbdExcel,
} from '../utils/raporPbdExcel';

interface KegiatanArkasPickerProps {
  row: RaporRekomRow;
  kegiatanList: RefKegiatan[];
  disabled: boolean;
  onSelect: (kode: string) => void;
}

function KegiatanArkasPicker({
  row,
  kegiatanList,
  disabled,
  onSelect,
}: KegiatanArkasPickerProps) {
  const [searchMode, setSearchMode] = useState(false);
  const [q, setQ] = useState('');

  const matchText = useMemo(
    () =>
      [
        row.kegiatan_arkas_text,
        row.kegiatan_benahi,
        row.implementasi_kegiatan,
        row.identifikasi,
      ]
        .filter(Boolean)
        .join(' '),
    [row.kegiatan_arkas_text, row.kegiatan_benahi, row.implementasi_kegiatan, row.identifikasi]
  );

  const suggested = useMemo(
    () => getRankedKegiatanSuggestions(matchText, row.kode_kegiatan_arkas, kegiatanList, 6),
    [matchText, row.kode_kegiatan_arkas, kegiatanList]
  );

  const selectedObj = useMemo(
    () =>
      kegiatanList.find(
        (k) =>
          k.kode_kegiatan.replace(/\.+$/, '') ===
          (row.kode_kegiatan_arkas || '').replace(/\.+$/, '')
      ),
    [kegiatanList, row.kode_kegiatan_arkas]
  );

  const searchResults = useMemo(() => {
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) return suggested;
    return kegiatanList
      .filter(
        (k) =>
          k.kode_kegiatan.toLowerCase().includes(trimmed) ||
          k.uraian_kegiatan.toLowerCase().includes(trimmed) ||
          k.nama_komponen.toLowerCase().includes(trimmed)
      )
      .slice(0, 12);
  }, [q, kegiatanList, suggested]);

  if (searchMode && !disabled) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <div className="relative flex-1">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ketik kode / kata kunci..."
              className="w-full h-7 pl-6 pr-2 text-[11px] bg-white border border-blue-500 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchMode(false);
              setQ('');
            }}
            className="h-7 px-1.5 text-slate-500 hover:text-slate-800 border border-slate-300 rounded bg-white"
            title="Tutup pencarian"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        <div className="max-h-36 overflow-y-auto border border-slate-300 rounded bg-white divide-y divide-slate-100">
          {searchResults.length === 0 ? (
            <div className="px-2 py-2 text-[10px] text-slate-500 text-center">
              Tidak ditemukan
            </div>
          ) : (
            searchResults.map((k) => {
              const active = k.kode_kegiatan === row.kode_kegiatan_arkas;
              return (
                <button
                  key={k.kode_kegiatan}
                  type="button"
                  onClick={() => {
                    onSelect(k.kode_kegiatan);
                    setSearchMode(false);
                    setQ('');
                  }}
                  className={`w-full text-left px-2 py-1.5 text-[10px] leading-snug hover:bg-blue-50 transition ${
                    active ? 'bg-blue-50 font-semibold text-blue-900' : 'text-slate-700'
                  }`}
                >
                  <span className="font-mono-num font-semibold text-slate-900 mr-1">
                    {k.kode_kegiatan}
                  </span>
                  <span>{k.uraian_kegiatan}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <select
        value={row.kode_kegiatan_arkas}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value === '__SEARCH_ALL__') {
            setSearchMode(true);
            setQ('');
            return;
          }
          onSelect(e.target.value);
        }}
        title={
          selectedObj
            ? `${selectedObj.kode_kegiatan} ${selectedObj.uraian_kegiatan}`
            : 'Pilih padanan Kode Kegiatan ARKAS yang paling sesuai'
        }
        className="w-full h-7 px-2 text-[11px] font-mono-num bg-white border border-slate-300 rounded focus:outline-none focus:border-blue-900 disabled:bg-slate-100 disabled:text-slate-600"
      >
        <optgroup label={`Rekomendasi Terdekat (${suggested.length})`}>
          {suggested.map((k) => (
            <option key={k.kode_kegiatan} value={k.kode_kegiatan}>
              {k.kode_kegiatan} {k.uraian_kegiatan.slice(0, 44)}
              {k.uraian_kegiatan.length > 44 ? '…' : ''}
            </option>
          ))}
        </optgroup>
        {!disabled && kegiatanList.length > suggested.length && (
          <option value="__SEARCH_ALL__">Cari kegiatan lain ({kegiatanList.length} total)…</option>
        )}
      </select>
      {!disabled && kegiatanList.length > suggested.length && (
        <button
          type="button"
          onClick={() => {
            setSearchMode(true);
            setQ('');
          }}
          className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-800 hover:underline"
        >
          <Search className="w-2.5 h-2.5" />
          <span>Cari kegiatan lain</span>
        </button>
      )}
    </div>
  );
}

type PbdSubTab = 'prioritas' | 'keseluruhan' | 'rkjp' | 'rkt';

interface RaporPendidikanViewProps {
  school: SchoolProfile;
  role: UserRole;
  isLocked: boolean;
  kegiatanList: RefKegiatan[];
  meta: RaporPbdMeta | null;
  keseluruhan: RaporRekomRow[];
  prioritas: RaporRekomRow[];
  rkjpRows: RaporRkjpRow[];
  rktRows: RaporRktRow[];
  loading: boolean;
  saving: boolean;
  onImportRaporPbd: (parsed: ParsedRaporPbdResult) => Promise<void>;
  onToggleRekomToRkas: (
    row: RaporRekomRow,
    checked: boolean
  ) => Promise<{ ok: boolean; message: string; budgetItemId?: string }>;
  onUpdateRekomMapping: (
    rowId: string,
    sheetType: 'keseluruhan' | 'prioritas',
    newKodeKegiatan: string
  ) => Promise<void>;
  onSaveRkjpRows: (rows: RaporRkjpRow[]) => Promise<void>;
  onSaveRktRows: (rows: RaporRktRow[]) => Promise<void>;
  onSyncRktFromRkas: () => Promise<number>;
  onClearData: () => Promise<void>;
  onOpenWorksheetFiltered: (searchQuery: string) => void;
}

export const RaporPendidikanView: React.FC<RaporPendidikanViewProps> = ({
  school,
  role,
  isLocked,
  kegiatanList,
  meta,
  keseluruhan,
  prioritas,
  rkjpRows,
  rktRows,
  loading,
  saving,
  onImportRaporPbd,
  onToggleRekomToRkas,
  onUpdateRekomMapping,
  onSaveRkjpRows,
  onSaveRktRows,
  onSyncRktFromRkas,
  onClearData,
  onOpenWorksheetFiltered,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [subTab, setSubTab] = useState<PbdSubTab>('prioritas');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CHECKED' | 'UNCHECKED'>('ALL');
  const [identFilter, setIdentFilter] = useState('ALL');
  const [uploading, setUploading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [syncingRkt, setSyncingRkt] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; jumpQuery?: string } | null>(
    null
  );

  // RKJP Modal
  const [rkjpModalOpen, setRkjpModalOpen] = useState(false);
  const [editingRkjpId, setEditingRkjpId] = useState<string | null>(null);
  const [rkjpForm, setRkjpForm] = useState<{
    identifikasi: string;
    akar_masalah: string;
    kegiatan_benahi: string;
    implementasi_kegiatan: string;
    membutuhkan_biaya: 'Ya' | 'Tidak';
  }>({
    identifikasi: '',
    akar_masalah: '',
    kegiatan_benahi: '',
    implementasi_kegiatan: '',
    membutuhkan_biaya: 'Ya',
  });

  // RKT Modal
  const [rktModalOpen, setRktModalOpen] = useState(false);
  const [editingRktId, setEditingRktId] = useState<string | null>(null);
  const [rktForm, setRktForm] = useState<{
    kegiatan_benahi: string;
    implementasi_kegiatan: string;
    kode_kegiatan: string;
    kegiatan_arkas: string;
    uraian_kegiatan_arkas: string;
    bulan_dianggarkan: string;
    jumlah: number;
    satuan: string;
    harga_satuan: number;
  }>({
    kegiatan_benahi: '',
    implementasi_kegiatan: '',
    kode_kegiatan: '',
    kegiatan_arkas: '',
    uraian_kegiatan_arkas: '',
    bulan_dianggarkan: 'Januari',
    jumlah: 1,
    satuan: 'Kegiatan',
    harga_satuan: 0,
  });

  const canEdit = role === 'bendahara' && !isLocked;

  const hasData =
    !!meta ||
    keseluruhan.length > 0 ||
    prioritas.length > 0 ||
    rkjpRows.length > 0 ||
    rktRows.length > 0;

  const checkedPrioritasCount = useMemo(
    () => prioritas.filter((r) => r.checked).length,
    [prioritas]
  );

  const totalRktBudget = useMemo(
    () => rktRows.reduce((acc, r) => acc + (Number(r.total) || 0), 0),
    [rktRows]
  );

  const identOptionsKeseluruhan = useMemo(
    () => Array.from(new Set(keseluruhan.map((r) => r.identifikasi).filter(Boolean))).sort(),
    [keseluruhan]
  );

  const filteredPrioritas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return prioritas.filter((r) => {
      if (statusFilter === 'CHECKED' && !r.checked) return false;
      if (statusFilter === 'UNCHECKED' && r.checked) return false;
      if (!q) return true;
      return (
        r.identifikasi.toLowerCase().includes(q) ||
        r.akar_masalah_1.toLowerCase().includes(q) ||
        r.akar_masalah_2.toLowerCase().includes(q) ||
        r.kegiatan_benahi.toLowerCase().includes(q) ||
        r.implementasi_kegiatan.toLowerCase().includes(q) ||
        r.kegiatan_arkas_text.toLowerCase().includes(q) ||
        r.kode_kegiatan_arkas.toLowerCase().includes(q)
      );
    });
  }, [prioritas, statusFilter, searchTerm]);

  const filteredKeseluruhan = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return keseluruhan.filter((r) => {
      if (identFilter !== 'ALL' && r.identifikasi !== identFilter) return false;
      if (!q) return true;
      return (
        r.identifikasi.toLowerCase().includes(q) ||
        r.akar_masalah_1.toLowerCase().includes(q) ||
        r.akar_masalah_2.toLowerCase().includes(q) ||
        r.kegiatan_benahi.toLowerCase().includes(q) ||
        r.implementasi_kegiatan.toLowerCase().includes(q) ||
        r.kegiatan_arkas_text.toLowerCase().includes(q) ||
        r.kode_kegiatan_arkas.toLowerCase().includes(q)
      );
    });
  }, [keseluruhan, identFilter, searchTerm]);

  const filteredRkjp = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rkjpRows;
    return rkjpRows.filter(
      (r) =>
        r.identifikasi.toLowerCase().includes(q) ||
        r.akar_masalah.toLowerCase().includes(q) ||
        r.kegiatan_benahi.toLowerCase().includes(q) ||
        r.implementasi_kegiatan.toLowerCase().includes(q)
    );
  }, [rkjpRows, searchTerm]);

  const filteredRkt = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rktRows;
    return rktRows.filter(
      (r) =>
        r.kegiatan_benahi.toLowerCase().includes(q) ||
        r.kegiatan_arkas.toLowerCase().includes(q) ||
        r.kode_kegiatan.toLowerCase().includes(q) ||
        r.uraian_kegiatan_arkas.toLowerCase().includes(q)
    );
  }, [rktRows, searchTerm]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setNotice(null);
    try {
      const parsed = await parseRaporPbdExcel(file, kegiatanList);
      const totalParsed =
        parsed.keseluruhan.length +
        parsed.prioritas.length +
        parsed.rkjp.length +
        parsed.rkt.length;

      if (totalParsed === 0) {
        setNotice({
          ok: false,
          text: `Tidak ditemukan data pada sheet 2.1 REKOM. KESELURUHAN, 2.2 REKOM. PRIORITAS, 3. LEMBAR KERJA RKJP, atau 4. LEMBAR KERJA ARKAS. Sheet terdeteksi: ${parsed.meta.sheetNames.join(', ') || '-'}.`,
        });
        return;
      }

      await onImportRaporPbd(parsed);
      setSubTab(
        parsed.prioritas.length > 0
          ? 'prioritas'
          : parsed.keseluruhan.length > 0
          ? 'keseluruhan'
          : parsed.rkjp.length > 0
          ? 'rkjp'
          : 'rkt'
      );
      setNotice({
        ok: true,
        text: `Berhasil membaca ${file.name}: ${parsed.keseluruhan.length} Rekom. Keseluruhan, ${parsed.prioritas.length} Rekom. Prioritas, ${parsed.rkjp.length} baris RKJP, dan ${parsed.rkt.length} baris RKT/ARKAS.`,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text:
          err instanceof Error
            ? `Gagal membaca berkas Excel Rapor Pendidikan: ${err.message}`
            : 'Gagal membaca berkas Excel Rapor Pendidikan.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleRow = async (row: RaporRekomRow, nextChecked: boolean) => {
    if (!canEdit) return;
    setTogglingId(row.id);
    setNotice(null);
    try {
      const res = await onToggleRekomToRkas(row, nextChecked);
      setNotice({
        ok: res.ok,
        text: res.message,
        jumpQuery: nextChecked && res.ok ? row.identifikasi.split(' ')[0] : undefined,
      });
    } catch (err) {
      setNotice({
        ok: false,
        text:
          err instanceof Error
            ? `Gagal memperbarui status rekomendasi: ${err.message}`
            : 'Gagal memperbarui status rekomendasi.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleCheckAllPrioritas = async () => {
    if (!canEdit) return;
    const targets = prioritas.filter((r) => !r.checked);
    if (targets.length === 0) return;
    setNotice({ ok: true, text: `Memasukkan ${targets.length} kegiatan prioritas ke Kertas Kerja RKAS...` });
    let done = 0;
    try {
      for (const row of targets) {
        setTogglingId(row.id);
        const res = await onToggleRekomToRkas(row, true);
        if (res.ok) done++;
      }
      setNotice({
        ok: true,
        text: `${done} kegiatan Rekomendasi Prioritas berhasil dimasukkan ke Kertas Kerja RKAS, RKJP, dan RKT.`,
        jumpQuery: '[PBD Prioritas]',
      });
    } catch (err) {
      setNotice({
        ok: false,
        text:
          err instanceof Error
            ? `Gagal memproses sebagian rekomendasi (${done} berhasil): ${err.message}`
            : 'Gagal memproses rekomendasi prioritas.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSyncRkt = async () => {
    setSyncingRkt(true);
    try {
      const cnt = await onSyncRktFromRkas();
      setNotice({
        ok: true,
        text:
          cnt > 0
            ? `${cnt} baris RKT / Lembar Kerja ARKAS berhasil disinkronkan dengan volume dan harga terbaru di Kertas Kerja RKAS.`
            : 'Belum ada item bertanda PBD di Kertas Kerja RKAS untuk disinkronkan.',
      });
    } finally {
      setSyncingRkt(false);
    }
  };

  // RKJP Add/Edit helpers
  const openAddRkjp = () => {
    setEditingRkjpId(null);
    setRkjpForm({
      identifikasi: '',
      akar_masalah: '',
      kegiatan_benahi: '',
      implementasi_kegiatan: '',
      membutuhkan_biaya: 'Ya',
    });
    setRkjpModalOpen(true);
  };

  const openEditRkjp = (row: RaporRkjpRow) => {
    setEditingRkjpId(row.id);
    setRkjpForm({
      identifikasi: row.identifikasi,
      akar_masalah: row.akar_masalah,
      kegiatan_benahi: row.kegiatan_benahi,
      implementasi_kegiatan: row.implementasi_kegiatan,
      membutuhkan_biaya: row.membutuhkan_biaya,
    });
    setRkjpModalOpen(true);
  };

  const submitRkjpForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rkjpForm.identifikasi.trim() || !rkjpForm.kegiatan_benahi.trim()) return;
    let next: RaporRkjpRow[];
    if (editingRkjpId) {
      next = rkjpRows.map((r) => (r.id === editingRkjpId ? { ...r, ...rkjpForm } : r));
    } else {
      next = [
        ...rkjpRows,
        {
          id: `rkjp_man_${Date.now()}`,
          no: rkjpRows.length + 1,
          ...rkjpForm,
          sourceType: 'manual',
        },
      ];
    }
    await onSaveRkjpRows(next);
    setRkjpModalOpen(false);
    setNotice({ ok: true, text: 'Baris Lembar Kerja RKJP berhasil disimpan.' });
  };

  const deleteRkjpRow = async (id: string) => {
    await onSaveRkjpRows(rkjpRows.filter((r) => r.id !== id));
  };

  // RKT Add/Edit helpers
  const openAddRkt = () => {
    setEditingRktId(null);
    setRktForm({
      kegiatan_benahi: '',
      implementasi_kegiatan: '',
      kode_kegiatan: kegiatanList[0]?.kode_kegiatan || '04.06.03.',
      kegiatan_arkas: kegiatanList[0]?.uraian_kegiatan || '',
      uraian_kegiatan_arkas: '',
      bulan_dianggarkan: 'Januari',
      jumlah: 1,
      satuan: 'Kegiatan',
      harga_satuan: 0,
    });
    setRktModalOpen(true);
  };

  const openEditRkt = (row: RaporRktRow) => {
    setEditingRktId(row.id);
    setRktForm({
      kegiatan_benahi: row.kegiatan_benahi,
      implementasi_kegiatan: row.implementasi_kegiatan,
      kode_kegiatan: row.kode_kegiatan,
      kegiatan_arkas: row.kegiatan_arkas,
      uraian_kegiatan_arkas: row.uraian_kegiatan_arkas,
      bulan_dianggarkan: row.bulan_dianggarkan,
      jumlah: row.jumlah,
      satuan: row.satuan,
      harga_satuan: row.harga_satuan,
    });
    setRktModalOpen(true);
  };

  const submitRktForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rktForm.kegiatan_benahi.trim() && !rktForm.uraian_kegiatan_arkas.trim()) return;
    const total = Math.round((Number(rktForm.jumlah) || 0) * (Number(rktForm.harga_satuan) || 0));
    let next: RaporRktRow[];
    if (editingRktId) {
      next = rktRows.map((r) => (r.id === editingRktId ? { ...r, ...rktForm, total } : r));
    } else {
      next = [
        ...rktRows,
        {
          id: `rkt_man_${Date.now()}`,
          no: rktRows.length + 1,
          ...rktForm,
          total,
          sourceType: 'manual',
        },
      ];
    }
    await onSaveRktRows(next);
    setRktModalOpen(false);
    setNotice({ ok: true, text: 'Baris RKT / Lembar Kerja ARKAS berhasil disimpan.' });
  };

  const deleteRktRow = async (id: string) => {
    await onSaveRktRows(rktRows.filter((r) => r.id !== id));
  };

  return (
    <div className="p-3.5 sm:p-6 max-w-[1440px] w-full mx-auto space-y-4 sm:space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">
            Rapor Pendidikan & Perencanaan Berbasis Data (PBD)
          </h1>
          <p className="text-xs text-slate-600 max-w-3xl">
            Unggah berkas Excel unduhan Rapor Pendidikan untuk membaca otomatis sheet{' '}
            <strong className="text-slate-800">2.1 REKOM. KESELURUHAN</strong>,{' '}
            <strong className="text-slate-800">2.2 REKOM. PRIORITAS</strong>,{' '}
            <strong className="text-slate-800">3. LEMBAR KERJA RKJP</strong>, dan{' '}
            <strong className="text-slate-800">4. LEMBAR KERJA ARKAS (RKT)</strong>. Ceklis kegiatan prioritas untuk langsung memasukkannya ke Kertas Kerja RKAS.
          </p>
          {meta && (
            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Berkas: {meta.fileName}</span>
              <span aria-hidden="true">·</span>
              <span>Data Rapor {meta.tahunRapor}</span>
              <span aria-hidden="true">·</span>
              <span>
                {meta.countKeseluruhan} Rekom. Keseluruhan / {meta.countPrioritas} Rekom. Prioritas
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEdit && (
            <button
              type="button"
              disabled={uploading || saving}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Membaca Excel...' : 'Upload Excel Rapor Pendidikan'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadRaporPbdTemplateExcel(school)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Template Contoh</span>
          </button>

          {hasData && (
            <button
              type="button"
              onClick={() =>
                exportRaporPbdWorkbookExcel(
                  school,
                  meta,
                  keseluruhan,
                  prioritas,
                  rkjpRows,
                  rktRows,
                  'all'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ekspor 4 Sheet PBD</span>
            </button>
          )}

          {hasData && canEdit && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Data</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
            notice.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {notice.jumpQuery && (
              <button
                type="button"
                onClick={() => onOpenWorksheetFiltered(notice.jumpQuery || '')}
                className="inline-flex items-center gap-1 px-3 py-1 font-medium bg-emerald-800 text-white rounded-md hover:bg-emerald-700 whitespace-nowrap"
              >
                <span>Buka Kertas Kerja RKAS</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-600 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            2.1 Rekom. Keseluruhan
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatNumber(keseluruhan.length)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Rekomendasi perbaikan layanan
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            2.2 Rekom. Prioritas
          </div>
          <div className="text-xl font-bold text-blue-900 font-mono-num mt-1">
            {checkedPrioritasCount} / {prioritas.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Sudah diceklis masuk ke RKAS
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            3. Lembar Kerja RKJP
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono-num mt-1">
            {formatNumber(rkjpRows.length)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Rencana kegiatan benahi
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">
            4. RKT / Lembar Kerja ARKAS
          </div>
          <div className="text-xl font-bold text-emerald-800 font-mono-num mt-1">
            {formatRupiah(totalRktBudget)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {formatNumber(rktRows.length)} rincian anggaran RKT
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs matching official sheets */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 bg-slate-50/60">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'prioritas', label: `2.2 Rekom. Prioritas (${prioritas.length})` },
              { id: 'keseluruhan', label: `2.1 Rekom. Keseluruhan (${keseluruhan.length})` },
              { id: 'rkjp', label: `3. Lembar Kerja RKJP (${rkjpRows.length})` },
              { id: 'rkt', label: `4. RKT / Lembar Kerja ARKAS (${rktRows.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  setSearchTerm('');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari indikator, akar masalah, kegiatan..."
                className="w-60 h-8.5 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>

            {subTab === 'prioritas' && (
              <>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'ALL' | 'CHECKED' | 'UNCHECKED')
                  }
                  className="h-8.5 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="CHECKED">Sudah Masuk RKAS</option>
                  <option value="UNCHECKED">Belum Dipilih</option>
                </select>
                {canEdit && prioritas.some((r) => !r.checked) && (
                  <button
                    type="button"
                    disabled={saving || togglingId !== null}
                    onClick={handleCheckAllPrioritas}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    Ceklis Semua Prioritas
                  </button>
                )}
              </>
            )}

            {subTab === 'keseluruhan' && identOptionsKeseluruhan.length > 0 && (
              <select
                value={identFilter}
                onChange={(e) => setIdentFilter(e.target.value)}
                className="h-8.5 px-2.5 text-xs bg-white border border-slate-300 rounded-lg max-w-[240px]"
              >
                <option value="ALL">Semua Identifikasi</option>
                {identOptionsKeseluruhan.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {subTab === 'rkjp' && (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={openAddRkjp}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris RKJP</span>
                  </button>
                )}
                {rkjpRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportRaporPbdWorkbookExcel(
                        school,
                        meta,
                        keseluruhan,
                        prioritas,
                        rkjpRows,
                        rktRows,
                        'rkjp'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Ekspor RKJP</span>
                  </button>
                )}
              </>
            )}

            {subTab === 'rkt' && (
              <>
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={syncingRkt || saving}
                      onClick={handleSyncRkt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingRkt ? 'animate-spin' : ''}`} />
                      <span>Sinkron dari Kertas Kerja</span>
                    </button>
                    <button
                      type="button"
                      onClick={openAddRkt}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Baris RKT</span>
                    </button>
                  </>
                )}
                {rktRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportRaporPbdWorkbookExcel(
                        school,
                        meta,
                        keseluruhan,
                        prioritas,
                        rkjpRows,
                        rktRows,
                        'rkt'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Ekspor RKT</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Loading state */}
        {loading ? (
          <div className="p-8 space-y-3">
            <div className="h-8 bg-slate-100 rounded animate-pulse" />
            <div className="h-14 bg-slate-100 rounded animate-pulse" />
            <div className="h-14 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : !hasData && subTab !== 'rkjp' && subTab !== 'rkt' ? (
          /* Empty State when no Rapor Pendidikan Excel uploaded yet */
          <div className="p-12 text-center space-y-4">
            <div className="max-w-lg mx-auto space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                Belum Ada Data Rapor Pendidikan
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Unggah berkas Excel unduhan dari platform Rapor Pendidikan Kemendikdasmen (format .xlsx) yang memuat sheet{' '}
                <strong>2.1 REKOM. KESELURUHAN</strong>, <strong>2.2 REKOM. PRIORITAS</strong>,{' '}
                <strong>3. LEMBAR KERJA RKJP</strong>, dan <strong>4. LEMBAR KERJA ARKAS</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Excel Rapor Pendidikan</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadRaporPbdTemplateExcel(school)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Template Format</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* TAB 1: 2.2 REKOMENDASI PRIORITAS */}
            {subTab === 'prioritas' && (
              <table className="w-full border-collapse text-xs min-w-[1080px]">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="w-12 px-3 py-2.5 text-center font-semibold border-r border-slate-700">
                      Pilih
                    </th>
                    <th className="w-10 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                      No
                    </th>
                    <th className="w-44 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                      Identifikasi
                    </th>
                    <th className="w-48 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                      Akar Masalah (Level 1 / 2)
                    </th>
                    <th className="w-56 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                      Inspirasi Kegiatan Benahi & Implementasi
                    </th>
                    <th className="w-64 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                      Padanan Kegiatan ARKAS
                    </th>
                    <th className="w-20 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                      Biaya?
                    </th>
                    <th className="w-28 px-2 py-2.5 text-center font-semibold">
                      Status RKAS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredPrioritas.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        Tidak ada baris Rekomendasi Prioritas yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPrioritas.map((row) => {
                      const isBusy = togglingId === row.id;
                      return (
                        <tr
                          key={row.id}
                          className={row.checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-3 text-center align-top border-r border-slate-200">
                            <input
                              type="checkbox"
                              checked={row.checked}
                              disabled={!canEdit || isBusy}
                              onChange={(e) => handleToggleRow(row, e.target.checked)}
                              aria-label={`Masukkan kegiatan ${row.kegiatan_benahi} ke Kertas Kerja RKAS`}
                              className="w-4 h-4 accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="px-2 py-3 text-center align-top font-mono-num text-slate-500 border-r border-slate-200">
                            {row.no}
                          </td>
                          <td className="px-3 py-3 align-top font-semibold text-slate-900 border-r border-slate-200">
                            {row.identifikasi}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 border-r border-slate-200 space-y-1">
                            <div>{row.akar_masalah_1 || '-'}</div>
                            {row.akar_masalah_2 && (
                              <div className="text-[11px] text-slate-500">
                                Sub: {row.akar_masalah_2}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top border-r border-slate-200 space-y-1">
                            <div className="font-medium text-slate-900">{row.kegiatan_benahi}</div>
                            {row.implementasi_kegiatan && (
                              <div className="text-[11px] text-slate-600 leading-relaxed">
                                {row.implementasi_kegiatan}
                              </div>
                            )}
                            {row.tautan_referensi && row.tautan_referensi.startsWith('http') && (
                              <a
                                href={row.tautan_referensi}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800 hover:underline pt-0.5"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Referensi Benahi</span>
                              </a>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top border-r border-slate-200 space-y-1.5">
                            <div className="text-[11px] text-slate-600">
                              {row.kegiatan_arkas_text || '-'}
                            </div>
                            <KegiatanArkasPicker
                              row={row}
                              kegiatanList={kegiatanList}
                              disabled={!canEdit || row.checked}
                              onSelect={(kode) =>
                                onUpdateRekomMapping(row.id, 'prioritas', kode)
                              }
                            />
                          </td>
                          <td className="px-2 py-3 text-center align-top border-r border-slate-200 font-medium text-slate-800">
                            {row.membutuhkan_biaya}
                          </td>
                          <td className="px-2 py-3 text-center align-top">
                            {isBusy ? (
                              <span className="text-[11px] text-slate-500">Menyimpan...</span>
                            ) : row.checked ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWorksheetFiltered(row.identifikasi.split(' ')[0])
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Di RKAS</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Belum dipilih</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB 2: 2.1 REKOMENDASI KESELURUHAN */}
            {subTab === 'keseluruhan' && (
              <table className="w-full border-collapse text-xs min-w-[1080px]">
                <thead>
                  <tr className="bg-blue-900 text-white">
                    <th className="w-12 px-3 py-2.5 text-center font-semibold border-r border-blue-800">
                      Pilih
                    </th>
                    <th className="w-10 px-2 py-2.5 text-center font-semibold border-r border-blue-800">
                      No
                    </th>
                    <th className="w-44 px-3 py-2.5 text-left font-semibold border-r border-blue-800">
                      Identifikasi
                    </th>
                    <th className="w-48 px-3 py-2.5 text-left font-semibold border-r border-blue-800">
                      Akar Masalah (Level 1 / 2)
                    </th>
                    <th className="w-60 px-3 py-2.5 text-left font-semibold border-r border-blue-800">
                      Inspirasi Kegiatan Benahi
                    </th>
                    <th className="w-64 px-3 py-2.5 text-left font-semibold border-r border-blue-800">
                      Padanan Kegiatan ARKAS
                    </th>
                    <th className="w-28 px-2 py-2.5 text-center font-semibold">
                      Status RKAS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredKeseluruhan.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Tidak ada baris Rekomendasi Keseluruhan yang cocok.
                      </td>
                    </tr>
                  ) : (
                    filteredKeseluruhan.map((row) => {
                      const isBusy = togglingId === row.id;
                      return (
                        <tr
                          key={row.id}
                          className={row.checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-3 text-center align-top border-r border-slate-200">
                            <input
                              type="checkbox"
                              checked={row.checked}
                              disabled={!canEdit || isBusy}
                              onChange={(e) => handleToggleRow(row, e.target.checked)}
                              aria-label={`Masukkan ${row.kegiatan_benahi} ke Kertas Kerja RKAS`}
                              className="w-4 h-4 accent-blue-900 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="px-2 py-3 text-center align-top font-mono-num text-slate-500 border-r border-slate-200">
                            {row.no}
                          </td>
                          <td className="px-3 py-3 align-top font-semibold text-slate-900 border-r border-slate-200">
                            {row.identifikasi}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 border-r border-slate-200 space-y-1">
                            <div>{row.akar_masalah_1 || '-'}</div>
                            {row.akar_masalah_2 && (
                              <div className="text-[11px] text-slate-500">
                                Sub: {row.akar_masalah_2}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top border-r border-slate-200 space-y-1">
                            <div className="font-medium text-slate-900">{row.kegiatan_benahi}</div>
                            {row.implementasi_kegiatan && (
                              <div className="text-[11px] text-slate-600 leading-relaxed">
                                {row.implementasi_kegiatan}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top border-r border-slate-200 space-y-1.5">
                            <div className="text-[11px] text-slate-600">
                              {row.kegiatan_arkas_text || '-'}
                            </div>
                            <KegiatanArkasPicker
                              row={row}
                              kegiatanList={kegiatanList}
                              disabled={!canEdit || row.checked}
                              onSelect={(kode) =>
                                onUpdateRekomMapping(row.id, 'keseluruhan', kode)
                              }
                            />
                          </td>
                          <td className="px-2 py-3 text-center align-top">
                            {isBusy ? (
                              <span className="text-[11px] text-slate-500">Menyimpan...</span>
                            ) : row.checked ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenWorksheetFiltered(row.identifikasi.split(' ')[0])
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Di RKAS</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB 3: 3. LEMBAR KERJA RKJP */}
            {subTab === 'rkjp' && (
              <div>
                <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      3. LEMBAR KERJA RKJP (RENCANA KERJA JANGKA PENDEK)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {school.nama_sekolah} (NPSN {school.npsn}) · Baris otomatis terisi saat Anda menceklis Rekomendasi Prioritas atau mengunggah sheet RKJP.
                    </div>
                  </div>
                </div>
                <table className="w-full border-collapse text-xs min-w-[960px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="w-12 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                        No
                      </th>
                      <th className="w-52 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Identifikasi
                      </th>
                      <th className="w-56 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Akar Masalah
                      </th>
                      <th className="w-60 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Kegiatan Benahi
                      </th>
                      <th className="px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Penjelasan Implementasi Kegiatan
                      </th>
                      <th className="w-32 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                        Membutuhkan Biaya?
                      </th>
                      {canEdit && (
                        <th className="w-24 px-2 py-2.5 text-center font-semibold">
                          Aksi
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRkjp.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canEdit ? 7 : 6}
                          className="px-4 py-10 text-center text-slate-500"
                        >
                          Belum ada data Lembar Kerja RKJP. Ceklis kegiatan di tab{' '}
                          <strong>2.2 Rekom. Prioritas</strong> atau klik{' '}
                          <strong>Tambah Baris RKJP</strong>.
                        </td>
                      </tr>
                    ) : (
                      filteredRkjp.map((row, idx) => (
                        <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="px-2 py-3 text-center align-top font-mono-num text-slate-600 border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3 align-top font-medium text-slate-900 border-r border-slate-200">
                            {row.identifikasi}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 border-r border-slate-200">
                            {row.akar_masalah || '-'}
                          </td>
                          <td className="px-3 py-3 align-top font-medium text-slate-900 border-r border-slate-200">
                            {row.kegiatan_benahi}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 border-r border-slate-200 leading-relaxed">
                            {row.implementasi_kegiatan || '-'}
                          </td>
                          <td className="px-2 py-3 text-center align-top border-r border-slate-200 font-semibold text-slate-900">
                            {row.membutuhkan_biaya}
                          </td>
                          {canEdit && (
                            <td className="px-2 py-3 text-center align-top">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Edit baris RKJP"
                                  onClick={() => openEditRkjp(row)}
                                  className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Hapus baris RKJP"
                                  onClick={() => deleteRkjpRow(row.id)}
                                  className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 4: 4. LEMBAR KERJA ARKAS (RKT) */}
            {subTab === 'rkt' && (
              <div>
                <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      4. LEMBAR KERJA ARKAS (RENCANA KERJA TAHUNAN / RKT)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Rincian kegiatan benahi yang membutuhkan anggaran sebagai rujukan input ARKAS TA {school.tahun_anggaran}. Gunakan tombol Sinkron untuk menarik volume & harga terkini dari Kertas Kerja RKAS.
                    </div>
                  </div>
                </div>
                <table className="w-full border-collapse text-xs min-w-[1220px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="w-10 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                        No
                      </th>
                      <th className="w-48 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Kegiatan Benahi
                      </th>
                      <th className="w-52 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Penjelasan Implementasi Kegiatan
                      </th>
                      <th className="w-52 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Kegiatan ARKAS
                      </th>
                      <th className="w-48 px-3 py-2.5 text-left font-semibold border-r border-slate-700">
                        Uraian Kegiatan ARKAS
                      </th>
                      <th className="w-28 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                        Bulan Dianggarkan
                      </th>
                      <th className="w-16 px-2 py-2.5 text-right font-semibold border-r border-slate-700">
                        Jumlah
                      </th>
                      <th className="w-20 px-2 py-2.5 text-center font-semibold border-r border-slate-700">
                        Satuan
                      </th>
                      <th className="w-28 px-2 py-2.5 text-right font-semibold border-r border-slate-700">
                        Harga Satuan
                      </th>
                      <th className="w-32 px-3 py-2.5 text-right font-semibold border-r border-slate-700">
                        Total (Rp)
                      </th>
                      {canEdit && (
                        <th className="w-20 px-2 py-2.5 text-center font-semibold">
                          Aksi
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRkt.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canEdit ? 11 : 10}
                          className="px-4 py-10 text-center text-slate-500"
                        >
                          Belum ada data RKT / Lembar Kerja ARKAS. Ceklis kegiatan prioritas atau klik{' '}
                          <strong>Tambah Baris RKT</strong>.
                        </td>
                      </tr>
                    ) : (
                      filteredRkt.map((row, idx) => (
                        <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="px-2 py-3 text-center align-top font-mono-num text-slate-600 border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3 align-top font-medium text-slate-900 border-r border-slate-200">
                            {row.kegiatan_benahi}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 border-r border-slate-200">
                            {row.implementasi_kegiatan || '-'}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-800 border-r border-slate-200">
                            {row.kode_kegiatan && (
                              <div className="font-mono-num text-[11px] font-semibold text-blue-900">
                                {row.kode_kegiatan}
                              </div>
                            )}
                            <div>{row.kegiatan_arkas || '-'}</div>
                          </td>
                          <td className="px-3 py-3 align-top text-slate-900 border-r border-slate-200">
                            {row.uraian_kegiatan_arkas || '-'}
                          </td>
                          <td className="px-2 py-3 text-center align-top text-slate-700 border-r border-slate-200">
                            {row.bulan_dianggarkan || '-'}
                          </td>
                          <td className="px-2 py-3 text-right align-top font-mono-num text-slate-900 border-r border-slate-200">
                            {formatNumber(row.jumlah)}
                          </td>
                          <td className="px-2 py-3 text-center align-top text-slate-700 border-r border-slate-200">
                            {row.satuan || '-'}
                          </td>
                          <td className="px-2 py-3 text-right align-top font-mono-num text-slate-900 border-r border-slate-200">
                            {formatRupiah(row.harga_satuan)}
                          </td>
                          <td className="px-3 py-3 text-right align-top font-mono-num font-semibold text-slate-900 border-r border-slate-200">
                            {formatRupiah(row.total)}
                          </td>
                          {canEdit && (
                            <td className="px-2 py-3 text-center align-top">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Edit baris RKT"
                                  onClick={() => openEditRkt(row)}
                                  className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-blue-50 rounded"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Hapus baris RKT"
                                  onClick={() => deleteRktRow(row.id)}
                                  className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                    {filteredRkt.length > 0 && (
                      <tr className="bg-slate-900 text-white font-semibold">
                        <td colSpan={9} className="px-3 py-2.5 text-right border-r border-slate-700">
                          TOTAL RENCANA ANGGARAN RKT / LEMBAR KERJA ARKAS
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num border-r border-slate-700">
                          {formatRupiah(
                            filteredRkt.reduce((sum, r) => sum + (Number(r.total) || 0), 0)
                          )}
                        </td>
                        {canEdit && <td />}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Add/Edit RKJP Row */}
      {rkjpModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={submitRkjpForm}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingRkjpId ? 'Edit Baris Lembar Kerja RKJP' : 'Tambah Baris Lembar Kerja RKJP'}
              </h3>
              <button
                type="button"
                onClick={() => setRkjpModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Identifikasi (Indikator Prioritas)
                </label>
                <input
                  type="text"
                  required
                  value={rkjpForm.identifikasi}
                  onChange={(e) => setRkjpForm((f) => ({ ...f, identifikasi: e.target.value }))}
                  placeholder="Contoh: A.1 Kemampuan literasi"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Akar Masalah</label>
                <input
                  type="text"
                  value={rkjpForm.akar_masalah}
                  onChange={(e) => setRkjpForm((f) => ({ ...f, akar_masalah: e.target.value }))}
                  placeholder="Contoh: A.1.3 Kompetensi membaca teks sastra"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kegiatan Benahi</label>
                <textarea
                  required
                  rows={2}
                  value={rkjpForm.kegiatan_benahi}
                  onChange={(e) => setRkjpForm((f) => ({ ...f, kegiatan_benahi: e.target.value }))}
                  placeholder="Contoh: Peningkatan kompetensi guru melalui Komunitas Belajar"
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Penjelasan Implementasi Kegiatan
                </label>
                <textarea
                  rows={3}
                  value={rkjpForm.implementasi_kegiatan}
                  onChange={(e) =>
                    setRkjpForm((f) => ({ ...f, implementasi_kegiatan: e.target.value }))
                  }
                  placeholder="Rincian langkah implementasi di satuan pendidikan..."
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Apakah Kegiatan Membutuhkan Biaya?
                </label>
                <select
                  value={rkjpForm.membutuhkan_biaya}
                  onChange={(e) =>
                    setRkjpForm((f) => ({
                      ...f,
                      membutuhkan_biaya: e.target.value as 'Ya' | 'Tidak',
                    }))
                  }
                  className="w-40 h-9 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Ya">Ya</option>
                  <option value="Tidak">Tidak</option>
                </select>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRkjpModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                Simpan RKJP
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add/Edit RKT Row */}
      {rktModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={submitRktForm}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingRktId
                  ? 'Edit Baris RKT / Lembar Kerja ARKAS'
                  : 'Tambah Baris RKT / Lembar Kerja ARKAS'}
              </h3>
              <button
                type="button"
                onClick={() => setRktModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Kegiatan Benahi</label>
                <input
                  type="text"
                  required
                  value={rktForm.kegiatan_benahi}
                  onChange={(e) => setRktForm((f) => ({ ...f, kegiatan_benahi: e.target.value }))}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Penjelasan Implementasi Kegiatan
                </label>
                <textarea
                  rows={2}
                  value={rktForm.implementasi_kegiatan}
                  onChange={(e) =>
                    setRktForm((f) => ({ ...f, implementasi_kegiatan: e.target.value }))
                  }
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Padanan Kegiatan ARKAS
                </label>
                <select
                  value={rktForm.kode_kegiatan}
                  onChange={(e) => {
                    const hit = kegiatanList.find((k) => k.kode_kegiatan === e.target.value);
                    setRktForm((f) => ({
                      ...f,
                      kode_kegiatan: e.target.value,
                      kegiatan_arkas: hit?.uraian_kegiatan || f.kegiatan_arkas,
                    }));
                  }}
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg bg-white"
                >
                  {kegiatanList.map((k) => (
                    <option key={k.kode_kegiatan} value={k.kode_kegiatan}>
                      {k.kode_kegiatan} — {k.uraian_kegiatan}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Uraian Kegiatan ARKAS (Rincian Barang/Jasa)
                </label>
                <input
                  type="text"
                  required
                  value={rktForm.uraian_kegiatan_arkas}
                  onChange={(e) =>
                    setRktForm((f) => ({ ...f, uraian_kegiatan_arkas: e.target.value }))
                  }
                  placeholder="Contoh: Konsumsi rapat komunitas belajar / honor narasumber"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Bulan</label>
                  <input
                    type="text"
                    value={rktForm.bulan_dianggarkan}
                    onChange={(e) =>
                      setRktForm((f) => ({ ...f, bulan_dianggarkan: e.target.value }))
                    }
                    placeholder="Jan, Jul"
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={rktForm.jumlah}
                    onChange={(e) =>
                      setRktForm((f) => ({ ...f, jumlah: Number(e.target.value) || 0 }))
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={rktForm.satuan}
                    onChange={(e) => setRktForm((f) => ({ ...f, satuan: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={rktForm.harga_satuan}
                    onChange={(e) =>
                      setRktForm((f) => ({ ...f, harga_satuan: Number(e.target.value) || 0 }))
                    }
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                <span className="font-medium text-slate-600">Total Otomatis (Jumlah × Harga)</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatRupiah((Number(rktForm.jumlah) || 0) * (Number(rktForm.harga_satuan) || 0))}
                </span>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRktModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                Simpan RKT
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Clear Modal */}
      {confirmClear && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Hapus Semua Data Rapor Pendidikan & PBD?
            </h3>
            <p className="text-xs text-slate-600">
              Tindakan ini menghapus data unggahan Rekomendasi Keseluruhan, Rekomendasi Prioritas, RKJP, dan RKT di cloud. Rincian yang sudah masuk ke Kertas Kerja RKAS tidak akan terhapus otomatis.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onClearData();
                  setConfirmClear(false);
                  setNotice({ ok: true, text: 'Seluruh data Rapor Pendidikan & PBD telah dihapus.' });
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
