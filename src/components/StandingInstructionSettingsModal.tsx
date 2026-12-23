import React, { useRef, useState } from 'react';
import { RotateCcw, Save, Upload, X } from 'lucide-react';
import { StandingInstructionSettings } from '../types/realisasi';
import { KabupatenLogo } from './dokumen/KabupatenLogo';

interface StandingInstructionSettingsModalProps {
  initialSettings: StandingInstructionSettings;
  defaultSettings: StandingInstructionSettings;
  onSave: (next: StandingInstructionSettings) => void;
  onClose: () => void;
}

export const StandingInstructionSettingsModal: React.FC<
  StandingInstructionSettingsModalProps
> = ({ initialSettings, defaultSettings, onSave, onClose }) => {
  const [form, setForm] = useState<StandingInstructionSettings>({ ...initialSettings });
  const [logoError, setLogoError] = useState<string>('');
  const leftFileRef = useRef<HTMLInputElement>(null);
  const rightFileRef = useRef<HTMLInputElement>(null);

  const update = <K extends keyof StandingInstructionSettings>(
    key: K,
    value: StandingInstructionSettings[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleUploadLogo = (
    file: File | undefined,
    target: 'logoKiriDataUrl' | 'logoKananDataUrl'
  ) => {
    if (!file) return;
    setLogoError('');
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/.test(file.type)) {
      setLogoError('Format logo harus PNG, JPG, WebP, atau SVG.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setLogoError('Ukuran file logo maksimal 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update(target, reader.result);
      }
    };
    reader.onerror = () => setLogoError('Gagal membaca file logo.');
    reader.readAsDataURL(file);
  };

  const handleResetDefault = () => {
    setForm({
      ...defaultSettings,
      logoKiriDataUrl: form.logoKiriDataUrl || defaultSettings.logoKiriDataUrl,
      logoKananDataUrl: form.logoKananDataUrl || '',
    });
    setLogoError('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pengaturan Standing Instruction (Custom)
            </h3>
            <p className="text-[11px] text-slate-500">
              Data identitas sekolah, pejabat penanda tangan, rekening sekolah, bank tujuan, dan format default surat pemindahbukuan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Logo Kop Surat */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="font-semibold text-slate-800">Logo Kop Surat</div>
            {logoError && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                {logoError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Logo Kiri */}
              <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-lg">
                <div className="w-12 h-12 shrink-0 flex items-center justify-center bg-slate-50 border border-slate-200 rounded overflow-hidden">
                  <KabupatenLogo customLogoUrl={form.logoKiriDataUrl} sizePx={42} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-800">Logo Kiri (Daerah/Kab.)</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <input
                      ref={leftFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadLogo(e.target.files?.[0], 'logoKiriDataUrl');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => leftFileRef.current?.click()}
                      className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{form.logoKiriDataUrl ? 'Ganti' : 'Unggah'}</span>
                    </button>
                    {form.logoKiriDataUrl && (
                      <button
                        type="button"
                        onClick={() => update('logoKiriDataUrl', '')}
                        className="h-6 px-2 text-[11px] text-red-700 hover:bg-red-50 rounded"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Logo Kanan */}
              <div className="flex items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-lg">
                <div className="w-12 h-12 shrink-0 flex items-center justify-center bg-slate-50 border border-slate-200 rounded overflow-hidden text-[10px] text-slate-400 text-center">
                  {form.logoKananDataUrl ? (
                    <img
                      src={form.logoKananDataUrl}
                      alt="Logo Kanan Sekolah"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span>Opsional</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-800">Logo Kanan (Sekolah)</div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <input
                      ref={rightFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadLogo(e.target.files?.[0], 'logoKananDataUrl');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => rightFileRef.current?.click()}
                      className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium bg-white border border-slate-300 rounded hover:bg-slate-50"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{form.logoKananDataUrl ? 'Ganti' : 'Unggah'}</span>
                    </button>
                    {form.logoKananDataUrl && (
                      <button
                        type="button"
                        onClick={() => update('logoKananDataUrl', '')}
                        className="h-6 px-2 text-[11px] text-red-700 hover:bg-red-50 rounded"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Identitas Sekolah & Kop */}
          <div className="space-y-2.5">
            <div className="font-semibold text-slate-800 border-b border-slate-200 pb-1">
              Identitas Sekolah & Wilayah
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Sekolah
                </label>
                <input
                  type="text"
                  value={form.namaSekolah}
                  onChange={(e) => update('namaSekolah', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kecamatan
                </label>
                <input
                  type="text"
                  value={form.kecamatan}
                  onChange={(e) => update('kecamatan', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kabupaten / Kota
                </label>
                <input
                  type="text"
                  value={form.kabupaten}
                  onChange={(e) => update('kabupaten', e.target.value)}
                  placeholder="Contoh: BANDUNG BARAT"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Alamat Sekolah (lengkap untuk Kop Surat)
                </label>
                <textarea
                  rows={2}
                  value={form.alamatSekolah}
                  onChange={(e) => update('alamatSekolah', e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Data Kepala Sekolah */}
          <div className="space-y-2.5">
            <div className="font-semibold text-slate-800 border-b border-slate-200 pb-1">
              Data Kepala Sekolah (Penanda Tangan 1)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama</label>
                <input
                  type="text"
                  value={form.kepsekNama}
                  onChange={(e) => update('kepsekNama', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">NIP</label>
                <input
                  type="text"
                  value={form.kepsekNip}
                  onChange={(e) => update('kepsekNip', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">NIK</label>
                <input
                  type="text"
                  value={form.kepsekNik}
                  onChange={(e) => update('kepsekNik', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Alamat</label>
                <input
                  type="text"
                  value={form.kepsekAlamat}
                  onChange={(e) => update('kepsekAlamat', e.target.value)}
                  placeholder="Misal: Kp. Langensari RT 01 RW 12"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">No. HP</label>
                <input
                  type="text"
                  value={form.kepsekNoHp}
                  onChange={(e) => update('kepsekNoHp', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Data Bendahara Sekolah */}
          <div className="space-y-2.5">
            <div className="font-semibold text-slate-800 border-b border-slate-200 pb-1">
              Data Bendahara Sekolah (Penanda Tangan 2)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama</label>
                <input
                  type="text"
                  value={form.bendaharaNama}
                  onChange={(e) => update('bendaharaNama', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">NIP</label>
                <input
                  type="text"
                  value={form.bendaharaNip}
                  onChange={(e) => update('bendaharaNip', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">NIK</label>
                <input
                  type="text"
                  value={form.bendaharaNik}
                  onChange={(e) => update('bendaharaNik', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Alamat</label>
                <input
                  type="text"
                  value={form.bendaharaAlamat}
                  onChange={(e) => update('bendaharaAlamat', e.target.value)}
                  placeholder="Misal: Kp. Ciburial RT 01 RW 05"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">No. HP</label>
                <input
                  type="text"
                  value={form.bendaharaNoHp}
                  onChange={(e) => update('bendaharaNoHp', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Rekening Sekolah & Bank */}
          <div className="space-y-2.5">
            <div className="font-semibold text-slate-800 border-b border-slate-200 pb-1">
              Rekening Sekolah & Bank Tujuan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  No. Rekening Sekolah
                </label>
                <input
                  type="text"
                  value={form.noRekeningSekolah}
                  onChange={(e) => update('noRekeningSekolah', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Atas Nama Rekening
                </label>
                <input
                  type="text"
                  value={form.atasNamaRekening}
                  onChange={(e) => update('atasNamaRekening', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Sumber Dana (Teks di SI)
                </label>
                <input
                  type="text"
                  value={form.sumberDanaLabel}
                  onChange={(e) => update('sumberDanaLabel', e.target.value)}
                  placeholder="Misal: BOSP REGULER 2027"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Nama Bank Tujuan
                </label>
                <input
                  type="text"
                  value={form.namaBankTujuan}
                  onChange={(e) => update('namaBankTujuan', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Cabang Bank
                </label>
                <input
                  type="text"
                  value={form.cabangBank}
                  onChange={(e) => update('cabangBank', e.target.value)}
                  placeholder="Misal: Kantor Cabang Lembang"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Format Default Surat SI */}
          <div className="space-y-2.5">
            <div className="font-semibold text-slate-800 border-b border-slate-200 pb-1">
              Format Default Surat Standing Instruction
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Lampiran
                </label>
                <input
                  type="text"
                  value={form.lampiran}
                  onChange={(e) => update('lampiran', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Perihal
                </label>
                <input
                  type="text"
                  value={form.perihal}
                  onChange={(e) => update('perihal', e.target.value)}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kota Penandatanganan
                </label>
                <input
                  type="text"
                  value={form.kotaSurat}
                  onChange={(e) => update('kotaSurat', e.target.value)}
                  placeholder="Misal: Lembang"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Tujuan Penggunaan Dana Default (kosongkan = otomatis dari Jenis Transaksi)
                </label>
                <input
                  type="text"
                  value={form.tujuanPenggunaanDefault}
                  onChange={(e) => update('tujuanPenggunaanDefault', e.target.value)}
                  placeholder="Misal: Pembayaran Belanja Sekolah"
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Baris Minimal Tabel SI
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={form.minRowsTable}
                  onChange={(e) =>
                    update('minRowsTable', Math.min(15, Math.max(1, Number(e.target.value) || 5)))
                  }
                  className="w-full h-8 px-2.5 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ambil Ulang dari Data Sekolah</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => onSave(form)}
              className="inline-flex items-center gap-1.5 h-8 px-4 text-xs font-semibold text-white bg-blue-900 rounded-md hover:bg-blue-800"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Pengaturan SI</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
