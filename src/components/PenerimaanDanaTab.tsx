import React, { useMemo, useState } from 'react';
import { Banknote, Pencil, Plus, Trash2 } from 'lucide-react';
import { PenerimaanDanaEntry } from '../types/realisasi';
import { SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';

interface PenerimaanDanaTabProps {
  school: SchoolProfile;
  entries: PenerimaanDanaEntry[];
  paguT1: number;
  paguT2: number;
  realisasiT1: number;
  realisasiT2: number;
  onAddOrUpdate: (entry: PenerimaanDanaEntry, isEdit: boolean) => void;
  onDelete: (id: string) => void;
}

export const PenerimaanDanaTab: React.FC<PenerimaanDanaTabProps> = ({
  school,
  entries,
  paguT1,
  paguT2,
  realisasiT1,
  realisasiT2,
  onAddOrUpdate,
  onDelete,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const sumberOptions = useMemo(() => {
    const fromSchool = (school.sumber_dana_list || []).map((s) => s.nama).filter(Boolean);
    const defaults = ['BOSP REGULER', 'BOSP KINERJA', 'LAINNYA'];
    return Array.from(new Set([...fromSchool, ...defaults]));
  }, [school.sumber_dana_list]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [tahap, setTahap] = useState<1 | 2>(1);
  const [tanggal, setTanggal] = useState<string>(todayStr);
  const [sumberDana, setSumberDana] = useState<string>(sumberOptions[0] || 'BOSP REGULER');
  const [noReferensi, setNoReferensi] = useState<string>('');
  const [jumlah, setJumlah] = useState<string>('');
  const [keterangan, setKeterangan] = useState<string>('');
  const [filterTahap, setFilterTahap] = useState<0 | 1 | 2>(0);
  const [formError, setFormError] = useState<string>('');

  const totals = useMemo(() => {
    const terimaT1 = entries
      .filter((e) => e.tahap === 1)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const terimaT2 = entries
      .filter((e) => e.tahap === 2)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const totalTerima = terimaT1 + terimaT2;
    const totalPagu = paguT1 + paguT2;
    const totalRealisasi = realisasiT1 + realisasiT2;
    const sisaKas = totalTerima - totalRealisasi;
    return {
      terimaT1,
      terimaT2,
      totalTerima,
      totalPagu,
      totalRealisasi,
      sisaKas,
      sisaCairT1: paguT1 - terimaT1,
      sisaCairT2: paguT2 - terimaT2,
      persenT1: paguT1 > 0 ? (terimaT1 / paguT1) * 100 : 0,
      persenT2: paguT2 > 0 ? (terimaT2 / paguT2) * 100 : 0,
    };
  }, [entries, paguT1, paguT2, realisasiT1, realisasiT2]);

  const filtered = useMemo(() => {
    return [...entries]
      .filter((e) => filterTahap === 0 || e.tahap === filterTahap)
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [entries, filterTahap]);

  const resetForm = () => {
    setEditingId(null);
    setTahap(1);
    setTanggal(todayStr);
    setSumberDana(sumberOptions[0] || 'BOSP REGULER');
    setNoReferensi('');
    setJumlah('');
    setKeterangan('');
    setFormError('');
  };

  const handleSubmit = () => {
    const nominal = Math.round(Number(jumlah) || 0);
    if (nominal <= 0) {
      setFormError('Masukkan jumlah dana yang diterima lebih besar dari Rp 0.');
      return;
    }
    setFormError('');
    const entry: PenerimaanDanaEntry = {
      id: editingId || `dana_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tahap,
      tanggal: tanggal || todayStr,
      sumberDana: sumberDana.trim() || 'BOSP REGULER',
      noReferensi: noReferensi.trim() || `TRM-T${tahap}-${String(entries.length + 1).padStart(2, '0')}`,
      jumlah: nominal,
      keterangan: keterangan.trim(),
      createdAt: editingId
        ? entries.find((e) => e.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
    };
    onAddOrUpdate(entry, Boolean(editingId));
    resetForm();
  };

  const startEdit = (e: PenerimaanDanaEntry) => {
    setEditingId(e.id);
    setTahap(e.tahap);
    setTanggal(e.tanggal);
    setSumberDana(e.sumberDana);
    setNoReferensi(e.noReferensi);
    setJumlah(String(e.jumlah));
    setKeterangan(e.keterangan);
    setFormError('');
  };

  const fillSisaPagu = (targetTahap: 1 | 2) => {
    const sisa = targetTahap === 1 ? totals.sisaCairT1 : totals.sisaCairT2;
    setTahap(targetTahap);
    setJumlah(String(Math.max(0, sisa)));
    setFormError('');
  };

  return (
    <div className="space-y-5">
      {/* Ringkasan Tahap 1, Tahap 2 & Saldo Kas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Tahap 1 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-900">Penerimaan Tahap 1</span>
            <span className="text-[11px] font-mono-num font-semibold text-blue-800">
              {totals.persenT1.toFixed(1)}%
            </span>
          </div>
          <div className="text-lg font-semibold font-mono-num text-slate-900">
            {formatRupiah(totals.terimaT1)}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-800 rounded-full transition-all"
              style={{ width: `${Math.min(100, totals.persenT1)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
            <div>
              <div className="text-slate-400">Pagu RKAS T1</div>
              <div className="font-mono-num font-medium text-slate-800">
                {formatRupiah(paguT1)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-400">Belum Cair T1</div>
              <div
                className={`font-mono-num font-medium ${
                  totals.sisaCairT1 < 0 ? 'text-amber-700' : 'text-slate-800'
                }`}
              >
                {formatRupiah(totals.sisaCairT1)}
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 flex justify-between">
            <span>Realisasi Belanja T1:</span>
            <strong className="font-mono-num text-emerald-700">
              {formatRupiah(realisasiT1)}
            </strong>
          </div>
        </div>

        {/* Tahap 2 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-900">Penerimaan Tahap 2</span>
            <span className="text-[11px] font-mono-num font-semibold text-emerald-800">
              {totals.persenT2.toFixed(1)}%
            </span>
          </div>
          <div className="text-lg font-semibold font-mono-num text-slate-900">
            {formatRupiah(totals.terimaT2)}
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-700 rounded-full transition-all"
              style={{ width: `${Math.min(100, totals.persenT2)}%` }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
            <div>
              <div className="text-slate-400">Pagu RKAS T2</div>
              <div className="font-mono-num font-medium text-slate-800">
                {formatRupiah(paguT2)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-400">Belum Cair T2</div>
              <div
                className={`font-mono-num font-medium ${
                  totals.sisaCairT2 < 0 ? 'text-amber-700' : 'text-slate-800'
                }`}
              >
                {formatRupiah(totals.sisaCairT2)}
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 flex justify-between">
            <span>Realisasi Belanja T2:</span>
            <strong className="font-mono-num text-emerald-700">
              {formatRupiah(realisasiT2)}
            </strong>
          </div>
        </div>

        {/* Saldo Kas Tersedia */}
        <div
          className={`border rounded-xl p-4 space-y-2.5 ${
            totals.sisaKas < 0
              ? 'bg-red-50/60 border-red-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">Saldo Kas Tersedia</span>
            <Banknote className="w-4 h-4 text-emerald-700" />
          </div>
          <div
            className={`text-lg font-semibold font-mono-num ${
              totals.sisaKas < 0 ? 'text-red-700' : 'text-emerald-800'
            }`}
          >
            {formatRupiah(totals.sisaKas)}
          </div>
          <div className="text-[11px] text-slate-600 space-y-1 pt-1 border-t border-slate-200/80">
            <div className="flex justify-between">
              <span>Total Dana Diterima (T1+T2):</span>
              <strong className="font-mono-num text-slate-900">
                {formatRupiah(totals.totalTerima)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Total Pagu RKAS (T1+T2):</span>
              <span className="font-mono-num text-slate-700">
                {formatRupiah(totals.totalPagu)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Realisasi Belanja:</span>
              <span className="font-mono-num text-emerald-700 font-medium">
                {formatRupiah(totals.totalRealisasi)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Form Input Penerimaan Dana */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {editingId ? 'Edit Penerimaan Dana' : 'Catat Penerimaan Dana Tahap 1 / Tahap 2'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Catat penyaluran dana BOSP masuk ke rekening sekolah per tahap untuk memantau ketersediaan kas terhadap realisasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {totals.sisaCairT1 > 0 && !editingId && (
              <button
                type="button"
                onClick={() => fillSisaPagu(1)}
                className="h-7 px-2.5 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
              >
                Isi Penuh Sisa T1 ({formatRupiah(totals.sisaCairT1)})
              </button>
            )}
            {totals.sisaCairT2 > 0 && !editingId && (
              <button
                type="button"
                onClick={() => fillSisaPagu(2)}
                className="h-7 px-2.5 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
              >
                Isi Penuh Sisa T2 ({formatRupiah(totals.sisaCairT2)})
              </button>
            )}
          </div>
        </div>

        {formError && (
          <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tahap</label>
            <select
              value={tahap}
              onChange={(e) => setTahap(Number(e.target.value) === 2 ? 2 : 1)}
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-medium"
            >
              <option value={1}>Tahap 1 (Jan–Jun)</option>
              <option value={2}>Tahap 2 (Jul–Des)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Tanggal Terima
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Sumber Dana
            </label>
            <select
              value={sumberDana}
              onChange={(e) => setSumberDana(e.target.value)}
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
            >
              {sumberOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              No. Referensi / SP2D
            </label>
            <input
              type="text"
              value={noReferensi}
              onChange={(e) => setNoReferensi(e.target.value)}
              placeholder="No. bukti transfer / SP2D"
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Jumlah Diterima (Rp) *
            </label>
            <input
              type="number"
              min={0}
              value={jumlah}
              onChange={(e) => setJumlah(e.target.value)}
              placeholder="Contoh: 157440000"
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num font-semibold text-right"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Keterangan / Catatan
            </label>
            <input
              type="text"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Misal: Penyaluran BOSP Reguler Tahap 1 masuk rekening BJB..."
              className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
            />
          </div>
          <div className="md:col-span-2 flex items-end justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Batal
              </button>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingId ? 'Simpan Perubahan' : 'Simpan Penerimaan'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Daftar Penerimaan Dana */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Riwayat Penerimaan Dana ({filtered.length})
          </h3>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md text-xs">
            {([
              { id: 0, label: 'Semua' },
              { id: 1, label: 'Tahap 1' },
              { id: 2, label: 'Tahap 2' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterTahap(f.id)}
                className={`px-2.5 py-1 rounded font-medium ${
                  filterTahap === f.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">Tahap</th>
                <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                  Tanggal / No. Ref
                </th>
                <th className="px-4 py-2.5 text-left font-semibold">Sumber Dana</th>
                <th className="px-4 py-2.5 text-left font-semibold">Keterangan</th>
                <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                  Jumlah (Rp)
                </th>
                <th className="px-3 py-2.5 text-center font-semibold w-[88px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                        e.tahap === 1
                          ? 'bg-blue-50 text-blue-900 border-blue-200'
                          : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      }`}
                    >
                      Tahap {e.tahap}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="font-mono-num font-semibold text-slate-900">
                      {e.noReferensi}
                    </div>
                    <div className="text-[11px] text-slate-500">{e.tanggal}</div>
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{e.sumberDana}</td>
                  <td className="px-4 py-2.5 text-slate-600">{e.keterangan || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-emerald-800 whitespace-nowrap">
                    {formatRupiah(e.jumlah)}
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(e)}
                        title="Edit penerimaan"
                        className="p-1.5 text-blue-900 hover:bg-blue-50 rounded"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(e.id)}
                        title="Hapus penerimaan"
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan penerimaan dana. Gunakan form di atas untuk mencatat penyaluran Tahap 1 atau Tahap 2.
                  </td>
                </tr>
              )}
              {filtered.length > 0 && (
                <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                  <td colSpan={4} className="px-4 py-2.5 text-right">
                    Total Penerimaan Ditampilkan
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-emerald-900 whitespace-nowrap">
                    {formatRupiah(filtered.reduce((a, b) => a + (Number(b.jumlah) || 0), 0))}
                  </td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
