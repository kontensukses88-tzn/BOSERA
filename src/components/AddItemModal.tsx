import React, { useEffect, useMemo, useState } from 'react';
import { Check, Lock, Search, Trash2, Unlock, X } from 'lucide-react';
import { REF_KEGIATAN_LIST, SNP_LIST } from '../data/refKegiatan';
import {
  filterDefaultCatalog,
  IndexedCatalogItem,
  searchCatalog,
} from '../data/refRekeningBarang';
import { RefKegiatan, RefRekeningBarang, SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';
import { AddItemPreset } from './AnalisisBelanjaView';

export interface BatchCatalogEntry {
  barang: RefRekeningBarang;
  uraianCustom: string;
  overrideHarga?: number;
}

interface SelectedEntryState {
  barang: RefRekeningBarang;
  uraianCustom: string;
  unlockHarga: boolean;
  hargaCustom: number;
}

interface AddItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: SchoolProfile;
  customRefs: RefRekeningBarang[];
  kegiatanList?: RefKegiatan[];
  initialPreset?: AddItemPreset | null;
  onConfirmAdd: (
    kegiatan: RefKegiatan,
    barang: RefRekeningBarang,
    uraianCustom: string,
    sumberDana: string,
    overrideHarga?: number
  ) => Promise<void>;
  onConfirmAddBatch?: (
    kegiatan: RefKegiatan,
    entries: BatchCatalogEntry[],
    sumberDana: string
  ) => Promise<void>;
}

