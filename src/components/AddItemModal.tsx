import React, { useEffect, useMemo, useState } from 'react';
import { Check, Lock, Search, Unlock, X } from 'lucide-react';
import { REF_KEGIATAN_LIST, SNP_LIST } from '../data/refKegiatan';
import {
  filterDefaultCatalog,
  IndexedCatalogItem,
  searchCatalog,
} from '../data/refRekeningBarang';
import { RefKegiatan, RefRekeningBarang, SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';
import { AddItemPreset } from './AnalisisBelanjaView';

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
}

export const AddItemModal: React.FC<AddItemModalProps> = ({
  isOpen,
  onClose,
  school,
  customRefs,
  kegiatanList,
  initialPreset,
  onConfirmAdd,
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
  const [selectedBarang, setSelectedBarang] = useState<RefRekeningBarang | null>(null);

  const [uraianCustom, setUraianCustom] = useState('');
  const [unlockHarga, setUnlockHarga] = useState(false);
  const [hargaCustom, setHargaCustom] = useState<number>(0);
  const [sumberDana, setSumberDana] = useState(school.sumber_dana);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSnpFilter('ALL');
    setSelectedBarang(null);
    setUraianCustom('');
    setUnlockHarga(false);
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

  if (!isOpen) return null;

  const handleSelectBarang = (brg: RefRekeningBarang) => {
    setSelectedBarang(brg);
    setHargaCustom(brg.harga_satuan);
    setUnlockHarga(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKeg || !selectedBarang) return;
    setSubmitting(true);
    try {
      await onConfirmAdd(
        selectedKeg,
        selectedBarang,
        uraianCustom,
        sumberDana,
        unlockHarga ? hargaCustom : selectedBarang.harga_satuan
      );
      setSelectedBarang(null);
      setUraianCustom('');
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
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-item-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="add-item-title" className="text-lg font-semibold text-slate-900">
              Tambah Rincian Anggaran RKAS 2027
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih kegiatan referensi ARKAS 4 ({activeKegiatanList.length} entri) lalu cari item dari Katalog Barang/Jasa & Modal ({(activeDefaultCatalog.length + customRefs.length).toLocaleString('id-ID')} item).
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
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Column 1: Pilih Kegiatan ARKAS 4 */}
            <div className="flex flex-col border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="text-sm font-semibold text-slate-900">
                  1. Referensi Kegiatan ARKAS 4 (Level 1–3)
                </div>
                <div className="mt-2.5 flex gap-2">
                  <select
                    value={snpFilter}
                    onChange={(e) => setSnpFilter(e.target.value)}
                    className="w-44 h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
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

              <div className="h-72 overflow-y-auto divide-y divide-slate-100">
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
                          <span className="font-mono-num font-semibold text-blue-900">
                            {keg.kode_kegiatan}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Guna {keg.kode_penggunaan}</span>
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

            {/* Column 2: Pencarian Katalog Barang/Jasa & Modal */}
            <div className="flex flex-col border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    2. Katalog Rekening & Standar Harga (Level 4–5)
                  </span>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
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
                <div className="mt-2.5 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    placeholder="Ketik nama barang, spesifikasi, atau kode rekening (misal: Kertas HVS, 5.1.02.01.01.0024, Laptop)..."
                    className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>
              </div>

              <div className="h-72 overflow-y-auto divide-y divide-slate-100">
                {matchedItems.map((brg) => {
                  const isSel = selectedBarang?.id === brg.id;
                  return (
                    <button
                      type="button"
                      key={brg.id}
                      onClick={() => handleSelectBarang(brg)}
                      className={`w-full text-left px-4 py-2.5 transition-colors flex items-start justify-between gap-3 ${
                        isSel ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono-num font-medium text-slate-700">
                            {brg.kode_rekening}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{brg.kategori === 'MODAL' ? 'Belanja Modal' : 'Barang & Jasa'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{brg.id_barang}</span>
                        </div>
                        <div className="text-xs font-medium text-slate-900 mt-0.5 leading-snug">
                          {brg.nama_barang}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {brg.nama_rekening_induk}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold font-mono-num text-slate-900">
                          {formatRupiah(brg.harga_satuan)}
                        </div>
                        <div className="text-[11px] text-slate-500">per {brg.satuan_default}</div>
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

          {/* Selection Confirmation Bar */}
          <div className="mt-6 border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kode Anggaran & Uraian Tambahan (Opsional)
                </label>
                <div className="text-xs text-slate-500 font-mono-num mb-1.5">
                  {selectedKeg && selectedBarang
                    ? `${selectedKeg.kode_kegiatan} - ${selectedBarang.kode_rekening} · ${selectedBarang.nama_barang}`
                    : 'Pilih kegiatan dan item katalog di atas untuk membentuk Kode Anggaran'}
                </div>
                <input
                  type="text"
                  value={uraianCustom}
                  onChange={(e) => setUraianCustom(e.target.value)}
                  placeholder="Catatan spesifikasi khusus (misal: Untuk Kelas 1 s.d. 6)"
                  maxLength={250}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">
                    Harga Satuan Standar (Rp)
                  </label>
                  <button
                    type="button"
                    onClick={() => setUnlockHarga((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
                  >
                    {unlockHarga ? (
                      <>
                        <Unlock className="w-3 h-3" />
                        <span>Kunci Standar</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Sesuaikan</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="number"
                  min={0}
                  disabled={!unlockHarga || !selectedBarang}
                  value={selectedBarang ? hargaCustom : 0}
                  onChange={(e) => setHargaCustom(Math.max(0, Number(e.target.value) || 0))}
                  className={`w-full h-9 px-3 text-xs font-mono-num border rounded-lg ${
                    unlockHarga
                      ? 'bg-white border-amber-400 text-slate-900'
                      : 'bg-slate-100 border-slate-300 text-slate-600'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sumber Dana
                </label>
                <select
                  value={sumberDana}
                  onChange={(e) => setSumberDana(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {sources.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Footer actions */}
          <div className="mt-5 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!selectedKeg || !selectedBarang || submitting}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Menyimpan...' : 'Tambahkan ke Kertas Kerja'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
