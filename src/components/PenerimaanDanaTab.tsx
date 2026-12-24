import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  PenerimaanDanaEntry,
  TarikTunaiEntry,
} from '../types/realisasi';
import { SchoolProfile } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';
import { formatTanggalIndo } from '../utils/terbilang';

interface PenerimaanDanaTabProps {
  school: SchoolProfile;
  entries: PenerimaanDanaEntry[];
  tarikTunaiEntries: TarikTunaiEntry[];
  paguT1: number;
  paguT2: number;
  realisasiT1: number;
  realisasiT2: number;
  belanjaTunai: number;
  belanjaNonTunai: number;
  onAddOrUpdate: (entry: PenerimaanDanaEntry, isEdit: boolean) => void;
  onDelete: (id: string) => void;
  onAddOrUpdateTarikTunai: (entry: TarikTunaiEntry, isEdit: boolean) => void;
  onDeleteTarikTunai: (id: string) => void;
}

export const PenerimaanDanaTab: React.FC<PenerimaanDanaTabProps> = ({
  school,
  entries,
  tarikTunaiEntries,
  paguT1,
  paguT2,
  realisasiT1,
  realisasiT2,
  belanjaTunai,
  belanjaNonTunai,
  onAddOrUpdate,
  onDelete,
  onAddOrUpdateTarikTunai,
  onDeleteTarikTunai,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const sumberOptions = useMemo(() => {
    const fromSchool = (school.sumber_dana_list || []).map((s) => s.nama).filter(Boolean);
    const defaults = ['BOSP REGULER', 'BOSP KINERJA', 'LAINNYA'];
    return Array.from(new Set([...fromSchool, ...defaults]));
  }, [school.sumber_dana_list]);

  // Mode toggle for active form card
  const [formMode, setFormMode] = useState<'TERIMA' | 'TARIK'>('TERIMA');

  // Form Penerimaan Dana (Non Tunai)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tahap, setTahap] = useState<1 | 2>(1);
  const [tanggal, setTanggal] = useState<string>(todayStr);
  const [sumberDana, setSumberDana] = useState<string>(sumberOptions[0] || 'BOSP REGULER');
  const [noReferensi, setNoReferensi] = useState<string>('');
  const [jumlah, setJumlah] = useState<string>('');
  const [keterangan, setKeterangan] = useState<string>('');
  const [filterTahap, setFilterTahap] = useState<0 | 1 | 2>(0);
  const [formError, setFormError] = useState<string>('');

  // Form Tarik Tunai (Bank -> Kas Tunai)
  const [editingTarikId, setEditingTarikId] = useState<string | null>(null);
  const [tarikTanggal, setTarikTanggal] = useState<string>(todayStr);
  const [tarikNoRef, setTarikNoRef] = useState<string>('');
  const [tarikJumlah, setTarikJumlah] = useState<string>('');
  const [tarikKeterangan, setTarikKeterangan] = useState<string>('');
  const [tarikError, setTarikError] = useState<string>('');

  const [deleteError, setDeleteError] = useState<string>('');

  const totals = useMemo(() => {
    const terimaT1 = entries
      .filter((e) => e.tahap === 1)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const terimaT2 = entries
      .filter((e) => e.tahap === 2)
      .reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const totalTerima = terimaT1 + terimaT2;
    const totalTarikTunai = tarikTunaiEntries.reduce(
      (a, b) => a + (Number(b.jumlah) || 0),
      0
    );
    const totalPagu = paguT1 + paguT2;
    const totalRealisasi = belanjaTunai + belanjaNonTunai;
    const saldoNonTunai = totalTerima - totalTarikTunai - belanjaNonTunai;
    const saldoTunai = totalTarikTunai - belanjaTunai;
    const totalSaldo = saldoNonTunai + saldoTunai;
    return {
      terimaT1,
      terimaT2,
      totalTerima,
      totalTarikTunai,
      totalPagu,
      totalRealisasi,
      saldoNonTunai,
      saldoTunai,
      totalSaldo,
      sisaCairT1: paguT1 - terimaT1,
      sisaCairT2: paguT2 - terimaT2,
      persenT1: paguT1 > 0 ? (terimaT1 / paguT1) * 100 : 0,
      persenT2: paguT2 > 0 ? (terimaT2 / paguT2) * 100 : 0,
    };
  }, [entries, tarikTunaiEntries, paguT1, paguT2, belanjaTunai, belanjaNonTunai]);

  // Maximum amount available to withdraw right now (adding back current edited entry if editing)
  const maxDapatDitarik = useMemo(() => {
    const prevAmt = editingTarikId
      ? Number(tarikTunaiEntries.find((t) => t.id === editingTarikId)?.jumlah) || 0
      : 0;
    return Math.max(0, totals.saldoNonTunai + prevAmt);
  }, [editingTarikId, tarikTunaiEntries, totals.saldoNonTunai]);

  const filtered = useMemo(() => {
    return [...entries]
      .filter((e) => filterTahap === 0 || e.tahap === filterTahap)
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [entries, filterTahap]);

  const sortedTarik = useMemo(() => {
    return [...tarikTunaiEntries].sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [tarikTunaiEntries]);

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

  const resetTarikForm = () => {
    setEditingTarikId(null);
    setTarikTanggal(todayStr);
    setTarikNoRef('');
    setTarikJumlah('');
    setTarikKeterangan('');
    setTarikError('');
  };

  const handleSubmit = () => {
    const nominal = Math.round(Number(jumlah) || 0);
    if (nominal <= 0) {
      setFormError('Masukkan jumlah dana yang diterima lebih besar dari Rp 0.');
      return;
    }
    if (editingId) {
      const prevAmt = Number(entries.find((e) => e.id === editingId)?.jumlah) || 0;
      const nextSaldoNonTunai = totals.saldoNonTunai - prevAmt + nominal;
      if (nextSaldoNonTunai < 0) {
        setFormError(
          `Perubahan nominal ditolak karena Saldo Non Tunai akan menjadi minus (${formatRupiah(nextSaldoNonTunai)}).`
        );
        return;
      }
    }
    setFormError('');
    setDeleteError('');
    const entry: PenerimaanDanaEntry = {
      id: editingId || `dana_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tahap,
      tanggal: tanggal || todayStr,
      sumberDana: sumberDana.trim() || 'BOSP REGULER',
      noReferensi:
        noReferensi.trim() || `TRM-T${tahap}-${String(entries.length + 1).padStart(2, '0')}`,
      jumlah: nominal,
      keterangan: keterangan.trim(),
      createdAt: editingId
        ? entries.find((e) => e.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
    };
    onAddOrUpdate(entry, Boolean(editingId));
    resetForm();
  };

  const handleSubmitTarik = () => {
    const nominal = Math.round(Number(tarikJumlah) || 0);
    if (nominal <= 0) {
      setTarikError('Masukkan nominal tarik tunai lebih besar dari Rp 0.');
      return;
    }
    if (nominal > maxDapatDitarik) {
      setTarikError(
        maxDapatDitarik <= 0
          ? 'Saldo Non Tunai (Rekening Sekolah) sedang Rp 0. Catat penerimaan dana terlebih dahulu sebelum melakukan tarik tunai.'
          : `Nominal tarik tunai (${formatRupiah(nominal)}) melebihi Saldo Non Tunai yang tersedia (${formatRupiah(maxDapatDitarik)}).`
      );
      return;
    }
    if (editingTarikId) {
      const prevAmt = Number(tarikTunaiEntries.find((t) => t.id === editingTarikId)?.jumlah) || 0;
      const nextSaldoTunai = totals.saldoTunai - prevAmt + nominal;
      if (nextSaldoTunai < 0) {
        setTarikError(
          `Nominal tidak dapat dikecilkan menjadi ${formatRupiah(nominal)} karena sebagian dana tunai sudah terpakai untuk belanja tunai.`
        );
        return;
      }
    }
    setTarikError('');
    setDeleteError('');
    const entry: TarikTunaiEntry = {
      id: editingTarikId || `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tanggal: tarikTanggal || todayStr,
      noReferensi:
        tarikNoRef.trim() || `TRK-${String(tarikTunaiEntries.length + 1).padStart(3, '0')}`,
      jumlah: nominal,
      keterangan: tarikKeterangan.trim(),
      createdAt: editingTarikId
        ? tarikTunaiEntries.find((e) => e.id === editingTarikId)?.createdAt ||
          new Date().toISOString()
        : new Date().toISOString(),
    };
    onAddOrUpdateTarikTunai(entry, Boolean(editingTarikId));
    resetTarikForm();
  };

  const startEdit = (e: PenerimaanDanaEntry) => {
    setFormMode('TERIMA');
    setEditingId(e.id);
    setTahap(e.tahap);
    setTanggal(e.tanggal);
    setSumberDana(e.sumberDana);
    setNoReferensi(e.noReferensi);
    setJumlah(String(e.jumlah));
    setKeterangan(e.keterangan);
    setFormError('');
    setDeleteError('');
  };

  const startEditTarik = (t: TarikTunaiEntry) => {
    setFormMode('TARIK');
    setEditingTarikId(t.id);
    setTarikTanggal(t.tanggal);
    setTarikNoRef(t.noReferensi);
    setTarikJumlah(String(t.jumlah));
    setTarikKeterangan(t.keterangan);
    setTarikError('');
    setDeleteError('');
  };

  const handleSafeDeleteTerima = (e: PenerimaanDanaEntry) => {
    if (totals.saldoNonTunai - (Number(e.jumlah) || 0) < 0) {
      setDeleteError(
        `Tidak dapat menghapus penerimaan "${e.noReferensi}" karena dana sudah digunakan untuk tarik tunai atau belanja Non Tunai.`
      );
      return;
    }
    setDeleteError('');
    onDelete(e.id);
  };

  const handleSafeDeleteTarik = (t: TarikTunaiEntry) => {
    if (totals.saldoTunai - (Number(t.jumlah) || 0) < 0) {
      setDeleteError(
        `Tidak dapat menghapus tarik tunai "${t.noReferensi}" karena dana tunai sudah digunakan untuk belanja Tunai.`
      );
      return;
    }
    setDeleteError('');
    onDeleteTarikTunai(t.id);
  };

  const fillSisaPagu = (targetTahap: 1 | 2) => {
    const sisa = targetTahap === 1 ? totals.sisaCairT1 : totals.sisaCairT2;
    setFormMode('TERIMA');
    setTahap(targetTahap);
    setJumlah(String(Math.max(0, sisa)));
    setFormError('');
  };

  return (
    <div className="space-y-5">
      {/* Ringkasan Tahap 1, Tahap 2, Saldo Non Tunai & Saldo Kas Tunai */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Tahap 1 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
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
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 space-y-0.5">
            <div className="flex justify-between">
              <span>Pagu RKAS T1</span>
              <span className="font-mono-num text-slate-700">{formatRupiah(paguT1)}</span>
            </div>
            <div className="flex justify-between">
              <span>Realisasi T1</span>
              <strong className="font-mono-num text-emerald-700">
                {formatRupiah(realisasiT1)}
              </strong>
            </div>
          </div>
        </div>

        {/* Tahap 2 */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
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
          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100 space-y-0.5">
            <div className="flex justify-between">
              <span>Pagu RKAS T2</span>
              <span className="font-mono-num text-slate-700">{formatRupiah(paguT2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Realisasi T2</span>
              <strong className="font-mono-num text-emerald-700">
                {formatRupiah(realisasiT2)}
              </strong>
            </div>
          </div>
        </div>

        {/* Saldo Non Tunai (Bank) */}
        <div
          className={`border rounded-xl p-4 space-y-2 ${
            totals.saldoNonTunai <= 0
              ? 'bg-red-50/60 border-red-200'
              : 'bg-blue-50/40 border-blue-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-950">Saldo Non Tunai (Bank)</span>
            <Landmark
              className={`w-4 h-4 ${
                totals.saldoNonTunai <= 0 ? 'text-red-600' : 'text-blue-800'
              }`}
            />
          </div>
          <div
            className={`text-lg font-semibold font-mono-num ${
              totals.saldoNonTunai <= 0 ? 'text-red-700' : 'text-blue-900'
            }`}
          >
            {formatRupiah(totals.saldoNonTunai)}
          </div>
          <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-200/80">
            <div className="flex justify-between">
              <span>Dana Masuk (+):</span>
              <span className="font-mono-num font-medium text-slate-800">
                {formatRupiah(totals.totalTerima)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Tarik Tunai (−):</span>
              <span className="font-mono-num text-amber-800">
                {formatRupiah(totals.totalTarikTunai)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Belanja Non Tunai (−):</span>
              <span className="font-mono-num text-slate-700">
                {formatRupiah(belanjaNonTunai)}
              </span>
            </div>
          </div>
        </div>

        {/* Saldo Kas Tunai */}
        <div
          className={`border rounded-xl p-4 space-y-2 ${
            totals.saldoTunai <= 0
              ? 'bg-amber-50/70 border-amber-200'
              : 'bg-emerald-50/50 border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-950">Saldo Kas Tunai</span>
            <Wallet
              className={`w-4 h-4 ${
                totals.saldoTunai <= 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            />
          </div>
          <div
            className={`text-lg font-semibold font-mono-num ${
              totals.saldoTunai <= 0 ? 'text-amber-800' : 'text-emerald-800'
            }`}
          >
            {formatRupiah(totals.saldoTunai)}
          </div>
          <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-200/80">
            <div className="flex justify-between">
              <span>Tarik Tunai (+):</span>
              <span className="font-mono-num font-medium text-slate-800">
                {formatRupiah(totals.totalTarikTunai)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Belanja Tunai (−):</span>
              <span className="font-mono-num text-slate-700">
                {formatRupiah(belanjaTunai)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Kas (Bank+Tunai):</span>
              <strong className="font-mono-num text-slate-900">
                {formatRupiah(totals.totalSaldo)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {deleteError && (
        <div className="px-4 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {deleteError}
        </div>
      )}

      {/* Mode Switcher + Form Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setFormMode('TERIMA')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                formMode === 'TERIMA'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>1. Catat Penerimaan Dana (Non Tunai)</span>
            </button>
            <button
              type="button"
              onClick={() => setFormMode('TARIK')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                formMode === 'TARIK'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>2. Tarik Tunai (Bank → Kas Tunai)</span>
            </button>
          </div>

          {formMode === 'TERIMA' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {totals.sisaCairT1 > 0 && !editingId && (
                <button
                  type="button"
                  onClick={() => fillSisaPagu(1)}
                  className="h-7 px-2.5 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
                >
                  Isi Sisa T1 ({formatRupiah(totals.sisaCairT1)})
                </button>
              )}
              {totals.sisaCairT2 > 0 && !editingId && (
                <button
                  type="button"
                  onClick={() => fillSisaPagu(2)}
                  className="h-7 px-2.5 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                >
                  Isi Sisa T2 ({formatRupiah(totals.sisaCairT2)})
                </button>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-slate-600">
              Maksimal dapat ditarik:{' '}
              <strong
                className={`font-mono-num ${
                  maxDapatDitarik <= 0 ? 'text-red-700' : 'text-blue-900'
                }`}
              >
                {formatRupiah(maxDapatDitarik)}
              </strong>
            </div>
          )}
        </div>

        {formMode === 'TERIMA' ? (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-500">
              Dana dari pusat masuk langsung ke <strong>rekening sekolah (Non Tunai)</strong>. Untuk membayar belanja secara tunai, lakukan pemindahan melalui menu <strong>Tarik Tunai</strong>.
            </p>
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
                  Jumlah Diterima Non Tunai (Rp) *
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
                  placeholder="Misal: Penyaluran BOSP Reguler Tahap 1 masuk rekening bank sekolah..."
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
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] text-slate-500">
              Pindahkan sebagian dana dari <strong>Saldo Non Tunai (Rekening Bank)</strong> ke <strong>Saldo Kas Tunai</strong> agar dapat digunakan untuk transaksi pembayaran tunai.
            </p>
            {tarikError && (
              <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {tarikError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tanggal Tarik Tunai
                </label>
                <input
                  type="date"
                  value={tarikTanggal}
                  onChange={(e) => setTarikTanggal(e.target.value)}
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  No. Cek / Slip Penarikan
                </label>
                <input
                  type="text"
                  value={tarikNoRef}
                  onChange={(e) => setTarikNoRef(e.target.value)}
                  placeholder="Otomatis jika kosong (mis. TRK-001)"
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nominal Tarik Tunai (Rp) *
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxDapatDitarik}
                  value={tarikJumlah}
                  onChange={(e) => setTarikJumlah(e.target.value)}
                  placeholder="Contoh: 5000000"
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md font-mono-num font-semibold text-right"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Keterangan / Keperluan Penarikan
                </label>
                <input
                  type="text"
                  value={tarikKeterangan}
                  onChange={(e) => setTarikKeterangan(e.target.value)}
                  placeholder="Misal: Tarik tunai untuk pembayaran transport & operasional harian..."
                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="md:col-span-2 flex items-end justify-end gap-2">
                {editingTarikId && (
                  <button
                    type="button"
                    onClick={resetTarikForm}
                    className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSubmitTarik}
                  disabled={maxDapatDitarik <= 0}
                  className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{editingTarikId ? 'Simpan Perubahan' : 'Proses Tarik Tunai'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Daftar Riwayat Penerimaan Dana (Non Tunai) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Riwayat Penerimaan Dana — Rekening Sekolah / Non Tunai ({filtered.length})
            </h3>
          </div>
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
                    <div className="text-[11px] text-slate-500">
                      {formatTanggalIndo(e.tanggal)}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{e.sumberDana}</td>
                  <td className="px-4 py-2.5 text-slate-600">{e.keterangan || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-blue-900 whitespace-nowrap">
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
                        onClick={() => handleSafeDeleteTerima(e)}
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
                  <td className="px-4 py-2.5 text-right font-mono-num text-blue-900 whitespace-nowrap">
                    {formatRupiah(filtered.reduce((a, b) => a + (Number(b.jumlah) || 0), 0))}
                  </td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daftar Riwayat Tarik Tunai */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Riwayat Tarik Tunai — Bank → Kas Tunai ({sortedTarik.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              Setiap penarikan memindahkan dana dari Saldo Non Tunai (Bank) ke Saldo Kas Tunai.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetTarikForm();
              setFormMode('TARIK');
            }}
            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>Tarik Tunai Baru</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold whitespace-nowrap">
                  Tanggal / No. Ref
                </th>
                <th className="px-4 py-2.5 text-left font-semibold">Keterangan</th>
                <th className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                  Nominal Tarik Tunai (Rp)
                </th>
                <th className="px-3 py-2.5 text-center font-semibold w-[88px]">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedTarik.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="font-mono-num font-semibold text-slate-900">
                      {t.noReferensi}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatTanggalIndo(t.tanggal)}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{t.keterangan || '—'}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-emerald-800 whitespace-nowrap">
                    {formatRupiah(t.jumlah)}
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditTarik(t)}
                        title="Edit tarik tunai"
                        className="p-1.5 text-blue-900 hover:bg-blue-50 rounded"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSafeDeleteTarik(t)}
                        title="Hapus tarik tunai"
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {sortedTarik.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-7 text-center text-slate-500">
                    Belum ada catatan tarik tunai. Saldo Kas Tunai saat ini Rp 0 sehingga transaksi dengan metode pembayaran Tunai belum dapat dilakukan.
                  </td>
                </tr>
              )}
              {sortedTarik.length > 0 && (
                <tr className="bg-slate-100 font-semibold text-slate-900 border-t border-slate-300">
                  <td colSpan={2} className="px-4 py-2.5 text-right">
                    Total Tarik Tunai
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-emerald-900 whitespace-nowrap">
                    {formatRupiah(totals.totalTarikTunai)}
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
