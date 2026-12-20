import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  FileSpreadsheet,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { BudgetItem, SchoolProfile, UserRole } from '../types/rkas';
import { ExportMode, exportRkasToExcel } from '../utils/exportExcel';
import {
  MONTH_SHORT,
  computeRecapBySnp,
  formatRupiah,
} from '../utils/rkasMath';

interface PrintRbkViewProps {
  school: SchoolProfile;
  items: BudgetItem[];
  role: UserRole;
  onUpdateSchool: (updates: Partial<SchoolProfile>) => Promise<void>;
}

export const PrintRbkView: React.FC<PrintRbkViewProps> = ({
  school,
  items,
  role,
  onUpdateSchool,
}) => {
  const [exporting, setExporting] = useState<ExportMode | null>(null);
  const [verifDate, setVerifDate] = useState(
    school.tgl_verifikasi ||
      new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
  );
  const [verifStatus, setVerifStatus] = useState<'belum' | 'revisi' | 'terverifikasi'>(
    school.status_verifikasi
  );
  const [verifNote, setVerifNote] = useState(school.catatan_verifikasi || '');
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  const paguT1 = school.pagu_tahap_1;
  const paguT2 = school.pagu_tahap_2;
  const totalPagu = paguT1 + paguT2;

  const belanjaT1 = useMemo(
    () => items.reduce((a, b) => a + b.total_tahap_1, 0),
    [items]
  );
  const belanjaT2 = useMemo(
    () => items.reduce((a, b) => a + b.total_tahap_2, 0),
    [items]
  );
  const totalBelanja = belanjaT1 + belanjaT2;

  const isStageBalanced =
    belanjaT1 <= paguT1 && belanjaT2 <= paguT2 && totalBelanja === totalPagu && totalPagu > 0;

  const bySnp = useMemo(
    () => computeRecapBySnp(items, totalPagu),
    [items, totalPagu]
  );

  const handleExcel = async (mode: ExportMode) => {
    setExporting(mode);
    try {
      await exportRkasToExcel(school, items, mode);
    } finally {
      setExporting(null);
    }
  };

  const handleSubmitToVerif = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({ status_pengesahan: 'diajukan' });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleSaveVerification = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({
        status_verifikasi: verifStatus,
        tgl_verifikasi: verifDate,
        catatan_verifikasi: verifNote,
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleFinalApproval = async () => {
    if (!isStageBalanced) return;
    setSavingWorkflow(true);
    try {
      const today = new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      await onUpdateSchool({
        status_pengesahan: 'disetujui',
        tgl_pengesahan: today,
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleReopenDraft = async () => {
    setSavingWorkflow(true);
    try {
      await onUpdateSchool({
        status_pengesahan: 'draft',
        tgl_pengesahan: '',
      });
    } finally {
      setSavingWorkflow(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Control & Workflow Panel (hidden during print) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Export Actions */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ekspor Lembar Kerja RBK & Cetak PDF
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Menghasilkan berkas Excel (.xlsx) sesuai format RBK (12 bulan × 4 sub-kolom: Vol, Sat, Cost, Jumlah) serta dokumen cetak lengkap dengan kolom pengesahan resmi.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExcel('active')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>
                {exporting === 'active'
                  ? 'Menyiapkan Excel...'
                  : 'Ekspor Excel (Mode Aktif Saja)'}
              </span>
            </button>

            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExcel('template')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>
                {exporting === 'template'
                  ? 'Menyiapkan Template...'
                  : 'Ekspor Excel (Template Lengkap 156 Kegiatan)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF RBK</span>
            </button>
          </div>
        </div>

        {/* Role-specific Verification & Approval Box */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Alur Verifikasi & Pengesahan Dokumen
            </h3>
            <div className="text-xs text-slate-600">
              Verifikasi:{' '}
              <strong className="text-slate-900">
                {school.status_verifikasi === 'terverifikasi'
                  ? 'Terverifikasi'
                  : school.status_verifikasi === 'revisi'
                  ? 'Perlu Perbaikan'
                  : 'Belum Diverifikasi'}
              </strong>{' '}
              · Pengesahan:{' '}
              <strong className="text-slate-900">
                {school.status_pengesahan === 'disetujui'
                  ? 'Disetujui Final'
                  : school.status_pengesahan === 'diajukan'
                  ? 'Diajukan'
                  : 'Draf'}
              </strong>
            </div>
          </div>

          {role === 'bendahara' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Ajukan kertas kerja RKAS kepada Pengawas Bina untuk verifikasi dan kepada Kepala Sekolah untuk persetujuan final.
              </p>
              <div className="flex flex-wrap gap-2">
                {school.status_pengesahan !== 'disetujui' && (
                  <button
                    type="button"
                    disabled={savingWorkflow || items.length === 0}
                    onClick={handleSubmitToVerif}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Ajukan Verifikasi & Persetujuan</span>
                  </button>
                )}
                {school.status_pengesahan === 'disetujui' && (
                  <button
                    type="button"
                    disabled={savingWorkflow}
                    onClick={handleReopenDraft}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Buka Kembali untuk Perubahan (Pergeseran)
                  </button>
                )}
              </div>
            </div>
          )}

          {role === 'pengawas' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Status Verifikasi Pengawas
                  </label>
                  <select
                    value={verifStatus}
                    onChange={(e) =>
                      setVerifStatus(
                        e.target.value as 'belum' | 'revisi' | 'terverifikasi'
                      )
                    }
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="belum">Belum Diverifikasi</option>
                    <option value="revisi">Perlu Perbaikan</option>
                    <option value="terverifikasi">Terverifikasi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tanggal Pemeriksaan
                  </label>
                  <input
                    type="text"
                    value={verifDate}
                    onChange={(e) => setVerifDate(e.target.value)}
                    placeholder="Contoh: 15 Januari 2027"
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
              <input
                type="text"
                value={verifNote}
                onChange={(e) => setVerifNote(e.target.value)}
                placeholder="Catatan pemeriksaan kesesuaian SNP dan kode rekening..."
                className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                disabled={savingWorkflow}
                onClick={handleSaveVerification}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Simpan Status Verifikasi</span>
              </button>
            </div>
          )}

          {role === 'kepsek' && (
            <div className="space-y-3">
              {!isStageBalanced ? (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2">
                  <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Pengesahan final dicegah oleh kontrol saldo FR-01: Pastikan total rencana belanja ({formatRupiah(totalBelanja)}) berimbang persis dengan total pagu ({formatRupiah(totalPagu)}) dan tidak melampaui pagu Tahap 1 maupun Tahap 2.
                  </span>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Pagu Tahap 1, Tahap 2, dan Total Tahunan telah berimbang (Selisih Rp 0). Dokumen siap disahkan oleh Kepala Sekolah.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!isStageBalanced || savingWorkflow || school.status_pengesahan === 'disetujui'}
                  onClick={handleFinalApproval}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {school.status_pengesahan === 'disetujui'
                      ? 'Dokumen Telah Disetujui Final'
                      : 'Berikan Persetujuan Final RKAS'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Printable RBK Document Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 print:border-0 print:p-0 print:rounded-none">
        {/* Kop & Identitas RBK */}
        <div className="border-b-2 border-slate-900 pb-4 mb-5">
          <div className="text-center">
            <h1 className="text-base font-bold uppercase tracking-wide text-slate-900">
              RENCANA BELANJA KEGIATAN SEKOLAH (RBK) TAHUN ANGGARAN {school.tahun_anggaran}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Rencana Kegiatan dan Anggaran Sekolah (RKAS) Berbasis Referensi ARKAS 4
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Satuan Pendidikan</span>
              <span className="font-semibold text-slate-900">{school.nama_sekolah}</span>
            </div>
            <div>
              <span className="text-slate-500 block">NPSN / Wilayah</span>
              <span className="font-mono-num font-medium text-slate-900">
                {school.npsn} · {school.kecamatan}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Sumber Dana</span>
              <span className="font-medium text-slate-900">{school.sumber_dana}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Total Pagu Penerimaan</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatRupiah(totalPagu)}
              </span>
            </div>
          </div>
        </div>

        {/* Ringkasan Per SNP */}
        <div className="mb-6">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
            A. Ringkasan Rencana Belanja per Standar Nasional Pendidikan (SNP)
          </h3>
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">Kode</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-left">Uraian Standar Nasional</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">Tahap 1 (Jan–Jun)</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">Tahap 2 (Jul–Des)</th>
                <th className="border border-slate-300 px-2.5 py-1.5 text-right">Jumlah Tahunan</th>
              </tr>
            </thead>
            <tbody>
              {bySnp.map((s) => (
                <tr key={s.kode_program_snp}>
                  <td className="border border-slate-300 px-2.5 py-1 font-mono-num">
                    {s.kode_program_snp}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1">{s.nama_snp}</td>
                  <td className="border border-slate-300 px-2.5 py-1 text-right font-mono-num">
                    {formatRupiah(s.tahap_1)}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1 text-right font-mono-num">
                    {formatRupiah(s.tahap_2)}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-1 text-right font-mono-num font-semibold">
                    {formatRupiah(s.total)}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                  TOTAL RENCANA BELANJA
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(belanjaT1)}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(belanjaT2)}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono-num">
                  {formatRupiah(totalBelanja)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Rincian RBK 12 Bulan Ringkas untuk Cetak */}
        <div className="mb-8">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
            B. Rincian Kertas Kerja RKAS & Distribusi Anggaran Bulanan
          </h3>
          <table className="w-full border-collapse border border-slate-300 text-[10px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1.5 text-left">Kode Anggaran</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Rincian Barang / Jasa</th>
                <th className="border border-slate-300 px-2 py-1.5 text-right">Harga</th>
                {MONTH_SHORT.map((m) => (
                  <th key={m} className="border border-slate-300 px-1 py-1.5 text-right">
                    {m}
                  </th>
                ))}
                <th className="border border-slate-300 px-2 py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="border border-slate-300 px-2 py-1 font-mono-num whitespace-nowrap">
                    {item.kode_anggaran}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    {item.nama_barang}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono-num whitespace-nowrap">
                    {formatRupiah(item.harga_satuan)}
                  </td>
                  {MONTH_SHORT.map((_, idx) => {
                    const j = item.months[String(idx + 1)]?.jumlah_rp || 0;
                    return (
                      <td
                        key={idx}
                        className="border border-slate-300 px-1 py-1 text-right font-mono-num"
                      >
                        {j > 0 ? (j / 1000).toLocaleString('id-ID') + 'k' : '-'}
                      </td>
                    );
                  })}
                  <td className="border border-slate-300 px-2 py-1 text-right font-mono-num font-semibold whitespace-nowrap">
                    {formatRupiah(item.total_tahunan)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[10px] text-slate-500 mt-1">
            Catatan: Nilai bulanan pada tampilan cetak ringkas disajikan dalam ribuan rupiah (k); rincian penuh per bulan (Vol, Sat, Cost, Jumlah) tersedia pada ekspor Excel (.xlsx).
          </p>
        </div>

        {/* 3-Column Official Signature Block (FR-05 exact format) */}
        <div className="print-break-inside-avoid pt-6 border-t border-slate-300 grid grid-cols-3 gap-6 text-center text-xs text-slate-900">
          <div>
            <div>Telah diverifikasi</div>
            <div>Tanggal {school.tgl_verifikasi || '[DD Month YYYY]'}</div>
            <div className="font-semibold mt-1">Pengawas Bina</div>
            <div className="h-16" />
            <div className="font-semibold underline">
              {school.nama_pengawas || '[Nama Pengawas Bina]'}
            </div>
            <div className="font-mono-num text-[11px]">
              NIP. {school.nip_pengawas || '[NIP Pengawas]'}
            </div>
          </div>

          <div>
            <div>Mengetahui,</div>
            <div className="font-semibold mt-1">Kepala Sekolah,</div>
            <div className="h-20" />
            <div className="font-semibold underline">
              {school.nama_kepsek || '[Nama Kepala Sekolah]'}
            </div>
            <div className="font-mono-num text-[11px]">
              NIP. {school.nip_kepsek || '[NIP Kepala Sekolah]'}
            </div>
          </div>

          <div>
            <div>{school.kecamatan}, {school.tgl_pengesahan || '................ 2027'}</div>
            <div className="font-semibold mt-1">Bendahara,</div>
            <div className="h-20" />
            <div className="font-semibold underline">
              {school.nama_bendahara || '[Nama Bendahara]'}
            </div>
            <div className="font-mono-num text-[11px]">
              NIP. {school.nip_bendahara || '[NIP Bendahara]'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
