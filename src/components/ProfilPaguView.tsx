import React, { useRef, useState } from 'react';
import { Download, Plus, Save, Trash2, Upload } from 'lucide-react';
import { SchoolProfile, SumberDanaItem, UserRole } from '../types/rkas';
import { formatRupiah } from '../utils/rkasMath';

interface ProfilPaguViewProps {
  school: SchoolProfile;
  role: UserRole;
  onSaveProfile: (updates: Partial<SchoolProfile>) => Promise<void>;
  onExportJson: () => void;
  onRestoreJson: (file: File) => Promise<{ ok: boolean; message: string }>;
}

export const ProfilPaguView: React.FC<ProfilPaguViewProps> = ({
  school,
  role,
  onSaveProfile,
  onExportJson,
  onRestoreJson,
}) => {
  const [form, setForm] = useState<SchoolProfile>(school);
  const [sources, setSources] = useState<SumberDanaItem[]>(
    school.sumber_dana_list && school.sumber_dana_list.length > 0
      ? school.sumber_dana_list
      : [
          {
            kode: school.sumber_dana,
            nama: school.sumber_dana,
            pagu_tahap_1: school.pagu_tahap_1,
            pagu_tahap_2: school.pagu_tahap_2,
          },
        ]
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canEdit = role === 'bendahara' && school.status_pengesahan !== 'disetujui';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setNotice(null);
    try {
      const sumT1 = sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0);
      const sumT2 = sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0);
      await onSaveProfile({
        tahun_anggaran: Number(form.tahun_anggaran) || 2027,
        npsn: form.npsn,
        nama_sekolah: form.nama_sekolah,
        kecamatan: form.kecamatan,
        sumber_dana: sources[0]?.kode || form.sumber_dana,
        sumber_dana_list: sources,
        pagu_tahap_1: sumT1,
        pagu_tahap_2: sumT2,
        nama_kepsek: form.nama_kepsek,
        nip_kepsek: form.nip_kepsek,
        nama_bendahara: form.nama_bendahara,
        nip_bendahara: form.nip_bendahara,
        nama_pengawas: form.nama_pengawas,
        nip_pengawas: form.nip_pengawas,
      });
      setNotice('Profil satuan pendidikan dan pagu penerimaan berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const addSumberDanaRow = () => {
    if (sources.length >= 10) return;
    setSources((prev) => [
      ...prev,
      {
        kode: 'BOSP KINERJA',
        nama: 'BOSP Kinerja Sekolah',
        pagu_tahap_1: 0,
        pagu_tahap_2: 0,
      },
    ]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await onRestoreJson(file);
    setNotice(res.message);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const totalT1 = sources.reduce((a, b) => a + (Number(b.pagu_tahap_1) || 0), 0);
  const totalT2 = sources.reduce((a, b) => a + (Number(b.pagu_tahap_2) || 0), 0);

  return (
    <div className="p-3.5 sm:p-6 max-w-5xl mx-auto space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Profil Sekolah, Pagu Penerimaan & Cadangan Data
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mengelola identitas satuan pendidikan, pagu penerimaan per tahap (Semester 1 & 2), pejabat pengesahan, serta cadangan berkas lokal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onExportJson}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Unduh Cadangan (.json)</span>
          </button>
          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Pulihkan Cadangan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg">
          {notice}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identitas Satuan Pendidikan */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            1. Identitas Satuan Pendidikan
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tahun Anggaran
              </label>
              <input
                type="number"
                disabled={!canEdit}
                value={form.tahun_anggaran}
                onChange={(e) =>
                  setForm({ ...form, tahun_anggaran: Number(e.target.value) || 2027 })
                }
                className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full h-9 px-3 text-xs font-mono-num border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sekolah</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nama_sekolah}
                onChange={(e) => setForm({ ...form, nama_sekolah: e.target.value })}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kecamatan</label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.kecamatan}
                onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>
        </div>

        {/* Multi-Sumber Dana & Pagu Per Tahap */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                2. Sumber Dana & Pagu Penerimaan Per Tahap
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mendukung BOSP Reguler, BOSP Kinerja, BOSDA, maupun sumber dana sah lainnya.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={addSumberDanaRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Sumber Dana</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {sources.map((src, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Kode Sumber Dana
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={src.kode}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = { ...src, kode: e.target.value };
                      setSources(next);
                    }}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={src.nama}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = { ...src, nama: e.target.value };
                      setSources(next);
                    }}
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pagu Tahap 1 (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={src.pagu_tahap_1}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = {
                        ...src,
                        pagu_tahap_1: Math.max(0, Number(e.target.value) || 0),
                      };
                      setSources(next);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono-num text-right border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pagu Tahap 2 (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={!canEdit}
                    value={src.pagu_tahap_2}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = {
                        ...src,
                        pagu_tahap_2: Math.max(0, Number(e.target.value) || 0),
                      };
                      setSources(next);
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono-num text-right border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                  />
                </div>
                <div className="md:col-span-2 flex items-center justify-between gap-2 pb-1">
                  <div className="text-right flex-1">
                    <div className="text-[10px] text-slate-500">Total</div>
                    <div className="text-xs font-mono-num font-semibold text-slate-900">
                      {formatRupiah((src.pagu_tahap_1 || 0) + (src.pagu_tahap_2 || 0))}
                    </div>
                  </div>
                  {canEdit && sources.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSources(sources.filter((_, i) => i !== idx))}
                      className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2.5 border-t border-slate-200 grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2 sm:gap-6 text-xs">
            <div className="flex items-center justify-between sm:justify-start">
              <span className="text-slate-500 sm:mr-2">Akumulasi Tahap 1:</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatRupiah(totalT1)}
              </span>
            </div>
            <div className="flex items-center justify-between sm:justify-start">
              <span className="text-slate-500 sm:mr-2">Akumulasi Tahap 2:</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatRupiah(totalT2)}
              </span>
            </div>
            <div className="flex items-center justify-between sm:justify-start pt-1.5 sm:pt-0 border-t sm:border-t-0 border-slate-100">
              <span className="text-slate-700 font-medium sm:text-slate-500 sm:font-normal sm:mr-2">Total Penerimaan Tahunan:</span>
              <span className="font-mono-num font-bold text-blue-900 text-sm">
                {formatRupiah(totalT1 + totalT2)}
              </span>
            </div>
          </div>
        </div>

        {/* Pejabat Pengesahan */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            3. Pejabat Verifikasi & Pengesahan Dokumen RBK
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-xs font-semibold text-slate-800">Pengawas Bina</div>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nama_pengawas}
                onChange={(e) => setForm({ ...form, nama_pengawas: e.target.value })}
                placeholder="Nama Pengawas Bina"
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
              <input
                type="text"
                disabled={!canEdit}
                value={form.nip_pengawas}
                onChange={(e) => setForm({ ...form, nip_pengawas: e.target.value })}
                placeholder="NIP Pengawas"
                className="w-full h-9 px-2.5 text-xs font-mono-num border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
            </div>

            <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-xs font-semibold text-slate-800">Kepala Sekolah</div>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nama_kepsek}
                onChange={(e) => setForm({ ...form, nama_kepsek: e.target.value })}
                placeholder="Nama Kepala Sekolah"
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
              <input
                type="text"
                disabled={!canEdit}
                value={form.nip_kepsek}
                onChange={(e) => setForm({ ...form, nip_kepsek: e.target.value })}
                placeholder="NIP Kepala Sekolah"
                className="w-full h-9 px-2.5 text-xs font-mono-num border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
            </div>

            <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-xs font-semibold text-slate-800">Bendahara Sekolah</div>
              <input
                type="text"
                disabled={!canEdit}
                value={form.nama_bendahara}
                onChange={(e) => setForm({ ...form, nama_bendahara: e.target.value })}
                placeholder="Nama Bendahara"
                className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
              <input
                type="text"
                disabled={!canEdit}
                value={form.nip_bendahara}
                onChange={(e) => setForm({ ...form, nip_bendahara: e.target.value })}
                placeholder="NIP Bendahara"
                className="w-full h-9 px-2.5 text-xs font-mono-num border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Profil & Pagu'}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