export const AddItemModal: React.FC<AddItemModalProps> = ({
  isOpen,
  onClose,
  school,
  customRefs,
  kegiatanList,
  initialPreset,
  onConfirmAdd,
  onConfirmAddBatch,
}) => {
  const activeKegiatanList = useMemo(
    () => (kegiatanList && kegiatanList.length > 0 ? kegiatanList : REF_KEGIATAN_LIST),
    [kegiatanList]
  );

  const kegSnpOptions = useMemo(() => {
    const map = new Map<string, string>(SNP_LIST.map((s) => [s.kode, s.nama]));
    for (const k of activeKegiatanList) {
      if (k.kode_program_snp && !map.has(k.kode_program_snp)) {
        map.set(k.kode_program_snp, k.nama_snp || 'Standar Nasional Pendidikan');
      }
    }
    return Array.from(map.entries())
      .map(([kode, nama]) => ({ kode, nama }))
      .sort((a, b) => a.kode.localeCompare(b.kode));
  }, [activeKegiatanList]);

  const [snpFilter, setSnpFilter] = useState('ALL');
  const [kegQuery, setKegQuery] = useState('');
  const [selectedKeg, setSelectedKeg] = useState<RefKegiatan | null>(
    activeKegiatanList[0] || null
  );

  const [katFilter, setKatFilter] = useState<'ALL' | 'BARJAS' | 'MODAL'>('ALL');
  const [itemQuery, setItemQuery] = useState('');
  const [selectedEntries, setSelectedEntries] = useState<SelectedEntryState[]>([]);

  const [sumberDana, setSumberDana] = useState(school.sumber_dana);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSnpFilter('ALL');
    setSelectedEntries([]);
    setSumberDana(school.sumber_dana);

    if (initialPreset) {
      setKatFilter(initialPreset.katFilter);
      setItemQuery(initialPreset.itemQuery);
      setKegQuery(initialPreset.kegQuery);
      if (initialPreset.kegQuery.trim()) {
        const q = initialPreset.kegQuery.trim().toLowerCase();
        const matchKeg = activeKegiatanList.find(
          (k) =>
            k.kode_kegiatan.toLowerCase().includes(q) ||
            k.uraian_kegiatan.toLowerCase().includes(q) ||
            k.nama_komponen.toLowerCase().includes(q)
        );
        if (matchKeg) setSelectedKeg(matchKeg);
      }
    } else {
      setKatFilter('ALL');
      setItemQuery('');
      setKegQuery('');
      setSelectedKeg((prev) => {
        if (prev && activeKegiatanList.some((k) => k.id === prev.id)) return prev;
        return activeKegiatanList[0] || null;
      });
    }
  }, [isOpen, initialPreset, school.sumber_dana, activeKegiatanList]);

  const filteredKegiatan = useMemo(() => {
    const q = kegQuery.trim().toLowerCase();
    return activeKegiatanList.filter((k) => {
      if (snpFilter !== 'ALL' && k.kode_program_snp !== snpFilter) return false;
      if (!q) return true;
      return (
        k.kode_kegiatan.toLowerCase().includes(q) ||
        k.uraian_kegiatan.toLowerCase().includes(q) ||
        k.nama_komponen.toLowerCase().includes(q)
      );
    });
  }, [activeKegiatanList, snpFilter, kegQuery]);

  const activeDefaultCatalog = useMemo(() => {
    return filterDefaultCatalog(school.catalog_prefs);
  }, [school.catalog_prefs]);

  const combinedIndexedCatalog = useMemo<IndexedCatalogItem[]>(() => {
    if (customRefs.length === 0) return activeDefaultCatalog;
    const customIndexed: IndexedCatalogItem[] = customRefs.map((c) => ({
      ...c,
      _search: `${c.id_barang} ${c.kode_rekening} ${c.nama_rekening_induk} ${c.nama_barang} ${c.kategori}`.toLowerCase(),
    }));
    return [...customIndexed, ...activeDefaultCatalog];
  }, [customRefs, activeDefaultCatalog]);

  const matchedItems = useMemo(() => {
    return searchCatalog(itemQuery, combinedIndexedCatalog, katFilter, 60);
  }, [itemQuery, combinedIndexedCatalog, katFilter]);

  const selectedIds = useMemo(
    () => new Set(selectedEntries.map((e) => e.barang.id)),
    [selectedEntries]
  );

  if (!isOpen) return null;

  const toggleBarangSelection = (brg: RefRekeningBarang) => {
    setSelectedEntries((prev) => {
      const exists = prev.some((e) => e.barang.id === brg.id);
      if (exists) {
        return prev.filter((e) => e.barang.id !== brg.id);
      }
      return [
        ...prev,
        {
          barang: brg,
          uraianCustom: '',
          unlockHarga: false,
          hargaCustom: brg.harga_satuan,
        },
      ];
    });
  };

  const handleSelectAllVisible = () => {
    setSelectedEntries((prev) => {
      const existing = new Set(prev.map((e) => e.barang.id));
      const toAdd: SelectedEntryState[] = matchedItems
        .filter((brg) => !existing.has(brg.id))
        .map((brg) => ({
          barang: brg,
          uraianCustom: '',
          unlockHarga: false,
          hargaCustom: brg.harga_satuan,
        }));
      if (toAdd.length === 0) return prev;
      return [...prev, ...toAdd];
    });
  };

  const updateSelectedEntry = (
    barangId: string,
    patch: Partial<Omit<SelectedEntryState, 'barang'>>
  ) => {
    setSelectedEntries((prev) =>
      prev.map((e) => (e.barang.id === barangId ? { ...e, ...patch } : e))
    );
  };

  const removeSelectedEntry = (barangId: string) => {
    setSelectedEntries((prev) => prev.filter((e) => e.barang.id !== barangId));
  };

  const allVisibleSelected =
    matchedItems.length > 0 && matchedItems.every((m) => selectedIds.has(m.id));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKeg || selectedEntries.length === 0) return;
    setSubmitting(true);
    try {
      const payload: BatchCatalogEntry[] = selectedEntries.map((entry) => ({
        barang: entry.barang,
        uraianCustom: entry.uraianCustom,
        overrideHarga: entry.unlockHarga ? entry.hargaCustom : entry.barang.harga_satuan,
      }));

      if (onConfirmAddBatch) {
        await onConfirmAddBatch(selectedKeg, payload, sumberDana);
      } else {
        for (const item of payload) {
          await onConfirmAdd(
            selectedKeg,
            item.barang,
            item.uraianCustom,
            sumberDana,
            item.overrideHarga
          );
        }
      }
      setSelectedEntries([]);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const sources =
    school.sumber_dana_list && school.sumber_dana_list.length > 0
      ? school.sumber_dana_list.map((s) => s.kode)
      : [school.sumber_dana];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <h2 id="add-item-title" className="text-base sm:text-lg font-semibold text-slate-900">
              Tambah Rincian Anggaran RKAS 2027
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
              Pilih 1 kegiatan ARKAS 4 ({activeKegiatanList.length} entri), lalu centang satu atau beberapa item dari Katalog Barang/Jasa & Modal ({(activeDefaultCatalog.length + customRefs.length).toLocaleString('id-ID')} item) untuk sekali input.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Column 1: Pilih Kegiatan ARKAS 4 */}
            <div className="flex flex-col border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="text-sm font-semibold text-slate-900">
                  1. Referensi Kegiatan ARKAS 4 (Level 1–3)
                </div>
                <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
                  <select
                    value={snpFilter}
                    onChange={(e) => setSnpFilter(e.target.value)}
                    className="w-full sm:w-44 h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
                  >
                    <option value="ALL">Semua SNP</option>
                    {kegSnpOptions.map((s) => (
                      <option key={s.kode} value={s.kode}>
                        {s.kode} {s.nama}
                      </option>
                    ))}
                  </select>
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={kegQuery}
                      onChange={(e) => setKegQuery(e.target.value)}
                      placeholder="Cari kode / uraian kegiatan..."
                      className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>
                </div>
              </div>

              <div className="h-64 overflow-y-auto divide-y divide-slate-100">
                {filteredKegiatan.map((keg) => {
                  const isSel = selectedKeg?.id === keg.id;
                  return (
                    <button
                      type="button"
                      key={keg.id}
                      onClick={() => setSelectedKeg(keg)}
                      className={`w-full text-left px-4 py-2.5 transition-colors flex items-start justify-between gap-3 ${
                        isSel ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-num font-semibold text-blue-900 whitespace-nowrap">
                            {keg.kode_kegiatan}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">Guna {keg.kode_penggunaan}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{keg.nama_komponen}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 mt-0.5 leading-snug">
                          {keg.uraian_kegiatan}
                        </div>
                      </div>
                      {isSel && <Check className="w-4 h-4 text-blue-900 shrink-0 mt-1" />}
                    </button>
                  );
                })}
                {filteredKegiatan.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Tidak ada kegiatan yang cocok dengan pencarian Anda.
                  </div>
                )}
              </div>
            </div>

            {/* Column 2: Pencarian & Multi-Select Katalog Barang/Jasa & Modal */}
            <div className="flex flex-col border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    2. Katalog Rekening & Standar Harga (Level 4–5)
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg shrink-0">
                    {(['ALL', 'BARJAS', 'MODAL'] as const).map((kat) => (
                      <button
                        type="button"
                        key={kat}
                        onClick={() => setKatFilter(kat)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          katFilter === kat
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {kat === 'ALL' ? 'Semua' : kat === 'BARJAS' ? 'Barang/Jasa' : 'Modal'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={itemQuery}
                      onChange={(e) => setItemQuery(e.target.value)}
                      placeholder="Ketik nama barang, spesifikasi, atau kode rekening..."
                      className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                  </div>
                  {matchedItems.length > 0 && !allVisibleSelected && (
                    <button
                      type="button"
                      onClick={handleSelectAllVisible}
                      className="h-9 px-2.5 text-[11px] font-medium text-blue-900 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 whitespace-nowrap transition-colors"
                      title="Centang semua item yang tampil saat ini"
                    >
                      Pilih Semua ({matchedItems.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="h-64 overflow-y-auto divide-y divide-slate-100">
                {matchedItems.map((brg) => {
                  const isSel = selectedIds.has(brg.id);
                  return (
                    <button
                      type="button"
                      key={brg.id}
                      onClick={() => toggleBarangSelection(brg)}
                      aria-pressed={isSel}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start gap-3 ${
                        isSel ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* Checkbox indicator */}
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSel
                            ? 'bg-blue-900 border-blue-900 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {isSel && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
                          <span className="font-mono-num font-medium text-slate-700 whitespace-nowrap">
                            {brg.kode_rekening}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            {brg.kategori === 'MODAL' ? 'Modal' : 'Barang & Jasa'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num truncate">{brg.id_barang}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 mt-0.5 leading-snug">
                          {brg.nama_barang}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {brg.nama_rekening_induk}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold font-mono-num text-slate-900 whitespace-nowrap">
                          {formatRupiah(brg.harga_satuan)}
                        </div>
                        <div className="text-[11px] text-slate-500 whitespace-nowrap">
                          per {brg.satuan_default}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {matchedItems.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Item tidak ditemukan di katalog. Coba kata kunci lain atau tambahkan item di Master Referensi.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Selected Items Batch Confirmation Panel */}
          <div className="border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Daftar Item Dipilih ({selectedEntries.length})
                  </span>
                  {selectedEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedEntries([])}
                      className="text-[11px] font-medium text-red-700 hover:underline"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {selectedKeg
                    ? `Kegiatan: ${selectedKeg.kode_kegiatan} · ${selectedKeg.uraian_kegiatan}`
                    : 'Pilih kegiatan pada kolom 1 terlebih dahulu'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="batch-sumber-dana"
                  className="text-xs font-medium text-slate-700 whitespace-nowrap"
                >
                  Sumber Dana:
                </label>
                <select
                  id="batch-sumber-dana"
                  value={sumberDana}
                  onChange={(e) => setSumberDana(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {sources.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedEntries.length === 0 ? (
              <div className="px-4 py-4 text-center text-xs text-slate-500">
                Centang satu atau beberapa barang/jasa atau modal pada katalog di atas untuk dimasukkan sekaligus ke Kertas Kerja. Pilihan tetap tersimpan saat Anda mengganti filter atau kata kunci pencarian.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 bg-white">
                {selectedEntries.map((entry, idx) => (
                  <div
                    key={entry.barang.id}
                    className="px-4 py-2 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs"
                  >
                    <div className="md:col-span-5 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">{idx + 1}.</span>
                        <span className="font-mono-num text-blue-900 font-medium whitespace-nowrap">
                          {entry.barang.kode_rekening}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          {entry.barang.kategori === 'MODAL' ? 'Modal' : 'Barang/Jasa'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">per {entry.barang.satuan_default}</span>
                      </div>
                      <div className="font-medium text-slate-900 truncate mt-0.5" title={entry.barang.nama_barang}>
                        {entry.barang.nama_barang}
                      </div>
                    </div>

                    <div className="md:col-span-4">
                      <input
                        type="text"
                        value={entry.uraianCustom}
                        onChange={(e) =>
                          updateSelectedEntry(entry.barang.id, { uraianCustom: e.target.value })
                        }
                        placeholder="Catatan uraian opsional (mis. Kelas 1–6)"
                        maxLength={250}
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-900"
                      />
                    </div>

                    <div className="md:col-span-2 flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        disabled={!entry.unlockHarga}
                        value={entry.hargaCustom}
                        onChange={(e) =>
                          updateSelectedEntry(entry.barang.id, {
                            hargaCustom: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        title={
                          entry.unlockHarga
                            ? 'Harga satuan dapat diubah'
                            : 'Klik ikon gembok untuk menyesuaikan harga'
                        }
                        className={`w-full h-8 px-2 text-xs font-mono-num border rounded-md text-right ${
                          entry.unlockHarga
                            ? 'bg-white border-amber-400 text-slate-900'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedEntry(entry.barang.id, {
                            unlockHarga: !entry.unlockHarga,
                          })
                        }
                        title={entry.unlockHarga ? 'Kunci harga standar' : 'Sesuaikan harga'}
                        className="h-8 px-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md bg-white shrink-0"
                      >
                        {entry.unlockHarga ? (
                          <Unlock className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="md:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeSelectedEntry(entry.barang.id)}
                        title="Hapus dari daftar pilihan"
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!selectedKeg || selectedEntries.length === 0 || submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Menyimpan...'
                : selectedEntries.length > 0
                ? `Tambahkan ${selectedEntries.length} Item ke Kertas Kerja`
                : 'Tambahkan ke Kertas Kerja'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
